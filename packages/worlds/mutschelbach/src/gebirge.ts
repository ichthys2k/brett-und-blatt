/*
 * Die Hochalb (Entwurf): ein Hochgebirge im Südwesten, zwischen Bambusbergen und Savanne. Gipfel und Grate als Formeln,
 * ebene Plätze für Stationen und Quests, Wege mit begrenzter Steigung, Schneegrenze. Rein, ohne three und DOM.
 */
import { valueNoise } from './rng';

type Punkt = readonly [x: number, z: number];

export interface Gipfel {
  name: string;
  x: number;
  z: number;
  /** Höhe über dem Vorland und Radius des Fußes (Meter). */
  h: number;
  r: number;
}

/** Der erste ist der höchste: Dort startet später die Schlittenbahn. */
export const GIPFEL: readonly Gipfel[] = [
  { name: 'Mutschelhorn', x: -1540, z: 1360, h: 430, r: 640 },
  { name: 'Südzacken', x: -1150, z: 1720, h: 300, r: 430 },
  { name: 'Nordkogel', x: -1760, z: 850, h: 270, r: 450 },
  { name: 'Vorberg', x: -1060, z: 1240, h: 190, r: 330 },
  { name: 'Seehorn', x: -1800, z: 1720, h: 250, r: 420 },
];

/** Grate zwischen den Gipfeln (Nummern in `GIPFEL`); in der Mitte hängt je ein Sattel durch. */
const GRATE: readonly (readonly [number, number])[] = [
  [0, 1],
  [0, 2],
  [0, 3],
  [0, 4],
];

export interface Platz {
  name: string;
  x: number;
  z: number;
  r: number;
  /** Höhe des ebenen Bodens. */
  y: number;
}

/** Ebene Plätze: Talstation, Bergstation und Orte für spätere Quests. */
export const PLAETZE: readonly Platz[] = [
  { name: 'Talstation', x: -990, z: 950, r: 45, y: 14 },
  { name: 'Passhöhe', x: -1190, z: 1450, r: 40, y: 125 },
  { name: 'Almwiesen', x: -1350, z: 1800, r: 90, y: 110 },
  { name: 'Gletscherkar', x: -1850, z: 1180, r: 70, y: 185 },
  { name: 'Bergstation', x: -1540, z: 1360, r: 14, y: 405 },
];

/** Ein Weg, der sich von `start` in `runden` Umläufen zur Mitte hochwindet. */
function schnecke(start: Punkt, [mx, mz]: Punkt, runden: number): Punkt[] {
  const [r0, w0] = [Math.hypot(start[0] - mx, start[1] - mz), Math.atan2(start[1] - mz, start[0] - mx)];
  const n = Math.round(runden * 20);
  return Array.from({ length: n + 1 }, (_, i): Punkt => {
    const t = i / n;
    const r = r0 * (1 - t);
    const w = w0 + t * runden * Math.PI * 2;
    return i === 0 ? start : [mx + Math.cos(w) * r, mz + Math.sin(w) * r];
  });
}

/** Wege als Stützpunkte; die Höhen ergeben sich aus dem Berg, begrenzt auf `WEG_STEIGUNG`. */
export const WEGE: readonly (readonly Punkt[])[] = [
  // Von Gönningen zur Talstation.
  [[-501, 734], [-640, 800], [-760, 900], [-880, 950], [-990, 950]],
  // Talstation zur Passhöhe.
  [[-990, 950], [-1000, 1060], [-920, 1180], [-960, 1330], [-1080, 1420], [-1190, 1450]],
  // Passhöhe in einer Schnecke um das Mutschelhorn zum Gipfel.
  schnecke([-1190, 1450], [-1540, 1360], 1.3),
  // Passhöhe zu den Almwiesen und weiter zur Savanne.
  [[-1190, 1450], [-1260, 1580], [-1250, 1720], [-1350, 1800], [-1180, 1900], [-960, 1900], [-720, 1860]],
  // Von den Bambusbergen über das Gletscherkar.
  [[-1360, 260], [-1500, 520], [-1520, 760], [-1620, 960], [-1850, 1180]],
];
export const WEG_STEIGUNG = 0.42;
/** Halbe Breite des ebenen Wegs und seines Übergangs in den Hang. */
const WEG_KERN = 4;
const WEG_RAND = 26;

