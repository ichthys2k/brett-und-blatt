/* Anzeige beim Drachenritt: Tempo, sechs Ladungen Kraft und große Knöpfe für die Manöver (Finger und Maus). */
import { LADUNGEN, TEMPO_MAX } from '../drache/flug';
import type { DracheKnopf, DracheStand } from './useDrache';

type Geraet = 'touch' | 'gamepad' | 'tastatur';

const TASTEN: Record<DracheKnopf, Record<Geraet, string>> = {
  aufwind: { touch: '', gamepad: 'A', tastatur: 'Leertaste' },
  schwung: { touch: '', gamepad: 'RT', tastatur: 'Klick · Umschalt' },
  wirbel: { touch: '', gamepad: 'X', tastatur: 'X' },
  bremsen: { touch: '', gamepad: 'B', tastatur: 'Z' },
  feuer: { touch: '', gamepad: 'LT', tastatur: 'R · Rechtsklick' },
};

export function DracheHud({ stand, geraet, onKnopf, onAbsteigen }: { stand: DracheStand; geraet: Geraet; onKnopf: (k: DracheKnopf) => void; onAbsteigen: () => void }) {
  const knopf = (k: DracheKnopf, name: string, pause = 0, leer = false) => (
    <button
      type="button"
      key={k}
      data-drache={k}
      className="mutschelbach-drache-knopf"
      disabled={pause > 0 || leer}
      onPointerDown={(e) => {
        e.preventDefault();
        onKnopf(k);
      }}
    >
      <strong>{name}</strong>
      <small>{pause > 0 ? `${pause} s` : TASTEN[k][geraet]}</small>
    </button>
  );
  const leer = stand.kraft < 1;
  return (
    <div className="mutschelbach-drache" data-rausch={stand.rausch || undefined} data-geraet={geraet}>
      <div className="mutschelbach-drache-tempo" aria-label={`Tempo ${stand.kmh} Kilometer pro Stunde, Höhe ${stand.hoehe} Meter`}>
        <span>{stand.luft ? `${stand.kmh} km/h · ${stand.hoehe} m hoch` : 'Am Boden'}</span>
        <div className="mutschelbach-drache-balken">
          <div style={{ width: `${Math.min(100, (stand.tempo / TEMPO_MAX) * 100)}%` }} />
        </div>
      </div>
      <div className="mutschelbach-drache-kraft" aria-label={`Kraft ${stand.kraft} von ${LADUNGEN}`}>
        {Array.from({ length: LADUNGEN }, (_, i) => (
          <i key={i}>
            <b style={{ height: `${(i < stand.kraft ? 1 : i === stand.kraft ? stand.laden : 0) * 100}%` }} data-voll={i < stand.kraft || undefined} />
          </i>
        ))}
      </div>
      <div className="mutschelbach-drache-knoepfe">
        {stand.luft ? (
          <>
            {knopf('aufwind', 'Aufwind', 0, leer)}
            {knopf('schwung', 'Schwung', 0, leer)}
            {knopf('wirbel', 'Wirbel', stand.wirbel)}
            {knopf('bremsen', 'Bremsen', stand.bremsen)}
            {knopf('feuer', 'Feuer')}
          </>
        ) : (
          <>
            {knopf('aufwind', 'Abheben')}
            {knopf('feuer', 'Feuer')}
            <button type="button" data-drache="absteigen" className="mutschelbach-drache-knopf" onClick={onAbsteigen}>
              <strong>Absteigen</strong>
              <small>{geraet === 'gamepad' ? 'LT' : geraet === 'tastatur' ? 'E' : ''}</small>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
