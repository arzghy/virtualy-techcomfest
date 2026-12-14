// Gradasi pendek menyambungkan warna dua bagian saat halaman digulir.
export function SectionFlowBridge({ gradientClass }: { gradientClass: string }) {
  return <div aria-hidden="true" className={`h-8 w-full sm:h-12 ${gradientClass}`} />;
}
