/*
 * Die Bauten der Ammerauen als Daten: Erdhäuser (Lage in `geo/ammerauen.ts`), Kirche und Höfe in Pfäffingen, Gasthaus,
 * Festwiese und Schloss in Entringen, dazu Bäume, Zäune, Hecken, feste Körper und Schilder. Gezeichnet wird alles aus
 * `ammerauenNetz.ts`, ohne fremde Modelle. Rein, ohne three und DOM.
 */
import type { WorldStaticColliderSpec } from '@brett-und-blatt/physik3d/character';
import { AMMER_ORTE, AMMER_WEG, ERDHAEUSER, ROSECK, inAmmerauen, type Erdhaus } from './geo/ammerauen';
import { linienAbstand } from './linie';
import { NEUE_LANDSCHAFT } from './geo/landschaft';
import { regenwaldTiefe } from './geo/tuebingen';
import { hash2 } from './rng';
import type { Schild } from './schilder';
import type { Blocker } from './spec';

export { AMMER_ORTE, ERDHAEUSER, ROSECK, type Erdhaus } from './geo/ammerauen';

/** Die Stube: das Erdhaus, in das man hineingehen kann. */
export const STUBE = ERDHAEUSER.find((h) => h.offen)!;
/** Innenraum der Stube relativ zur Mitte des Hauses. */
export const STUBE_RAUM = { halbX: 4, z0: -4, z1: 3.1, hoehe: 3.4 } as const;
/** Halbe Breite der Türöffnung. */
export const STUBE_TUER = 1;
/** So weit vor der Mitte steht die Stirnwand eines Erdhauses (Anteil der halben Breite). */
export const STIRN = 0.45;
export const stirnZ = (h: Erdhaus): number => h.r * STIRN;

export const imErdhaus = (x: number, z: number): boolean => NEUE_LANDSCHAFT && Math.abs(x - STUBE.x) < STUBE_RAUM.halbX + 0.4 && z > STUBE.z + STUBE_RAUM.z0 - 0.4 && z < STUBE.z + stirnZ(STUBE);

/** Unterkante der Stubendecke (Welt-y). */
export const STUBE_DECKE = STUBE.y + STUBE_RAUM.hoehe;

export function erdhausDeckeCollider(): WorldStaticColliderSpec {
  const { halbX, z0, z1 } = STUBE_RAUM;
  return { kind: 'cuboid', id: 'erdhaus-decke', position: [STUBE.x, STUBE_DECKE + 0.15, STUBE.z + (z0 + z1) / 2], half: [halbX, 0.15, (z1 - z0) / 2] };
}

/** Ein Haus über der Erde: Mitte, Maße, Höhe der Traufe und des Dachs, Tür nach `tuer`. */
export interface Hof {
  id: string;
  x: number;
  z: number;
  y: number;
  w: number;
  d: number;
  wand: number;
  dach: number;
  tuer: 'o' | 'w' | 's';
  wandFarbe: string;
  dachFarbe: string;
}

const hof = (id: string, x: number, z: number, y: number, w: number, d: number, tuer: Hof['tuer'], rest: Partial<Hof> = {}): Hof => ({ id, x, z, y, w, d, tuer, wand: 2.8, dach: 2.6, wandFarbe: '#e9dcc0', dachFarbe: '#8d4a36', ...rest });

/** Lange, niedrige Höfe in Pfäffingen und das Gasthaus in Entringen. */
export const HOEFE: readonly Hof[] = [
  hof('pf-hof-1', -1598, -1601, 3, 17, 7, 's'),
  hof('pf-hof-2', -1599, -1622, 3, 15, 6.5, 's', { wandFarbe: '#e3caa0', dachFarbe: '#a25a38' }),
  hof('pf-hof-3', -1533, -1601, 3, 7, 16, 'w', { wandFarbe: '#dcd3c0' }),
  hof('mostkrug', -1619, -1737, 4, 9, 15, 'o', { wand: 3.4, dach: 3.6, wandFarbe: '#f1e3bc', dachFarbe: '#7d3f2e' }),
];

/** Die Kirche von Pfäffingen: Schiff nach Osten, Turm mit grünem Dach im Westen. */
export const AMMER_KIRCHE = { x: -1548, z: -1640, y: 3, schiff: { w: 15, d: 8.5, wand: 6, dach: 4 }, turm: { x: -1558, z: -1640, w: 5, wand: 14, spitze: 8 } } as const;
export const TURMDACH_FARBE = '#3f9a72';

