import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { hasSupabaseConfig } from "@/lib/supabase/config";

export const runtime = "nodejs";

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_GARMENTS = 3;
const OPENAI_TIMEOUT_MS = 120_000;
// Setiap foto AI berbiaya: batasi per akun dalam satu jam (per proses server).
const HOURLY_LIMIT = 20;
const usage = new Map<string, number[]>();

function takeQuota(userId: string, now = Date.now()): boolean {
  const recent = (usage.get(userId) ?? []).filter((time) => now - time < 3_600_000);
  if (recent.length >= HOURLY_LIMIT) {
    usage.set(userId, recent);
    return false;
  }
  recent.push(now);
  usage.set(userId, recent);
  return true;
}

/** ID pengguna dari sesi Supabase (cookie), atau null bila belum masuk. */
async function currentUserId(): Promise<string | null> {
  if (!hasSupabaseConfig()) return null;
  try {
    const { data } = await (await createClient()).auth.getUser();
    return data.user?.id ?? null;
  } catch {
    return null;
  }
}

interface GarmentInput {
  name: string;
  description: string;
  image?: string | null;
}

interface TryOnPhotoRequest {
  personImage?: unknown;
  garments?: unknown;
  /** "portrait" untuk foto seluruh badan (mode foto), selain itu lanskap (mode kamera). */
  orientation?: unknown;
}

/** Foto produk hanya diunduh dari storage milik aplikasi (Supabase atau Cloudinary). */
function isTrustedImageHost(url: URL, siteHost: string): boolean {
  if (url.protocol !== "https:") return false;
  if (url.hostname === "res.cloudinary.com") return true;
  // Aset statis situs ini sendiri (foto katalog contoh), hanya folder /images/.
  if (url.hostname === siteHost && url.pathname.startsWith("/images/")) return true;
  try {
    const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL;
    return Boolean(supabase) && url.hostname === new URL(supabase as string).hostname;
  } catch {
    return false;
  }
}

function isDataImage(value: string): boolean {
  return /^data:image\/(png|jpeg|webp);base64,/.test(value);
}

/** Ubah data URL atau URL http(s) menjadi Blob untuk multipart OpenAI. */
async function sourceToBlob(source: string, label: string, siteHost: string): Promise<Blob> {
  if (isDataImage(source)) {
    const mime = source.slice(5, source.indexOf(";"));
    const buffer = Buffer.from(source.slice(source.indexOf(",") + 1), "base64");
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_IMAGE_BYTES) {
      throw new Error(`Gambar ${label} kosong atau melebihi batas 8 MB.`);
    }
    return new Blob([new Uint8Array(buffer)], { type: mime });
  }
  if (/^https:\/\//i.test(source)) {
    if (!isTrustedImageHost(new URL(source), siteHost)) throw new Error(`Gambar ${label} harus dari storage Virtualy.`);
    const res = await fetch(source, { redirect: "error", signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(`Gambar ${label} tidak dapat diunduh (${res.status}).`);
    const type = res.headers.get("content-type") ?? "";
    if (!/^image\/(png|jpeg|webp)/i.test(type)) {
      throw new Error(`Gambar ${label} bukan PNG/JPEG/WebP.`);
    }
    const buffer = await res.arrayBuffer();
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_IMAGE_BYTES) {
      throw new Error(`Gambar ${label} kosong atau melebihi batas 8 MB.`);
    }
    return new Blob([buffer], { type });
  }
  throw new Error(`Format gambar ${label} tidak didukung.`);
}

export function GET() {
  return NextResponse.json({ configured: Boolean(process.env.OPENAI_API_KEY) });
}

