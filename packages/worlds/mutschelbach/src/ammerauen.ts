/*
 * Die Bauten der Ammerauen als Daten: Erdhäuser (Lage in `geo/ammerauen.ts`), Kirche und Höfe in Pfäffingen, Gasthaus,
 * Festwiese und Schloss in Entringen, dazu Bäume, Zäune, Hecken, feste Körper und Schilder. Gezeichnet wird alles aus
 * `ammerauenNetz.ts`, ohne fremde Modelle. Rein, ohne three und DOM.
 */
import type { WorldStaticColliderSpec } from '@brett-und-blatt/physik3d/character';
import { AMMER_DOERFER, AMMER_ORTE, AMMER_WEG, DORF_WEGE, ERDHAEUSER, GIPSBRUCH, KIRCHBERG, MUENECK, ROSECK, inAmmerauen, type Erdhaus } from './geo/ammerauen';
import { linienAbstand } from './linie';
import { NEUE_LANDSCHAFT } from './geo/landschaft';
import { regenwaldTiefe } from './geo/tuebingen';
import { hash2 } from './rng';
import type { Schild } from './schilder';
import type { Blocker } from './spec';

export { AMMER_DOERFER, AMMER_ORTE, ERDHAEUSER, GIPSBRUCH, KIRCHBERG, MUENECK, ROSECK, type Erdhaus } from './geo/ammerauen';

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

/** Die Stephanuskirche von Poltringen: dunkles Schieferdach (grün ist nur Pfäffingen). */
export const STEPHANUS = { x: -1775, z: -1655, y: 2, schiff: { w: 13, d: 8, wand: 5.5, dach: 3.5 }, turm: { x: -1784, z: -1655, w: 4.5, wand: 13, spitze: 6 } } as const;
/** Wasserschloss Poltringen: Insel (halbe Seite `insel`) im Teich (halbe Seite `teich`), Holzsteg im Süden. */
export const WASSERSCHLOSS = { x: -1777, z: -1706, y: 2, insel: 6.5, teich: 11, steg: 1.2 } as const;
/** Die Mühle an der Ammer: Haus und Achse des Wasserrads; `quer` zeigt vom Fluss weg. */
export const MUEHLE_POLTRINGEN = { haus: { x: -1735.5, z: -1707, y: 2, w: 6, d: 6 }, rad: { x: -1731, y: 1.3, z: -1709.5, r: 2.6 }, quer: [-0.866, 0.5] } as const;
/** Kellertüren in der gelben Wand am Kirchberg (x). */
export const KELLER = [-1882, -1866, -1851] as const;
/** Die Sammelstube in Breitenholz: vorn (Süden) offen. */
export const SAMMELSTUBE = { x: -1566, z: -1900, y: 3, w: 8, d: 6, wand: 3 } as const;
/** Werkschuppen der Holzwerker: Mitte und Maße. */
export const SCHUPPEN = [
  { x: -1608, z: -1901, w: 8, d: 5 },
  { x: -1578, z: -1930, w: 7, d: 5 },
] as const;
/** Holzstapel `[x, z]`, je 4 m lang in x. */
export const HOLZSTAPEL = [[-1620, -1902], [-1609, -1891], [-1579, -1937]] as const;
/** Mauerreste der Ruinen: `[x, z, breit, tief, hoch]` relativ zum Boden. */
export const RUINEN: readonly (readonly [number, number, number, number, number])[] = [
  // Kräheneck auf dem Kirchberg.
  [-1870, -1896, 9, 1.2, 3.4],
  [-1874.5, -1891, 1.2, 9, 2.2],
  [-1858, -1897, 4, 4, 6.5],
  [-1862, -1887, 5, 1.1, 1.4],
  // Müneck über Breitenholz.
  [-1515, -1916, 10, 1.2, 4],
  [-1509, -1911, 1.2, 8, 3],
  [-1521, -1908, 1.2, 5, 1.8],
  [-1509, -1917, 4, 4, 7],
];
/** Gemüsebeete in Altingen: `[x0, z0, x1, z1]`. */
export const BEETE: readonly (readonly [number, number, number, number])[] = [
  [-1826, -2000, -1800, -1978],
  [-1787, -1997, -1776, -1978],
];
/** Bienenstöcke in Altingen. */
export const BIENEN: readonly (readonly [number, number])[] = [[-1772, -1990], [-1770, -1990], [-1768, -1990], [-1766, -1990], [-1764, -1990]];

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
      if (inAmmerauen(bx, z) && linienAbstand(bx, z, AMMER_WEG) > 6 && Math.hypot(bx - SCHLOSS.x, z - SCHLOSS.z) > 26 && Math.hypot(bx - ROSECK.x, z - ROSECK.z) > 44 && Math.hypot(bx - MUENECK.x, z - MUENECK.z) > 30 && DORF_WEGE.every((w) => linienAbstand(bx, z, w) > 4)) out.push({ x: bx, z, art: 'buche', g: 0.8 + hash2(8852, x, z) * 0.4 });
      break;
    }
  }
  return out;
}

