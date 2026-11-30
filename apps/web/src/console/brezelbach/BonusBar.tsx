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

/** Ein laufender Schub der goldenen Brezel (#925). */
export interface RunningBoost {
  id: string;
  name: string;
  factor: number;
  /** Restzeit in Millisekunden. */
  left: number;
  /** Ganze Dauer in Millisekunden (für den Balken). */
  total: number;
  /** Ausgeschriebener Satz für Bildschirmleser. */
  text: string;
}

const SHOWN_MAX = 4;

/** Bonusleiste (#879): laufende Schübe und Zunfttage mit Restzeit und ablaufendem Balken – nur Anzeige, nicht bedienbar. */
export function BonusBar({ days, boosts = [] }: { days: RunningGuildDay[]; boosts?: RunningBoost[] }) {
  if (days.length === 0 && boosts.length === 0) return null;
  // Alle Effekte (Schübe und Zunfttage) in einer Liste, die kürzeste Restzeit zuerst. Gezeigt werden höchstens SHOWN_MAX.
  type Entry = { kind: 'boost'; left: number; boost: RunningBoost } | { kind: 'day'; left: number; day: RunningGuildDay };
  const entries: Entry[] = [
    ...boosts.map((boost): Entry => ({ kind: 'boost', left: boost.left, boost })),
    ...days.map((day): Entry => ({ kind: 'day', left: day.left, day })),
  ].sort((x, y) => x.left - y.left);
  const shown = entries.length > SHOWN_MAX + boosts.length ? entries.slice(0, SHOWN_MAX + boosts.length - 1) : entries;
  const more = entries.length - shown.length;
  return (
    <ul className="bzb-bonusbar" aria-label="Laufende Boni">
      {shown.map((entry) => {
        if (entry.kind === 'boost') {
          const b = entry.boost;
          return (
            <li key={b.id} className="bzb-bonus bzb-bonus-gold">
              <span className="bzb-bonus-text">
                <span aria-hidden="true">✨</span> {b.name} <strong>×{b.factor}</strong> · {formatLeft(b.left)}
              </span>
              <span className="bzb-sr">{b.text}</span>
              <span className="bzb-bonus-track" aria-hidden="true">
                <span className="bzb-bonus-fill" style={{ width: `${Math.round(Math.max(0, Math.min(1, b.left / Math.max(b.total, b.left))) * 100)}%` }} />
              </span>
            </li>
          );
        }
        const { guild, left, buildings } = entry.day;
        const names = buildings.map((bd) => bd.name).join(' und ');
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
