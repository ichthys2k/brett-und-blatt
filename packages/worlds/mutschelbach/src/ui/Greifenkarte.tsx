import { MinimapWindow, type MinimapArea } from '@brett-und-blatt/hud';
import type { MinimapPoint } from '@brett-und-blatt/hud/light';
import { KnsButton } from '@brett-und-blatt/ui';
import { GREIF_STATIONEN, flugDauer, greifBahn, greifLinien, greifRoute, greifStation, type Horst } from '../greifen';
import { KARTE_NAMEN } from '../schnellreise';
import type { Welt } from '../welt';

/*
 * Flugkarte der Greifenreisen (#2409): das Netz als Linien, die Stationen als Punkte und je Ziel ein Knopf mit Umstiegen und
 * Dauer. Alles sind normale Knöpfe: Finger, Maus, Tastatur und Controller.
 */

const GRENZEN = { minX: -1900, maxX: 1800, minZ: -1500, maxZ: 2300 };

/** Die Linien des Netzes als kurze Rechtecke (die Karte kennt nur Flächen). */
const NETZ: readonly MinimapArea[] = greifLinien().flatMap((linie) =>
  linie.slice(1).flatMap(([x, z], i) => {
    const [vx, vz] = linie[i]!;
    const n = Math.ceil(Math.hypot(x - vx, z - vz) / 16);
    return Array.from({ length: n }, (_, k) => {
      const px = vx + ((x - vx) * (k + 0.5)) / n;
      const pz = vz + ((z - vz) * (k + 0.5)) / n;
      return { x0: px - 13, z0: pz - 13, x1: px + 13, z1: pz + 13, color: '#6d4a2a' };
    });
  }),
);

const dauerText = (s: number): string => `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, '0')} min`;

export function Greifenkarte({ welt, hier, horste, onClose, onFlug }: { welt: Welt; hier: string; horste: readonly Horst[]; onClose: () => void; onFlug: (nach: string) => void }) {
  const punkte: MinimapPoint[] = horste.map((h) => ({ id: `greif-${h.id}`, kind: h.id === hier ? ('self' as const) : ('item' as const), x: h.x, z: h.z }));
  return (
    <MinimapWindow title="Greifenreisen" hint={`Du bist am Horst ${greifStation(hier)!.name}. Wohin soll der Greif fliegen?`} points={punkte} areas={NETZ} bounds={GRENZEN} names={KARTE_NAMEN} onClose={onClose}>
      <div className="mutschelbach-reisen mutschelbach-flugziele" role="group" aria-label="Flugziele">
        {GREIF_STATIONEN.filter((s) => s.id !== hier && horste.some((h) => h.id === s.id)).map((s) => {
          const route = greifRoute(hier, s.id)!;
          const ueber = route.slice(1, -1).map((id) => greifStation(id)!.name);
          return (
            <KnsButton key={s.id} data-greifziel={s.id} onClick={() => onFlug(s.id)}>
              <span aria-hidden="true" className="mutschelbach-reisepunkt" style={{ background: s.farbe }} />
              <span className="mutschelbach-flugziel">
                {s.name}
                <small>{`${ueber.length ? `über ${ueber.join(', ')} · ` : ''}${dauerText(flugDauer(greifBahn(welt, route)))}`}</small>
              </span>
            </KnsButton>
          );
        })}
      </div>
    </MinimapWindow>
  );
}
