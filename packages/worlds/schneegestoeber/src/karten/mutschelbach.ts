import type { Welt, WeltTeil } from '@brett-und-blatt/world-mutschelbach';
import { insideBox, type Box, type MapSpec, type Place, type Tree } from '../map';
import { hasRelief, setRelief } from '../relief';

/*
 * „Mutschelbach (Test)“: die offene Welt selbst als Karte. Hier steht keine Kopie: Höhen, Hindernisse, Bäume und Orte entstehen beim
 * Laden aus dem Programmcode von Mutschelbach (`buildWelt`, `bewuchs`), jede Änderung dort ist also ab der nächsten Veröffentlichung
 * auch hier. Zur Wahl stehen mehrere Gebiete, jedes eine eigene Karte mit eigenem Mittelpunkt. Die Flüsse sind zugefroren: Was tiefer
 * liegt als der Wasserspiegel, ist ebenes Eis. Spielerbauten und Gegrabenes (Server und Gerät) kommen nicht mit.
 */

export const MUTSCHELBACH_ID = 'mutschelbach';
/** Abstand der abgetasteten Höhen (m). */
const STEP = 8;
/** Was so hoch über dem Boden beginnt, steht niemandem im Weg (Torbögen, Vordächer). */
const OVERHEAD = 1.8;
/** Gebiete mit weniger Orten bekommen Treffpunkte im Raster, damit dort Ausrüstung liegt. */
const MIN_PLACES = 6;

/** Die Gebiete: Mitte in der Welt und Kantenlänge (Vielfaches von 16 m). Das erste ist der Standard. */
export const REGIONS = [
  { id: 'mutschelbach', label: 'Stadt und Umland', short: 'Umland', x: 0, z: 0, size: 2800 },
  { id: 'mutschelbach-tuebingen', label: 'Tübingen und Neckar', short: 'Tübingen', x: -1200, z: -900, size: 1600 },
  { id: 'mutschelbach-alb', label: 'Albtrauf und Hochfläche', short: 'Alb', x: 0, z: 1100, size: 1600 },
  { id: 'mutschelbach-savanne', label: 'Savanne', short: 'Savanne', x: -200, z: 2250, size: 1408 },
  { id: 'mutschelbach-wueste', label: 'Wüste', short: 'Wüste', x: 1632, z: -280, size: 1408 },
  { id: 'mutschelbach-regenwald', label: 'Regenwald', short: 'Regenwald', x: 0, z: -1600, size: 1408 },
  { id: 'mutschelbach-bambus', label: 'Bambusberge', short: 'Bambus', x: -1600, z: -280, size: 1408 },
] as const;
export type MutschelbachId = (typeof REGIONS)[number]['id'];
type Region = (typeof REGIONS)[number];

export const isMutschelbach = (id: unknown): id is MutschelbachId => REGIONS.some((r) => r.id === id);

interface Content {
  places: Place[];
  obstacles: Box[];
  trees: Tree[];
  campfires: { x: number; z: number }[];
  parts: WeltTeil[];
}

const contents = new Map<MutschelbachId, Content>();

/** Leer, bis `installMutschelbach` sie gefüllt hat; wie bei den anderen Karten darf vorher niemand eine Runde beginnen. */
export const MUTSCHELBACH_MAPS: readonly MapSpec[] = REGIONS.map((region, i) => {
  const c: Content = { places: [], obstacles: [], trees: [], campfires: [], parts: [] };
  contents.set(region.id, c);
  return {
    id: region.id,
    name: i === 0 ? 'Mutschelbach (Test)' : `Mutschelbach: ${region.label}`,
    size: region.size,
    depth: region.size,
    relief: region.id,
    // Wasserspiegel der Welt (`WASSER_Y`); der Test prüft, dass beide gleich sind.
    ice: -0.45,
    places: c.places,
    obstacles: c.obstacles,
    trees: c.trees,
    campfires: c.campfires,
  };
});
export const MUTSCHELBACH: MapSpec = MUTSCHELBACH_MAPS[0]!;

/** Die sichtbaren Bausteine eines Gebiets (Häuser, Mauern, Bäume, Felsen) in Kartenkoordinaten; erst nach `installMutschelbach` gefüllt. */
export const mutschelbachParts = (id: string): readonly WeltTeil[] => contents.get(id as MutschelbachId)?.parts ?? [];

const running = new Map<MutschelbachId, Promise<void>>();
let built: Welt | null = null;

/** Baut die Karte aus der Welt. Läuft im Browser und in Node und gibt zwischendurch ab, damit die Ladeanzeige nicht steht. */
export function installMutschelbach(id: MutschelbachId = 'mutschelbach'): Promise<void> {
  if (hasRelief(id)) return Promise.resolve();
  let job = running.get(id);
  if (!job) running.set(id, (job = build(REGIONS.find((r) => r.id === id)!).finally(() => running.delete(id))));
  return job;
}

const pause = () => new Promise<void>((done) => setTimeout(done, 0));

