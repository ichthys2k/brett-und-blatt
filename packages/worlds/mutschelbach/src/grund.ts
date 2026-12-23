import { BRUECKE_HALB, BRUECKE_HERKUNFT, BRUECKE_LANG, BRUECKE_Z } from './bruecke';
import { echazDistance } from './geografie';
import { altesRelief, buildRelief, type Relief } from './relief';
import { HEX_W, STADT_R, WELT_R, WELT_SEED, type Blocker, type WeltTeil } from './spec';
import { buildUmland, hexCenter } from './umland';

export { BRUECKE_Z, WELT_SEED, buildUmland };

/*
 * Bestandsschutz für Gebautes (#2249): Die schwimmbare Echaz hat den Boden am Fluss abgesenkt. Wo im Welt-Editor vorher
 * gebaut, geformt oder gepflanzt wurde, bleibt deshalb der alte Boden: bis 14 m um jede geschützte Zelle ganz, bis 26 m
 * mit weichem Übergang. Welche Zellen geschützt sind, steht im Dokument (`WeltBau.alt`) und wird nur einmal berechnet
 * (`weltbau/src/grund.ts`). Rein, ohne three und DOM.
 */

/** Kantenlänge einer geschützten Zelle in Metern. */
export const ALT_ZELLE = 4;
export const ALT_KERN = 14;
export const ALT_RAND = 26;
/** Ab diesem Höhenunterschied (Meter) gilt ein Punkt als verändert. */
export const ALT_SCHWELLE = 0.1;

export type AltZelle = readonly [number, number];

const reliefs = new Map<string, { alt: Pick<Relief, 'y' | 'steigung'>; neu: Relief }>();
function beide(seed: string): { alt: Pick<Relief, 'y' | 'steigung'>; neu: Relief } {
  let r = reliefs.get(seed);
  if (!r) reliefs.set(seed, (r = { alt: altesRelief(seed), neu: buildRelief(seed) }));
  return r;
}

/** Hat sich der Boden hier verändert? Weiter als 200 m vom Fluss nie. */
export function bodenGeaendert(x: number, z: number, seed: string = WELT_SEED): boolean {
  if (echazDistance(x, z) > 200) return false;
  const r = beide(seed);
  return Math.abs(r.alt.y(x, z) - r.neu.y(x, z)) > ALT_SCHWELLE;
}

