/**
 * Eine Säule: gewachsener Boden bis zur Höhe `firm`, darauf lockeres Material in Lagen. Woraus der gewachsene Boden besteht,
 * wird aus dem Ort berechnet (`Strata`) und nie gespeichert. Beim Lösen ändert sich das Volumen nicht: 1 cm fest wird 1 cm locker.
 */
import { HEIGHT_MAX, HEIGHT_MIN, type Cm } from './grid';
import { MATERIALS, isMaterial, type MaterialId } from './material';

/** Lage lockeren Materials: Stoff und Dicke in Zentimetern (mindestens 1). */
export type LooseLayer = readonly [material: MaterialId, thickness: Cm];

export interface Column {
  /** Oberkante des gewachsenen Bodens, nie über der festgeschriebenen Höhe. */
  readonly firm: Cm;
  /** Von unten nach oben; Nachbarn sind nie vom selben Stoff. */
  readonly loose: readonly LooseLayer[];
}

/** Band gewachsenen Bodens von der vorigen Unterkante (das erste: von der Oberfläche) bis `bottom`. */
export interface FirmBand {
  material: MaterialId;
  bottom: Cm;
}

/**
 * Gestein eines Orts. Rechnet nur mit ganzen Zahlen aus Punkt und festgeschriebener Höhe, ist also auf jedem Gerät gleich.
 * Die Bänder gehen von oben nach unten, das letzte reicht bis `HEIGHT_MIN`. Ändert sich eine Regel, steigt `version`.
 */
export interface Strata {
  readonly version: number;
  bands(i: number, j: number, ground: Cm): readonly FirmBand[];
}

/** Stoff des gewachsenen Bodens direkt unter der Höhe `at`. */
export function firmMaterial(bands: readonly FirmBand[], at: Cm): MaterialId {
  const band = bands.find((b) => b.bottom < at) ?? bands[bands.length - 1];
  if (!band) throw new Error('Gestein ohne Band');
  return band.material;
}

/** Mehr Lagen gibt es nie. Weil es nicht mehr Stoffe als Lagen gibt, kommt in einer Lage zu viel immer ein Stoff doppelt vor. */
export const MAX_LOOSE_LAYERS = 12;

export const columnTop = (c: Column): Cm => c.loose.reduce((h, [, thickness]) => h + thickness, c.firm);

/** Oberster Stoff: locker oder, ohne lockere Lage, gewachsen. */
export function topMaterial(c: Column, bands: readonly FirmBand[]): { material: MaterialId; loose: boolean } {
  const top = c.loose[c.loose.length - 1];
  return top ? { material: top[0], loose: true } : { material: firmMaterial(bands, c.firm), loose: false };
}

/**
 * Schüttet Material auf. Wird es eine Lage zu viel, vereint sich von unten her die erste, deren Stoff schon tiefer liegt, mit
 * dieser tieferen Lage. Je Stoff bleibt die Menge immer genau erhalten.
 */
export function addLoose(c: Column, material: MaterialId, thickness: Cm): Column {
  if (!isMaterial(material) || !Number.isInteger(thickness) || thickness < 0) throw new Error('Ungültige Schüttung');
  if (thickness === 0) return c;
  const loose = joined([...c.loose, [material, thickness]]);
  if (loose.length <= MAX_LOOSE_LAYERS) return { firm: c.firm, loose };
  const upper = loose.findIndex(([m], at) => loose.findIndex(([n]) => n === m) < at);
  const [m, extra] = loose[upper]!;
  loose.splice(upper, 1);
  const lower = loose.findIndex(([n]) => n === m);
  loose[lower] = [m, loose[lower]![1] + extra];
  return { firm: c.firm, loose: joined(loose) };
}

/** Vereint benachbarte Lagen desselben Stoffs. */
function joined(layers: readonly LooseLayer[]): LooseLayer[] {
  const out: LooseLayer[] = [];
  for (const [material, h] of layers) {
    const top = out[out.length - 1];
    if (top?.[0] === material) out[out.length - 1] = [material, top[1] + h];
    else out.push([material, h]);
  }
  return out;
}

/** Nimmt lockeres Material von oben weg, höchstens so viel wie da ist. */
export function takeLoose(c: Column, thickness: Cm): { column: Column; taken: LooseLayer[] } {
  if (!Number.isInteger(thickness) || thickness < 0) throw new Error('Ungültige Menge');
  const loose = [...c.loose];
  const taken: LooseLayer[] = [];
  for (let left = thickness; left > 0 && loose.length > 0; ) {
    const [material, h] = loose.pop()!;
    const n = Math.min(left, h);
    taken.push([material, n]);
    if (n < h) loose.push([material, h - n]);
    left -= n;
  }
  return { column: { firm: c.firm, loose }, taken };
}

/** Trägt gewachsenen Boden ab, bis höchstens `HEIGHT_MIN`; nur wo nichts Lockeres mehr liegt. */
export function takeFirm(c: Column, bands: readonly FirmBand[], thickness: Cm): { column: Column; taken: LooseLayer[] } {
  if (!Number.isInteger(thickness) || thickness < 0) throw new Error('Ungültige Menge');
  if (c.loose.length > 0) throw new Error('Erst das lockere Material wegnehmen');
  const taken: LooseLayer[] = [];
  let firm = c.firm;
  const end = Math.max(HEIGHT_MIN, firm - thickness);
  for (const { material, bottom } of bands) {
    if (firm <= end) break;
    if (bottom >= firm) continue;
    const to = Math.max(end, bottom);
    taken.push([material, firm - to]);
    firm = to;
  }
  return { column: { firm, loose: c.loose }, taken };
}

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

/** Prüft eine Säule aus fremden Daten (Speicher, Netz) gegen ihre festgeschriebene Höhe. */
export function validColumn(v: unknown, ground: Cm): v is Column {
  if (typeof v !== 'object' || v === null) return false;
  const { firm, loose } = v as { firm?: unknown; loose?: unknown };
  if (!isInt(firm) || firm < HEIGHT_MIN || firm > ground || !Array.isArray(loose) || loose.length > MAX_LOOSE_LAYERS) return false;
  let top = firm;
  let below: unknown = null;
  for (const layer of loose as unknown[]) {
    if (!Array.isArray(layer) || layer.length !== 2) return false;
    const [material, thickness] = layer as unknown[];
    if (!isMaterial(material) || material === below || !isInt(thickness) || thickness < 1) return false;
    below = material;
    top += thickness;
  }
  return top <= HEIGHT_MAX;
}

/** Die Regel oben trägt nur, solange es nicht mehr Stoffe als Lagen gibt. */
if (MATERIALS.length > MAX_LOOSE_LAYERS) throw new Error('MAX_LOOSE_LAYERS erhöhen');
