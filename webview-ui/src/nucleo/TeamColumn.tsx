import { ApproveButtons } from '../permissions/ApproveButtons.js';
import type { AgentActions } from '../views/agentActions.js';
import { type AgentView, KIND_COLOR } from '../views/agentViews.js';
import { callsForYou, toClose } from '../views/controlRules.js';
import { permissionSummary } from '../views/permissionSummary.js';

/** The last half hour, as six little bars (five minutes each). */
function Activity({ counts, color }: { counts: number[]; color: string }) {
  const top = Math.max(1, ...counts);
  return (
    <span className="flex items-end gap-2 h-12" aria-hidden="true">
      {counts.map((n, i) => (
        <span
          // Six fixed buckets, always in this order: the index is their identity.
          key={`b${i}`}
          className="w-4 rounded-sm"
          style={{
            height: `${Math.max(2, Math.round((n / top) * 12))}px`,
            background: n > 0 ? color : 'var(--color-border)',
          }}
        />
      ))}
    </span>
  );
}

/** One agent: what it does, how busy it was, the permission it holds. */
export function TeamRow({
  view,
  actions,
  activity,
}: {
  view: AgentView;
  actions: AgentActions;
  activity: number[];
}) {
  const ask = permissionSummary(view);
  const urgent = callsForYou(view);
  const spare = toClose(view);
  const status = spare ? 'Terminó · para cerrar' : view.statusText;
  return (
    <li
      className={`flex flex-col gap-4 rounded-md px-8 py-6 ${
        urgent ? 'bg-status-permission-bg border border-status-permission' : ''
      } ${spare ? 'opacity-75' : ''}`}
    >
      <span className="flex items-center gap-6 min-w-0">
        <button
          type="button"
          onClick={() => actions.onSelect(view.id)}
          title={`${view.name}: ${status}`}
          className="flex-1 min-w-0 flex items-center gap-6 border-0 bg-transparent p-0 cursor-pointer text-left"
        >
          <span
            className="w-8 h-8 rounded-full shrink-0"
            style={{ background: KIND_COLOR[view.kind] }}
            aria-hidden="true"
          />
          <span className="text-xs font-semibold text-text truncate">{view.name}</span>
        </button>
        <Activity counts={activity} color={KIND_COLOR[view.kind]} />
        {spare && actions.onClose && (
          <button
            type="button"
            onClick={() => actions.onClose?.(view.id)}
            title={`Cerrar a ${view.name} (su conversación queda guardada)`}
            aria-label={`Cerrar a ${view.name}`}
            className="shrink-0 border-0 bg-transparent p-0 text-xs leading-none text-text-muted hover:text-text cursor-pointer"
          >
            ×
          </button>
        )}
      </span>
      <span
        className={`text-2xs truncate ${urgent ? 'text-status-permission-text' : 'text-text-muted'}`}
      >
        {status}
      </span>
      {ask && view.permission && actions.onAllow && actions.onDeny && (
        <>
          <span className="text-2xs text-text line-clamp-2" title={ask.detail ?? ask.title}>
            {ask.title}
            {ask.detail ? `: ${ask.detail}` : ''}
          </span>
          <ApproveButtons
            permission={view.permission}
            onAllow={actions.onAllow}
            onDeny={actions.onDeny}
          />
        </>
      )}
    </li>
  );
}