/** Teiche im Vorland bleiben offen (wie `TEICHE` in `ferne.ts`). */
const SEEN: readonly (readonly [number, number, number])[] = [
  [-1190, 900, 75],
  [-930, 1700, 70],
];

/** Alles Land der Hochalb liegt in diesem Rechteck. */
export const HOCHALB_GEBIET = { x0: -2300, z0: 300, x1: -700, z1: 2250 } as const;

function smooth(a: number, b: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

const ausserhalb = (x: number, z: number, saum = 0): boolean =>
  x < HOCHALB_GEBIET.x0 - saum || x > HOCHALB_GEBIET.x1 + saum || z < HOCHALB_GEBIET.z0 - saum || z > HOCHALB_GEBIET.z1 + saum;

/** Wie stark hier gehoben werden darf: nicht zur Stadt, nicht in Trauf, Länder und Seen hinein. */
function maske(x: number, z: number): number {
  let m = smooth(1080, 1330, Math.hypot(x, z)) * (1 - smooth(-900, -720, x)) * smooth(330, 620, z);
  for (const [sx, sz, sr] of SEEN) m *= smooth(sr * 1.1, sr * 2.6, Math.hypot(x - sx, z - sz));
  return m;
}

/** Höhe des Gebirges über dem bisherigen Boden (ohne Plätze und Wege). */
export function massiv(seed: number, x: number, z: number): number {
  if (ausserhalb(x, z)) return 0;
  const m = maske(x, z);
  if (m <= 0) return 0;
  // Verzerrte Abstände, damit die Berge nicht rund sind.
  const wx = x + (valueNoise(seed + 131, x, z, 260) - 0.5) * 220 + (valueNoise(seed + 132, x, z, 80) - 0.5) * 60;
  const wz = z + (valueNoise(seed + 133, x, z, 260) - 0.5) * 220 + (valueNoise(seed + 134, x, z, 80) - 0.5) * 60;
  let h = 0;
  for (const g of GIPFEL) {
    const t = 1 - Math.hypot(wx - g.x, wz - g.z) / g.r;
    if (t > 0) h = Math.max(h, g.h * t ** 1.55);
  }
  for (const [a, b] of GRATE) {
    const [p, q] = [GIPFEL[a]!, GIPFEL[b]!];
    const [dx, dz] = [q.x - p.x, q.z - p.z];
    const s = Math.max(0, Math.min(1, ((wx - p.x) * dx + (wz - p.z) * dz) / (dx * dx + dz * dz)));
    const t = 1 - Math.hypot(wx - p.x - s * dx, wz - p.z - s * dz) / 230;
    if (t <= 0) continue;
    const kamm = (p.h + (q.h - p.h) * s) * (1 - 0.45 * Math.sin(Math.PI * s));
    h = Math.max(h, kamm * t ** 1.3);
  }
  if (h <= 0) return 0;
  // Grate und Rinnen im Fels, stärker weiter oben.
  const rinne = (n: number): number => 1 - Math.abs(2 * n - 1);
  const fels = (rinne(valueNoise(seed + 135, x, z, 120)) - 0.6) * 0.22 + (rinne(valueNoise(seed + 136, x, z, 44)) - 0.6) * 0.07;
  h *= 1 + fels;
  // Schichtstufen wie an der Alb: abwechselnd Kalkwand und sanftere Stufe.
  if (h > 45) {
    const stufe = h / STUFE_H + (valueNoise(seed + 137, x, z, 210) - 0.5) * 0.5;
    const t = stufe - Math.floor(stufe);
    h += (smooth(0.4, 0.95, t) - t) * STUFE_H * 0.5 * smooth(45, 90, h);
  }
  return h * m;
}

/** Höhe einer Kalkschicht (Meter). */
const STUFE_H = 58;

/** Liegt `(x, z)` in der Hochalb (auf ihren Hängen)? */
export const inHochalb = (seed: number, x: number, z: number): boolean => massiv(seed, x, z) > 20;

/** Kalkfels schaut heraus: an steilen Flanken und als Bänder rund um die Berge. */
export function kalkFrei(seed: number, x: number, z: number, h: number, steil: number): boolean {
  if (steil > 0.85) return true;
  if (steil < 0.45 || h < 45) return false;
  const band = h / STUFE_H + (valueNoise(seed + 137, x, z, 210) - 0.5) * 0.5;
  return band - Math.floor(band) > 0.55;
}

export interface Zinne {
  x: number;
  z: number;
  breite: number;
  hoehe: number;
  dreh: number;
  variante: number;
}

/** Freistehende Kalkfelsen an den Flanken, mit Abstand zu Wegen und Plätzen; `hoehe` ist die Geländehöhe des Spiels. */
export function hochalbZinnen(seed: number, hoehe: (x: number, z: number) => number, raster = 70): Zinne[] {
  const out: Zinne[] = [];
  const { x0, z0, x1, z1 } = HOCHALB_GEBIET;
  for (let i = 0; x0 + i * raster < x1; i += 1) {
    for (let j = 0; z0 + j * raster < z1; j += 1) {
      const w = (k: number): number => Math.abs(Math.sin((i * 127.1 + j * 311.7 + k * 74.7) * 0.9898) * 43758.5453) % 1;
      const [x, z] = [x0 + (i + w(1)) * raster, z0 + (j + w(2)) * raster];
      if (w(3) > 0.55 || massiv(seed, x, z) < 45 || hochwegDistance(x, z) < 22) continue;
      if (PLAETZE.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + 20)) continue;
      const steil = Math.hypot(hoehe(x + 4, z) - hoehe(x - 4, z), hoehe(x, z + 4) - hoehe(x, z - 4)) / 8;
      if (steil < 0.6) continue;
      // Die Breitseite zeigt hangabwärts.
      const dreh = Math.atan2(hoehe(x - 4, z) - hoehe(x + 4, z), hoehe(x, z - 4) - hoehe(x, z + 4));
      out.push({ x, z, breite: 10 + w(4) * 16, hoehe: 10 + w(5) * 22, dreh, variante: Math.floor(w(6) * 4) });
    }
  }
  return out;
}