export async function POST(request: Request) {
  const siteHost = new URL(request.url).hostname;
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { configured: false, message: "Foto HD belum dikonfigurasi. Pasang OPENAI_API_KEY di server." },
      { status: 503 },
    );
  }

  const userId = await currentUserId();
  if (!userId) {
    return NextResponse.json({ message: "Masuk dulu untuk memakai foto AI ruang coba." }, { status: 401 });
  }

  let body: TryOnPhotoRequest;
  try {
    body = (await request.json()) as TryOnPhotoRequest;
  } catch {
    return NextResponse.json({ message: "Body permintaan bukan JSON yang valid." }, { status: 400 });
  }

  const personImage = body.personImage;
  if (typeof personImage !== "string" || !isDataImage(personImage)) {
    return NextResponse.json(
      { message: "personImage harus berupa data URL gambar PNG/JPEG/WebP." },
      { status: 400 },
    );
  }

  const rawGarments = Array.isArray(body.garments) ? body.garments : [];
  if (rawGarments.length === 0 || rawGarments.length > MAX_GARMENTS) {
    return NextResponse.json(
      { message: `Kirim 1–${MAX_GARMENTS} pakaian (atasan, bawahan, sepatu).` },
      { status: 400 },
    );
  }
  const garments: GarmentInput[] = [];
  for (const raw of rawGarments) {
    const item = raw as Partial<GarmentInput>;
    if (typeof item?.name !== "string" || typeof item?.description !== "string") {
      return NextResponse.json({ message: "Setiap pakaian wajib punya name dan description." }, { status: 400 });
    }
    garments.push({
      name: item.name.slice(0, 120),
      description: item.description.slice(0, 300),
      image: typeof item.image === "string" ? item.image : null,
    });
  }

  const garmentLines = garments
    .map((garment, index) => `Image ${index + 2}: "${garment.name}" — ${garment.description}.`)
    .join("\n");
  const prompt =
    "Photorealistic virtual try-on photo edit. Image 1 is a photo of a person (the customer). " +
    "The following images are garment product references:\n" +
    garmentLines +
    "\nDress the person in exactly these garments, worn naturally on the body with realistic fabric folds, " +
    "fit, drape, shadows and lighting that match the original scene. Garment colors, patterns, prints and " +
    "logos must match the reference images exactly. Keep the person's face, identity, skin, hair, body " +
    "proportions, pose, hands, background and camera framing unchanged. Replace only the clothing (and " +
    "shoes if a shoe reference is given). Output one seamless realistic photo, not a collage or side-by-side comparison.";

  let form: FormData;
  try {
    form = new FormData();
    // gpt-image-1 shut down 23 Okt 2026; Sunburst = pengganti resmi untuk edit presisi.
    form.append("model", "gpt-image-2.5-sunburst");
    form.append("prompt", prompt);
    form.append("size", body.orientation === "portrait" ? "1024x1536" : "1536x1024");
    form.append("quality", "medium");
    // Keluarga gpt-image-2.x otomatis memproses input di high fidelity —
    // parameter input_fidelity tidak dipakai lagi.
    form.append("n", "1");
    form.append("image[]", await sourceToBlob(personImage, "badan", siteHost), "person.png");
    for (let index = 0; index < garments.length; index += 1) {
      const garment = garments[index];
      if (!garment.image) continue;
      form.append(
        "image[]",
        await sourceToBlob(garment.image, `produk ${garment.name}`, siteHost),
        `garment-${index + 1}.png`,
      );
    }
  } catch (reason) {
    return NextResponse.json(
      { message: reason instanceof Error ? reason.message : "Gambar tidak valid." },
      { status: 400 },
    );
  }

  if (!takeQuota(userId)) {
    return NextResponse.json(
      { message: `Batas ${HOURLY_LIMIT} foto AI per jam tercapai. Coba lagi nanti.` },
      { status: 429 },
    );
  }

  let response: Response;
  try {
    response = await fetch("https://api.openai.com/v1/images/edits", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
      signal: AbortSignal.timeout(OPENAI_TIMEOUT_MS),
    });
  } catch {
    return NextResponse.json(
      { message: "Server OpenAI tidak dapat dihubungi atau waktu proses habis. Coba lagi." },
      { status: 504 },
    );
  }

  const payload = (await response.json().catch(() => null)) as
    | { data?: { b64_json?: string }[]; error?: { message?: string } }
    | null;

  if (!response.ok) {
    const detail = payload?.error?.message ?? `OpenAI menolak permintaan (${response.status}).`;
    const message =
      response.status === 401
        ? "OPENAI_API_KEY tidak valid. Periksa kembali kunci di server."
        : response.status === 429
          ? "Kuota/rate limit OpenAI tercapai. Periksa saldo akun Anda lalu coba lagi."
          : detail;
    return NextResponse.json({ message }, { status: response.status === 429 ? 429 : 502 });
  }

  const b64 = payload?.data?.[0]?.b64_json;
  if (!b64) {
    return NextResponse.json({ message: "OpenAI tidak mengembalikan gambar hasil." }, { status: 502 });
  }
  return NextResponse.json({ image: `data:image/png;base64,${b64}` });
}