import { landschaftsAnteil } from '@brett-und-blatt/weltbau';
import { AUSSEN, GRUND_Y, INNEN, imStausee, seeLage } from './stausee/form';
import { ALLE_BIOME, landschaftWelt } from './biome/index';
import { flussDistance } from './geografie';
import { hochwegDistance, inHochalb, kalkFrei, schneeAnteil } from './gebirge';
import { kranzTon } from './kranz';
import { BETT_Y, WASSER_Y, type Relief } from './relief';
import { seedNumber, valueNoise } from './rng';
import { felsFrei, inDerAlb } from './trauf';
import { WELT_SEED } from './spec';
import { artAus, bodenFelder, type Boden, type BodenFelder } from './umland';

/*
 * Gelände-Netz aus dem Relief: Kacheln von `KACHEL` Metern, je mit einer Gitterweite (`step`) für die Entfernungsstufe.
 * Nachbardreiecke teilen ihre Eckpunkte; Farbe und Normale gehören zum Gitterpunkt, damit man die Dreiecke nicht sieht. Am Kachelrand
 * hängt ein „Röckchen“ nach unten, damit Kacheln mit verschiedener Gitterweite ohne Naht aneinanderstoßen. Rein, ohne three.
 */

/** Kantenlänge einer Gelände-Kachel in Metern. */
export const KACHEL = 64;
/** Erlaubte Gitterweiten (Meter), fein nach grob; `KACHEL` muss durch sie teilbar sein. */
export const STUFEN = [1, 2, 4, 8, 16] as const;
export type Stufe = (typeof STUFEN)[number];

/** Stufen nach Entfernung (ohne das Meterraster der Feinarbeit). */
const GROBSTUFEN = [2, 4, 8, 16] as const;

/** Entfernungen (Meter), bis zu denen eine Stufe gilt. */
export const STUFEN_BIS: readonly number[] = [110, 260, 480, Infinity];

/** Entfernung, bis zu der bearbeitetes Gelände im Meterraster gezeichnet wird (Feinarbeit des Welt-Editors). */
export const FEIN_BIS = 70;

/** Stufe einer Kachel: nah an bearbeitetem Gelände Meterraster (Stufe 1), sonst nach Entfernung. */
export function kachelStufe(relief: Relief, cx: number, cz: number, entfernung: number): Stufe {
  if (entfernung < FEIN_BIS && relief.bearbeitet?.(cx * KACHEL, cz * KACHEL, (cx + 1) * KACHEL, (cz + 1) * KACHEL)) return 1;
  return stufeFuer(entfernung);
}

/** Welche Stufe gehört zu einer Entfernung? */
export function stufeFuer(entfernung: number): Stufe {
  const i = STUFEN_BIS.findIndex((bis) => entfernung < bis);
  return GROBSTUFEN[i < 0 ? GROBSTUFEN.length - 1 : i]!;
}

export interface KachelNetz {
  /** x, y, z je Eckpunkt. */
  positions: Float32Array;
  /** Normale je Eckpunkt, aus den Höhen ringsum: gleich an beiden Seiten einer Kachelgrenze. */
  normals: Float32Array;
  /** r, g, b (linear) der Bodenart je Eckpunkt. */
  colors: Float32Array;
  /** Für die Mischung im Shader: die Farbe, die Wiese, Acker und Fels an diesem Punkt hätten, je r, g, b. */
  wiese: Float32Array;
  acker: Float32Array;
  fels: Float32Array;
  /** `BodenFelder` je Eckpunkt. */
  felder: Float32Array;
  /** Drei Eckpunkt-Nummern je Dreieck. */
  indices: Uint16Array;
  dreiecke: number;
}

const FARBEN: Record<Boden, readonly [number, number, number]> = {
  wiese: [0x7f, 0xc4, 0x6b],
  acker: [0xcf, 0xb0, 0x6a],
  sand: [0xd8, 0xc6, 0x90],
  fels: [0x90, 0x8c, 0x85],
  weg: [0xb9, 0x97, 0x66],
};

function linear(c: number): number {
  return (c / 255) ** 2.2;
}

const KRANZ_SEED = seedNumber(WELT_SEED);