export const BAEUME: readonly Baum[] = !NEUE_LANDSCHAFT ? [] : [
  ...obstwiese(-1674, -1760, -1648, -1716, 8853),
  ...obstwiese(-1520, -1662, -1500, -1630, 8854),
  ...obstwiese(-1650, -1622, -1632, -1590, 8855),
  ...obstwiese(-1762, -2036, -1744, -1996, 8856),
  ...obstwiese(-1800, -1975, -1765, -1962, 8857),
  ...obstwiese(-1920, -1822, -1902, -1800, 8858),
  ...obstwiese(-1738, -1640, -1720, -1618, 8859),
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
  [-1800, -1626, -1764, -1624],
  [-1842, -1968, -1826, -1968],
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
  const k = STEPHANUS;
  block(k.x - k.schiff.w / 2, k.z - k.schiff.d / 2, k.x + k.schiff.w / 2, k.z + k.schiff.d / 2, k.y, k.schiff.wand + k.schiff.dach);
  block(k.turm.x - k.turm.w / 2, k.turm.z - k.turm.w / 2, k.turm.x + k.turm.w / 2, k.turm.z + k.turm.w / 2, k.y, k.turm.wand + k.turm.spitze);
  // Teich rundum (nur der Steg bleibt frei) und das Schloss auf der Insel.
  const w = WASSERSCHLOSS;
  block(w.x - w.teich, w.z - w.teich, w.x + w.teich, w.z - w.insel, w.y, 1.2);
  block(w.x - w.teich, w.z - w.insel, w.x - w.insel, w.z + w.insel, w.y, 1.2);
  block(w.x + w.insel, w.z - w.insel, w.x + w.teich, w.z + w.insel, w.y, 1.2);
  block(w.x - w.teich, w.z + w.insel, w.x - w.steg, w.z + w.teich, w.y, 1.2);
  block(w.x + w.steg, w.z + w.insel, w.x + w.teich, w.z + w.teich, w.y, 1.2);
  block(w.x - 4.5, w.z - 4.5, w.x + 4.5, w.z + 3, w.y, 8);
  const m = MUEHLE_POLTRINGEN.haus;
  block(m.x - m.w / 2, m.z - m.d / 2, m.x + m.w / 2, m.z + m.d / 2, m.y, 7);
  // Die Steinbruchwände und das Geländer der Aussicht.
  for (const [s, y0, hoch] of [[KIRCHBERG, 3, KIRCHBERG.y - 3], [GIPSBRUCH, 3, GIPSBRUCH.y - 3]] as const) block(s.x0, s.wand - 3, s.x1, s.wand + 0.4, y0, hoch);
  block(KIRCHBERG.x0, KIRCHBERG.wand - 4.1, KIRCHBERG.x1, KIRCHBERG.wand - 3.7, KIRCHBERG.y, 1.1);
  for (const [x, z, bw, bt] of RUINEN) block(x - bw / 2, z - bt / 2, x + bw / 2, z + bt / 2, z < -1905 && x > -1600 ? MUENECK.y : KIRCHBERG.y, 3);
  // Sammelstube: Rückwand und Seiten; vorn geht man hinein.
  const st = SAMMELSTUBE;
  block(st.x - st.w / 2, st.z - st.d / 2, st.x + st.w / 2, st.z - st.d / 2 + 1, st.y, st.wand);
  for (const s of [-1, 1]) block(st.x + (s * st.w) / 2 - 0.3, st.z - st.d / 2, st.x + (s * st.w) / 2 + 0.3, st.z + st.d / 2, st.y, st.wand);
  for (const s of SCHUPPEN) block(s.x - s.w / 2, s.z - s.d / 2, s.x + s.w / 2, s.z - s.d / 2 + 2, 3, 2.6);
  for (const [x, z] of HOLZSTAPEL) block(x - 2, z - 0.8, x + 2, z + 0.8, 3, 1.3);
  for (const [x, z] of BIENEN) block(x - 0.5, z - 0.5, x + 0.5, z + 0.5, 3, 1.2);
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
  schild('poltringen', 'Poltringen', 'Teilort von Ammerbuch', -1691, -1692, 0),
  schild('reusten', 'Reusten', 'Teilort von Ammerbuch', -1838, -1812, 0),
  schild('altingen', 'Altingen', 'Teilort von Ammerbuch', -1786, -1993, 0),
  schild('breitenholz', 'Breitenholz', 'Teilort von Ammerbuch', -1596, -1878, 0),
  schild('kraeheneck', 'Kräheneck', 'Aussicht vom Kirchberg', -1876, -1883, 0),
  schild('mueneck', 'Müneck', 'Ruine am Schönbuchrand', -1526, -1924, 0),
  schild('sammelstube', 'Sammelstube', 'Kuriositäten', -1566, -1896.4, 0, { y: 2.55, breite: 3.4, hoehe: 0.65, stil: 'holz', einseitig: true }),
  schild('mostkrug', 'Zum Goldenen Mostkrug', 'Gasthaus', -1614.3, -1737, 90, { y: 3.05, breite: 4.6, hoehe: 0.9, stil: 'holz', einseitig: true }),
];

/** Schornsteine, aus denen Rauch steigt, als `[x, y, z]`; die Höhe der Kuppel rechnet `ammerauenNetz.ts`. */
export const AMMER_MITTE = { x: AMMER_ORTE.entringen.x, z: AMMER_ORTE.pfaeffingen.z - 60 } as const;
