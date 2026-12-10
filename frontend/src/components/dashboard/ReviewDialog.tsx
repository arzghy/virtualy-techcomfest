"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { Star, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { addReview, formatRating, type StoreRecord } from "@/dashboard/stores";
import { cn } from "@/lib/utils";

interface ReviewDialogProps {
  store: StoreRecord | null;
  user: { id: string; name: string };
  onClose: () => void;
  onSaved: (store: StoreRecord) => void;
}

const dateFormat = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" });

export function Stars({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn("inline-flex gap-0.5", className)} aria-hidden="true">
      {[1, 2, 3, 4, 5].map((step) => (
        <Star
          key={step}
          className={cn("size-3.5", step <= Math.floor(value + 0.25) ? "fill-current text-[#C08A1E]" : "text-line")}
          strokeWidth={1.5}
        />
      ))}
    </span>
  );
}

export function ReviewDialog({ store, user, onClose, onSaved }: ReviewDialogProps) {
  const id = useId();
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const storeId = store?.id;
  useEffect(() => {
    setRating(0);
    setHover(0);
    setComment("");
    setError(null);
  }, [storeId]);

  useEffect(() => {
    if (!storeId) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [storeId, onClose]);

  if (!store) return null;
  const isOwner = store.owner_id === user.id;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    if (rating < 1) {
      setError("Pilih 1 sampai 5 bintang.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      onSaved(await addReview(store.id, { userId: user.id, authorName: user.name, rating, comment }));
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 grid place-items-center p-4" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`}>
      <button type="button" className="drawer-backdrop absolute inset-0 bg-[rgba(13,24,41,0.4)]" aria-label="Tutup" onClick={onClose} />
      <div className="dialog-panel relative flex max-h-[min(720px,90vh)] w-full max-w-[480px] flex-col overflow-hidden rounded-2xl border border-line bg-canvas shadow-[0_24px_48px_rgba(29,53,87,0.18)]">
        <header className="flex items-start justify-between gap-4 border-b border-line px-6 py-5">
          <div>
            <h2 id={`${id}-title`} className="font-display text-xl font-semibold tracking-[-0.02em]">Ulasan {store.name}</h2>
            <p className="mt-1 flex items-center gap-2 text-sm text-muted">
              <Stars value={store.rating_avg} />
              <span className="tabular-nums">{formatRating(store)}</span>
            </p>
          </div>
          <button type="button" onClick={onClose} className="grid size-9 place-items-center rounded-lg text-muted transition-colors hover:bg-canvas-soft hover:text-ink" aria-label="Tutup">
            <X className="size-[18px]" strokeWidth={1.5} />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto">
          {store.reviews.length === 0 ? (
            <p className="px-6 py-6 text-sm text-muted">Belum ada ulasan tertulis untuk toko ini</p>
          ) : (
            <ul className="divide-y divide-line">
              {store.reviews.map((review) => (
                <li key={review.id} className="space-y-1.5 px-6 py-4">
                  <div className="flex items-center justify-between gap-4 text-sm">
                    <span className="font-medium">{review.author_name}</span>
                    <span className="text-xs text-muted tabular-nums">{dateFormat.format(new Date(review.created_at))}</span>
                  </div>
                  <Stars value={review.rating} />
                  {review.comment ? <p className="text-sm leading-6 text-muted">{review.comment}</p> : null}
                </li>
              ))}
            </ul>
          )}
        </div>

        {isOwner ? (
          <p className="border-t border-line px-6 py-4 text-sm text-muted">Pemilik toko tidak dapat menilai tokonya sendiri</p>
        ) : (
          <form onSubmit={submit} className="space-y-3 border-t border-line px-6 py-5">
            <fieldset>
              <legend className="mb-2 text-sm font-medium">Nilai Anda</legend>
              <div className="flex gap-1" onMouseLeave={() => setHover(0)}>
                {[1, 2, 3, 4, 5].map((step) => (
                  <button
                    key={step}
                    type="button"
                    onClick={() => setRating(step)}
                    onMouseEnter={() => setHover(step)}
                    className="grid size-9 place-items-center rounded-lg transition-colors hover:bg-canvas-soft"
                    aria-label={`${step} bintang`}
                    aria-pressed={rating === step}
                  >
                    <Star
                      className={cn("size-5", step <= (hover || rating) ? "fill-current text-[#C08A1E]" : "text-line")}
                      strokeWidth={1.5}
                    />
                  </button>
                ))}
              </div>
            </fieldset>
            <textarea
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              maxLength={500}
              placeholder="Ceritakan bahan, ukuran, atau pelayanan toko"
              aria-label="Komentar ulasan"
              className="min-h-[80px] w-full resize-y rounded-lg border border-line bg-canvas px-3 py-2.5 text-sm placeholder:text-muted focus:border-cornflower focus:outline-none"
            />
            <div className="flex items-center justify-between gap-4">
              <p role="alert" className="text-sm text-danger">{error}</p>
              <Button type="submit" isLoading={saving} className="rounded-lg">Kirim ulasan</Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
