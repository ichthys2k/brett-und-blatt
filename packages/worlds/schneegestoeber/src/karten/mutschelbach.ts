import type { WeltTeil } from '@brett-und-blatt/world-mutschelbach';
import { insideBox, type Box, type MapSpec, type Place, type Tree } from '../map';
import { hasRelief, setRelief } from '../relief';

/*
 * „Mutschelbach (Test)“: die offene Welt selbst als Karte. Hier steht keine Kopie: Höhen, Hindernisse, Bäume und Orte entstehen beim
 * Laden aus dem Programmcode von Mutschelbach (`buildWelt`), jede Änderung dort ist also ab der nächsten Veröffentlichung auch hier.
 * Gespielt wird das Quadrat von 2,8 km um die Stadt. Die Flüsse sind zugefroren: Was tiefer liegt als der Wasserspiegel, ist ebenes
 * Eis. Spielerbauten und Gegrabenes (Server und Gerät) kommen nicht mit.
 */

export const MUTSCHELBACH_ID = 'mutschelbach';
const SIZE = 2800;
/** Abstand der abgetasteten Höhen (m). */
const STEP = 8;
/** Orte, deren Mitte so weit innen liegt, gehören zur Karte. */
const INNER = SIZE / 2 - 100;
/** Was so hoch über dem Boden beginnt, steht niemandem im Weg (Torbögen, Vordächer). */
const OVERHEAD = 1.8;

const places: Place[] = [];
const obstacles: Box[] = [];
const trees: Tree[] = [];
const campfires: { x: number; z: number }[] = [];
let parts: readonly WeltTeil[] = [];

/** Leer, bis `installMutschelbach` sie gefüllt hat; wie bei den anderen Karten darf vorher niemand eine Runde beginnen. */
export const MUTSCHELBACH: MapSpec = {
  id: MUTSCHELBACH_ID,
  name: 'Mutschelbach (Test)',
  size: SIZE,
  depth: SIZE,
  relief: MUTSCHELBACH_ID,
  // Wasserspiegel der Welt (`WASSER_Y`); der Test prüft, dass beide gleich sind.
  ice: -0.45,
  places,
  obstacles,
  trees,
  campfires,
};

/** Die sichtbaren Bausteine der Welt (Häuser, Mauern, Bäume); erst nach `installMutschelbach` gefüllt. */
export const mutschelbachParts = (): readonly WeltTeil[] => parts;

let running: Promise<void> | null = null;

/** Baut die Karte aus der Welt. Läuft im Browser und in Node und gibt zwischendurch ab, damit die Ladeanzeige nicht steht. */
export function installMutschelbach(): Promise<void> {
  if (hasRelief(MUTSCHELBACH_ID)) return Promise.resolve();
  running ??= build().finally(() => (running = null));
  return running;
}

async function build(): Promise<void> {
  const world = await import('@brett-und-blatt/world-mutschelbach');
  const welt = world.buildWelt();
  const water = world.WASSER_Y;
  const n = SIZE / STEP + 1;
  const data = new Float32Array(n * n);
  let max = 0;
  for (let j = 0; j < n; j += 1) {
    if (j % 24 === 0) await new Promise((done) => setTimeout(done, 0));
    for (let i = 0; i < n; i += 1) {
      const y = Math.max(water, welt.relief.y(i * STEP - SIZE / 2, j * STEP - SIZE / 2));
      data[j * n + i] = y;
      if (y > max) max = y;
    }
  }

  const reach = SIZE / 2;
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
  obstacles.length = trees.length = places.length = campfires.length = 0;
  for (const b of welt.blocker) {
    const x = (b.x0 + b.x1) / 2;
    const z = (b.z0 + b.z1) / 2;
    if (Math.abs(x) > reach || Math.abs(z) > reach) continue;
    const ground = welt.relief.y(x, z);
    const foot = b.y0 ?? ground;
    const top = b.from === 'baum' ? -Infinity : topOf(b.from, b.x0, b.z0, b.x1, b.z1);
    const h = Math.max(b.y1 ?? ground + 3, top) - foot;
    if (foot > ground + OVERHEAD) continue;
    if (b.from === 'baum') trees.push({ x, z, r: (b.x1 - b.x0) / 2, h: h + foot - ground });
    else obstacles.push({ x, z, w: b.x1 - b.x0, d: b.z1 - b.z0, h, y: foot });
  }

  places.push({ id: 'markt', name: 'Marktplatz', class: 'hot', x: 0, z: 0, r: 70 });
  for (const o of world.ORTSCHAFTEN) {
    if (Math.abs(o.x) > INNER || Math.abs(o.z) > INNER) continue;
    places.push({ id: o.id, name: o.name, class: o.weiler ? 'village' : 'town', x: o.x, z: o.z, r: o.halb });
  }
  for (const p of places) campfires.push(freeSpot(p.x, p.z));

  parts = welt.teile;
  setRelief(MUTSCHELBACH_ID, { w: n, h: n, step: STEP, x0: -reach, z0: -reach, data, max });
}

/** Erster freie Punkt in Ringen um die Ortsmitte. */
function freeSpot(x: number, z: number): { x: number; z: number } {
  for (let r = 4; r <= 40; r += 4) {
    for (let a = 0; a < 12; a += 1) {
      const p = { x: x + Math.round(Math.cos((a * Math.PI) / 6) * r), z: z + Math.round(Math.sin((a * Math.PI) / 6) * r) };
      if (!obstacles.some((b) => insideBox(b, p.x, p.z, 1.5)) && !trees.some((t) => Math.hypot(t.x - p.x, t.z - p.z) < t.r + 2)) return p;
    }
  }
  return { x, z };
}
