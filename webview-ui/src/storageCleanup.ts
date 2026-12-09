/**
 * What the drawn office, the board, the graph, the Asistente and the
 * workspaces kept in this browser (gone 2026-12-08). Dropped once on start so
 * nothing stale is read back if a later version reuses a name.
 */
const GONE_KEYS = [
  'oficina.atuendos',
  'oficina.dias',
  'oficina.espacios',
  'oficina.espaciosVisibles',
  'oficina.jarvisAlto',
  'oficina.momento',
  'oficina.notas',
  'oficina.panelLateral',
  'oficina.nucleoPresentado',
  'oficina.posiciones',
  'oficina.prAvisado',
  'oficina.presentacion',
  'oficina.presentacionSonido',
  'oficina.racha',
  'oficina.reunionesDescartadas',
  'oficina.reunionesMinimizado',
  'oficina.resumen',
  'oficina.saludoDelGrafo',
  'oficina.semana',
  'oficina.vista',
  'pixel-agents.mobileCardOrder',
] as const;

export function forgetGoneKeys(storage: Pick<Storage, 'removeItem'> = localStorage): void {
  for (const key of GONE_KEYS) {
    try {
      storage.removeItem(key);
    } catch {
      /* blocked storage: nothing to clean */
    }
  }
}
