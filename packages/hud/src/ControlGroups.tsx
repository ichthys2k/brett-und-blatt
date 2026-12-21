import { HudIconView } from './HudIconView';
import { symbolIcon, type ControlGroupView } from './light';

/* Kontrollgruppen als schmale Reihe: Antippen ruft auf, mit „Merken“ oder Umschalt wird die Auswahl gespeichert. */
export interface ControlGroupsProps {
  groups: readonly ControlGroupView[];
  storing?: boolean;
  onGroup: (index: number, store: boolean) => void;
  onStoreToggle?: () => void;
}

export function ControlGroups({ groups, storing = false, onGroup, onStoreToggle }: ControlGroupsProps) {
  return (
    <div className="hud-ctrlgroups" role="group" aria-label={storing ? 'Gruppen: Platz zum Merken wählen' : 'Gruppen'} data-hud-ctrlgroups="">
      {groups.map((g, i) => (
        <button
          key={i}
          type="button"
          className={`hud-ctrlgroup bub-game-button${g.count === 0 ? ' hud-ctrlgroup-empty' : ''}${storing ? ' hud-ctrlgroup-storing' : ''}`}
          data-hud-ctrlgroup={i + 1}
          aria-label={`Gruppe ${i + 1}: ${storing ? 'Auswahl merken' : g.count === 0 ? 'leer' : `${g.count} wählen`}`}
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => onGroup(i, storing || e.shiftKey)}
        >
          <span className="hud-ctrlgroup-key" aria-hidden="true">{i + 1}</span>
          {g.icon && g.count > 0 && <HudIconView icon={g.icon} />}
          <span className="hud-ctrlgroup-count" aria-hidden="true">{g.count > 0 ? g.count : '–'}</span>
        </button>
      ))}
      {onStoreToggle && (
        <button type="button" className="hud-ctrlgroup hud-ctrlgroup-store bub-game-button" aria-pressed={storing} aria-label={storing ? 'Merken abbrechen' : 'Auswahl in einer Gruppe merken'} title="Merken" onMouseDown={(e) => e.preventDefault()} onClick={onStoreToggle}>
          <HudIconView icon={symbolIcon('sammelpunkt')} />
        </button>
      )}
    </div>
  );
}
