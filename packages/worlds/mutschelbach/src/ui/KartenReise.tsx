import { KnsButton } from '@brett-und-blatt/ui';
import { LANDZIELE } from '../reiseziele';
import { SCHNELLREISE, schnellreiseZiel, type BlattId, type KartenBlatt } from '../schnellreise';

/*
 * Unter der großen Karte (#2366): Blattwahl (Stadt, Umland, Savanne, ggf. Nebenwelt) und die Schnellreise-Ziele des
 * gezeigten Blatts. Die Farbpunkte an den Knöpfen sind zugleich die Legende der Karte. Von der Savanne aus führt „Markt“
 * zurück. Alles sind normale Knöpfe: Finger, Maus, Tastatur und Controller.
 */

function zieleFuer(blatt: BlattId): { id: string; name: string; farbe: string }[] {
  if (blatt === 'stadt') return [...SCHNELLREISE];
  const land = LANDZIELE.filter((z) => z.blatt === blatt);
  return blatt === 'umland' ? [...land] : [...land, schnellreiseZiel('markt')!];
}

export function KartenReise({ blaetter, blatt, onBlatt, onReise }: { blaetter: readonly KartenBlatt[]; blatt: BlattId; onBlatt: (id: BlattId) => void; onReise: (id: string) => void }) {
  return (
    <>
      <div className="mutschelbach-kartenwahl" role="group" aria-label="Kartenblatt">
        {blaetter.map((b) => (
          <KnsButton key={b.id} variant={b.id === blatt ? 'primary' : 'secondary'} aria-pressed={b.id === blatt} data-kartenblatt={b.id} onClick={() => onBlatt(b.id)}>
            {b.kurz}
          </KnsButton>
        ))}
      </div>
      <div className="mutschelbach-reisen" role="group" aria-label="Schnellreise">
        {zieleFuer(blatt).map((z) => (
          <KnsButton key={z.id} data-kartenreise={z.id} onClick={() => onReise(z.id)}>
            <span aria-hidden="true" className="mutschelbach-reisepunkt" style={{ background: z.farbe }} />
            {z.name}
          </KnsButton>
        ))}
      </div>
    </>
  );
}

/** Alle Ziele ohne Blattwahl: die Stadtteile, dann die Länder (neben der großen Karte). */
export function ReiseListe({ onReise }: { onReise: (id: string) => void }) {
  return (
    <div className="mutschelbach-reisen" role="group" aria-label="Schnellreise">
      {[...SCHNELLREISE, ...LANDZIELE].map((z) => (
        <KnsButton key={z.id} data-kartenreise={z.id} onClick={() => onReise(z.id)}>
          <span aria-hidden="true" className="mutschelbach-reisepunkt" style={{ background: z.farbe }} />
          {z.name}
        </KnsButton>
      ))}
    </div>
  );
}
