import { useEffect, useRef } from 'react';
import { formatRunClock, playHudSound, resultCardSpeech, type ResultCardData } from './light';

/*
 * Ergebniskarte (G3 #1968): erscheint am Ende eines Laufs. Eigene Zeit, Sterne, eigene Bestzeit, bei Gruppen die Teamsumme
 * (Namen in Beitrittsreihenfolge, nie nach Zeit sortiert). Knöpfe „Nochmal“ und „Zurück“; am Controller A und B, der erste
 * Knopf trägt den Fokus. Keine Rangfolge, keine anderen Spieler außer als Teil der Summe.
 */

export interface ResultCardProps extends ResultCardData {
  onAgain: () => void;
  onBack: () => void;
  againLabel?: string;
  backLabel?: string;
  /** Weitere Knöpfe (z. B. „Nächster Kurs“) zwischen Nochmal und Zurück. */
  extra?: readonly { id: string; label: string; onPress: () => void; primary?: boolean }[];
}

/** A (Knopf 0) wählt „Nochmal“, B (Knopf 1) „Zurück“; solange die Karte steht. */
function useCardPad(onAgain: () => void, onBack: () => void): void {
  const latest = useRef({ onAgain, onBack });
  latest.current = { onAgain, onBack };
  useEffect(() => {
    if (typeof window === 'undefined' || typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return undefined;
    let frame = 0;
    let before: [boolean, boolean] | null = null;
    const tick = () => {
      frame = requestAnimationFrame(tick);
      const pad = [...navigator.getGamepads()].find((p) => p && p.connected);
      if (!pad) {
        before = null;
        return;
      }
      const a = Boolean(pad.buttons[0]?.pressed);
      const b = Boolean(pad.buttons[1]?.pressed);
      // Erst nach dem ersten Bild zählen, damit ein noch gehaltenes A vom Zieleinlauf die Karte nicht gleich auslöst.
      if (before) {
        if (a && !before[0]) latest.current.onAgain();
        else if (b && !before[1]) latest.current.onBack();
      }
      before = [a, b];
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);
}

export function ResultCard(props: ResultCardProps) {
  const { title, timeMs, rows = [], bestText, bestMs, newBest, stars, note, team, onAgain, onBack, againLabel = 'Nochmal', backLabel = 'Zurück', extra = [] } = props;
  const speech = resultCardSpeech(props);
  const first = useRef<HTMLButtonElement>(null);
  useCardPad(onAgain, onBack);
  useEffect(() => {
    first.current?.focus({ preventScroll: true });
    // Klang beim Erscheinen: Bestzeit-Jingle, sonst Ziel-Jingle.
    playHudSound(newBest ? 'best' : 'goal');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="hud-result" data-hud-result="" role="dialog" aria-label={speech}>
      <h2 className="hud-result-title" aria-hidden="true">
        {title}
      </h2>
      <div className="hud-result-rows" aria-hidden="true">
        {timeMs !== null && (
          <span className="hud-result-row">
            <span>Deine Zeit</span>
            <strong data-hud-result-time="">{formatRunClock(timeMs)}</strong>
          </span>
        )}
        {rows.map((r) => (
          <span key={r.label} className="hud-result-row">
            <span>{r.label}</span>
            <strong>{r.value}</strong>
          </span>
        ))}
        {(bestText || (bestMs !== undefined && timeMs !== null)) && (
          <span className="hud-result-row">
            <span>{newBest ? (bestText ? 'Neue Bestmarke' : 'Neue Bestzeit') : bestText ? 'Deine Bestmarke' : 'Deine Bestzeit'}</span>
            <strong data-new-best={newBest ? '1' : undefined}>{bestText ?? (bestMs !== null && bestMs !== undefined ? formatRunClock(bestMs) : '–')}</strong>
          </span>
        )}
        {stars && stars.total > 0 && (
          <span className="hud-result-row">
            <span>Sterne</span>
            <strong>
              {stars.have} von {stars.total}
            </strong>
          </span>
        )}
        {team && (
          <>
            <span className="hud-result-row">
              <span>Team</span>
              <strong data-hud-result-team="">{team.total.sumMs === null ? `${team.total.finished} von ${team.total.members} im Ziel` : formatRunClock(team.total.sumMs)}</strong>
            </span>
            <span className="hud-result-members">
              {team.members.map((m) => (
                <span key={m.name} className="hud-result-member">
                  {m.name}: {m.timeMs === null ? 'läuft noch' : formatRunClock(m.timeMs)}
                </span>
              ))}
            </span>
          </>
        )}
        {note && <span className="hud-result-note">{note}</span>}
      </div>
      <div className="hud-result-actions">
        <button ref={first} type="button" className="bub-game-button bub-game-button-primary" data-hud-result-again="" onClick={onAgain}>
          {againLabel}
        </button>
        {extra.map((e) => (
          <button key={e.id} type="button" className={`bub-game-button${e.primary ? ' bub-game-button-primary' : ''}`} data-hud-result-extra={e.id} onClick={e.onPress}>
            {e.label}
          </button>
        ))}
        <button type="button" className="bub-game-button" data-hud-result-back="" onClick={onBack}>
          {backLabel}
        </button>
      </div>
    </div>
  );
}
