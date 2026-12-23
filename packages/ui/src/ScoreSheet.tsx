import { useState } from 'react';
import { createPortal } from 'react-dom';
import { KnsDialog } from './konsole';

/** Eine Zeile der Abrechnung: wofür es die Punkte gab und wie viele. */
export interface ScoreRow {
  label: string;
  value?: string | number;
  /** Summenzeile. */
  total?: boolean;
}

export interface ScoreSection {
  title?: string;
  rows: ScoreRow[];
}

/** Abrechnung als lesbare Zeilen (#2338, „Spielzettel“) – im Zwischenstand einer Runde oder später nachgeschlagen. */
export function ScoreSheet({ sections }: { sections: ScoreSection[] }) {
  return (
    <div className="bub-score">
      {sections.map((section, i) => (
        <section key={section.title ?? i}>
          {section.title && <h3 className="bub-score-title">{section.title}</h3>}
          <ul className="bub-score-list">
            {section.rows.map((row, j) => (
              <li key={j} className="bub-score-row" data-total={row.total || undefined}>
                <span>{row.label}</span>
                {row.value !== undefined && <span className="bub-score-value">{row.value}</span>}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Knopf „Letzte Abrechnung“: Der Zettel der vorigen Runde bleibt nachlesbar, auch wenn schon weitergespielt wird. */
export function LastScoreButton({ sections, label = 'Letzte Abrechnung', className = '' }: { sections: ScoreSection[]; label?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={`bub-score-open bub-game-button ${className}`} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {label}
      </button>
      {open &&
        // An den Seitenrumpf gehängt: Im Spielfeld läge das Fenster unter Figuren und Kartenfächern.
        createPortal(
          <KnsDialog title={label} size="s" onClose={() => setOpen(false)} className="bub-score-dialog">
            <ScoreSheet sections={sections} />
          </KnsDialog>,
          document.body,
        )}
    </>
  );
}

/** „+12“, „−4“ (mit echtem Minuszeichen), „0“. */
export function signed(value: number): string {
  return value > 0 ? `+${value}` : value < 0 ? `−${Math.abs(value)}` : '0';
}