/** Bodenfarbe mit der Tönung der Landschaften (#2256): Wiese, Acker und Fels, Wege und Sand bleiben. */
function grundFarbe(boden: Boden, x: number, z: number): readonly [number, number, number] {
  let f = FARBEN[boden];
  if (boden === 'weg' || boden === 'sand') return f;
  // Die Keile zwischen den Graten tragen schon die Farbe ihres Landes (`kranz.ts`).
  const keil = kranzTon(KRANZ_SEED, x, z);
  if (keil && boden !== 'fels') f = [f[0] + (keil.farbe[0] - f[0]) * keil.staerke, f[1] + (keil.farbe[1] - f[1]) * keil.staerke, f[2] + (keil.farbe[2] - f[2]) * keil.staerke];
  for (const biom of ALLE_BIOME) {
    const t = biom.boden;
    // Steile Wände bleiben Fels, wo die Landschaft das will (Nebelschlucht).
    if (boden === 'fels' && t.felsBleibt) continue;
    // Die Tönung der fernen Länder franst verrauscht aus, statt am Rechteck zu enden.
    const [wx, wz] = biom.land
      ? [x + (valueNoise(4711, x, z, 110) - 0.5) * 130 + (valueNoise(4713, x, z, 290) - 0.5) * 260, z + (valueNoise(4712, x, z, 110) - 0.5) * 130 + (valueNoise(4714, x, z, 290) - 0.5) * 260]
      : [x, z];
    const a = landschaftsAnteil(landschaftWelt(biom), wx, wz) * t.staerke;
    const zu = boden === 'fels' && t.fels ? t.fels : t.farbe;
    if (a > 0) f = [f[0] + (zu[0] - f[0]) * a, f[1] + (zu[1] - f[1]) * a, f[2] + (zu[2] - f[2]) * a];
  }
  return f;
}

/** Bodenfarbe in sRGB wie im Gelände, für die Karte (`karte/boden.ts`); `bemalt` = vom Welt-Editor, ohne Tönung. */
export function bodenFarbe(boden: Boden, x: number, z: number, bemalt: boolean, h: number): readonly [number, number, number] {
  let [r, g, b] = bemalt ? FARBEN[boden] : boden === 'fels' && inHochalb(KRANZ_SEED, x, z) ? KALK : grundFarbe(boden, x, z);
  const s = bemalt ? 0 : schneeAnteil(x, z, h) * (boden === 'fels' ? 0.6 : 1);
  if (s > 0) [r, g, b] = [r + (238 - r) * s, g + (243 - g) * s, b + (251 - b) * s];
  const hoch = Math.min(1, Math.max(0, h / 60));
  if (s > 0.3) return [r, g, b];
  if (boden === 'wiese') return [r + 30 * hoch, g + 5 * hoch, b];
  return boden === 'fels' ? [r + 30 * hoch, g + 30 * hoch, b + 30 * hoch] : [r, g, b];
}

function farbe(boden: Boden, h: number, grund: readonly [number, number, number] = FARBEN[boden]): [number, number, number] {
  const [r, g, b] = grund;
  // Höhere Wiese etwas heller und gelber; Fels oben heller.
  const hoch = Math.min(1, Math.max(0, h / 60));
  const mixR = boden === 'wiese' ? r + 30 * hoch : boden === 'fels' ? r + 30 * hoch : r;
  const mixG = boden === 'wiese' ? g + 5 * hoch : boden === 'fels' ? g + 30 * hoch : g;
  const mixB = boden === 'fels' ? b + 30 * hoch : b;
  return [linear(Math.min(255, mixR)), linear(Math.min(255, mixG)), linear(Math.min(255, mixB))];
}

const SCHNEE: readonly [number, number, number] = [linear(0xee), linear(0xf3), linear(0xfb)];

/** Legt die Schneedecke der Hochalb über eine (lineare) Bodenfarbe. */
function verschneit(f: [number, number, number], x: number, z: number, h: number, steil: number): [number, number, number] {
  const s = schneeAnteil(x, z, h, steil);
  return s > 0 ? [f[0] + (SCHNEE[0] - f[0]) * s, f[1] + (SCHNEE[1] - f[1]) * s, f[2] + (SCHNEE[2] - f[2]) * s] : f;
}

/** Farben von Sand und Weg (linear): sie ändern sich weder mit der Höhe noch mit der Landschaft. */
export const SAND_FARBE: readonly [number, number, number] = farbe('sand', 0);
export const WEG_FARBE: readonly [number, number, number] = farbe('weg', 0);

/** Heller Kalkstein (Weißer Jura). */
const KALK: readonly [number, number, number] = [0xdc, 0xd6, 0xc0];