/** Der kleine Haltepunkt der Ammertalbahn: Holzbahnsteig nördlich des Gleises. */
export const BAHNSTEIG = { x0: -1542, x1: -1520, z0: -1582.5, z1: -1578, y: 3 } as const;
/** Gleis: West und Ost. */
export const GLEIS = { x0: -1608, x1: -1500, z: -1575 } as const;

export const SCHLOSS = { x: -1510, z: -1795, y: 17, turm: { x: -1501, z: -1799, r: 3.2 } } as const;

export const LINDE = { x: -1567, z: -1721, y: 4, stamm: 1.2 } as const;
/** Bänke und Tische der Festwiese. */
export const FESTTISCHE: readonly (readonly [number, number])[] = [[-1562, -1735], [-1556, -1728], [-1558, -1713], [-1577, -1714]];

export interface Baum {
  x: number;
  z: number;
  art: 'apfel' | 'buche';
  g: number;
}

function obstwiese(x0: number, z0: number, x1: number, z1: number, seed: number): Baum[] {
  const out: Baum[] = [];
  for (let i = 0; x0 + i * 9 <= x1; i += 1) {
    for (let j = 0; z0 + j * 9 <= z1; j += 1) {
      if (hash2(seed, i, j) < 0.15) continue;
      out.push({ x: x0 + i * 9 + (hash2(seed + 1, i, j) - 0.5) * 3, z: z0 + j * 9 + (hash2(seed + 2, i, j) - 0.5) * 3, art: 'apfel', g: 0.85 + hash2(seed + 3, i, j) * 0.3 });
    }
  }
  return out;
}

/** Buchensaum am Rand des Regenwalds, nur auf dem neuen Land. */
function buchensaum(): Baum[] {
  const out: Baum[] = [];
  for (let z = -2100; z <= -1520; z += 6) {
    for (let x = -1800; x <= -1380; x += 3) {
      if (regenwaldTiefe(x, z) <= 0) continue;
      const bx = x - 4 - hash2(8851, x, z) * 3;
      // Nicht an Wegen, nicht am Schloss.
      if (inAmmerauen(bx, z) && linienAbstand(bx, z, AMMER_WEG) > 6 && Math.hypot(bx - SCHLOSS.x, z - SCHLOSS.z) > 26 && Math.hypot(bx - ROSECK.x, z - ROSECK.z) > 44) out.push({ x: bx, z, art: 'buche', g: 0.8 + hash2(8852, x, z) * 0.4 });
      break;
    }
  }
  return out;
}

export const BAEUME: readonly Baum[] = !NEUE_LANDSCHAFT ? [] : [
  ...obstwiese(-1674, -1760, -1648, -1716, 8853),
  ...obstwiese(-1520, -1662, -1500, -1630, 8854),
  ...obstwiese(-1650, -1622, -1632, -1590, 8855),
  ...buchensaum(),
];

/** Hecken als Linien. */
export const HECKEN: readonly (readonly [number, number, number, number])[] = [
  [-1650, -1668, -1622, -1666],
  [-1612, -1666, -1580, -1668],
  [-1644, -1712, -1610, -1708],
  [-1558, -1692, -1530, -1698],
  [-1538, -1546, -1508, -1534],
  [-1556, -1568, -1598, -1562],
  [-1682, -1760, -1682, -1712],
];

/** Zaunstücke der Vorgärten (x0, z0, x1, z1); das Törchen in der Mitte bleibt offen. */
export function vorgarten(h: Erdhaus): [number, number, number, number][] {
  if (h.offen) return [];
  const vorn = h.z + stirnZ(h) + 5.5;
  const hinten = h.z + stirnZ(h) + 0.6;
  const b = h.r + 0.5;
  return [
    [h.x - b, vorn, h.x - 1.2, vorn],
    [h.x + 1.2, vorn, h.x + b, vorn],
    [h.x - b, hinten, h.x - b, vorn],
    [h.x + b, hinten, h.x + b, vorn],
  ];
}

const KASTEN = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number): Blocker => ({ x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), from: 'ammerauen', y0, y1 });

/** Die halbe Breite der Stirnwand (Anteil der halben Breite der Kuppel). */
const kuppelBreite = (r: number): number => r * Math.sqrt(1 - (STIRN / 0.95) ** 2);

