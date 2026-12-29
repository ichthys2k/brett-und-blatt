import { SHARED_MINES } from './abbauberge';
import { AMMER_DOERFER, AMMER_ORTE, ROSECK } from './geo/ammerauen';

const AMMER_NAMEN: Record<string, string> = Object.fromEntries(Object.entries({ ...AMMER_ORTE, ...AMMER_DOERFER, roseck: ROSECK }).map(([id, o]) => [id, o.name]));
import { NEUE_LANDSCHAFT } from './geo/landschaft';
import { BERGORTE, LANDSCHAFTSORTE, type LandschaftsOrt } from './geo/reiseziele';
import { TILE_M } from '@brett-und-blatt/gelaende';
import { standHoehe } from './bruecke';
import { WASSER_Y } from './geo/hoehe';
import { LAGEN, toWelt } from './lage';
import { LANDSCHAFTEN } from './landschaften';
import { ORTSCHAFTEN } from './ortschaften';
import { baueNebenTore, nebenweltAn, type NebenTor, type NebenweltId } from './nebenwelt/index';
import type { Welt } from './welt';

/*
 * Schnellreise ins Land rund um die Stadt (#2366): die Landschaften, das Donautal, die Savanne und die Tore der
 * Nebenwelten (bis vor das Tor, nicht hinein). Nichts wird gespeichert. Jeder Platz steht auch in
 * `MUTSCHELBACH_TRAVEL_TARGETS` (packages/online), sonst nähme der Raum den Sprung nicht an (Test `reiseziele.test.ts`).
 * Reine Rechnung ohne three, React und DOM.
 */

/** Auf welchem Kartenblatt das Ziel liegt. */
export type ZielBlatt = 'umland' | 'fern' | 'bambus' | 'regenwald' | 'wueste';

export interface Landziel {
  id: string;
  /** Kurz, damit der Knopf am Handy in eine Zeile passt. */
  name: string;
  farbe: string;
  blatt: ZielBlatt;
  /** Plätze in Wunschreihenfolge: Ist einer verbaut, gilt der nächste. */
  plaetze: readonly (readonly [number, number])[];
  /** Dorthin blickt die Figur nach der Ankunft. */
  blick: readonly [number, number];
}

/** Farben der Landschaften auf der Karte und an den Knöpfen. */
const FARBEN: Record<string, string> = {
  'echaz-auen': '#4fa8d6',
  buchenwald: '#2f7d46',
  sonnensteine: '#d9822b',
  streuobstwiese: '#8fbf3f',
  achalm: '#8a6fb3',
  albpass: '#3f8fb5',
  savanne: '#d9b462',
  bambusberge: '#8fbc72',
  regenwald: '#4f8f52',
  tuebingen: '#b5533c',
  pfaeffingen: '#3f9a72',
  entringen: '#8fae3f',
  roseck: '#b0503a',
  poltringen: '#4d8fb8',
  reusten: '#c99433',
  altingen: '#7fb048',
  breitenholz: '#8a5c38',
  wueste: '#e09a55',
};

const landschaft = (id: keyof typeof LANDSCHAFTSORTE, blatt: ZielBlatt): Landziel => {
  // Angaben eines fernen Landes sind lokal (`lage.ts`).
  const { blick, plaetze, land }: LandschaftsOrt = LANDSCHAFTSORTE[id];
  const welt = (p: readonly [number, number]) => (land ? toWelt(LAGEN[land], p[0], p[1]) : p);
  return { id, name: AMMER_NAMEN[id] ?? LANDSCHAFTEN.find((l) => l.id === id)!.name, farbe: FARBEN[id]!, blatt, plaetze: plaetze.map(welt), blick: welt(blick) };
};

/** Die Kleinstädte und Dörfer: auf dem Platz, mit Blick zum Portal. */
const ORTSZIELE: readonly Landziel[] = ORTSCHAFTEN.map((o) => ({
  id: o.id,
  name: o.name,
  farbe: o.farbe,
  blatt: 'umland',
  plaetze: o.dorf ? [[o.x, o.z + 3], [o.x - 4, o.z + 1], [o.x + 3, o.z - 1]] : [[o.x, o.z + 6], [o.x - 6, o.z + 3], [o.x + 6, o.z + 3]],
  blick: [o.x, o.z - o.platz - 1],
}));

/** Farben der Abbauberge an Karte und Knöpfen, nach ihrem Gestein. */
export const BERGFARBEN: Record<string, string> = { schieferberg: '#5f6670', kalkberg: '#8f8262', steinberg: '#7a6a58', erzberg: '#9a4a2c' };

/** Die vier Abbauberge; in der früheren Landschaft gibt es sie nicht. */
const BERGZIELE: readonly Landziel[] = !NEUE_LANDSCHAFT ? [] : SHARED_MINES.map(({ id, name }) => ({
  id,
  name,
  farbe: BERGFARBEN[id]!,
  blatt: 'umland',
  ...BERGORTE[id as keyof typeof BERGORTE] as LandschaftsOrt,
}));

