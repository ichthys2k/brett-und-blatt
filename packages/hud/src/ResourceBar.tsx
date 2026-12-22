import { HudIconView } from './HudIconView';
import type { ResourceItem } from './light';

/* Vorratsleiste oben: kleine Schildchen mit Symbol, Stand, Höchstwert und Zuwachs. Knapp wird mit „!“ markiert. */
export interface ResourceBarProps {
  items: readonly ResourceItem[];
}

export function ResourceBar({ items }: ResourceBarProps) {
  return (
    <ul className="hud-resources" aria-label="Vorräte" data-hud-resources="">
      {items.map((r) => {
        const speech = [`${r.label}: ${r.value}${r.max !== undefined ? ` von ${r.max}` : ''}`, r.gain ? `Zuwachs ${r.gain}` : '', r.low ? 'wird knapp' : ''].filter(Boolean).join(', ');
        return (
          <li key={r.id} className={`hud-resource bub-game-panel${r.low ? ' hud-resource-low' : ''}`} data-hud-resource={r.id} title={r.label}>
            <span className="hud-sr">{speech}</span>
            <HudIconView icon={r.icon} />
            <span className="hud-resource-value" aria-hidden="true">
              {r.value}
              {r.max !== undefined && <small>/{r.max}</small>}
            </span>
            {!!r.gain && (
              <span className="hud-resource-gain" aria-hidden="true">
                {r.gain > 0 ? '+' : '−'}
                {Math.abs(r.gain)}
              </span>
            )}
            {r.low && (
              <span className="hud-resource-mark" aria-hidden="true">
                !
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
