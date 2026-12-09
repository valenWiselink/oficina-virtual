import { Button } from '../components/ui/Button.js';
import { useFolderPicker } from '../hooks/useFolderPicker.js';
import { transport } from '../transport/index.js';
import { useLastPase } from './sidebarStores.js';

const setFolder = (folder: string) => transport.send({ type: 'setPasesFolder', folder });

/**
 * Ajustes → Panel lateral: the release tool's folder, whose
 * `resultados/ULTIMO.md` is the «Último pase» card. Without one, no card.
 */
export function PasesFolderSetting() {
  const last = useLastPase();
  const { pick, picking } = useFolderPicker(setFolder);
  if (!last) return null;
  const folder = last.folder;
  return (
    <div className="flex items-center justify-between gap-8 py-7 px-8">
      <span className="flex flex-col gap-1 min-w-0">
        <span className="text-sm text-text">Último pase</span>
        <span className="text-xs text-text-muted break-all">
          {folder ?? 'Elegí la carpeta de la herramienta de pases para verlo en el panel lateral'}
        </span>
      </span>
      <span className="flex gap-6 shrink-0">
        {folder && (
          <Button size="sm" variant="ghost" onClick={() => setFolder('')}>
            Quitar
          </Button>
        )}
        <Button size="sm" onClick={pick} disabled={picking}>
          {folder ? 'Cambiar' : 'Elegir carpeta'}
        </Button>
      </span>
    </div>
  );
}
