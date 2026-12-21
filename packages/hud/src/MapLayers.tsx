import { KnsIconButton } from '@brett-und-blatt/ui';
import { HudIconView } from './HudIconView';
import { IconTip } from './IconTip';
import type { HudIcon, LayerState, MapLayerDef } from './light';

/*
 * Ebenenknöpfe neben der Minikarte (Strategie-UI S2 #2128): ein Knopf je Ebene, Symbol und Farbpunkt, der Zustand steht in
 * `aria-pressed`. Der Aufrufer weiß, welche Ebenen gerade durch ein Werkzeug erzwungen sind (`forced`).
 */
export interface MapLayersProps {
  defs: readonly (MapLayerDef & { icon: HudIcon })[];
  state: LayerState;
  forced?: readonly string[];
  onToggle: (id: string) => void;
}

export function MapLayers({ defs, state, forced = [], onToggle }: MapLayersProps) {
  return (
    <div className="hud-layers" role="group" aria-label="Ebenen" data-hud-layers="">
      {defs.map((d) => {
        const on = !!state[d.id] || forced.includes(d.id);
        return (
          <IconTip key={d.id} name={d.label} hint={forced.includes(d.id) && !state[d.id] ? 'Gerade durch das Werkzeug eingeblendet' : undefined}>
            <KnsIconButton icon={<HudIconView icon={d.icon} />} label={d.label} pressed={on} className="hud-layer bub-game-button" style={{ ['--hud-layer-color' as string]: d.color }} onClick={() => onToggle(d.id)} />
          </IconTip>
        );
      })}
    </div>
  );
}
