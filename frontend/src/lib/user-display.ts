import type { User } from "@supabase/supabase-js";

export interface AuthNavUser {
  id: string;
  name: string;
  email: string | null;
  avatarUrl: string | null;
  hasStore: boolean;
}

const NAME_SUFFIXES = new Set(["JR", "JR.", "SR", "SR.", "II", "III", "IV", "V"]);

function firstGrapheme(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return "";

  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const segmenter = new Intl.Segmenter("id", { granularity: "grapheme" });
    for (const { segment } of segmenter.segment(trimmed)) {
      if (/\p{L}|\p{N}/u.test(segment)) {
        return segment.toLocaleUpperCase("id");
      }
    }
    const first = segmenter.segment(trimmed)[Symbol.iterator]().next().value;
    return first ? first.segment : "";
  }

  return Array.from(trimmed)[0]?.toLocaleUpperCase("id") ?? "";
}

/**
 * Hasilkan inisial yang aman terhadap emoji, ZWJ sequence, diakritik, CJK, dan akhiran nama (Jr/III).
 */
export function getSafeInitials(name: string | null | undefined, email?: string | null): string {
  const cleaned = (name ?? "").replace(/\s+/g, " ").trim();

  if (cleaned) {
    const tokens = cleaned
      .split(" ")
      .filter(Boolean)
      .filter((token) => /\p{L}|\p{N}/u.test(token));

    const meaningful =
      tokens.length > 1 && NAME_SUFFIXES.has(tokens[tokens.length - 1].toUpperCase())
        ? tokens.slice(0, -1)
        : tokens;

    if (meaningful.length >= 2) {
      const a = firstGrapheme(meaningful[0]);
      const b = firstGrapheme(meaningful[meaningful.length - 1]);
      if (a && b) return `${a}${b}`;
    }

    if (meaningful.length === 1) {
      const single = firstGrapheme(meaningful[0]);
      if (single) return single;
    }
  }

  if (email) {
    const localPart = email.split("@")[0] ?? "";
    const fromEmail = firstGrapheme(localPart);
    if (fromEmail) return fromEmail;
  }

  return "V";
}

export function extractAuthNavUser(user: User, hasStore = false): AuthNavUser {
  const metadata = (user.user_metadata ?? {}) as Record<string, unknown>;

  const rawName =
    typeof metadata.full_name === "string" && metadata.full_name.trim()
      ? metadata.full_name.trim()
      : typeof metadata.name === "string" && metadata.name.trim()
        ? metadata.name.trim()
        : typeof metadata.preferred_username === "string" && metadata.preferred_username.trim()
          ? metadata.preferred_username.trim()
          : user.email?.split("@")[0] ?? "Pengguna Virtualy";

  const rawAvatar =
    typeof metadata.avatar_url === "string" && metadata.avatar_url.trim()
      ? metadata.avatar_url.trim()
      : typeof metadata.picture === "string" && metadata.picture.trim()
        ? metadata.picture.trim()
        : null;

  return {
    id: user.id,
    name: rawName,
    email: user.email ?? null,
    avatarUrl: rawAvatar,
    hasStore,
  };
}
