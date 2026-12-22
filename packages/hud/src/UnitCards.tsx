import { HudIconView } from './HudIconView';
import { symbolIcon, DRY_LOW, UNIT_CARDS_MAX, percent, unitCardGroups, type UnitCardGroup, type UnitCardView, type UnitPickMode } from './light';

/*
 * Karten der ausgewählten Figuren mit Trockenheitsbalken. Antippen: nur diese; Umschalt: abwählen; Strg oder Doppelklick:
 * alle der Art. Bei mehr als zwölf Figuren eine Karte je Art mit Anzahl (Antippen: nur diese Art).
 */
export interface UnitCardsProps {
  units: readonly UnitCardView[];
  /** `ids` sind alle Figuren der angetippten Karte (bei einer Gruppe mehrere). */
  onPick: (id: string, mode: UnitPickMode, ids: readonly string[]) => void;
  /** Ab mehr Figuren wird nach Art gruppiert (Standard 12). */
  max?: number;
}

export function UnitCards({ units, onPick, max = UNIT_CARDS_MAX }: UnitCardsProps) {
  const grouped = units.length > max;
  const cards: UnitCardGroup[] = unitCardGroups(units, max);
  return (
    <div className="hud-units" role="group" aria-label={units.length === 0 ? 'Keine Auswahl' : `Auswahl: ${units.length} Figuren`} data-hud-units={units.length}>
      {cards.map((c) => {
        const low = c.dry < DRY_LOW;
        const wet = c.dry <= 0;
        const state = wet ? 'nass' : `${percent(c.dry)} Prozent trocken${low ? ', wird nass' : ''}`;
        return (
          <button
            key={c.key}
            type="button"
            className={`hud-unit bub-game-button${low ? ' hud-unit-low' : ''}`}
            data-hud-unitcard={c.key}
            aria-label={[c.count > 1 ? `${c.count} mal ${c.name}` : c.name, state, c.note ?? ''].filter(Boolean).join(', ')}
            title={c.note ? `${c.name}: ${c.note}` : c.name}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              const mode: UnitPickMode = e.shiftKey ? 'drop' : grouped || e.ctrlKey || e.metaKey || e.detail >= 2 ? 'kind' : 'only';
              onPick(c.id, mode, c.ids);
            }}
          >
            <HudIconView icon={c.icon} />
            {c.count > 1 && <span className="hud-unit-count" aria-hidden="true">{c.count}</span>}
            {low && (
              <span className="hud-unit-drop" aria-hidden="true">
                <HudIconView icon={symbolIcon('nass')} />
              </span>
            )}
            <span className="hud-unit-dry" aria-hidden="true">
              <span style={{ width: `${percent(c.dry)}%` }} />
            </span>
          </button>
        );
      })}
    </div>
  );
}