/** Probe „Albtrauf“: Waldboden an den Hängen, Kalk statt grauem Fels. */
function albFarbe(boden: Boden, h: number, steil: number, grund: readonly [number, number, number]): readonly [number, number, number] {
  if (boden === 'fels') return KALK;
  if (boden !== 'wiese') return grund;
  const wald = Math.min(1, Math.max(0, (h - 8) / 20)) * Math.min(1, Math.max(0, (steil - 0.18) / 0.25));
  return [grund[0] + (0x4a - grund[0]) * wald, grund[1] + (0x72 - grund[1]) * wald, grund[2] + (0x3a - grund[2]) * wald];
}

/** Felder für vom Welt-Editor bemalten Boden: genau diese Art, alle anderen nicht. */
function bemaltFelder(art: Boden): BodenFelder {
  return [art === 'acker' ? 1 : -1, art === 'sand' ? 1 : -1, art === 'fels' ? 1 : -1, art === 'weg' ? 1 : -1];
}

/** Ab dieser Gitterweite werden Flüsse im Netz eingetieft, sonst rutschen sie zwischen den Gitterpunkten durch. */
const FLUSS_AB_STUFE = 8;

/** Höhe eines Gitterpunkts: Auf grobem Gitter liegt er nahe der Flusslinie unter Wasser, damit ferne Flüsse nicht gestrichelt sind. */
function gitterHoehe(relief: Relief, x: number, z: number, step: number): number {
  const h = relief.y(x, z);
  return step >= FLUSS_AB_STUFE && h > BETT_Y && flussDistance(x, z) < step * 0.65 ? BETT_Y : h;
}

/** Punktabstand der Kulisse hinter den Kacheln (Meter) und ihre halbe Breite; die ferne Savanne liegt darin. */
export const KULISSE = { schritt: 96, halb: 3360 } as const;

/**
 * Ein Punkt der groben Kulisse: Sie zeigt das Land jenseits der Kacheln (und dort, wo noch geladen wird), damit dort nicht
 * die Wasserebene wie ein Meer liegt. Land bleibt knapp über dem Wasser, Meer und Teiche behalten ihre Tiefe.
 */
export function kulissenPunkt(relief: Relief, seed: number, x: number, z: number): { y: number; farbe: [number, number, number] } {
  const h = relief.y(x, z);
  const e = KULISSE.schritt / 4;
  const steil = Math.hypot(relief.y(x + e, z) - relief.y(x - e, z), relief.y(x, z + e) - relief.y(x, z - e)) / (2 * e);
  const art = artAus(bodenFelder(seed, x, z, h, steil, KULISSE.schritt / 4));
  let boden: Boden = art === 'weg' || art === 'sand' ? 'wiese' : art;
  const alb = inDerAlb(x, z);
  if (alb) boden = steil > 1.15 && felsFrei(x) ? 'fels' : boden === 'fels' ? 'wiese' : boden;
  const grund = alb ? albFarbe(boden, h, steil, grundFarbe(boden, x, z)) : grundFarbe(boden, x, z);
  const hoch = inHochalb(KRANZ_SEED, x, z);
  if (hoch && kalkFrei(KRANZ_SEED, x, z, h, steil)) boden = 'fels';
  return { y: h > WASSER_Y ? Math.max(0.2, h - 1.5) : h, farbe: verschneit(farbe(boden, h, hoch && boden === 'fels' ? KALK : grund), x, z, h, steil) };
}