/** Alle festen Körper der Ammerauen. */
export function ammerBlocker(): Blocker[] {
  if (!NEUE_LANDSCHAFT) return [];
  const out: Blocker[] = [];
  const block = (x0: number, z0: number, x1: number, z1: number, y: number, hoch: number) => out.push(KASTEN(x0, z0, x1, z1, y - 0.5, y + hoch));
  for (const h of ERDHAEUSER) {
    const stirn = h.z + stirnZ(h);
    const b = kuppelBreite(h.r);
    if (!h.offen) block(h.x - b, h.z - h.r * 0.95, h.x + b, stirn, h.y, h.r * 0.75);
    else {
      const { halbX, z0, z1, hoehe } = STUBE_RAUM;
      const hinten = h.z + z0;
      // Rückwand, Seiten samt Erdreich, Stirnwand mit Tür.
      block(h.x - halbX - 0.5, hinten - 0.6, h.x + halbX + 0.5, hinten, h.y, hoehe + 0.5);
      block(h.x - b, hinten - 0.6, h.x - halbX, stirn, h.y, hoehe + 0.5);
      block(h.x + halbX, hinten - 0.6, h.x + b, stirn, h.y, hoehe + 0.5);
      block(h.x - halbX, h.z + z1, h.x - STUBE_TUER, stirn, h.y, hoehe + 0.5);
      block(h.x + STUBE_TUER, h.z + z1, h.x + halbX, stirn, h.y, hoehe + 0.5);
      // Die Kuppel hinter der Rückwand, sonst liefe man von hinten hinein.
      block(h.x - b, h.z - h.r * 0.95, h.x + b, hinten - 0.6, h.y, h.r * 0.75);
      // Tisch und Bett.
      block(h.x - 0.8, h.z - 1.3, h.x + 0.8, h.z + 0.3, h.y, 0.8);
      block(h.x - 3.9, h.z - 3.9, h.x - 2.3, h.z - 1.2, h.y, 0.7);
    }
    for (const [x0, z0, x1, z1] of vorgarten(h)) block(x0 - 0.1, z0 - 0.1, x1 + 0.1, z1 + 0.1, h.y, 0.9);
    if (h.fass) block(h.x + h.r * 0.75 - 0.5, stirn + 0.3, h.x + h.r * 0.75 + 0.5, stirn + 1.3, h.y, 1.1);
  }
  for (const h of HOEFE) block(h.x - h.w / 2, h.z - h.d / 2, h.x + h.w / 2, h.z + h.d / 2, h.y, h.wand + h.dach);
  const { schiff, turm } = AMMER_KIRCHE;
  block(AMMER_KIRCHE.x - schiff.w / 2, AMMER_KIRCHE.z - schiff.d / 2, AMMER_KIRCHE.x + schiff.w / 2, AMMER_KIRCHE.z + schiff.d / 2, AMMER_KIRCHE.y, schiff.wand + schiff.dach);
  block(turm.x - turm.w / 2, turm.z - turm.w / 2, turm.x + turm.w / 2, turm.z + turm.w / 2, AMMER_KIRCHE.y, turm.wand + turm.spitze);
  block(SCHLOSS.x - 6, SCHLOSS.z - 4, SCHLOSS.x + 6, SCHLOSS.z + 4, SCHLOSS.y, 9);
  block(SCHLOSS.turm.x - 2.8, SCHLOSS.turm.z - 2.8, SCHLOSS.turm.x + 2.8, SCHLOSS.turm.z + 2.8, SCHLOSS.y, 14);
  const { haus, fluegel, turm: bergfried } = ROSECK_BAU;
  const { x: rx, z: rz, y: ry } = ROSECK;
  for (const t of [haus, fluegel]) block(rx + t.x0, rz + t.z0, rx + t.x1, rz + t.z1, ry, t.wand + t.dach);
  block(rx + bergfried.x - bergfried.w / 2, rz + bergfried.z - bergfried.w / 2, rx + bergfried.x + bergfried.w / 2, rz + bergfried.z + bergfried.w / 2, ry, bergfried.wand + bergfried.spitze);
  for (const [x, z] of roseckMauer()) block(x - 1.1, z - 1.1, x + 1.1, z + 1.1, ry, 2.4);
  block(LINDE.x - LINDE.stamm, LINDE.z - LINDE.stamm, LINDE.x + LINDE.stamm, LINDE.z + LINDE.stamm, LINDE.y, 6);
  for (const [x, z] of FESTTISCHE) block(x - 1.3, z - 0.6, x + 1.3, z + 0.6, 4, 0.8);
  return out;
}

