/** Spielt das Protokoll eines Wettstreits auf dem 7 × 8-Feld ab. Reine Anzeige: Den Zustand liefert `filmStateAt`. */
import { usePrefersReducedMotion } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { FIELD_COLS, FIGURES } from '../data';
import { FigureArt, ItemIcon, Stars } from './figures';
import { TEAM_COLOR } from './look';
import { ARENA_ROWS, filmStateAt, FULL_PUSTE, TICKS_PER_SECOND, type Film } from '../sim';

/** Läuft die Zeit des Films weiter; `speed` 0 hält an. */
export function useFilmClock(film: Film | null, key: string, speed: number): [number, () => void] {
  const [clock, setClock] = useState({ key, t: 0 });
  const t = clock.key === key ? clock.t : 0;
  const end = film?.ticks ?? 0;
  const running = film !== null && speed > 0 && t < end;
  const ref = useRef(t);
  ref.current = t;
  useEffect(() => {
    if (!running) return;
    let frame = 0;
    let last = performance.now();
    let now = ref.current;
    const step = (stamp: number) => {
      now = Math.min(end, now + (Math.max(0, stamp - last) / 1000) * TICKS_PER_SECOND * speed);
      last = stamp;
      setClock({ key, t: now });
      if (now < end) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [running, key, speed, end]);
  return [t, () => setClock({ key, t: end })];
}

export function FilmArena({ film, time, cell }: { film: Film; time: number; cell: number }) {
  const still = usePrefersReducedMotion();
  const state = filmStateAt(film, time);
  const at = (x: number, y: number): CSSProperties => ({ left: x * cell, top: y * cell, width: cell, height: cell });
  return (
    <div className={`tr-arena${still ? ' tr-still' : ''}`} style={{ width: FIELD_COLS * cell, height: ARENA_ROWS * cell, ['--tr-cell' as string]: `${cell}px` }} role="img" aria-label={`Wettstreit: ${state.units.filter((u, i) => !u.out && film.units[i]!.side === 0).length} eigene und ${state.units.filter((u, i) => !u.out && film.units[i]!.side === 1).length} andere Figuren sind noch trocken.`}>
      {Array.from({ length: FIELD_COLS * ARENA_ROWS }, (_, i) => (
        <span key={i} className={`tr-arena-tile${(i % FIELD_COLS + Math.floor(i / FIELD_COLS)) % 2 ? ' tr-arena-odd' : ''}${Math.floor(i / FIELD_COLS) === ARENA_ROWS / 2 ? ' tr-arena-middle' : ''}`} style={at(i % FIELD_COLS, Math.floor(i / FIELD_COLS))} />
      ))}
      {film.units.map((unit, i) => {
        const now = state.units[i]!;
        const max = unit.max;
        return (
          <div
            key={i}
            className={['tr-fighter', now.out && 'tr-out', now.snowedIn && 'tr-snowed', now.slow && 'tr-slow', now.haste && 'tr-haste'].filter(Boolean).join(' ')}
            style={{ ...at(now.x, now.y), zIndex: now.out ? 2 : 3 + Math.round(now.y) }}
          >
            <FigureArt figure={unit.figure} base={TEAM_COLOR[unit.side]} />
            {!now.out && (
              <span className="tr-bars">
                <span className="tr-bar">
                  <span className="tr-bar-dry" style={{ width: `${(100 * now.dry) / max}%`, background: TEAM_COLOR[unit.side] }} />
                  {now.shield > 0 && <span className="tr-bar-shield" style={{ width: `${Math.min(100, (100 * now.shield) / max)}%` }} />}
                </span>
                {FIGURES[unit.figure].ability && (
                  <span className="tr-bar tr-bar-thin">
                    <span className="tr-bar-puste" style={{ width: `${(100 * now.puste) / FULL_PUSTE}%` }} />
                  </span>
                )}
              </span>
            )}
            <Stars count={unit.stars} />
            {unit.item && <ItemIcon item={unit.item} className="tr-worn" />}
            {now.out && <span className="tr-wet-label">nass</span>}
          </div>
        );
      })}
      {state.balls.map((ball, i) => {
        const a = state.units[ball.from]!;
        const b = state.units[ball.to]!;
        const p = Math.max(0, Math.min(1, ball.progress));
        const lift = still ? 0 : Math.sin(Math.PI * p) * cell * 0.55;
        return <span key={`${ball.from}-${ball.to}-${i}`} className={`tr-ball${ball.double ? ' tr-ball-double' : ''}`} style={{ left: (a.x + (b.x - a.x) * p + 0.5) * cell, top: (a.y + (b.y - a.y) * p + 0.45) * cell - lift }} />;
      })}
      {state.abilities.map((ability) => (
        <span key={ability.unit} className="tr-burst" style={at(ability.x, ability.y)}>
          <span className="tr-burst-name">{FIGURES[film.units[ability.unit]!.figure].ability?.name}</span>
        </span>
      ))}
    </div>
  );
}