/** Baut das Netz der Kachel `(cx, cz)` mit Gitterweite `step`. */
export function baueKachel(relief: Relief, seed: number, cx: number, cz: number, step: Stufe): KachelNetz {
  const n = KACHEL / step;
  const x0 = cx * KACHEL;
  const z0 = cz * KACHEL;
  const w = n + 1;
  // Höhen mit einer Reihe Rand, damit auch die Randpunkte ihre Normale aus beiden Nachbarn bekommen.
  const b = n + 3;
  const hoehe = new Float32Array(b * b);
  for (let j = 0; j < b; j += 1) for (let i = 0; i < b; i += 1) hoehe[j * b + i] = gitterHoehe(relief, x0 + (i - 1) * step, z0 + (j - 1) * step, step);
  // Erst das Gitter, dann je Randseite die unteren Punkte des Röckchens.
  const punkte = w * w + 4 * w;
  const positions = new Float32Array(punkte * 3);
  const normals = new Float32Array(punkte * 3);
  const colors = new Float32Array(punkte * 3);
  const wiese = new Float32Array(punkte * 3);
  const acker = new Float32Array(punkte * 3);
  const fels = new Float32Array(punkte * 3);
  const felder = new Float32Array(punkte * 4);
  const dreiecke = 2 * n * n + 8 * n;
  const indices = new Uint16Array(dreiecke * 3);

  for (let j = 0; j <= n; j += 1) {
    for (let i = 0; i <= n; i += 1) {
      const p = j * w + i;
      const x = x0 + i * step;
      const z = z0 + j * step;
      const q = (j + 1) * b + i + 1;
      const h = hoehe[q]!;
      const dx = (hoehe[q + 1]! - hoehe[q - 1]!) / (2 * step);
      const dz = (hoehe[q + b]! - hoehe[q - b]!) / (2 * step);
      const len = Math.hypot(dx, 1, dz);
      // Im Stausee liegen Wand und Grund als eigene Flächen darüber; das grobe Geländenetz würde sonst durchstoßen.
      const see = imStausee(x, z, 0) ? seeLage(x, z).d : Infinity;
      positions.set([x, see < INNEN - 0.3 ? GRUND_Y - 1 : see < AUSSEN - 0.5 ? h - 0.2 : h, z], p * 3);
      normals.set([-dx / len, 1 / len, -dz / len], p * 3);
      // Vom Welt-Editor bemalter Boden behält seine Farbe, ohne Tönung der Landschaft.
      const bemalt = relief.boden?.(x, z);
      const f = bemalt ? bemaltFelder(bemalt) : bodenFelder(seed, x, z, h, Math.hypot(dx, dz), step);
      // Alb: Fels nur an wirklich steilen Stellen (heller Kalk), die Hänge darunter tragen dunklen Waldboden.
      const alb = !bemalt && inDerAlb(x, z);
      const steil = Math.hypot(dx, dz);
      if (alb && f[3] < 0) f[2] = steil > 1.15 && felsFrei(x) ? 1 : -1;
      // Hochalb: Fels an steilen Flanken, die Wege bleiben als Wege sichtbar.
      const hochalb = !bemalt && inHochalb(KRANZ_SEED, x, z);
      if (hochalb) {
        f[2] = kalkFrei(KRANZ_SEED, x, z, h, steil) ? 1 : -1;
        const weg = hochwegDistance(x, z);
        if (weg < 3.5) f[3] = 3.5 - weg;
      }
      const von = (art: Boden) => {
        const roh = farbe(art, h, bemalt ? FARBEN[art] : hochalb && art === 'fels' ? KALK : alb ? albFarbe(art, h, steil, grundFarbe(art, x, z)) : grundFarbe(art, x, z));
        return bemalt ? roh : verschneit(roh, x, z, h, steil);
      };
      const g = von('wiese');
      const a = von('acker');
      const s = von('fels');
      const art = artAus(f);
      wiese.set(g, p * 3);
      acker.set(a, p * 3);
      fels.set(s, p * 3);
      felder.set(f, p * 4);
      colors.set(art === 'wiese' ? g : art === 'acker' ? a : art === 'fels' ? s : art === 'sand' ? SAND_FARBE : WEG_FARBE, p * 3);
    }
  }

  let o = 0;
  const tri = (a: number, c: number, d: number): void => {
    indices.set([a, c, d], o * 3);
    o += 1;
  };
  for (let j = 0; j < n; j += 1) {
    for (let i = 0; i < n; i += 1) {
      const p = j * w + i;
      // Beide Dreiecke so gewunden, dass die Oberseite nach oben zeigt (gegen den Uhrzeigersinn von oben, y nach oben).
      tri(p, p + w, p + 1);
      tri(p + 1, p + w, p + w + 1);
    }
  }
  // Röckchen an den vier Rändern: senkrechte Streifen mit Farbe und Licht des Randes, sonst blitzt an der Naht ein Strich.
  const skirt = step * 0.9 + 0.6;
  const seiten: ((i: number) => number)[] = [(i) => i, (i) => n * w + i, (i) => i * w, (i) => i * w + n];
  seiten.forEach((oben, seite) => {
    const unten = w * w + seite * w;
    for (let i = 0; i <= n; i += 1) {
      const von = oben(i);
      const nach = unten + i;
      for (const feld of [positions, normals, colors, wiese, acker, fels]) feld.copyWithin(nach * 3, von * 3, von * 3 + 3);
      felder.copyWithin(nach * 4, von * 4, von * 4 + 4);
      positions[nach * 3 + 1]! -= skirt;
    }
    for (let i = 0; i < n; i += 1) {
      tri(oben(i), oben(i + 1), unten + i);
      tri(oben(i + 1), unten + i + 1, unten + i);
    }
  });
  return { positions, normals, colors, wiese, acker, fels, felder, indices, dreiecke: o };
}
