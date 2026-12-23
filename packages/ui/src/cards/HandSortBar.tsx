import { useInputIntent } from '../input/InputContext';
import { HAND_SORT_LABELS, HAND_SORTS, type HandSort } from './handOrder';

export interface HandSortBarProps {
  sort: HandSort;
  onChoose: (mode: HandSort) => void;
  /** Zusätzliche Klasse des Spiels für die Anordnung am Tisch. */
  className?: string;
  /**
   * Umstellen ohne Ziehen (Controller, Tastatur): zeigt bei „Eigene“ den Knopf dafür. Ohne Angabe bleibt es
   * beim Ziehen.
   */
  arrange?: { active: boolean; picked: boolean; onToggle: () => void };
}

/** Knöpfe „Farbe · Zahl · Eigene“ über der eigenen Hand. */
export function HandSortBar({ sort, onChoose, className = '', arrange }: HandSortBarProps) {
  // B beendet das Umstellen, statt die Partie zu verlassen.
  useInputIntent((intent) => {
    if (intent !== 'cancel' || !arrange?.active) return false;
    arrange.onToggle();
    return true;
  }, 10);

  return (
    <div className={`bub-hand-sort ${className}`.trim()} role="group" aria-label="Handkarten sortieren">
      <span className="bub-hand-sort-label">Sortieren:</span>
      {HAND_SORTS.map((mode) => (
        <button key={mode} type="button" className="bub-hand-sort-btn bub-game-button" aria-pressed={sort === mode} onClick={() => onChoose(mode)}>
          {HAND_SORT_LABELS[mode]}
        </button>
      ))}
      {sort === 'manual' && arrange && (
        <button type="button" className="bub-hand-sort-btn bub-game-button" aria-pressed={arrange.active} onClick={arrange.onToggle}>
          Umstellen
        </button>
      )}
      {sort === 'manual' && (
        <span className="bub-hand-sort-hint" aria-live="polite">
          {!arrange?.active ? 'Karten ziehen und vor eine andere legen' : arrange.picked ? 'Jetzt den neuen Platz wählen' : 'Karte wählen, dann ihren neuen Platz'}
        </span>
      )}
    </div>
  );
}
