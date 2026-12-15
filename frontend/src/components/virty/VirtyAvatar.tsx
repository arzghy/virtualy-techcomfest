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

/** Ilustrasi langit Virty yang dipakai bersama oleh dashboard dan profil. */
export function VirtyFlight({
  className,
  showMascot = true,
}: {
  className?: string;
  showMascot?: boolean;
}) {
  return (
    <div className={`virty-flight ${className ?? ""}`} aria-hidden="true">
      <span className="virty-flight__sun" />
      <span className="virty-flight__cloud virty-flight__cloud--left" />
      <span className="virty-flight__cloud virty-flight__cloud--middle" />
      <span className="virty-flight__cloud virty-flight__cloud--right" />
      <span className="virty-flight__bird virty-flight__bird--left" />
      <span className="virty-flight__bird virty-flight__bird--right" />
      {showMascot ? (
        <span className="virty-flight__path">
          <span className="virty-flight__mascot">
            <span className="virty-flight__pose virty-flight__pose--wave" />
            <span className="virty-flight__pose virty-flight__pose--happy" />
          </span>
        </span>
      ) : null}
    </div>
  );
}
