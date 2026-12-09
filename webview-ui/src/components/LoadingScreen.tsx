/**
 * What shows while the office connects: a softly pulsing dot and one plain
 * line (nothing that looks like a game, 2026-12-08).
 */
export function LoadingScreen() {
  return (
    <div
      className="w-full h-full flex flex-col items-center justify-center gap-12 bg-bg-dark"
      role="status"
    >
      <span className="soft-pulse size-10 rounded-full bg-accent" aria-hidden="true" />
      <p className="anim-float-up m-0 text-sm text-text-muted">Abriendo la oficina…</p>
    </div>
  );
}
