import { TeamMark } from './TeamMark';
import { formatClock, percent, scoreSpeech, type ScoreSide } from './light';

/*
 * Spielstand oben in der Mitte: Anteile beider Teams als Balken von den Rändern her (rechts schraffiert), Uhr dazwischen.
 * Statt Prozent kann jede Seite einen eigenen Text zeigen (z. B. die Zahl der Fahnen).
 */
export interface ScoreBarProps {
  left: ScoreSide;
  right: ScoreSide;
  /** Restzeit in Sekunden. */
  timeLeft: number;
  /** Kurze Zeile unter der Uhr, z. B. „Fläche“. */
  center?: string;
  /** Hinweis unter dem Balken, z. B. „Team Brett hält 70 %“. */
  note?: string;
  leftText?: string;
  rightText?: string;
}

export function ScoreBar({ left, right, timeLeft, center, note, leftText, rightText }: ScoreBarProps) {
  const side = (t: ScoreSide, text: string | undefined, where: 'left' | 'right') => (
    <span className={`hud-score-side hud-score-${where}`}>
      <TeamMark mark={t.mark} color={t.color} />
      <span className="hud-score-name">{t.name.replace(/^Team /, '')}</span>
      <b className="hud-score-value">{text ?? `${percent(t.share)} %`}</b>
    </span>
  );
  return (
    <div className={`hud-score bub-game-panel${timeLeft <= 30 ? ' hud-score-late' : ''}`} role="group" aria-label={scoreSpeech(left, right, timeLeft, leftText, rightText)} data-hud-score="">
      <div className="hud-score-row" aria-hidden="true">
        {side(left, leftText, 'left')}
        <span className="hud-score-clock">
          <b>{formatClock(timeLeft)}</b>
          {center && <small>{center}</small>}
        </span>
        {side(right, rightText, 'right')}
      </div>
      <div className="hud-score-bar" aria-hidden="true">
        <span className="hud-score-fill" style={{ width: `${percent(left.share)}%`, backgroundColor: left.color }} />
        <span className="hud-score-fill hud-score-fill-right" style={{ width: `${percent(right.share)}%`, backgroundColor: right.color }} />
      </div>
      {note && <div className="hud-score-note">{note}</div>}
    </div>
  );
}