/** Berg samt ebenen Plätzen, noch ohne Wege. */
function mitPlaetzen(seed: number, x: number, z: number, h: number): number {
  let y = h + massiv(seed, x, z);
  for (const p of PLAETZE) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < p.r * 3) y += (p.y - y) * (1 - smooth(p.r, p.r * 3, d));
  }
  return y;
}

interface Stueck {
  ax: number;
  az: number;
  ay: number;
  bx: number;
  bz: number;
  by: number;
}

const netze = new Map<number, readonly Stueck[]>();

/** Die Wege mit ihren Höhen: je Weg in kurze Stücke geteilt und von beiden Seiten auf die größte Steigung begrenzt. */
function wegNetz(seed: number, grund: (x: number, z: number) => number, kreuzt: Kreuzung): readonly Stueck[] {
  let netz = netze.get(seed);
  if (netz) return netz;
  const out: Stueck[] = [];
  for (const weg of WEGE) {
    const punkte: [number, number][] = [];
    for (let i = 0; i + 1 < weg.length; i += 1) {
      const [ax, az] = weg[i]!;
      const [bx, bz] = weg[i + 1]!;
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 20));
      for (let k = i === 0 ? 0 : 1; k <= n; k += 1) punkte.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
    }
    const y = punkte.map(([x, z]) => Math.max(0.6, mitPlaetzen(seed, x, z, grund(x, z))));
    // Auf den Plätzen liegt der Weg genau auf ihrer Höhe.
    const fest = punkte.map(([x, z]) => PLAETZE.find((p) => Math.hypot(x - p.x, z - p.z) <= p.r));
    fest.forEach((p, k) => p && (y[k] = p.y));
    // Wo der Weg die Schlittenbahn quert, liegt er auf ihrer Höhe.
    const quert = punkte.map(([x, z]) => kreuzt(x, z));
    quert.forEach((h, k) => h !== null && (y[k] = h));
    for (let lauf = 0; lauf < 2; lauf += 1) {
      for (let k = 1; k < y.length; k += 1) {
        const i = lauf === 0 ? k : y.length - 1 - k;
        const j = lauf === 0 ? i - 1 : i + 1;
        if (fest[i] || quert[i] !== null) continue;
        const lang = Math.hypot(punkte[i]![0] - punkte[j]![0], punkte[i]![1] - punkte[j]![1]);
        y[i] = Math.max(y[j]! - WEG_STEIGUNG * lang, Math.min(y[j]! + WEG_STEIGUNG * lang, y[i]!));
      }
    }
    for (let i = 0; i + 1 < punkte.length; i += 1) out.push({ ax: punkte[i]![0], az: punkte[i]![1], ay: y[i]!, bx: punkte[i + 1]![0], bz: punkte[i + 1]![1], by: y[i + 1]! });
  }
  netze.set(seed, (netz = out));
  return netz;
}

