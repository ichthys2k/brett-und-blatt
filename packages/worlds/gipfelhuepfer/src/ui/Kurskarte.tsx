/* Kurskarte: alle Kurse mit Schwierigkeit, eigener Bestzeit, Sternen und drei Medaillen. Nur eigener Fortschritt, keine Rangliste. */
import { formatRunTime } from '@brett-und-blatt/physik3d/run';
import { useEffect, useRef } from 'react';
import { GIPFEL_COURSES, GIPFEL_COURSE_ORDER, type GipfelCourseId } from '../courses';
import { medalCount, medalsOf, type CourseBest } from '../medaillen';

const MEDALS = [
  { id: 'goal', label: 'Im Ziel' },
  { id: 'stars', label: 'Alle Sterne' },
  { id: 'time', label: 'Richtzeit' },
] as const;

export interface KurskarteProps {
  current: GipfelCourseId;
  best: Readonly<Record<GipfelCourseId, CourseBest>>;
  /** Im Raum wählt nur die Leitung den Kurs. */
  locked: boolean;
  onPick: (id: GipfelCourseId) => void;
  onClose: () => void;
}

export function Kurskarte({ current, best, locked, onPick, onClose }: KurskarteProps) {
  const ref = useRef<HTMLDivElement>(null);
  const total = GIPFEL_COURSE_ORDER.reduce((n, id) => n + medalCount(medalsOf(GIPFEL_COURSES[id], best[id])), 0);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[aria-current="true"]')?.focus();
  }, []);
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.code === 'Escape') {
        ev.stopPropagation();
        onClose();
        return;
      }
      const step = ({ ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 } as Record<string, number>)[ev.code];
      if (!step) return;
      const buttons = [...(ref.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])];
      const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
      buttons[(at + step + buttons.length) % buttons.length]?.focus();
      ev.preventDefault();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);
  return (
    <div className="gpf-overlay" role="dialog" aria-modal="true" aria-label="Kurskarte">
      <div ref={ref} className="bub-game-panel gpf-modal gpf-karte" data-kurskarte="">
        <div className="gpf-modal-head">
          <h2 className="gpf-modal-title">Kurskarte</h2>
          <span className="gpf-modal-badge">
            {total} von {GIPFEL_COURSE_ORDER.length * 3} Medaillen
          </span>
        </div>
        {locked && <p className="gpf-karte-hinweis">Am Online-Tisch wählt die Tischleitung den Kurs.</p>}
        <div className="gpf-karte-liste">
          {GIPFEL_COURSE_ORDER.map((id) => {
            const c = GIPFEL_COURSES[id];
            const b = best[id];
            const medals = medalsOf(c, b);
            const got = MEDALS.filter((m) => medals[m.id]).map((m) => m.label);
            return (
              <button
                key={id}
                type="button"
                className="bub-game-button gpf-kurs"
                aria-current={id === current}
                disabled={locked && id !== current}
                data-kurs={id}
                aria-label={`${c.name}, ${c.difficulty}. ${c.subtitle}. ${b.ms === null ? 'Noch keine Zeit' : `Bestzeit ${formatRunTime(b.ms)}, ${b.stars} von ${c.stars.length} Sternen`}. Medaillen: ${got.length ? got.join(', ') : 'noch keine'}`}
                onClick={() => onPick(id)}
              >
                <span className="gpf-kurs-kopf">
                  <strong>{c.name}</strong>
                  <span className={`gpf-stufe gpf-stufe-${c.difficulty}`}>{c.difficulty}</span>
                </span>
                <span className="gpf-kurs-text">{c.subtitle}</span>
                <span className="gpf-kurs-stand">
                  <span>{b.ms === null ? `Richtzeit ${formatRunTime(c.parMs)}` : `${formatRunTime(b.ms)} · ${b.stars}/${c.stars.length} Sterne`}</span>
                  <span className="gpf-medaillen" aria-hidden="true">
                    {MEDALS.map((m) => (
                      <i key={m.id} data-da={medals[m.id] ? '1' : undefined} title={m.label} />
                    ))}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        <p className="gpf-karte-hinweis">Medaillen: im Ziel mit allen Fahnen, alle Sterne in einem Lauf, schneller als die Richtzeit.</p>
        <div className="gpf-modal-actions">
          <button type="button" className="bub-game-button" onClick={onClose}>
            Schließen
          </button>
        </div>
      </div>
    </div>
  );
}