async function build(region: Region): Promise<void> {
  const world = await import('@brett-und-blatt/world-mutschelbach');
  const welt = (built ??= world.buildWelt());
  const { id, x: cx, z: cz, size } = region;
  const reach = size / 2;
  const water = world.WASSER_Y;
  const n = size / STEP + 1;
  const data = new Float32Array(n * n);
  let max = 0;
  for (let j = 0; j < n; j += 1) {
    if (j % 24 === 0) await pause();
    for (let i = 0; i < n; i += 1) {
      const y = Math.max(water, welt.relief.y(cx + i * STEP - reach, cz + j * STEP - reach));
      data[j * n + i] = y;
      if (y > max) max = y;
    }
  }

  const inside = (x: number, z: number) => Math.abs(x - cx) <= reach && Math.abs(z - cz) <= reach;
  const growth = await world.bewuchs(welt, { x0: cx - reach, z0: cz - reach, x1: cx + reach, z1: cz + reach }, pause);

  // Dächer und Obergeschosse sind in der Welt nicht fest; hier reichen die Kästen bis zum First, sonst steckt die Kamera im Dach.
  const { placementBox } = await import('@brett-und-blatt/kenney3d/light');
  const roofs = new Map<string, ReturnType<typeof placementBox>[]>();
  for (const t of welt.teile) {
    const list = roofs.get(t.from) ?? [];
    list.push(placementBox(t));
    roofs.set(t.from, list);
  }
  const topOf = (from: string, x0: number, z0: number, x1: number, z1: number): number =>
    (roofs.get(from) ?? []).reduce((top, p) => (p.min[0] < x1 && p.max[0] > x0 && p.min[2] < z1 && p.max[2] > z0 ? Math.max(top, p.max[1]) : top), -Infinity);

  const { places, obstacles, trees, campfires, parts } = contents.get(id)!;
  obstacles.length = trees.length = places.length = campfires.length = parts.length = 0;
  for (const b of [...welt.blocker, ...growth.blocker]) {
    const x = (b.x0 + b.x1) / 2;
    const z = (b.z0 + b.z1) / 2;
    if (!inside(x, z)) continue;
    const ground = welt.relief.y(x, z);
    const foot = b.y0 ?? ground;
    if (foot > ground + OVERHEAD) continue;
    // Bäume und schmale Stämme sind rund, alles andere ein Kasten.
    const round = b.from === 'baum' || (b.from === 'biom' && b.x1 - b.x0 <= 1.6 && b.z1 - b.z0 <= 1.6);
    const top = round || b.from === 'biom' ? -Infinity : topOf(b.from, b.x0, b.z0, b.x1, b.z1);
    const h = Math.max(b.y1 ?? ground + 3, top) - foot;
    if (round) trees.push({ x: x - cx, z: z - cz, r: (b.x1 - b.x0) / 2, h: h + foot - ground });
    else obstacles.push({ x: x - cx, z: z - cz, w: b.x1 - b.x0, d: b.z1 - b.z0, h, y: foot });
  }
  for (const list of [welt.teile, growth.teile]) {
    for (const t of list) if (inside(t.pos[0], t.pos[2])) parts.push({ ...t, pos: [t.pos[0] - cx, t.pos[1], t.pos[2] - cz] });
  }

  /** Orte, deren Mitte so weit innen liegt, gehören zur Karte. */
  const inner = reach - 100;
  if (id === 'mutschelbach') places.push({ id: 'markt', name: 'Marktplatz', class: 'hot', x: 0, z: 0, r: 70 });
  for (const o of world.ORTSCHAFTEN) {
    if (Math.abs(o.x - cx) > inner || Math.abs(o.z - cz) > inner) continue;
    places.push({ id: o.id, name: o.name, class: o.weiler ? 'village' : 'town', x: o.x - cx, z: o.z - cz, r: o.halb });
  }
  if (places.length < MIN_PLACES) {
    const third = Math.round(size / 3.2);
    const names = ['Nordwest', 'Nord', 'Nordost', 'West', 'Mitte', 'Ost', 'Südwest', 'Süd', 'Südost'];
    names.forEach((name, i) => {
      const at = freeSpot(obstacles, trees, ((i % 3) - 1) * third, (Math.floor(i / 3) - 1) * third);
      if (places.every((p) => Math.hypot(p.x - at.x, p.z - at.z) > 160)) places.push({ id: `${id}-${i}`, name: `${region.short} ${name}`, class: i === 4 ? 'town' : 'village', x: at.x, z: at.z, r: 60 });
    });
  }
  for (const p of places) campfires.push(freeSpot(obstacles, trees, p.x, p.z));

  setRelief(id, { w: n, h: n, step: STEP, x0: -reach, z0: -reach, data, max });
}

/** Erster freie Punkt in Ringen um die Ortsmitte. */
function freeSpot(obstacles: readonly Box[], trees: readonly Tree[], x: number, z: number): { x: number; z: number } {
  for (let r = 4; r <= 40; r += 4) {
    for (let a = 0; a < 12; a += 1) {
      const p = { x: x + Math.round(Math.cos((a * Math.PI) / 6) * r), z: z + Math.round(Math.sin((a * Math.PI) / 6) * r) };
      if (!obstacles.some((b) => insideBox(b, p.x, p.z, 1.5)) && !trees.some((t) => Math.hypot(t.x - p.x, t.z - p.z) < t.r + 2)) return p;
    }
  }
  return { x, z };
}
