import { KnsIconButton } from '@brett-und-blatt/ui';
import { HudIconView } from './HudIconView';
import { IconTip } from './IconTip';
import type { HudIcon } from './light';

/*
 * Details der Werkstatt (Strategie-UI S5 #2131): Felder als Symbol + Zahl (Lage, Drehung, Größe), jeweils mit Knöpfen zum
 * Ändern. Der Name des Felds steht im Tipp und im `aria-label`. Meldet nur Wünsche (`onChange`).
 */
export interface InspectorField {
  id: string;
  label: string;
  icon: HudIcon;
  value: string;
  /** Knöpfe − und + (Schrittweite liegt bei der Welt). */
  step?: boolean;
}
export interface InspectorProps {
  title: string;
  icon: HudIcon;
  fields: readonly InspectorField[];
  onChange: (id: string, dir: -1 | 1) => void;
  actions?: readonly { id: string; label: string; icon: HudIcon }[];
  onAction?: (id: string) => void;
}

export function Inspector({ title, icon, fields, onChange, actions = [], onAction }: InspectorProps) {
  return (
    <div className="hud-inspector bub-game-panel" role="group" aria-label={title} data-hud-inspector="">
      <IconTip name={title}>
        <span className="hud-inspector-head" aria-label={title} role="img"><HudIconView icon={icon} /></span>
      </IconTip>
      {fields.map((f) => (
        <div key={f.id} className="hud-inspector-field" data-hud-field={f.id}>
          <IconTip name={f.label}>
            <span className="hud-inspector-label" role="img" aria-label={f.label}><HudIconView icon={f.icon} /></span>
          </IconTip>
          <output className="hud-inspector-value" aria-label={`${f.label}: ${f.value}`}>{f.value}</output>
          {f.step && (
            <>
              <button type="button" className="hud-inspector-step bub-game-button" aria-label={`${f.label} kleiner`} onClick={() => onChange(f.id, -1)}>−</button>
              <button type="button" className="hud-inspector-step bub-game-button" aria-label={`${f.label} größer`} onClick={() => onChange(f.id, 1)}>+</button>
            </>
          )}
        </div>
      ))}
      {actions.length > 0 && (
        <div className="hud-inspector-actions">
          {actions.map((a) => (
            <IconTip key={a.id} name={a.label}>
              <KnsIconButton icon={<HudIconView icon={a.icon} />} label={a.label} className="hud-inspector-action bub-game-button" onClick={() => onAction?.(a.id)} />
            </IconTip>
          ))}
        </div>
      )}
    </div>
  );
}