interface Kasten {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

const abstand = (k: Kasten, x: number, z: number): number => Math.hypot(Math.max(k.x0 - x, 0, x - k.x1), Math.max(k.z0 - z, 0, z - k.z1));
const schneidet = (a: Kasten, b: Kasten): boolean => a.x0 <= b.x1 && a.x1 >= b.x0 && a.z0 <= b.z1 && a.z1 >= b.z0;

/** Grundriss des neuen Stegs. */
const STEG: Kasten = { x0: -BRUECKE_HALB, z0: BRUECKE_Z - BRUECKE_LANG, x1: BRUECKE_HALB, z1: BRUECKE_Z + BRUECKE_LANG };
/** Fahrbahn der alten Brücke; bleibt sie, bleibt auch der Damm darunter. */
const DAMM: Kasten = { x0: -6, z0: BRUECKE_Z - 20, x1: 6, z1: BRUECKE_Z + 20 };

/** Die Brückenkacheln von vorher (Hexagon-Kit), in genau der Lage, aus der ihre Kennungen stammen. */
export function alteBrueckenTeile(radius = WELT_R): WeltTeil[] {
  const out: WeltTeil[] = [];
  const rowMax = Math.ceil(radius / (HEX_W * 0.866)) + 1;
  for (let row = -rowMax; row <= rowMax; row += 1) {
    const [x, z] = hexCenter(0, row);
    if (Math.abs(z) > radius || z < STADT_R) continue;
    if (echazDistance(x, z) < HEX_W * 0.55) out.push({ kit: 'hexagon-kit', model: 'bridge', pos: [x, -2, z], scale: [HEX_W, 2 / 0.54, HEX_W], from: 'umland', solid: false });
  }
  return out;
}

export interface Grund {
  relief: Relief;
  /** Steht hier noch die alte Brücke? */
  alteBruecke: boolean;
}

const RASTER = 32;

function baue(zellen: readonly AltZelle[], seed: string): Grund {
  const { alt, neu } = beide(seed);
  const kaesten: Kasten[] = zellen.map(([i, j]) => ({ x0: i * ALT_ZELLE, z0: j * ALT_ZELLE, x1: (i + 1) * ALT_ZELLE, z1: (j + 1) * ALT_ZELLE }));
  const alteBruecke = kaesten.some((k) => schneidet(k, { x0: STEG.x0 - ALT_KERN, z0: STEG.z0 - ALT_KERN, x1: STEG.x1 + ALT_KERN, z1: STEG.z1 + ALT_KERN }));
  if (alteBruecke) kaesten.push(DAMM);
  if (kaesten.length === 0) return { relief: neu, alteBruecke };
  // Grobes Raster: je Feld alle Kästen, die dort noch wirken.
  const raster = new Map<string, Kasten[]>();
  for (const k of kaesten) {
    for (let i = Math.floor((k.x0 - ALT_RAND) / RASTER); i <= Math.floor((k.x1 + ALT_RAND) / RASTER); i += 1) {
      for (let j = Math.floor((k.z0 - ALT_RAND) / RASTER); j <= Math.floor((k.z1 + ALT_RAND) / RASTER); j += 1) {
        const key = `${i},${j}`;
        const l = raster.get(key);
        if (l) l.push(k);
        else raster.set(key, [k]);
      }
    }
  }
  const anteil = (x: number, z: number): number => {
    const l = raster.get(`${Math.floor(x / RASTER)},${Math.floor(z / RASTER)}`);
    if (!l) return 0;
    let d = Infinity;
    for (const k of l) {
      d = Math.min(d, abstand(k, x, z));
      if (d <= ALT_KERN) return 1;
    }
    if (d >= ALT_RAND) return 0;
    const t = (ALT_RAND - d) / (ALT_RAND - ALT_KERN);
    return t * t * (3 - 2 * t);
  };
  const y = (x: number, z: number): number => {
    const w = anteil(x, z);
    const n = neu.y(x, z);
    return w === 0 ? n : n + (alt.y(x, z) - n) * w;
  };
  const relief: Relief = {
    y,
    steigung: (x, z) => Math.hypot((y(x + 1, z) - y(x - 1, z)) / 2, (y(x, z + 1) - y(x, z - 1)) / 2),
    // Prüfzahl der Kästen, die das Rechteck berühren: So baut die Bühne nur betroffene Kacheln neu.
    stand(x0, z0, x1, z1) {
      const r = { x0: x0 - ALT_RAND, z0: z0 - ALT_RAND, x1: x1 + ALT_RAND, z1: z1 + ALT_RAND };
      let h = 0;
      for (const k of kaesten) if (schneidet(k, r)) h = (h + ((Math.imul(k.x0 | 0, 73856093) ^ Math.imul(k.z0 | 0, 19349663)) >>> 0) + 1) % 1_000_000_007;
      return h;
    },
    ohneBruecke: alteBruecke,
  };
  return { relief, alteBruecke };
}

const gebaut = new Map<string, Grund>();

/** Der Boden zu den geschützten Zellen; dieselben Zellen ergeben dasselbe Objekt (damit nichts unnötig neu gebaut wird). */
export function geschuetzterGrund(zellen: readonly AltZelle[] = [], seed: string = WELT_SEED): Grund {
  const key = `${seed}|${zellen.map((c) => `${c[0]},${c[1]}`).sort().join(';')}`;
  let g = gebaut.get(key);
  if (!g) {
    g = baue(zellen, seed);
    gebaut.set(key, g);
    if (gebaut.size > 6) gebaut.delete(gebaut.keys().next().value!);
  }
  return g;
}

/**
 * Stellt die erzeugten Teile (Bäume noch auf dem alten Boden, `Welt.basis`) auf den Grund: Bäume bekommen die neue Höhe,
 * behalten aber ihre Kennung (`kennungY`); stünden sie im Wasser, sind sie `versunken`. Mit alter Brücke ersetzen die
 * alten Kacheln den neuen Steg.
 */
export function stelleAuf(basis: readonly WeltTeil[], blocker: readonly Blocker[], grund: Grund, radius = WELT_R): { basis: WeltTeil[]; blocker: Blocker[] } {
  const fest: Blocker[] = blocker.filter((b) => b.from !== 'baum');
  let teile = basis.map((t) => {
    if (t.from !== 'wald') return t;
    const [x, alt, z] = t.pos;
    const y = grund.relief.y(x, z);
    const versunken = y < -0.2;
    if (!versunken) fest.push({ x0: x - 0.7, z0: z - 0.7, x1: x + 0.7, z1: z + 0.7, from: 'baum', y0: y - 0.5, y1: y + 3.5 });
    return { ...t, pos: [x, y, z] as [number, number, number], kennungY: alt, ...(versunken ? { versunken } : {}) };
  });
  if (grund.alteBruecke) {
    const i = teile.findIndex((t) => t.from === BRUECKE_HERKUNFT);
    const ohne = teile.filter((t) => t.from !== BRUECKE_HERKUNFT);
    if (i >= 0) ohne.splice(i, 0, ...alteBrueckenTeile(radius));
    teile = ohne;
  }
  return { basis: teile, blocker: fest };
}
