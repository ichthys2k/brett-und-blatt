import type { LegendEntry } from './light';

/*
 * Tastenleiste (`KeyLegend`, H2 #1805, Abschnitt 5): höchstens fünf Einträge aus der Belegung des Modus für die zuletzt
 * benutzte Eingabe (`legendEntries`), z. B. „A Springen · X Hecht · RT Abbauen · LT Setzen · Start Menü“. Nur Anzeige; am Handy keine.
 */
export function KeyLegend({ entries, className = '' }: { entries: readonly LegendEntry[]; className?: string }) {
  if (entries.length === 0) return null;
  return (
    <div className={`hud-legend ${className}`.trim()} role="note" aria-label="Tasten">
      {entries.map((entry) => (
        <span key={`${entry.key}-${entry.verb}`} className="hud-legend-item">
          <kbd className="hud-key">{entry.key}</kbd>
          <span className="hud-legend-verb">{entry.verb}</span>
        </span>
      ))}
    </div>
  );
}
