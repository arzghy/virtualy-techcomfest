export function BoutiqueStudy() {
  return (
    <figure className="relative m-0 overflow-hidden border border-line bg-panel">
      <svg
        viewBox="0 0 560 620"
        className="h-auto w-full text-navy dark:text-cornflower"
        role="img"
        aria-labelledby="boutique-study-title boutique-study-description"
      >
        <title id="boutique-study-title">Studi garis sebuah butik virtual</title>
        <desc id="boutique-study-description">
          Denah arsitektural minimal dengan rak busana, cermin, dan pintu menuju
          ruang butik.
        </desc>
        <g fill="none" stroke="currentColor" strokeWidth="1.25">
          <path d="M70 548H490" />
          <path d="M110 548V104H450V548" />
          <path d="M142 548V136H418V548" />
          <path d="M142 182H418" />
          <path d="M318 182V548" />
          <path d="M110 104L70 70M450 104L490 70M70 70H490" />
          <path d="M186 548V246H274V548" />
          <path d="M198 548V258H262V548" />
          <path d="M354 548V280" />
          <path d="M334 548H374" />
          <path d="M334 300H374" />
          <path d="M344 300V548M364 300V548" />
          <path d="M176 214H286" />
          <path d="M230 214V230" />
          <path d="M230 230C230 240 216 240 216 250C216 260 230 262 236 252" />
          <path d="M230 238L184 272H276L230 238Z" />
          <path d="M184 272L166 350L196 362L202 332V476H258V332L264 362L294 350L276 272" />
          <path d="M202 476L230 456L258 476" />
          <path d="M342 226H390V268H342Z" />
          <path d="M350 234H382M350 246H382M350 258H370" />
        </g>
        <g fill="currentColor">
          <circle cx="142" cy="182" r="2.5" />
          <circle cx="318" cy="182" r="2.5" />
          <circle cx="418" cy="182" r="2.5" />
        </g>
      </svg>
      <figcaption className="absolute bottom-5 left-5 right-5 flex items-end justify-between gap-4 border-t border-navy pt-3 font-sans text-xs text-navy dark:border-cornflower dark:text-cornflower">
        <span>Studi ruang butik</span>
        <span>Fase 01</span>
      </figcaption>
    </figure>
  );
}
