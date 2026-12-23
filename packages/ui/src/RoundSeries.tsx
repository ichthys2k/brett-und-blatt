/* Rundenserie und Regel-Plaketten (#2358): kleine Anzeigen für Aufbau, Lobby und Spieltisch. Nichts zum Bedienen. */

/** Plaketten der vom Standard abweichenden Regeln (`ruleBadges` aus der Engine). */
export function RuleBadges({ badges, className = '' }: { badges: readonly string[]; className?: string }) {
  if (badges.length === 0) return null;
  return (
    <ul className={`bub-rule-badges flex flex-wrap justify-center gap-1 ${className}`} aria-label="Abweichende Regeln">
      {badges.map((badge) => (
        <li key={badge} className="rounded-full border border-accent/40 bg-accent/10 px-2 py-0.5 text-xs font-medium">
          {badge}
        </li>
      ))}
    </ul>
  );
}

export interface RoundSeriesEntry {
  name: string;
  wins: number;
  champion: boolean;
}

/** Laufender Tischstand: „Runde 2 von 3“ mit den Rundensiegen, am Ende der Gesamtsieger. */
export function RoundSeriesBoard({ title, champion, entries, className = '' }: { title: string; champion: string | null; entries: readonly RoundSeriesEntry[]; className?: string }) {
  return (
    <div className={`bub-round-series flex flex-col items-center gap-1 text-sm ${className}`} role="status">
      {champion && <p className="font-semibold">{champion}</p>}
      <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
        <span className="text-muted">{title}</span>
        {entries.map((entry, index) => (
          <span key={index} className={`whitespace-nowrap ${entry.champion ? 'font-semibold text-accent' : ''}`}>
            {entry.champion && <span aria-hidden="true">👑 </span>}
            {entry.name} <strong className="tabular-nums">{entry.wins}</strong>
          </span>
        ))}
      </p>
    </div>
  );
}
