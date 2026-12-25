import { KnsButton } from '@brett-und-blatt/ui';
import { useMemo, useState } from 'react';
import { GREIF_STATIONEN, GREIF_VERBINDUNGEN, flugDauer, greifBahn, greifLinien, greifRoute, greifStation, type Horst } from '../greifen';
import type { KartenLage } from '../karte/ansicht';
import type { FlugStation } from '../karte/flug';
import type { Welt } from '../welt';
import { Landkarte } from './Landkarte';

/*
 * Flugkarte der Greifenreisen (#2409): die gemalte Karte mit dem Erkundeten, darauf das Netz und die Horste. Fliegen geht
 * durch Antippen eines Horsts auf der Karte oder über die Liste daneben (mit Umstiegen und Dauer).
 */

/** Welche Linie des Netzes (Reihenfolge wie `greifLinien`) verbindet zwei Stationen? */
const linienNr = (a: string, b: string): number => GREIF_VERBINDUNGEN.findIndex((v) => (v.von === a && v.nach === b) || (v.von === b && v.nach === a));
const dauerText = (s: number): string => `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, '0')} min`;

export function Greifenkarte({ welt, lage, hier, horste, onClose, onFlug }: { welt: Welt; lage: KartenLage; hier: string; horste: readonly Horst[]; onClose: () => void; onFlug: (nach: string) => void }) {
  const [wahl, setWahl] = useState<string | null>(null);
  const stationen = useMemo<FlugStation[]>(() => horste.map((h) => ({ id: h.id, x: h.x, z: h.z, name: greifStation(h.id)!.name, farbe: greifStation(h.id)!.farbe })), [horste]);
  const linien = useMemo(greifLinien, []);
  const ziele = useMemo(
    () =>
      GREIF_STATIONEN.filter((s) => s.id !== hier && horste.some((h) => h.id === s.id)).map((s) => {
        const route = greifRoute(hier, s.id)!;
        const ueber = route.slice(1, -1).map((id) => greifStation(id)!.name);
        // Die Strecken der Route aus dem Netz, zum Hervorheben.
        const strecken = route.slice(1).map((nach, i) => linien[linienNr(route[i]!, nach)]!);
        return { ...s, strecken, info: `${ueber.length ? `über ${ueber.join(', ')} · ` : ''}${dauerText(flugDauer(greifBahn(welt, route)))}` };
      }),
    [welt, hier, horste, linien],
  );
  const gewaehlt = ziele.find((z) => z.id === wahl);
  return (
    <Landkarte
      welt={welt}
      lage={lage}
      onClose={onClose}
      flug={{
        hier,
        stationen,
        linien,
        route: gewaehlt?.strecken ?? [],
        wahl,
        hinweis: gewaehlt ? `${gewaehlt.name}: ${gewaehlt.info}` : `Du bist am Horst ${greifStation(hier)!.name}. Tippe auf einen Horst, um hinzufliegen.`,
        onWahl: setWahl,
        onFlug,
      }}
    >
      <div className="mutschelbach-reisen mutschelbach-flugziele" role="group" aria-label="Flugziele">
        {ziele.map((z, i) => (
          <KnsButton key={z.id} data-greifziel={z.id} {...(i === 0 ? { 'data-bub-autofocus': '' } : {})} onClick={() => onFlug(z.id)} onFocus={() => setWahl(z.id)} onPointerEnter={() => setWahl(z.id)}>
            <span aria-hidden="true" className="mutschelbach-reisepunkt" style={{ background: z.farbe }} />
            <span className="mutschelbach-flugziel">
              {z.name}
              <small>{z.info}</small>
            </span>
          </KnsButton>
        ))}
      </div>
    </Landkarte>
  );
}
