import { useEffect, useRef } from 'react';
import { useHud } from './HudRoot';
import { formatRunClock, formatRunDelta, playHudSound, runProgressFraction, runTrackSpeech, type RunTrackData } from './light';

/*
 * Laufleiste (G3 #1968) oben in der Mitte: eigene Zeit, Zwischenziele (Fahnen, Haltepunkte, Abschnitte) als Wort und Balken,
 * eigene Bestzeit, Sterne und – wenn der Geist läuft – der Abstand zur eigenen Bestzeit. Nie eine Rangfolge und nie andere
 * Spieler. Zahlen immer auch als Wort (Vorleser), Sterne als Zahl „1/5“ neben dem Zeichen. Nur Daten per Props.
 */

export type RunTrackProps = RunTrackData;

function StarMark() {
  return (
    <svg className="hud-run-star" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
      <path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2 6.3 20.3l1.2-6.4L2.8 9.5l6.4-.8z" fill="#e0b62f" stroke="#a37c12" strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  );
}

export function RunTrack(props: RunTrackProps) {
  const { phase, timeMs, progress, bestMs, bestText, stars, deltaMs, label, note, versus } = props;
  const { form } = useHud();
  // Auf dem Handy eine Zeile (Zeit, Fortschritt, Sterne, Bestzeit kurz); Name und Hinweis stehen dann nur im Vorleser-Text.
  const compact = form === 'phone-portrait' || form === 'phone-landscape';
  const speech = runTrackSpeech(props);
  const bestShort = bestText ? null : bestMs !== null && bestMs !== undefined ? `Best ${formatRunClock(bestMs)}` : null;
  const fraction = runProgressFraction(progress);
  // Klang, wenn während des Laufs ein Stern oder ein Zwischenziel dazukommt (nicht beim ersten Zeichnen, nicht beim Rücksetzen).
  const seen = useRef<{ stars: number; done: number } | null>(null);
  const starCount = stars?.have ?? 0;
  const doneCount = progress?.done ?? 0;
  useEffect(() => {
    const before = seen.current;
    seen.current = { stars: starCount, done: doneCount };
    if (before && phase === 'running' && (starCount > before.stars || doneCount > before.done)) playHudSound('star');
  }, [starCount, doneCount, phase]);
  const delta = phase !== 'ready' && deltaMs !== null && deltaMs !== undefined ? formatRunDelta(deltaMs) : '';
  return (
    <div className={`hud-run${compact ? ' hud-run-compact' : ''}`} data-hud-run="" data-phase={phase} role="group" aria-label={speech}>
      <span className="hud-run-main" aria-hidden="true">
        <span className="hud-run-time" data-hud-run-time="">
          {phase === 'ready' ? 'bereit' : formatRunClock(timeMs)}
        </span>
        {delta && (
          <span className="hud-run-delta" data-ahead={deltaMs! < 0 ? '1' : undefined}>
            {delta}
          </span>
        )}
        {versus && <span className="hud-run-progress">{versus}</span>}
        {progress && progress.total > 0 && (
          <span className="hud-run-progress">
            {progress.noun} {progress.done}/{progress.total}
          </span>
        )}
        {stars && stars.total > 0 && (
          <span className="hud-run-stars">
            <StarMark />
            {stars.have}/{stars.total}
          </span>
        )}
        {compact && bestShort && <span className="hud-run-best">{bestShort}</span>}
      </span>
      {!compact && (
      <span className="hud-run-sub" aria-hidden="true">
        {label && <span className="hud-run-label">{label}</span>}
        {(bestText || bestMs !== undefined) && <span className="hud-run-best">{bestText ?? `Bestzeit ${bestMs !== null && bestMs !== undefined ? formatRunClock(bestMs) : 'noch keine'}`}</span>}
        {note && <span className="hud-run-note">{note}</span>}
      </span>
      )}
      {progress && progress.total > 0 && (
        <span className="hud-run-bar" aria-hidden="true">
          <span className="hud-run-bar-fill" style={{ width: `${Math.round(fraction * 100)}%` }} />
        </span>
      )}
    </div>
  );
}
