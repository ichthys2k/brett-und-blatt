/*
 * Die Miniaturwelt ist ein Ausschnitt der Welt um den Tisch: dieselben Teile, auf den Tisch bezogen. Die Spielfläche
 * bleibt frei, nahe Bauwerke rücken als Ganzes nach außen, und vorn bleibt alles unter der Sichtlinie der Kamera.
 */
import { placementBox, WERK_KIT, type KenneyBox, type KenneyPlacement } from '@brett-und-blatt/kenney3d/light';
import { holeSpielWelt, type Welt } from '../welt';
import { mitNeuerStadt } from '../stadtNeu/viertel';
import { STADT_PLAETZE } from '../stadtNeu/spielPlaetze';
import type { SpielOrt } from './teile';
import { mitSpielorten, tischMitte } from './welt';

/** Neigung der Sichtlinie zum vorderen Rand der Spielfläche (Steigung, etwa 35°). */
export const SICHT = 0.7;

const vereint = (a: KenneyBox, b: KenneyBox): KenneyBox => ({ min: [Math.min(a.min[0], b.min[0]), Math.min(a.min[1], b.min[1]), Math.min(a.min[2], b.min[2])], max: [Math.max(a.max[0], b.max[0]), Math.max(a.max[1], b.max[1]), Math.max(a.max[2], b.max[2])] });

/** Verdeckt das Teil von vorn die Spielfläche (halbe Kante `halb`)? */
export function verdeckt(box: KenneyBox, halb: number): boolean {
  if (box.max[2] <= halb) return false;
  if (box.min[0] > halb * 1.25 || box.max[0] < -halb * 1.25) return false;
  return box.max[1] > Math.max(0, box.min[2] - halb) * SICHT + 0.2;
}

/** Teile der Miniaturwelt, Ursprung = Tischmitte, y = 0 am Boden des Tischs. `welt` ist die Welt ohne Schauplätze. */
export function miniaturTeile(welt: Welt, ort: SpielOrt): KenneyPlacement[] {
  const { umkreis, halb, frei } = ort.miniatur;
  const m = tischMitte(ort);
  const boden = welt.relief.y(m.x, m.z);
  const nurWelt = new Set(ort.bauwerke().filter((w) => w.nurWelt).map((w) => `spielort-${ort.id}-${w.name}`));
  // `mit`: mitgenommene Teile eines anderen; wohin es rückt, bestimmt das Bauwerk selbst.
  const gruppen = new Map<string, { teil: KenneyPlacement; box: KenneyBox; mit: boolean }[]>();
  for (const t of mitSpielorten(welt, [ort], true).teile) {
    if (nurWelt.has(t.from)) continue;
    if (Math.hypot(t.pos[0] - m.x, t.pos[2] - m.z) > umkreis) continue;
    const { from, solid: _solid, ...rest } = t;
    const k = from === `spielort-${ort.id}-schmuck` ? (ort.miniatur.schmuckMass ?? 1) : 1;
    const maß = typeof rest.scale === 'number' ? rest.scale * k : ([rest.scale![0] * k, rest.scale![1] * k, rest.scale![2] * k] as const);
    const teil: KenneyPlacement = { ...rest, scale: maß, pos: [(t.pos[0] - m.x) * k, (t.pos[1] - boden) * k, (t.pos[2] - m.z) * k] };
    const box = placementBox(teil);
    // Flache Wege und Pflaster übernimmt die Bodenfarbe.
    if (box.max[1] < 0.12) continue;
    const bauwerk = ort.miniatur.zusammen?.[from] ?? from;
    let g = gruppen.get(bauwerk);
    if (!g) gruppen.set(bauwerk, (g = []));
    g.push({ teil, box, mit: bauwerk !== from });
  }
  const out: KenneyPlacement[] = [];
  for (const [name, teile] of gruppen) {
    let dx = 0;
    let dz = 0;
    // Häuser und Bauwerke rücken geschlossen; was um den Tisch herum reicht (Laternenreihen, Lager), bleibt stehen.
    const alle = (teile.some((t) => !t.mit) ? teile.filter((t) => !t.mit) : teile).map((t) => t.box).reduce(vereint);
    const nahX = Math.max(alle.min[0], Math.min(0, alle.max[0]));
    const nahZ = Math.max(alle.min[2], Math.min(0, alle.max[2]));
    const nah = Math.hypot(nahX, nahZ);
    if (frei > 0 && nah > 0.5 && nah < frei && Math.max(alle.max[0] - alle.min[0], alle.max[2] - alle.min[2]) < 30) {
      const cx = (alle.min[0] + alle.max[0]) / 2;
      const cz = (alle.min[2] + alle.max[2]) / 2;
      const l = Math.hypot(cx, cz) || 1;
      // Was überwiegend dahinter steht, rückt gerade nach hinten und bleibt so in der Mitte des Bilds.
      dx = cz < 0 && Math.abs(cx) < -cz ? 0 : (cx / l) * (frei - nah);
      dz = dx === 0 && cz < 0 ? -(frei - nah) : (cz / l) * (frei - nah);
    }
    // Häuser der Orte kommen ganz oder gar nicht: Halbe Häuser sähen wie Ruinen aus.
    const haus = /-haus-\d+$/.test(name);
    const bleiben: KenneyPlacement[] = [];
    for (const { teil, box } of teile) {
      const verschoben: KenneyBox = { min: [box.min[0] + dx, box.min[1], box.min[2] + dz], max: [box.max[0] + dx, box.max[1], box.max[2] + dz] };
      // Unter der Spielfläche bleibt es leer.
      // Eigene Wahrzeichen haben ihren Ursprung in der Mitte des Schauplatzes, nicht im Bauwerk: Dort zählt die Box.
      const [mx, mz] = teil.kit === WERK_KIT ? [(verschoben.min[0] + verschoben.max[0]) / 2, (verschoben.min[2] + verschoben.max[2]) / 2] : [teil.pos[0] + dx, teil.pos[2] + dz];
      const drunter = Math.abs(mx) < halb && Math.abs(mz) < halb;
      // Hohes, das mehr als 2 m über die Spielfläche ragt (lange Wehrgang-Dächer mit fernem Mittelpunkt), fällt weg.
      const ragt = verschoben.max[1] > 3 && Math.min(verschoben.max[0], halb) - Math.max(verschoben.min[0], -halb) > 2 && Math.min(verschoben.max[2], halb) - Math.max(verschoben.min[2], -halb) > 2;
      if (drunter || ragt || verdeckt(verschoben, halb)) continue;
      bleiben.push({ ...teil, pos: [teil.pos[0] + dx, teil.pos[1], teil.pos[2] + dz] });
    }
    if (!haus || bleiben.length === teile.length) out.push(...bleiben);
  }
  return out;
}
let neueStadtWelt: Welt | undefined;
/** Die Welt ohne Schauplätze, aus der die Miniatur eines Orts geschnitten wird: für die Tische der neuen Stadt die neue. */
export function miniaturWelt(ort: SpielOrt): Welt {
  if (!STADT_PLAETZE.some((p) => p.id === ort.platz)) return holeSpielWelt();
  return (neueStadtWelt ??= mitNeuerStadt(holeSpielWelt(), true));
}
export { holeSpielWelt };
