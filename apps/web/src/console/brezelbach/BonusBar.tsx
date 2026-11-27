import { GUILD_DAY_MS, formatDuration, type Building, type Guild } from '@brett-und-blatt/brezelbach';

export interface RunningGuildDay {
  guild: Guild;
  /** Restzeit in Millisekunden. */
  left: number;
  buildings: Building[];
}

/** Restzeit als `m:ss` (unter einer Stunde) bzw. „1 Std. 20 Min.“. */
export function formatLeft(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  if (s >= 3600) return formatDuration(s);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Anteil des Balkens (0..1): leert sich in den letzten 30 Minuten, bleibt bei längeren Zunfttagen voll. */
export function barShare(left: number): number {
  return Math.max(0, Math.min(1, left / Math.max(GUILD_DAY_MS, left)));
}

const SHOWN_MAX = 4;

/** Bonusleiste (#879): laufende Zunfttage mit Restzeit und ablaufendem Balken – nur Anzeige, nicht bedienbar. */
export function BonusBar({ days }: { days: RunningGuildDay[] }) {
  if (days.length === 0) return null;
  const sorted = [...days].sort((a, b) => a.left - b.left);
  const shown = sorted.length > SHOWN_MAX ? sorted.slice(0, SHOWN_MAX - 1) : sorted;
  const more = sorted.length - shown.length;
  return (
    <ul className="bzb-bonusbar" aria-label="Laufende Zunfttage">
      {shown.map(({ guild, left, buildings }) => {
        const names = buildings.map((b) => b.name).join(' und ');
        return (
          <li key={guild.id} className="bzb-bonus">
            <span className="bzb-bonus-text">
              <span aria-hidden="true">🎉</span> {guild.name} <strong>×2</strong> · {formatLeft(left)}
            </span>
            <span className="bzb-sr">{`Zunfttag der ${guild.name}: ${names} backen doppelt, noch ${formatDuration(left / 1000)}`}</span>
            <span className="bzb-bonus-track" aria-hidden="true">
              <span className="bzb-bonus-fill" style={{ width: `${Math.round(barShare(left) * 100)}%` }} />
            </span>
          </li>
        );
      })}
      {more > 0 && (
        <li className="bzb-bonus bzb-bonus-more">
          <span aria-hidden="true">+{more}</span>
          <span className="bzb-sr">{`und ${more} weitere Zunfttage`}</span>
        </li>
      )}
    </ul>
  );
}
