import { useInspect } from '@brett-und-blatt/ui';
import { useHud } from './HudRoot';
import { HudIconView } from './HudIconView';
import { selectionSpeech, type HudIcon } from './light';

/*
 * Auswahlanzeige (`SelectionPanel`, H5 #1808, Abschnitt 5, Muster `KnsSeatRow`): oben die Namen der ausgewählten Einheiten
 * mit kurzem Zustand („trägt 2“), darunter die Knöpfe der Kontrollgruppen. Ein Druck auf eine Gruppe ruft sie auf; eine
 * leere Gruppe wird mit der Auswahl belegt; mit `storing` (Knopf „Gruppe merken“ bzw. Umschalt+Ziffer) wird jede Gruppe neu
 * belegt. Die Namen sind keine Knöpfe (zu klein für 44 px); wer eine Einheit allein will, tippt sie in der Welt an. Nichts muss gehalten oder doppelt getippt werden (Leitplanke 6). Die Anzeige liest keinen Weltzustand.
 */

export interface SelectionUnitView {
  id: string;
  name: string;
  icon?: HudIcon;
  /** Kurzer Zustand für Anzeige und Vorleser, z. B. „trägt 2“, „bringt zum Korb“. */
  note?: string;
}

export interface SelectionPanelProps {
  /** Kopf, z. B. „Helfer“. */
  label: string;
  /** Einzahl für Ansagen, z. B. „Helfer“. */
  unit: string;
  selected: readonly SelectionUnitView[];
  /** Anzahl je Kontrollgruppe (Index 0 = Gruppe 1). */
  groups: readonly number[];
  /** „Gruppe merken“ ist an: der nächste Gruppenknopf belegt neu. */
  storing?: boolean;
  onGroup: (index: number, store: boolean) => void;
  /** Knopf „Merken“ (Finger und Controller ohne Umschalttaste): schaltet `storing` um. */
  onStoreToggle?: () => void;
}

export function SelectionPanel({ label, unit, selected, groups, storing = false, onGroup, onStoreToggle }: SelectionPanelProps) {
  const hud = useHud();
  const keys = hud.device === 'keyboard' || hud.device === 'mouse';
  const speech = selectionSpeech(selected.map((u) => u.name), unit);
  const inspect = useInspect().props(() => ({ title: label, lines: selected.length > 0 ? selected.map((u) => [u.name, u.note].filter(Boolean).join(': ')) : ['Keine Auswahl'] }));
  return (
    <div className="hud-selection bub-game-panel" role="group" aria-label={`${label}: ${speech}`} data-hud-selection={selected.length}>
      <div className="hud-selection-units" {...inspect}>
        <span className="hud-selection-label">{label}</span>
        {selected.length === 0 ? (
          <span className="hud-selection-empty">keine Auswahl</span>
        ) : (
          selected.slice(0, 4).map((u) => (
            <span key={u.id} className="hud-selection-unit" data-hud-unit={u.id}>
              {u.icon && <HudIconView icon={u.icon} />}
              <span>{u.name}</span>
            </span>
          ))
        )}
        {selected.length > 4 && <span className="hud-selection-more">+{selected.length - 4}</span>}
      </div>
      {groups.length > 0 && (
        <div className="hud-selection-groups" role="group" aria-label={storing ? 'Kontrollgruppen: Gruppe zum Merken wählen' : 'Kontrollgruppen'}>
          {groups.map((count, index) => {
            const store = storing || (count === 0 && selected.length > 0);
            const name = `Gruppe ${index + 1}`;
            const text = store ? `${name}: Auswahl merken` : count === 0 ? `${name}: leer` : `${name}: ${count} ${unit} wählen`;
            return (
              <button
                key={index}
                type="button"
                className={`hud-group bub-game-button${storing ? ' hud-group-storing' : ''}`}
                data-hud-group={index + 1}
                data-count={count}
                aria-label={keys ? `${text} (Taste ${index + 1})` : text}
                title={text}
                disabled={count === 0 && selected.length === 0}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => onGroup(index, storing)}
              >
                <span className="hud-group-key">{index + 1}</span>
                <span className="hud-group-count" aria-hidden="true">
                  {count > 0 ? count : '–'}
                </span>
              </button>
            );
          })}
          {onStoreToggle && (
            <button
              type="button"
              className="hud-group hud-group-store bub-game-button"
              data-hud-group-store=""
              aria-pressed={storing}
              aria-label={storing ? 'Merken abbrechen' : 'Auswahl in einer Gruppe merken'}
              title="Merken"
              disabled={selected.length === 0 && !storing}
              onMouseDown={(event) => event.preventDefault()}
              onClick={onStoreToggle}
            >
              <span className="hud-group-key" aria-hidden="true">
                M+
              </span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