/**
 * Bauteile von Schloss Roseck relativ zur Mitte der Kuppe: Haupthaus mit Staffelgiebeln im Norden, Seitenflügel, viereckiger
 * Turm, runde Ringmauer mit Tor im Süden.
 */
export const ROSECK_BAU = {
  haus: { x0: -8, x1: 5, z0: -9, z1: -2, wand: 8.5, dach: 4 },
  fluegel: { x0: -9, x1: -4.5, z0: -2, z1: 4, wand: 5, dach: 2.4 },
  turm: { x: 7.2, z: -4.5, w: 4.4, wand: 15, spitze: 6 },
  mauer: { r: 12.5, stuecke: 36, tor: 2.2 },
} as const;

/** Die Mauerstücke als `[x, z]` ihrer Mitte (Welt); beim Tor im Süden bleibt die Mauer offen. */
export function roseckMauer(): [number, number][] {
  const { r, stuecke, tor } = ROSECK_BAU.mauer;
  const out: [number, number][] = [];
  for (let i = 0; i < stuecke; i += 1) {
    const w = (i / stuecke) * Math.PI * 2;
    const [dx, dz] = [Math.cos(w) * r, Math.sin(w) * r];
    if (dz > 0 && Math.abs(dx) < tor + 0.6) continue;
    out.push([ROSECK.x + dx, ROSECK.z + dz]);
  }
  return out;
}

/** Die Rebstöcke am Weinberg: Reihen in Bögen am West- und Südwesthang. */
export function reben(): [number, number][] {
  const out: [number, number][] = [];
  if (!NEUE_LANDSCHAFT) return out;
  for (let radius = 17; radius <= 33; radius += 4) {
    for (let w = 2; w <= 4.1; w += 1.7 / radius) {
      const [x, z] = [ROSECK.x + Math.cos(w) * radius, ROSECK.z + Math.sin(w) * radius];
      if (linienAbstand(x, z, AMMER_WEG) > 5) out.push([x, z]);
    }
  }
  return out;
}

/** Stämme der Obstbäume und Buchen: fest, auf der Höhe des Bodens. */
export function baumBlocker(boden: (x: number, z: number) => number): Blocker[] {
  return BAEUME.map(({ x, z }) => KASTEN(x - 0.3, z - 0.3, x + 0.3, z + 0.3, boden(x, z) - 0.5, boden(x, z) + 3));
}

const schild = (id: string, text: string, sub: string | undefined, x: number, z: number, drehung: number, rest: Partial<Schild> = {}): Schild => ({ id: `ammer-${id}`, text, ...(sub ? { sub } : {}), x, y: 2.3, z, drehung, breite: 3.4, hoehe: 1, stil: '#4f9d5d', ...rest });

/** Orts- und Wegschilder; `y` ist die Höhe über dem Boden. Alle außer am Gasthaus stehen auf zwei Pfosten. */
export const AMMER_SCHILDER: readonly Schild[] = !NEUE_LANDSCHAFT ? [] : [
  schild('tal', 'Ammertal', 'Nach Pfäffingen und Entringen', -1012, -990, 0),
  schild('furt', 'Pfäffingen', 'Durch die Furt', -1491, -1470, 90),
  schild('pfaeffingen', 'Pfäffingen', 'Teilort von Ammerbuch', -1542, -1564, 0),
  schild('entringen', 'Entringen', 'Teilort von Ammerbuch', -1571, -1688, 0),
  schild('hohenentringen', 'Hohenentringen', 'Hinauf zum Schloss', -1522, -1762, 0),
  schild('halt', 'Pfäffingen', 'Ammertalbahn', -1531, -1582.2, 0, { y: 2.55, breite: 3, hoehe: 0.8, stil: 'holz' }),
  schild('roseck', 'Schloss Roseck', 'Durch die Weinberge hinauf', -1462, -1497, 0),
  schild('mostkrug', 'Zum Goldenen Mostkrug', 'Gasthaus', -1614.3, -1737, 90, { y: 3.05, breite: 4.6, hoehe: 0.9, stil: 'holz', einseitig: true }),
];

/** Schornsteine, aus denen Rauch steigt, als `[x, y, z]`; die Höhe der Kuppel rechnet `ammerauenNetz.ts`. */
export const AMMER_MITTE = { x: AMMER_ORTE.entringen.x, z: AMMER_ORTE.pfaeffingen.z - 60 } as const;
