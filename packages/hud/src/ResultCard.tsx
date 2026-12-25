import { useInputIntent } from '@brett-und-blatt/ui';
import { useEffect, useRef, type RefObject } from 'react';
import { formatRunClock, playHudSound, resultCardSpeech, type ResultCardData } from './light';
import { modalOpen } from './useHudPad';
import { useXrPublish, xrResultSlot } from './xrMenuStore';

/*
 * Ergebniskarte (G3 #1968): erscheint am Ende eines Laufs. Eigene Zeit, Sterne, eigene Bestzeit, bei Gruppen die Teamsumme
 * (Namen in Beitrittsreihenfolge, nie nach Zeit sortiert). Knöpfe „Nochmal“ und „Zurück“; am Controller A, B und
 * Steuerkreuz, der erste Knopf trägt den Fokus. Keine Rangfolge, keine anderen Spieler außer als Teil der Summe.
 */

export interface ResultCardProps extends ResultCardData {
  onAgain: () => void;
  onBack: () => void;
  againLabel?: string;
  backLabel?: string;
  /** „Zurück“ nicht auf der VR-Tafel zeigen (dort gibt es „VR verlassen“ im Menü). */
  xrHideBack?: boolean;
  /** Weitere Knöpfe (z. B. „Nächster Kurs“) zwischen Nochmal und Zurück. */
  extra?: readonly { id: string; label: string; onPress: () => void; primary?: boolean; screenOnly?: boolean }[];
}

/** So lange (ms) muss die Richtung nach dem Erscheinen ruhen: Wer mit gehaltenem Stick einläuft, verstellt die Wahl nicht. */
const DIRECTION_REST_MS = 450;

/**
 * Controller auf der Karte: Steuerkreuz wandert über die Knöpfe, A drückt den gewählten (sonst „Nochmal“), B ist „Zurück“.
 * Läuft vor dem Wächter der Welten (20) und nach dem Weltmenü (30) und verbraucht die Absicht: Sonst verlässt B über die
 * Seitennavigation die Welt, und A löst neben dem gewählten Knopf auch „Nochmal“ aus. Offene Fenster gehen vor.
 */
function useCardPad(card: RefObject<HTMLElement | null>, onAgain: () => void, onBack: () => void): void {
  const lastDirection = useRef<number | null>(Date.now());
  useInputIntent((intent, source) => {
    if (modalOpen()) return false;
    const buttons = [...(card.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])];
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (intent === 'up' || intent === 'down' || intent === 'left' || intent === 'right') {
      if (lastDirection.current !== null) {
        const rested = Date.now() - lastDirection.current >= DIRECTION_REST_MS;
        lastDirection.current = rested ? null : Date.now();
        if (!rested) return true;
      }
      const step = intent === 'left' || intent === 'up' ? -1 : 1;
      buttons[at < 0 ? 0 : Math.max(0, Math.min(buttons.length - 1, at + step))]?.focus({ preventScroll: true });
      return true;
    }
    if (source !== 'gamepad') return false;
    if (intent === 'confirm') {
      if (at >= 0) buttons[at]!.click();
      else onAgain();
      return true;
    }
    if (intent === 'cancel') {
      onBack();
      return true;
    }
    return false;
  }, 25);
}

/** Die Zeilen der Karte als Text (VR-Tafel). */
export function xrResultLines({ timeMs, rows = [], bestText, bestMs, newBest, stars, note, team }: ResultCardData): string[] {
  const out: string[] = [];
  if (timeMs !== null) out.push(`Deine Zeit: ${formatRunClock(timeMs)}`);
  for (const r of rows) out.push(`${r.label}: ${r.value}`);
  if (bestText || (bestMs !== undefined && timeMs !== null)) out.push(`${newBest ? (bestText ? 'Neue Bestmarke' : 'Neue Bestzeit') : bestText ? 'Deine Bestmarke' : 'Deine Bestzeit'}: ${bestText ?? (bestMs !== null && bestMs !== undefined ? formatRunClock(bestMs) : '–')}`);
  if (stars && stars.total > 0) out.push(`Sterne: ${stars.have} von ${stars.total}`);
  if (team) {
    out.push(`Team: ${team.total.sumMs === null ? `${team.total.finished} von ${team.total.members} im Ziel` : formatRunClock(team.total.sumMs)}`);
    for (const m of team.members.slice(0, 6)) out.push(`${m.name}: ${m.timeMs === null ? 'läuft noch' : formatRunClock(m.timeMs)}`);
  }
  if (note) out.push(note);
  return out;
}

export function ResultCard(props: ResultCardProps) {
  const { title, timeMs, rows = [], bestText, bestMs, newBest, stars, note, team, onAgain, onBack, againLabel = 'Nochmal', backLabel = 'Zurück', extra = [] } = props;
  const speech = resultCardSpeech(props);
  const first = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLDivElement>(null);
  useCardPad(card, onAgain, onBack);
  // VR: dieselbe Karte als Tafel (`XrHud`); Knöpfe, die ein Fenster am Bildschirm öffnen (`screenOnly`), fehlen dort.
  const calls = useRef(props);
  calls.current = props;
  const lines = xrResultLines(props);
  const extras = extra.filter((e) => !e.screenOnly);
  useXrPublish(xrResultSlot, JSON.stringify([title, lines, againLabel, backLabel, extras.map((e) => [e.id, e.label])]), () => ({
    title,
    lines,
    actions: [
      { id: 'again', label: againLabel, primary: true, run: () => calls.current.onAgain() },
      ...extras.map((e) => ({ id: e.id, label: e.label, run: () => calls.current.extra?.find((x) => x.id === e.id)?.onPress() })),
      ...(props.xrHideBack ? [] : [{ id: 'back', label: backLabel, run: () => calls.current.onBack() }]),
    ],
  }));
  useEffect(() => {
    first.current?.focus({ preventScroll: true });
    // Klang beim Erscheinen: Bestzeit-Jingle, sonst Ziel-Jingle.
    playHudSound(newBest ? 'best' : 'goal');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div ref={card} className="hud-result" data-hud-result="" role="dialog" aria-label={speech}>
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
