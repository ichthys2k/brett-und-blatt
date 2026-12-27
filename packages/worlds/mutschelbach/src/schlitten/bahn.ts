/*
 * Die Schlittenbahn vom Mutschelhorn zur Talstation: Mittellinie, Höhenprofil, Kurvenwände und Schanzen. Rein, ohne three
 * und DOM. Lage auf der Bahn: `s` Meter ab dem Start, `d` Meter quer zur Fahrtrichtung (rechts positiv).
 */
import { abtasten, profil, SCHRITT, type Stuetze } from './linie';

export const STUETZEN: readonly Stuetze[] = [
  [-1540, 1356], [-1548, 1496], [-1612, 1484], [-1600, 1274], [-1462, 1186], [-1374, 1180], [-1191, 1320], [-1096, 1260],
  [-1105, 1206], [-1177, 1190], [-1322, 1133], [-1401, 1052], [-1446, 1027], [-1477, 954], [-1412, 925], [-1272, 1090],
  [-1101, 1042], [-1075, 980], [-1058, 892], [-1017, 874], [-990, 905], [-990, 950],
];
const OBEN = 405;
const UNTEN = 14;
/** Halbe Breite der ebenen Fahrbahn; dahinter beginnt die Wand. */
export const BREITE = 6;
/** Für diese Geschwindigkeit (m/s) sind die Kurven überhöht. */
const AUSLEGUNG = 21;
export const SCHANZE_LANG = 14;
export const SCHANZE_HOCH = 1.7;

export interface BahnPunkt {
  x: number;
  z: number;
  y: number;
  /** Fahrtrichtung in der Ebene (Länge 1). */
  tx: number;
  tz: number;
  /** Krümmung (1/m), rechtsherum positiv. */
  k: number;
}

export interface Bahn {
  punkte: readonly BahnPunkt[];
  laenge: number;
  /** Absprungkanten in Metern ab dem Start. */
  schanzen: readonly number[];
}

export function baueBahn(boden: (x: number, z: number) => number): Bahn {
  const linie = abtasten(STUETZEN);
  const hoehen = profil(linie.map(([x, z]) => boden(x, z)), OBEN, UNTEN);
  const n = linie.length;
  const bei = (i: number): [number, number] => linie[Math.max(0, Math.min(n - 1, i))]!;
  const richtung = linie.map((_, i) => {
    const [a, b] = [bei(i - 2), bei(i + 2)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l] as const;
  });
  const roh = richtung.map((_, i) => {
    const [ax, az] = richtung[Math.max(0, i - 1)]!;
    const [bx, bz] = richtung[Math.min(n - 1, i + 1)]!;
    return Math.atan2(ax * bz - az * bx, ax * bx + az * bz) / (2 * SCHRITT);
  });
  const punkte = linie.map(([x, z], i): BahnPunkt => {
    let [sum, k] = [0, 0];
    for (let j = Math.max(0, i - 5); j <= Math.min(n - 1, i + 5); j += 1) {
      sum += roh[j]!;
      k += 1;
    }
    return { x, z, y: hoehen[i]!, tx: richtung[i]![0], tz: richtung[i]![1], k: sum / k };
  });
  const laenge = (n - 1) * SCHRITT;
  // Schanzen auf die geradesten Stücke, gut verteilt.
  const schanzen: number[] = [];
  const krumm = (s: number): number => {
    let m = 0;
    for (let q = s - SCHANZE_LANG; q <= s + 36; q += SCHRITT) m = Math.max(m, Math.abs(punkte[Math.round(q / SCHRITT)]?.k ?? 1));
    return m;
  };
  const kandidaten = Array.from({ length: Math.floor((laenge - 260) / 6) }, (_, i) => 140 + i * 6).sort((a, b) => krumm(a) - krumm(b));
  for (const s of kandidaten) {
    if (schanzen.length >= 5 || krumm(s) > 1 / 45) break;
    if (schanzen.every((t) => Math.abs(t - s) > 220)) schanzen.push(s);
  }
  return { punkte, laenge, schanzen: schanzen.sort((a, b) => a - b) };
}

