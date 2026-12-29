/*
 * Die Ammerauen: Ammerbuch als sanftes Auenland im Nordwesten, oberhalb von Tübingen. Hier stehen Lage und Form: neues
 * Land an der Küste (`kueste.ts`), Höhen, Orte, Wege und die Plätze der Erdhäuser. Die Bauten selbst stehen in
 * `../ammerauen.ts`. Reine Formeln in Metern (x nach Osten, z nach Süden), ohne three und DOM.
 */
import { linienAbstand } from '../linie';
import { seedNumber, valueNoise } from '../rng';
import { WELT_SEED } from '../spec';
import { AMMER_OBERLAUF, KOCHHART } from './heimat';
import { altesLand, ammerForm } from './kueste';
import { NEUE_LANDSCHAFT } from './landschaft';

function smooth(a: number, b: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

type Punkt = readonly [number, number];

/** Wie sehr `(x, z)` zu den neuen Auen gehört (0 bis 1): neu gewonnenes Land samt dem alten Küstensaum. */
export function auenAnteil(x: number, z: number): number {
  if (!NEUE_LANDSCHAFT) return 0;
  const form = ammerForm(x, z);
  if (form >= 60) return 0;
  const neu = smooth(-50, 20, altesLand(seedNumber(WELT_SEED), x, z));
  // Pfäffingen liegt am alten Ufer: Dort gilt die ebene Aue ganz.
  const dorf = 1 - smooth(70, 110, Math.hypot(x + 1575, z + 1608));
  return (1 - smooth(-10, 60, form)) * Math.max(neu, dorf);
}

export const inAmmerauen = (x: number, z: number): boolean => auenAnteil(x, z) > 0.5;

/** Obergrenze für den Regenwald: Er behält das alte Land bis an die frühere Küste. */
export function ammerRegenGrenze(x: number, z: number): number {
  const form = ammerForm(x, z);
  if (form >= 40) return Infinity;
  return Math.max(15 - altesLand(seedNumber(WELT_SEED), x, z), form - 40);
}

/** Die Orte; `spaeter` sind noch nicht gebaut, ihr Platz bleibt aber eben und frei. */
export const AMMER_ORTE = {
  pfaeffingen: { name: 'Pfäffingen', x: -1565, z: -1612 },
  entringen: { name: 'Entringen', x: -1580, z: -1735 },
  hohenentringen: { name: 'Schloss Hohenentringen', x: -1508, z: -1795 },
} as const;

/** Schloss Roseck auf seinem Weinberg am Fuß des Schönbuchs, über dem Ammertal; `y` ist die Höhe der Kuppe. */
export const ROSECK = { name: 'Schloss Roseck', x: -1432, z: -1548, y: 17 } as const;
/** So weit reicht der Fuß des Weinbergs. */
const ROSECK_FUSS = 40;

/** Weg vom Talweg um den Weinberg herum hinauf zum Tor im Süden. */
export const ROSECK_WEG: readonly Punkt[] = [
  [-1500, -1488],
  [-1465, -1503],
  [-1435, -1505],
  [-1411, -1516],
  [-1405, -1530],
  [-1409, -1538],
  [-1418, -1537],
  [-1425, -1533],
  [-1432, -1536],
  [-1432, -1542],
];

/** Die vier übrigen Teilorte; `y` ist die Höhe ihres ebenen Platzes. */
export const AMMER_DOERFER = {
  poltringen: { name: 'Poltringen', x: -1757, z: -1676, y: 2 },
  reusten: { name: 'Reusten', x: -1865, z: -1835, y: 3 },
  altingen: { name: 'Altingen', x: -1800, z: -2010, y: 3 },
  breitenholz: { name: 'Breitenholz', x: -1590, z: -1900, y: 3 },
} as const;

const DOERFER = Object.values(AMMER_DOERFER);

/** Der Kirchberg von Reusten: ebenes Dach in `y`, an der Südseite (`wand`) eine alte Steinbruchwand. */
export const KIRCHBERG = { x0: -1892, x1: -1842, wand: -1868, nord: -1912, y: 13 } as const;
/** Kleiner weißer Gipsbruch westlich von Altingen, gebaut wie die Wand am Kirchberg. */
export const GIPSBRUCH = { x0: -1844, x1: -1824, wand: -2024, nord: -2040, y: 7.5 } as const;
/** Der Hügel mit der Ruine Müneck über Breitenholz. */
export const MUENECK = { x: -1515, z: -1910, y: 18 } as const;

/** Weg von der Tübinger Altstadt das Ammertal hinauf, durch die Furt nach Pfäffingen und Entringen. */
export const AMMER_WEG: readonly Punkt[] = [
  [-1048, -915],
  [-1018, -990],
  [-1075, -1065],
  [-1130, -1115],
  [-1250, -1240],
  [-1370, -1362],
  [-1440, -1432],
  [-1500, -1488],
  [-1530, -1545],
  [-1548, -1582],
  [-1565, -1608],
  [-1576, -1660],
  [-1578, -1700],
  [-1592, -1735],
  [-1599, -1752],
];

/** Wege zu den vier Teilorten (nur Farbe; dort wächst nichts Wildes). */
export const DORF_WEGE: readonly (readonly Punkt[])[] = [
  // Von Pfäffingen über die Steinbrücke nach Poltringen.
  [[-1576, -1660], [-1640, -1682], [-1688, -1684], [-1708, -1684], [-1728, -1684], [-1745, -1676]],
  // Weiter durch die Furt im Kochhart nach Reusten.
  [[-1745, -1680], [-1768, -1724], [-1790, -1750], [-1794, -1778], [-1815, -1800], [-1845, -1822], [-1868, -1835]],
  // Westlich um den Kirchberg hinauf zur Ruine Kräheneck.
  [[-1868, -1835], [-1870, -1830], [-1887, -1832], [-1889, -1848], [-1905, -1860], [-1922, -1870], [-1920, -1890], [-1900, -1892], [-1880, -1888]],
  // Von Entringen nach Breitenholz und weiter nach Altingen.
  [[-1599, -1836], [-1601, -1870], [-1592, -1900], [-1640, -1930], [-1720, -1962], [-1792, -1998]],
  // Von Breitenholz hinauf zur Ruine Müneck.
  [[-1592, -1900], [-1566, -1912], [-1545, -1922], [-1528, -1918], [-1518, -1912]],
];

/** Gassen in und zwischen den Orten (nur Farbe). */
const GASSEN: readonly (readonly Punkt[])[] = [
  // Zum Gasthaus und über die Festwiese.
  [[-1592, -1735], [-1608, -1737]],
  [[-1592, -1735], [-1578, -1730]],
  // Den Wohnhügel hinauf und die drei Reihen entlang.
  [[-1599, -1752], [-1599, -1836]],
  [[-1634, -1754], [-1562, -1754]],
  [[-1630, -1778], [-1562, -1778]],
  [[-1620, -1802], [-1568, -1802]],
  // Zum Schloss.
  [[-1578, -1730], [-1530, -1752], [-1510, -1778]],
  // Zu den Erdhäusern in Pfäffingen.
  [[-1565, -1612], [-1590, -1636], [-1628, -1638]],
  [[-1590, -1636], [-1568, -1638]],
  // Hinauf nach Schloss Roseck.
  ROSECK_WEG,
  ...DORF_WEGE,
];

/** Größe eines Erdhauses: halbe Breite der Graskuppel in Metern. */
export interface Erdhaus {
  id: string;
  x: number;
  z: number;
  /** Höhe des ebenen Vorplatzes. */
  y: number;
  r: number;
  /** Farbe der Rundtür. */
  tuer: string;
  /** Man kann hineingehen. */
  offen?: boolean;
  /** Beiwerk neben dem Haus. */
  leine?: boolean;
  fass?: boolean;
}

/** Fuß des Wohnhügels von Entringen (Südrand der ersten Reihe) und seine Mitte. */
const HUEGEL = { x: -1595, z: -1752 } as const;
/** Höhen der drei Reihen. */
const REIHEN = [5, 9, 13] as const;
const BLAU = '#3d6b9e';
const ROT = '#a8473a';
const OCKER = '#c99a3f';
const BRAUN = '#7a4a2a';
const LILA = '#7a5a8e';

const haus = (id: string, x: number, z: number, y: number, r: number, tuer: string, rest: Partial<Erdhaus> = {}): Erdhaus => ({ id, x, z, y, r, tuer, ...rest });
/** Haus in Reihe `reihe` von Entringen, `dx` östlich der Hügelmitte. */
const reihe = (n: 0 | 1 | 2, id: string, dx: number, r: number, tuer: string, rest: Partial<Erdhaus> = {}): Erdhaus => haus(id, HUEGEL.x + dx, HUEGEL.z - 14 - n * 24, REIHEN[n], r, tuer, rest);

export const ERDHAEUSER: readonly Erdhaus[] = [
  reihe(0, 'en-1', -36, 4.5, OCKER, { fass: true }),
  reihe(0, 'en-2', -18, 5.5, BLAU, { leine: true }),
  reihe(0, 'en-stube', 9, 8, ROT, { offen: true, fass: true }),
  reihe(0, 'en-4', 32, 4.5, BRAUN),
  reihe(1, 'en-5', -31, 5.5, ROT),
  reihe(1, 'en-6', -11, 4.5, LILA, { leine: true }),
  reihe(1, 'en-7', 9, 4.5, OCKER),
  reihe(1, 'en-8', 29, 5.5, BLAU, { fass: true }),
  reihe(2, 'en-9', -21, 4.5, BRAUN, { fass: true }),
  reihe(2, 'en-10', 3, 4.5, BLAU),
  reihe(2, 'en-11', 22, 4.5, ROT, { leine: true }),
  haus('pf-1', -1622, -1650, 3, 5.5, ROT, { leine: true }),
  haus('pf-2', -1607, -1652, 3, 4.5, BLAU),
  haus('pf-3', -1592, -1651, 3, 4.5, OCKER, { fass: true }),
  haus('pt-1', -1747, -1660, 2, 4.5, OCKER, { fass: true }),
  haus('pt-2', -1756, -1634, 2, 5, BLAU, { leine: true }),
  haus('pt-3', -1790, -1679, 2, 4.5, ROT),
  haus('rs-1', -1877, -1842, 3, 4.5, BRAUN, { fass: true }),
  haus('rs-2', -1897, -1828, 3, 4.5, OCKER),
  haus('rs-3', -1847, -1810, 3, 5, BLAU, { leine: true }),
  haus('al-1', -1810, -2014, 3, 4.5, ROT, { leine: true }),
  haus('al-2', -1792, -2022, 3, 5, OCKER, { fass: true }),
  haus('al-3', -1774, -2012, 3, 4.5, BLAU),
  haus('bh-1', -1620, -1888, 3, 4.5, BRAUN, { fass: true }),
  haus('bh-2', -1577, -1880, 3, 4.5, LILA),
  haus('bh-3', -1614, -1933, 3, 4.5, OCKER, { leine: true }),
];

/** Kleine Kuppen: Mitte, halbe Breite oben, Fuß und Höhe. */
const KUPPEN = [
  // Wohnhügel hinter den Erdhäusern von Pfäffingen.
  { x: -1607, z: -1678, oben: 14, fuss: 31, h: 10 },
  // Schlossberg von Hohenentringen.
  { x: -1508, z: -1795, oben: 15, fuss: 48, h: 17 },
] as const;

/** Ebene Flächen: Mitte, Radius, Böschung und Höhe. */
const EBENEN = [
  { x: -1590, z: -1745, r: 62, rand: 40, y: 4 },
  { x: -1575, z: -1608, r: 56, rand: 36, y: 3 },
];

/** Höhe des Wohnhügels nach dem Abstand `v` nördlich seines Fußes. */
function stufen(v: number): number {
  if (v < 0) return mix(4, REIHEN[0], smooth(-10, 0, v));
  if (v <= 14) return REIHEN[0];
  if (v <= 24) return mix(REIHEN[0], REIHEN[1], (v - 14) / 10);
  if (v <= 38) return REIHEN[1];
  if (v <= 48) return mix(REIHEN[1], REIHEN[2], (v - 38) / 10);
  if (v <= 62) return REIHEN[2];
  return mix(REIHEN[2], 15.5, smooth(62, 74, v));
}

/** Die Stube braucht auch unter ihrer hinteren Hälfte ebenen Boden. */
const STUBE = ERDHAEUSER.find((h) => h.offen)!;

/** Höhe mit den Auen aus der Höhe `h` davor. */
export function ammerauenHoehe(seed: number, x: number, z: number, h: number): number {
  return erdreich(x, z, weinberg(x, z, doerfer(x, z, auenHoehe(seed, x, z, h))));
}

/** Die ebenen Plätze der vier Teilorte, Kirchberg, Gipsbruch und Müneck. */
function doerfer(x: number, z: number, h: number): number {
  if (!NEUE_LANDSCHAFT || x < -1980 || x > -1470 || z < -2090 || z > -1580) return h;
  let y = h;
  for (const o of DOERFER) {
    if (Math.abs(x - o.x) < 76 && Math.abs(z - o.z) < 76) y = mix(y, o.y, 1 - smooth(46, 76, Math.hypot(x - o.x, z - o.z)));
  }
  // Kirchberg: hinter der Wand sofort oben, nach Westen ein langer Hang für den Weg.
  const k = KIRCHBERG;
  const nach = (a: number, b: number) => smooth(a, b, z);
  const breit = smooth(k.x0 - 34, k.x0, x) * (1 - smooth(k.x1 - 2, k.x1 + 14, x));
  y = mix(y, k.y, breit * (1 - nach(k.wand - 3, k.wand - 1)) * nach(k.nord - 26, k.nord));
  const g = GIPSBRUCH;
  y = mix(y, g.y, smooth(g.x0 - 12, g.x0, x) * (1 - smooth(g.x1, g.x1 + 5, x)) * (1 - nach(g.wand - 3, g.wand - 1)) * nach(g.nord - 14, g.nord));
  if (MUENECK.y > y) y = mix(y, MUENECK.y, 1 - smooth(12, 46, Math.hypot(x - MUENECK.x, z - MUENECK.z)));
  return y;
}

/** Der Weinberg von Roseck: eine Kuppe, die nur anhebt; dahinter steigt der Schönbuch weiter. */
function weinberg(x: number, z: number, h: number): number {
  if (!NEUE_LANDSCHAFT || h >= ROSECK.y) return h;
  return mix(h, ROSECK.y, 1 - smooth(14, ROSECK_FUSS, Math.hypot(x - ROSECK.x, z - ROSECK.z)));
}

/**
 * Das Erdreich um die Erdhäuser: Hinter und neben jedem Haus steigt der Boden an die Kuppel, sodass nur Stirnwand, Dach und
 * Schornstein herausschauen. Vor der Stirnwand und im Innern der Stube bleibt er eben (mit einer Gitterzelle Abstand).
 */
function erdreich(x: number, z: number, h: number): number {
  if (!NEUE_LANDSCHAFT || x < -1910 || x > -1540 || z < -2045 || z > -1600) return h;
  let y = h;
  for (const e of ERDHAEUSER) {
    const [dx, dz, r] = [Math.abs(x - e.x), z - e.z, e.r];
    const [hinten, stirn] = [r * 0.95, r * 0.45];
    if (dx > r + 4.5 || dz > stirn || dz < -hinten - 8) continue;
    // Neben dem Haus reicht die Anschüttung weiter nach vorn als hinter der Stirnwand.
    const bis = mix(stirn - 2, stirn - 0.5, smooth(r * 0.88 + 0.2, r * 0.88 + 2.2, dx));
    let k = (1 - smooth(r * 0.95, r + 4.5, dx)) * smooth(-hinten - 8, -hinten * 0.75, dz) * (1 - smooth(bis - 2, bis, dz));
    if (e.offen) k *= Math.max(smooth(4.6, 6.6, dx), 1 - smooth(-7, -5, dz));
    y = Math.max(y, e.y + r * 0.55 * k);
  }
  return y;
}

function auenHoehe(seed: number, x: number, z: number, h: number): number {
  const w = auenAnteil(x, z);
  if (w <= 0) return h;
  // Sanfte Wellen von 3 bis 14 m, zum Wasser hin flach.
  let y = 3 + 10 * smooth(0.35, 0.8, valueNoise(seed + 141, x, z, 150)) + 1.6 * (valueNoise(seed + 142, x, z, 55) - 0.5);
  const fluss = Math.min(linienAbstand(x, z, AMMER_OBERLAUF), linienAbstand(x, z, KOCHHART));
  y = mix(1.8, y, smooth(12, 85, fluss));
  for (const e of EBENEN) y = mix(y, e.y, 1 - smooth(e.r, e.r + e.rand, Math.hypot(x - e.x, z - e.z)));
  for (const k of KUPPEN) y = mix(y, k.h, 1 - smooth(k.oben, k.fuss, Math.hypot(x - k.x, z - k.z)));
  const v = HUEGEL.z - z;
  const wh = (1 - smooth(46, 70, Math.abs(x - HUEGEL.x))) * smooth(-24, -8, v) * (1 - smooth(74, 128, v));
  if (wh > 0) y = mix(y, stufen(v), wh);
  const rand = Math.hypot(Math.max(Math.abs(x - STUBE.x) - 6, 0), Math.max(Math.abs(z - STUBE.z) - 5.5, 0));
  y = mix(y, STUBE.y, 1 - smooth(0, 3, rand));
  return mix(h, y, w);
}

/** Flächen der Orte: Dort wächst nichts Wildes und kein Acker. */
const ORTSFLAECHEN = [
  [-1646, -1826, -1540, -1718],
  [-1636, -1668, -1522, -1562],
  [-1532, -1818, -1486, -1772],
  // Schloss Roseck samt Weinberg.
  [-1468, -1578, -1414, -1516],
  // Poltringen, Reusten samt Kirchberg, Altingen samt Gipsbruch, Breitenholz und Müneck.
  [-1804, -1728, -1724, -1620],
  [-1910, -1915, -1832, -1800],
  [-1848, -2044, -1764, -1975],
  [-1640, -1942, -1550, -1864],
  [-1532, -1928, -1500, -1894],
] as const;

export function inAmmerOrt(x: number, z: number, rand = 0): boolean {
  if (!NEUE_LANDSCHAFT || x > -1390 + rand || x < -1930 - rand || z > -1480 + rand || z < -2045 - rand) return false;
  if (linienAbstand(x, z, ROSECK_WEG) < 3 + rand || DORF_WEGE.some((w) => linienAbstand(x, z, w) < 3 + rand)) return true;
  return ORTSFLAECHEN.some(([x0, z0, x1, z1]) => x > x0 - rand && x < x1 + rand && z > z0 - rand && z < z1 + rand);
}

/** Wo auch an steilen Stellen Gras statt Fels liegt: die Auen und der Weinberg von Roseck. */
export const ammerGruen = (x: number, z: number): boolean =>
  inAmmerauen(x, z) ||
  (NEUE_LANDSCHAFT && (Math.hypot(x - ROSECK.x, z - ROSECK.z) < ROSECK_FUSS + 2 || Math.hypot(x - MUENECK.x, z - MUENECK.z) < 48 || (x < -1470 && z < -1500 && DOERFER.some((o) => Math.hypot(x - o.x, z - o.z) < 75))));

/** Über 0: Gasse, Dorfplatz oder der Boden der Stube; Maß wie die Bodenfelder in `boden.ts`. */
export function ammerPflaster(x: number, z: number, halbeZelle: number): number {
  if (!NEUE_LANDSCHAFT || x > -1390 || x < -1940 || z > -1480 || z < -2060) return -1;
  const breit = Math.max(1.5, halbeZelle);
  let v = -1;
  for (const g of GASSEN) v = Math.max(v, (breit - linienAbstand(x, z, g)) / breit);
  const p = AMMER_ORTE.pfaeffingen;
  v = Math.max(v, (7 - Math.max(Math.abs(x - p.x), Math.abs(z - p.z))) / 2);
  v = Math.max(v, Math.min(4.3 - Math.abs(x - STUBE.x), 4.2 - Math.abs(z - STUBE.z)));
  return Math.min(1, v);
}