/** Abstand zum nächsten Weg der Hochalb in Metern (weit weg `Infinity`), ohne Höhen. */
export function hochwegDistance(x: number, z: number): number {
  if (ausserhalb(x, z, 260)) return Infinity;
  let best = Infinity;
  for (const weg of WEGE) {
    for (let i = 0; i + 1 < weg.length; i += 1) {
      const [ax, az] = weg[i]!;
      const [bx, bz] = weg[i + 1]!;
      const [dx, dz] = [bx - ax, bz - az];
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      best = Math.min(best, Math.hypot(x - ax - t * dx, z - az - t * dz));
    }
  }
  return best;
}

/** Höhe der Schlittenbahn an Stellen, wo ein Weg auf ihr liegt, sonst `null`. */
export type Kreuzung = (x: number, z: number) => number | null;

/** Der Berg samt Plätzen ohne Wege: darauf wird die Schlittenbahn geplant. */
export function bergHoehe(seed: number, x: number, z: number, grund: (x: number, z: number) => number): number {
  const h = grund(x, z);
  return ausserhalb(x, z, 260) || Math.hypot(x, z) <= 960 ? h : mitPlaetzen(seed, x, z, h);
}

/** Höhe mit der Hochalb aus der Höhe davor; außerhalb genau `grund(x, z)`. */
export function gebirgsHoehe(seed: number, x: number, z: number, grund: (x: number, z: number) => number, kreuzt: Kreuzung = () => null): number {
  const h = grund(x, z);
  if (ausserhalb(x, z, 260) || Math.hypot(x, z) <= 960) return h;
  let y = mitPlaetzen(seed, x, z, h);
  if (hochwegDistance(x, z) >= WEG_RAND) return y;
  let best = Infinity;
  let weg = y;
  for (const s of wegNetz(seed, grund, kreuzt)) {
    if (Math.abs(x - s.ax) > WEG_RAND + 20 || Math.abs(z - s.az) > WEG_RAND + 20) continue;
    const [dx, dz] = [s.bx - s.ax, s.bz - s.az];
    const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz)));
    const d = Math.hypot(x - s.ax - t * dx, z - s.az - t * dz);
    if (d < best) {
      best = d;
      weg = s.ay + (s.by - s.ay) * t;
    }
  }
  if (best < WEG_RAND) y += (weg - y) * (1 - smooth(WEG_KERN, WEG_RAND, best)) * smooth(960, 1010, Math.hypot(x, z));
  // Die Bergstation bleibt eben, auch wo die Schnecke dicht unter ihr vorbeiführt.
  const oben = PLAETZE.find((p) => p.name === 'Bergstation')!;
  const d = Math.hypot(x - oben.x, z - oben.z);
  if (d < oben.r * 2) y += (oben.y - y) * (1 - smooth(oben.r, oben.r * 2, d));
  return y;
}

/** Ab hier etwa liegt Schnee (Meter), mit ausgefranstem Rand. */
export const SCHNEEGRENZE = 160;

/** Schneedecke 0..1: oben geschlossen, an sehr steilen Wänden schaut der Fels heraus. */
export function schneeAnteil(x: number, z: number, h: number, steil = 0): number {
  if (h < SCHNEEGRENZE - 50 || ausserhalb(x, z)) return 0;
  const grenze = SCHNEEGRENZE + (valueNoise(4721, x, z, 70) - 0.5) * 60 + (valueNoise(4722, x, z, 21) - 0.5) * 18;
  return smooth(grenze - 18, grenze + 18, h) * (1 - 0.85 * smooth(1.35, 2.4, steil));
}