/** Der Punkt der Mittellinie bei `s`, zwischen den Abtastpunkten gemittelt. */
export function punktBei(bahn: Bahn, s: number): BahnPunkt {
  const f = Math.max(0, Math.min(bahn.punkte.length - 1.001, s / SCHRITT));
  const i = Math.floor(f);
  const t = f - i;
  const [a, b] = [bahn.punkte[i]!, bahn.punkte[i + 1]!];
  const m = (p: number, q: number): number => p + (q - p) * t;
  return { x: m(a.x, b.x), z: m(a.z, b.z), y: m(a.y, b.y), tx: m(a.tx, b.tx), tz: m(a.tz, b.tz), k: m(a.k, b.k) };
}

/**
 * Wie weit die Ränder bei `s` aufgebaut sind (0 bis 1): Am Start liegt die Bahn offen, damit dort niemand zu Fuß unter
 * dem Schnee steckt und die Kamera frei bleibt.
 */
export const wallAnteil = (s: number): number => Math.max(0, Math.min(1, (s - 18) / 42));

/** Höhe und Querneigung (dy/dd) der Fahrfläche bei `(s, d)`. */
export function flaeche(bahn: Bahn, s: number, d: number): { y: number; quer: number } {
  const p = punktBei(bahn, s);
  let y = p.y;
  let quer = 0;
  // Kurvenwand: außen steigt die Bahn an, je enger und schneller, desto steiler.
  const auf = wallAnteil(s);
  const neigung = auf * Math.max(-1.1, Math.min(1.1, (p.k * AUSLEGUNG * AUSLEGUNG) / 9.81));
  const aussen = -Math.sign(neigung) * d + BREITE * 0.5;
  if (aussen > 0 && neigung !== 0) {
    y += (Math.abs(neigung) * aussen * aussen) / (2 * BREITE);
    quer += (-Math.sign(neigung) * Math.abs(neigung) * aussen) / BREITE;
  }
  // Schneewälle an beiden Rändern.
  const rand = Math.abs(d) - BREITE;
  if (rand > 0) {
    y += auf * rand * rand * 0.45;
    quer += auf * Math.sign(d) * rand * 0.9;
  }
  for (const k of bahn.schanzen) {
    const t = (s - (k - SCHANZE_LANG)) / SCHANZE_LANG;
    if (t > 0 && t <= 1 && Math.abs(d) < BREITE) y += SCHANZE_HOCH * t * t;
  }
  return { y, quer };
}

/** Ort in der Welt zu `(s, d)`. */
export function weltOrt(bahn: Bahn, s: number, d: number): [x: number, z: number] {
  const p = punktBei(bahn, s);
  const l = Math.hypot(p.tx, p.tz) || 1;
  return [p.x - (p.tz / l) * d, p.z + (p.tx / l) * d];
}

/** Halbe Breite des ebenen Betts unter der Bahn und Reichweite der Böschung. */
const BETT = 11;
const BOESCHUNG = 34;
/** So nah an der Bahn liegt ein querender Weg auf ihrer Höhe. */
const QUERUNG = 18;
/** So tief liegt der Berg unter der Fahrfläche. */
const TIEFER = 0.9;

/** Höhe des Betts, wo `(x, z)` darauf liegt (für querende Wege), sonst `null`. */
export function bettHoehe(bahn: Bahn): (x: number, z: number) => number | null {
  return (x, z) => {
    let [best, y] = [QUERUNG, 0];
    for (const p of bahn.punkte) {
      if (Math.abs(x - p.x) >= best || Math.abs(z - p.z) >= best) continue;
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < best) [best, y] = [d, p.y - TIEFER];
    }
    return best < QUERUNG ? y : null;
  };
}

