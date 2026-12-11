export default function DashboardLoading() {
  return (
    <main className="relative min-h-dvh bg-canvas" aria-busy="true" aria-label="Memuat peta toko">
      <div className="h-14 bg-primary" />
      <div className="absolute inset-x-0 bottom-0 top-14 animate-pulse bg-surface" />
      <p className="absolute inset-x-0 top-1/2 text-center text-sm text-muted">Memuat peta toko…</p>
    </main>
  );
}
