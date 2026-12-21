import type { ReactNode } from 'react';
import { HudIconView } from './HudIconView';
import { percent, type HudIcon, type QueueEntry } from './light';

/* Produktion eines Gebäudes: Kopf, Fortschritt, Warteschlange mit festen Plätzen (Antippen bricht ab), darunter Knöpfe. */
export interface ProductionPanelProps {
  title: string;
  icon: HudIcon;
  note?: string;
  /** Fortschritt des laufenden Auftrags bzw. Baus, 0 bis 1. */
  progress?: number;
  queue: readonly QueueEntry[];
  max: number;
  onCancel: (index: number) => void;
  children?: ReactNode;
}

export function ProductionPanel({ title, icon, note, progress, queue, max, onCancel, children }: ProductionPanelProps) {
  return (
    <div className="hud-production bub-game-panel" role="group" aria-label={title} data-hud-production="">
      <div className="hud-production-head">
        <HudIconView icon={icon} />
        <span className="hud-production-titles">
          <b>{title}</b>
          {note && <small>{note}</small>}
        </span>
      </div>
      {progress !== undefined && (
        <div className="hud-meterbar" role="progressbar" aria-label={`${title}: Fortschritt`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent(progress)}>
          <span style={{ width: `${percent(progress)}%` }} />
        </div>
      )}
      {max > 0 && (
        <div className="hud-prodqueue" role="group" aria-label={`Warteschlange: ${queue.length} von ${max}`}>
          {Array.from({ length: Math.max(max, queue.length) }, (_, i) => {
            const q = queue[i];
            if (!q) return <span key={`leer-${i}`} className="hud-prodqueue-empty" aria-hidden="true">{i + 1}</span>;
            return (
              <button
                key={q.key}
                type="button"
                className="hud-prodqueue-slot bub-game-button"
                data-hud-prod={i}
                aria-label={`${q.label} abbrechen, Platz ${i + 1}${q.progress !== undefined ? `, ${percent(q.progress)} Prozent fertig` : ''}`}
                title={`${q.label} abbrechen`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onCancel(i)}
              >
                <HudIconView icon={q.icon} />
                {q.progress !== undefined && <span className="hud-prodqueue-progress" style={{ width: `${percent(q.progress)}%` }} aria-hidden="true" />}
                <span className="hud-prodqueue-x" aria-hidden="true">✕</span>
              </button>
            );
          })}
        </div>
      )}
      {children && <div className="hud-production-actions">{children}</div>}
    </div>
  );
}
