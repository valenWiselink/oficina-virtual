import type { ReactNode } from 'react';

import type { ArtifactEntry, LastPaseInfo, Meeting, OpenPr } from '../../../core/src/messages.js';
import { useArtifacts } from '../artifacts/artifactsStore.js';
import { artifactWhen } from '../artifacts/artifactsView.js';
import { useNow } from '../hooks/useNow.js';
import { formatHour } from '../meetings/meetingsView.js';
import { untilText } from '../nucleo/nucleoRules.js';
import { transport } from '../transport/index.js';
import {
  ARTIFACT_ROWS,
  paseTone,
  pendingLine,
  PR_ROWS,
  prMeta,
  sidebarMeetings,
  sortPrs,
} from './sidebarRules.js';
import { useLastPase, useOpenPrs } from './sidebarStores.js';

const PULLS_URL = 'https://github.com/pulls';
const rowLink =
  'flex items-start gap-8 rounded-md px-8 py-6 no-underline hover:bg-btn-hover focus-visible:outline-2 focus-visible:outline-accent';

function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className="flex flex-col gap-4">
      <h3 className="m-0 flex items-center gap-6 px-8 text-xs font-semibold text-text-2">
        <span className="flex-1">{title}</span>
        {action}
      </h3>
      {children}
    </section>
  );
}

function More({ count, href, onClick }: { count: number; href?: string; onClick?: () => void }) {
  if (count <= 0) return null;
  const text = `y ${count} más`;
  const cls =
    'self-start ml-8 bg-transparent border-0 p-0 text-2xs text-text-muted no-underline cursor-pointer hover:text-text';
  return href ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>
      {text}
    </a>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {text}
    </button>
  );
}

