// Kepala Virty transparan untuk tampilan percakapan.
import Image from "next/image";

export function VirtyAvatar({ className }: { className?: string }) {
  return (
    <Image
      src="/images/virty/head.webp"
      alt=""
      width={46}
      height={46}
      unoptimized
      className={`virty-chat-head object-contain ${className ?? ""}`}
    />
  );
}