/** Gräbt die Bahn in den Berg: unter ihr ein ebenes Bett, daneben eine Böschung. */
export function graber(bahn: Bahn): (x: number, z: number, h: number) => number {
  const zelle = BOESCHUNG;
  const raster = new Map<string, BahnPunkt[]>();
  let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of bahn.punkte) {
    const key = `${Math.floor(p.x / zelle)},${Math.floor(p.z / zelle)}`;
    const liste = raster.get(key);
    if (liste) liste.push(p);
    else raster.set(key, [p]);
    [x0, z0, x1, z1] = [Math.min(x0, p.x - BOESCHUNG), Math.min(z0, p.z - BOESCHUNG), Math.max(x1, p.x + BOESCHUNG), Math.max(z1, p.z + BOESCHUNG)];
  }
  // Am Start liegt der Boden bündig unter der Fahrfläche, hinter dem Start als ebener Absprungplatz: Sonst stünde man
  // dort zu Fuß unter dem Schnee der Bahn.
  const anfang = bahn.punkte.slice(0, 26);
  const amStart = (x: number, z: number, h: number): number => {
    let [best, y, s] = [Infinity, 0, 0];
    for (let i = 0; i + 1 < anfang.length; i += 1) {
      const [a, b] = [anfang[i]!, anfang[i + 1]!];
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
      const d = Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
      if (d < best) [best, y, s] = [d, a.y + (b.y - a.y) * t, (i + t) * SCHRITT];
    }
    const quer = Math.min(1, Math.max(0, (best - BETT) / 6));
    const laengs = Math.min(1, Math.max(0, (s - 45) / 25));
    const anteil = (1 - quer) * (1 - laengs);
    return anteil > 0 ? h + (y - 0.15 - h) * anteil : h;
  };
  const berg = (x: number, z: number, h: number): number => {
    if (x < x0 || x > x1 || z < z0 || z > z1) return h;
    const [i, j] = [Math.floor(x / zelle), Math.floor(z / zelle)];
    // Gewichtetes Mittel der nahen Bahnpunkte: So gibt es zwischen zwei Kehren keine Stufe.
    let [best, sum, gewicht] = [Infinity, 0, 0];
    for (let a = i - 1; a <= i + 1; a += 1) {
      for (let b = j - 1; b <= j + 1; b += 1) {
        for (const p of raster.get(`${a},${b}`) ?? []) {
          const d = Math.hypot(x - p.x, z - p.z);
          if (d >= BOESCHUNG) continue;
          const w = 1 / (d * d * d * d + 1);
          best = Math.min(best, d);
          sum += p.y * w;
          gewicht += w;
        }
      }
    }
    if (best >= BOESCHUNG) return h;
    const t = Math.min(1, Math.max(0, (best - BETT) / (BOESCHUNG - BETT)));
    return h + (sum / gewicht - TIEFER - h) * (1 - t * t * (3 - 2 * t));
  };
  return (x, z, h) => amStart(x, z, berg(x, z, h));
}

/** Schnelle Prüfung „liegt `(x, z)` näher als etwa `abstand` Meter an der Bahn?“, etwa damit dort nichts wächst. */
export function bahnNaehe(bahn: Bahn, abstand: number): (x: number, z: number) => boolean {
  const zellen = new Set<number>();
  const zelle = 4;
  const key = (i: number, j: number): number => i * 100000 + j;
  const r = Math.ceil(abstand / zelle);
  for (const p of bahn.punkte) {
    const [i, j] = [Math.round(p.x / zelle), Math.round(p.z / zelle)];
    for (let a = -r; a <= r; a += 1) for (let b = -r; b <= r; b += 1) if ((a * a + b * b) * zelle * zelle <= abstand * abstand) zellen.add(key(i + a, j + b));
  }
  return (x, z) => zellen.has(key(Math.round(x / zelle), Math.round(z / zelle)));
}