/** Die Landschaften und Orte in der Reihenfolge der Knöpfe. */
export const LANDSCHAFTSZIELE: readonly Landziel[] = [
  ...ORTSZIELE,
  // Beim Brückenhaus.
  landschaft('echaz-auen', 'umland'),
  // Bei der alten Buche.
  landschaft('buchenwald', 'umland'),
  // Vor der warmen Platte.
  landschaft('sonnensteine', 'umland'),
  // Beim Vesperplatz.
  landschaft('streuobstwiese', 'umland'),
  // Am Fuß des Bergs beim Schild.
  landschaft('achalm', 'umland'),
  ...BERGZIELE,
  // In der Altstadt unter dem Schlossberg.
  ...(NEUE_LANDSCHAFT ? [landschaft('tuebingen', 'umland'), landschaft('pfaeffingen', 'umland'), landschaft('entringen', 'umland'), landschaft('roseck', 'umland'), landschaft('poltringen', 'umland'), landschaft('reusten', 'umland'), landschaft('altingen', 'umland'), landschaft('breitenholz', 'umland')] : []),
  // Ferne: ein Platz je Land.
  landschaft('albpass', 'fern'),
  landschaft('savanne', 'fern'),
  // Beim Rastplatz oberhalb der Westschlucht, Blick in die Berge.
  landschaft('bambusberge', 'bambus'),
  // Am Forscherlager, Blick zur ersten Hängebrücke.
  landschaft('regenwald', 'regenwald'),
  // Vor dem Westtor der Karawanserei, Blick in den Hof.
  landschaft('wueste', 'wueste'),
];

const TORE: Record<NebenweltId, { name: string; farbe: string }> = {
  hoehlen: { name: 'Albhöhlen', farbe: '#5d5348' },
  miniatur: { name: 'Schrumpftor', farbe: '#d2562f' },
};

/** Ein Ziel, wie es Knöpfe und Menü zeigen. */
export interface LandKnopf {
  id: string;
  name: string;
  farbe: string;
  blatt: ZielBlatt;
}

/** Alle Ziele ins Land: erst die Landschaften, dann die Tore. */
export const LANDZIELE: readonly LandKnopf[] = [
  ...LANDSCHAFTSZIELE,
  ...(Object.keys(TORE) as NebenweltId[]).map((id) => ({ id: `tor-${id}`, blatt: 'umland' as const, ...TORE[id] })),
];

export interface Ankunft {
  x: number;
  z: number;
  /** Kamerawinkel (`yaw` zeigt von der Figur zur Kamera). */
  yaw: number;
}

/** So weit weicht die Ankunft um einen Platz aus; bleibt im Umkreis, den der Raum um das Reiseziel annimmt (6 m). */
const AUSWEICHEN = [0, 1.5, 3, 4] as const;

/** In einer Grube kommt nur an, wer trocken und eben steht und höchstens so weit (Meter) vom alten Boden entfernt ist. */
const GRUBE_TIEFE = 3;
const GRUBE_STEIGUNG = 0.6;

function frei(welt: Welt, x: number, z: number): boolean {
  const y = standHoehe(welt.relief, x, z);
  const abbau = welt.relief.abbau;
  if (abbau?.offen(Math.floor(x / TILE_M), Math.floor(z / TILE_M)) && (y < WASSER_Y + 0.2 || Math.abs(y - abbau.grund.y(x, z)) > GRUBE_TIEFE || welt.relief.steigung(x, z) > GRUBE_STEIGUNG)) return false;
  return !welt.kollision.blockedAt(x, z, 0.6, y) && !welt.relief.boden?.(x, z) && !welt.relief.bearbeitet?.(x - 1, z - 1, x + 1, z + 1);
}

/** Der erste freie Platz: genau an den Plätzen, sonst knapp daneben. `null`: alles verbaut oder umgegraben. */
function freierZielplatz(welt: Welt, plaetze: Landziel['plaetze']): readonly [number, number] | null {
  for (const r of AUSWEICHEN) {
    for (const [px, pz] of plaetze) {
      for (let i = 0; i < (r === 0 ? 1 : 8); i += 1) {
        const w = (i / 8) * Math.PI * 2;
        const [x, z] = [px + Math.cos(w) * r, pz + Math.sin(w) * r];
        if (frei(welt, x, z)) return [x, z];
      }
    }
  }
  return null;
}

const schauen = (x: number, z: number, [bx, bz]: readonly [number, number]): Ankunft => ({ x, z, yaw: Math.atan2(x - bx, z - bz) });

/**
 * Wohin die Reise zu `id` geht; `null` bei unbekannter Kennung oder wenn dort gerade kein Platz frei ist (bei Toren:
 * wenn auf allen ihren Plätzen gebaut ist). `tore` spart das erneute Aufstellen der Tore.
 */
export function landzielAnkunft(welt: Welt, id: string, tore?: readonly NebenTor[]): Ankunft | null {
  const l = LANDSCHAFTSZIELE.find((z) => z.id === id);
  if (l) {
    const platz = freierZielplatz(welt, l.plaetze);
    return platz ? schauen(platz[0], platz[1], l.blick) : null;
  }
  const tor = (tore ?? baueNebenTore(welt).tore).find((t) => `tor-${t.welt}` === id);
  // Wer aus der Nebenwelt kommt, landet an derselben Stelle (`torFront`).
  return tor && !nebenweltAn(tor.front[0], tor.front[1]) ? schauen(tor.front[0], tor.front[1], [tor.x, tor.z]) : null;
}