function Meetings({ meetings, now }: { meetings: Meeting[]; now: number }) {
  const { days, hidden } = sidebarMeetings(meetings, now);
  if (days.length === 0) {
    return (
      <Section title="Reuniones">
        <p className="m-0 px-8 text-xs text-text-muted">No tenés reuniones en la semana.</p>
      </Section>
    );
  }
  return (
    <>
      {days.map((day) => (
        <Section key={day.heading} title={day.heading}>
          <ul className="m-0 p-0 list-none flex flex-col gap-2">
            {day.meetings.map(({ meeting, next, live }) => (
              <li
                key={`${meeting.id}:${meeting.start}`}
                className={`flex items-center gap-8 rounded-md px-8 py-6 ${next ? 'bg-active-bg' : ''}`}
              >
                <span className="w-38 shrink-0 text-xs tabular-nums text-text-2">
                  {formatHour(meeting.start)}
                </span>
                <span className="flex-1 min-w-0 flex flex-col gap-1">
                  <span
                    className={`text-xs ${next ? 'line-clamp-2' : 'truncate'} ${meeting.quiet ? 'text-text-muted' : 'text-text'} ${next ? 'font-medium' : ''}`}
                    title={meeting.title}
                  >
                    {meeting.title}
                  </span>
                  {next && (
                    <span className="text-2xs text-text-2">
                      {live ? 'ahora' : untilText(meeting, now)}
                    </span>
                  )}
                </span>
                {next && meeting.joinUrl && (
                  <a
                    href={meeting.joinUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0 rounded-md px-8 py-4 text-2xs font-semibold no-underline bg-accent-solid text-white hover:bg-accent-solid-hover"
                  >
                    Unirse
                  </a>
                )}
              </li>
            ))}
          </ul>
        </Section>
      ))}
      <More count={hidden} />
    </>
  );
}

function Artifacts({
  artifacts,
  now,
  onShowAll,
}: {
  artifacts: ArtifactEntry[];
  now: number;
  onShowAll: () => void;
}) {
  const shown = [...artifacts].sort((a, b) => b.at - a.at).slice(0, ARTIFACT_ROWS);
  return (
    <Section
      title="Artifacts"
      action={
        artifacts.length > 0 && (
          <button
            type="button"
            onClick={onShowAll}
            className="bg-transparent border-0 p-0 text-2xs font-normal text-text-muted cursor-pointer hover:text-text"
          >
            Ver todos
          </button>
        )
      }
    >
      {shown.length === 0 ? (
        <p className="m-0 px-8 text-xs text-text-muted">
          Cuando un agente publique uno, aparece acá.
        </p>
      ) : (
        <ul className="m-0 p-0 list-none flex flex-col gap-2">
          {shown.map((a) => (
            <li key={a.id}>
              <a
                href={a.url}
                target="_blank"
                rel="noopener noreferrer"
                title={`Abrir «${a.title}» en el navegador`}
                className={rowLink}
              >
                <span
                  className="material-symbols-sharp text-sm text-text-muted shrink-0 mt-1"
                  aria-hidden="true"
                >
                  draft
                </span>
                <span className="flex-1 min-w-0 flex flex-col gap-1">
                  <span className="text-xs text-text truncate">{a.title}</span>
                  <span className="text-2xs text-text-muted">{artifactWhen(a.at, now)}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

const CHECK_ICON: Record<OpenPr['checks'], { icon: string; cls: string; label: string }> = {
  ok: { icon: 'check_circle', cls: 'text-status-success', label: 'CI en verde' },
  failing: { icon: 'cancel', cls: 'text-danger', label: 'CI en rojo' },
  pending: { icon: 'pending', cls: 'text-warning', label: 'CI corriendo' },
  none: { icon: 'radio_button_unchecked', cls: 'text-text-muted', label: 'Sin CI' },
};

function Prs({ prs }: { prs: OpenPr[] }) {
  const sorted = sortPrs(prs);
  const shown = sorted.slice(0, PR_ROWS);
  return (
    <Section title="PRs abiertos">
      {shown.length === 0 ? (
        <p className="m-0 px-8 text-xs text-text-muted">No tenés PRs abiertos.</p>
      ) : (
        <ul className="m-0 p-0 list-none flex flex-col gap-2">
          {shown.map((pr) => {
            const check = CHECK_ICON[pr.checks];
            return (
              <li key={pr.url}>
                <a
                  href={pr.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={pr.title}
                  className={rowLink}
                >
                  <span
                    className={`material-symbols-sharp text-sm shrink-0 mt-1 ${check.cls}`}
                    role="img"
                    aria-label={check.label}
                  >
                    {check.icon}
                  </span>
                  <span className="flex-1 min-w-0 flex flex-col gap-1">
                    <span className="text-xs text-text truncate">{pr.title}</span>
                    <span className="text-2xs text-text-muted truncate">{prMeta(pr)}</span>
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      )}
      <More count={sorted.length - shown.length} href={PULLS_URL} />
    </Section>
  );
}

const TONE_ICON = {
  ok: { icon: 'check_circle', cls: 'text-status-success' },
  bad: { icon: 'error', cls: 'text-danger' },
  calm: { icon: 'help', cls: 'text-text-muted' },
} as const;

function LastPaseCard({ pase }: { pase: LastPaseInfo }) {
  const tone = TONE_ICON[paseTone(pase.outcome)];
  const pending = pendingLine(pase.pending);
  return (
    <button
      type="button"
      onClick={() => transport.send({ type: 'openLastPase' })}
      title="Abrir el resumen del pase"
      className="w-full text-left flex flex-col gap-4 rounded-lg border border-border bg-bg px-10 py-8 cursor-pointer hover:border-border-strong focus-visible:outline-2 focus-visible:outline-accent"
    >
      <span className="text-xs font-semibold text-text-2">
        Último pase{pase.date ? ` · ${pase.date}` : ''}
      </span>
      {pase.scope && <span className="text-xs text-text truncate">{pase.scope}</span>}
      <span className="flex items-center gap-4 text-xs text-text">
        <span className={`material-symbols-sharp text-sm ${tone.cls}`} aria-hidden="true">
          {tone.icon}
        </span>
        {pase.outcomeText || 'Sin resultado'}
      </span>
      {pending && <span className="text-2xs text-text-muted">{pending}</span>}
    </button>
  );
}

/**
 * What is good to have at hand (2026-12-09, «Escritorio»): today's and the
 * next meetings, the newest artifacts, your open PRs and the last production
 * release. A section whose source the office lacks is not shown.
 */
export function Sidebar({
  meetings,
  calendarConnected,
  onShowArtifacts,
  className = '',
}: {
  meetings: Meeting[];
  calendarConnected: boolean;
  onShowArtifacts: () => void;
  className?: string;
}) {
  const now = useNow();
  const artifacts = useArtifacts();
  const prs = useOpenPrs();
  const pase = useLastPase();
  return (
    <aside
      aria-label="A mano"
      className={`flex flex-col gap-20 overflow-y-auto bg-bg-dark px-8 py-14 ${className}`}
    >
      {calendarConnected && <Meetings meetings={meetings} now={now} />}
      {artifacts && (
        <Artifacts artifacts={artifacts.artifacts} now={now} onShowAll={onShowArtifacts} />
      )}
      {prs?.available && <Prs prs={prs.prs} />}
      {pase?.pase && (
        <div className="mt-auto pt-4">
          <LastPaseCard pase={pase.pase} />
        </div>
      )}
    </aside>
  );
}
