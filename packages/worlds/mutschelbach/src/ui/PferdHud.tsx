/* Anzeige beim Reiten: Gangart, Puste und große Knöpfe für Finger und Maus. */
import { GANG_NAMEN } from '../pferd/reiten';
import type { PferdKnopf, PferdStand } from './usePferd';

type Geraet = 'touch' | 'gamepad' | 'tastatur';

const TASTEN: Record<PferdKnopf, Record<Geraet, string>> = {
  schneller: { touch: '', gamepad: 'L3 · RT', tastatur: 'Umschalt · Klick' },
  langsamer: { touch: '', gamepad: 'B', tastatur: 'Z' },
  sprung: { touch: '', gamepad: 'A', tastatur: 'Leertaste' },
};

export function PferdHud({ stand, geraet, onKnopf, onAbsteigen }: { stand: PferdStand; geraet: Geraet; onKnopf: (k: PferdKnopf) => void; onAbsteigen: () => void }) {
  const knopf = (k: PferdKnopf, name: string) => (
    <button
      type="button"
      key={k}
      data-pferd={k}
      className="mutschelbach-drache-knopf"
      onPointerDown={(e) => {
        e.preventDefault();
        onKnopf(k);
      }}
    >
      <strong>{name}</strong>
      <small>{TASTEN[k][geraet]}</small>
    </button>
  );
  return (
    <div className="mutschelbach-drache mutschelbach-pferd" data-geraet={geraet} data-erschoepft={stand.erschoepft || undefined}>
      <div className="mutschelbach-drache-tempo">
        <span>
          {GANG_NAMEN[stand.gang]} · {stand.kmh} km/h{stand.erschoepft ? ' · außer Puste' : ''}
        </span>
        <div className="mutschelbach-drache-balken" role="meter" aria-label="Puste" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(stand.puste * 100)}>
          <div style={{ width: `${stand.puste * 100}%` }} />
        </div>
      </div>
      <div className="mutschelbach-drache-knoepfe">
        {knopf('schneller', 'Schneller')}
        {knopf('langsamer', 'Langsamer')}
        {knopf('sprung', 'Springen')}
        <button type="button" data-pferd="absteigen" className="mutschelbach-drache-knopf" onClick={onAbsteigen}>
          <strong>Absteigen</strong>
          <small>{geraet === 'gamepad' ? 'LT' : geraet === 'tastatur' ? 'E' : ''}</small>
        </button>
      </div>
    </div>
  );
}
