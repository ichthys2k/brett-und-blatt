/*
 * Das Modell des Greifs (#2409): ein Netz mit Gelenken (SkinnedMesh), ganz aus Code gebaut, keine Fremddateien. Ein Greif
 * ist ein Zeichenaufruf. Vorne Adler (Federkragen, Hakenschnabel, Klauen), hinten Löwe (Pranken, Schweif mit Quaste), große
 * Flügel aus einzelnen Federn, Sattel für die Figur und dahinter ein Körbchen fürs Begleittier.
 *
 * Fußpunkt im Ursprung, Blick nach +z, +x ist die linke Seite. In der Grundstellung sind die Flügel ausgebreitet; die
 * angelegten Flügel sind eine zweite Form (Morph „gefaltet“), zwischen beiden wird übergeblendet.
 */
import { Bone, BufferGeometry, Color, Float32BufferAttribute, Skeleton, SkinnedMesh, Uint16BufferAttribute, Vector3, type Material } from 'three';

type V = [number, number, number];

/** Gelenke: Name → [Elternteil, Lage im Modell]. Alle stehen ungedreht, Drehungen gelten also in Modellachsen. */
const GELENKE = {
  wurzel: [null, [0, 0, 0]],
  rumpf: ['wurzel', [0, 1.05, 0]],
  hals1: ['rumpf', [0, 1.28, 0.68]],
  hals2: ['hals1', [0, 1.58, 0.94]],
  kopf: ['hals2', [0, 1.84, 1.12]],
  kiefer: ['kopf', [0, 1.82, 1.36]],
  schweif1: ['rumpf', [0, 1.14, -0.95]],
  schweif2: ['schweif1', [0, 1.02, -1.42]],
  schweif3: ['schweif2', [0, 1.04, -1.86]],
  armL: ['rumpf', [0.4, 1.36, 0.3]],
  unterarmL: ['armL', [1.3, 1.36, 0.3]],
  handL: ['unterarmL', [2.3, 1.36, 0.3]],
  armR: ['rumpf', [-0.4, 1.36, 0.3]],
  unterarmR: ['armR', [-1.3, 1.36, 0.3]],
  handR: ['unterarmR', [-2.3, 1.36, 0.3]],
  vornL: ['rumpf', [0.3, 1.02, 0.52]],
  vornUntenL: ['vornL', [0.33, 0.52, 0.6]],
  vornR: ['rumpf', [-0.3, 1.02, 0.52]],
  vornUntenR: ['vornR', [-0.33, 0.52, 0.6]],
  hintenL: ['rumpf', [0.33, 1.05, -0.66]],
  hintenUntenL: ['hintenL', [0.36, 0.52, -0.92]],
  hintenR: ['rumpf', [-0.33, 1.05, -0.66]],
  hintenUntenR: ['hintenR', [-0.36, 0.52, -0.92]],
} as const satisfies Record<string, readonly [string | null, V]>;

export type Gelenk = keyof typeof GELENKE;
export const GELENK_NAMEN = Object.keys(GELENKE) as Gelenk[];
const index = (g: Gelenk): number => GELENK_NAMEN.indexOf(g);

/** Wo Figur (auf dem Sattel) und Begleittier (im Körbchen) sitzen, je Fußpunkt im Modell; beide wippen mit dem Rumpf. */
export const SITZ: V = [0, 0.98, 0.04];
export const TIERSITZ: V = [0, 1.45, -0.74];

const FELL = '#c08a45';
const FELL_HELL = '#dcae68';
const FELL_DUNKEL = '#7a4f27';
const CREME = '#f6ecd6';
const WEISS = '#fffaf0';
const GOLD = '#e8a93c';
const SCHWINGE = '#8a5a30';
const SPITZE = '#3f2a1a';
const SCHNABEL = '#f2b23a';
const SCHNABEL_DUNKEL = '#b9741f';
const LEDER = '#5a3420';

interface Punkt {
  p: V;
  /** Morph-Lage (angelegte Flügel); fehlt sie, bewegt sich der Punkt dabei nicht. */
  f?: V;
  farbe: string;
  /** Bis zu zwei Gelenke mit Anteilen. */
  g: [number, number, number, number];
}

class Netz {
  readonly ecken: Punkt[] = [];
  readonly dreiecke: number[] = [];

  ecke(e: Punkt): number {
    return this.ecken.push(e) - 1;
  }

  dreieck(a: number, b: number, c: number): void {
    this.dreiecke.push(a, b, c);
  }

  viereck(a: number, b: number, c: number, d: number): void {
    this.dreieck(a, b, c);
    this.dreieck(a, c, d);
  }
}

const an = (g: Gelenk): Punkt['g'] => [index(g), 1, 0, 0];
const zwischen = (a: Gelenk, b: Gelenk, t: number): Punkt['g'] => [index(a), 1 - t, index(b), t];

interface Ring {
  p: V;
  rx: number;
  ry: number;
  farbe: string;
  /** Farbe an der Unterseite (Bauch). */
  unten?: string;
  g: Punkt['g'];
}

/** Ein glatter Schlauch durch Ringe; Enden mit Radius 0 laufen spitz zu. */
function schlauch(n: Netz, ringe: readonly Ring[], seiten: number): void {
  const start = ringe.map((r, i) => {
    const vor = ringe[Math.max(0, i - 1)]!.p;
    const nach = ringe[Math.min(ringe.length - 1, i + 1)]!.p;
    const achse = new Vector3(nach[0] - vor[0], nach[1] - vor[1], nach[2] - vor[2]).normalize();
    const quer = Math.abs(achse.x) > 0.9 ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0);
    const hoch = new Vector3().crossVectors(achse, quer).normalize();
    // „hoch“ zeigt immer nach oben bzw. vorn, damit die Bauchfarbe unten liegt.
    if (hoch.y < -1e-3 || (Math.abs(hoch.y) <= 1e-3 && hoch.z < 0)) hoch.negate();
    const seite = new Vector3().crossVectors(hoch, achse).normalize();
    const anfang = n.ecken.length;
    for (let k = 0; k < seiten; k += 1) {
      const w = (k / seiten) * Math.PI * 2;
      const c = Math.cos(w) * r.rx;
      const s = Math.sin(w) * r.ry;
      n.ecke({
        p: [r.p[0] + seite.x * c + hoch.x * s, r.p[1] + seite.y * c + hoch.y * s, r.p[2] + seite.z * c + hoch.z * s],
        farbe: r.unten && Math.sin(w) < -0.35 ? r.unten : r.farbe,
        g: r.g,
      });
    }
    return anfang;
  });
  for (let i = 0; i + 1 < ringe.length; i += 1) {
    for (let k = 0; k < seiten; k += 1) {
      const m = (k + 1) % seiten;
      const [a, b] = [start[i]!, start[i + 1]!];
      // Richtung so, dass die Außenseite vorne ist.
      n.viereck(a + k, b + k, b + m, a + m);
    }
  }
}

/** Ein flaches Blatt (Feder, Ohr, Kralle): Wurzel, zwei Flanken, Spitze. */
function blatt(n: Netz, wurzel: V, spitze: V, breite: V, farbe: string, spitzfarbe: string, g: Punkt['g'], gefaltet?: readonly [V, V, V, V]): void {
  const mitte = (t: number, s: number): V => [wurzel[0] + (spitze[0] - wurzel[0]) * t + breite[0] * s, wurzel[1] + (spitze[1] - wurzel[1]) * t + breite[1] * s, wurzel[2] + (spitze[2] - wurzel[2]) * t + breite[2] * s];
  const a = n.ecke({ p: wurzel, ...(gefaltet ? { f: gefaltet[0] } : {}), farbe, g });
  const b = n.ecke({ p: mitte(0.62, 0.5), ...(gefaltet ? { f: gefaltet[1] } : {}), farbe, g });
  const c = n.ecke({ p: spitze, ...(gefaltet ? { f: gefaltet[2] } : {}), farbe: spitzfarbe, g });
  const d = n.ecke({ p: mitte(0.62, -0.5), ...(gefaltet ? { f: gefaltet[3] } : {}), farbe, g });
  n.viereck(a, b, c, d);
}

/** Ein Quader um `p` mit den Halbmaßen `h`. */
function quader(n: Netz, p: V, h: V, farbe: string, g: Punkt['g']): void {
  const e = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => n.ecke({ p: [p[0] + (i & 1 ? h[0] : -h[0]), p[1] + (i & 2 ? h[1] : -h[1]), p[2] + (i & 4 ? h[2] : -h[2])], farbe, g }));
  const q = (a: number, b: number, c: number, d: number) => n.viereck(e[a]!, e[b]!, e[c]!, e[d]!);
  q(0, 2, 3, 1);
  q(4, 5, 7, 6);
  q(0, 4, 6, 2);
  q(1, 3, 7, 5);
  q(2, 6, 7, 3);
  q(0, 1, 5, 4);
}

/* ---------- Flügel ---------- */

const SPANNE = 3.5;

/** Vorderkante des Flügels: `u` von der Schulter (0) zur Spitze (1). */
function kante(seite: 1 | -1, u: number): V {
  return [seite * (0.4 + u * SPANNE), 1.36 + Math.sin(u * Math.PI) * 0.06, 0.3 + Math.sin(u * Math.PI * 0.95) * 0.34 - u * u * 0.3];
}

/**
 * Angelegt liegt der Flügel an der Flanke: `u` läuft nach hinten, `c` (0 Vorderkante, sonst Richtung Federspitze) nach
 * unten und hinten.
 */
function angelegt(seite: 1 | -1, u: number, c: number, schicht: number): V {
  const x = 0.46 + Math.sin(Math.min(1, u * 1.1) * Math.PI) * 0.08 + schicht - u * u * 0.3;
  return [seite * (x + Math.sin(Math.min(1, c) * Math.PI) * 0.05), 1.56 - c * 0.5 - u * 0.1 + Math.sin(u * Math.PI) * 0.14, 0.72 - u * 1.75 - c * 0.66];
}

/** Gelenkanteile eines Flügelpunkts bei `u`: an den Gelenken weich. */
function fluegelGewicht(seite: 1 | -1, u: number): Punkt['g'] {
  const [a, b, c]: [Gelenk, Gelenk, Gelenk] = seite > 0 ? ['armL', 'unterarmL', 'handL'] : ['armR', 'unterarmR', 'handR'];
  const misch = (mitte: number) => Math.max(0, Math.min(1, (u - mitte) / 0.1 + 0.5));
  const [e1, e2] = [0.9 / SPANNE, 1.9 / SPANNE];
  return u < (e1 + e2) / 2 ? zwischen(a, b, misch(e1)) : zwischen(b, c, misch(e2));
}

function fluegel(n: Netz, seite: 1 | -1, fein: boolean): void {
  // Knochen mit Daunen: ein Schlauch entlang der Vorderkante.
  const stufen = fein ? 12 : 7;
  const anfang = n.ecken.length;
  const rund = fein ? 6 : 4;
  for (let i = 0; i <= stufen; i += 1) {
    const u = i / stufen;
    const [x, y, z] = kante(seite, u);
    const r = 0.13 * (1 - u * 0.75);
    for (let k = 0; k < rund; k += 1) {
      const w = (k / rund) * Math.PI * 2 * seite;
      const f = angelegt(seite, u, 0, 0.02);
      n.ecke({ p: [x, y + Math.sin(w) * r, z + Math.cos(w) * r], f: [f[0], f[1] + Math.sin(w) * r, f[2] + Math.cos(w) * r], farbe: u > 0.7 ? SCHWINGE : CREME, g: fluegelGewicht(seite, u) });
    }
  }
  for (let i = 0; i < stufen; i += 1) {
    for (let k = 0; k < rund; k += 1) {
      const m = (k + 1) % rund;
      const [a, b] = [anfang + i * rund, anfang + (i + 1) * rund];
      n.viereck(a + k, a + m, b + m, b + k);
    }
  }
  /** Eine Reihe Federn. `versatz` hebt sie über die darunter. */
  const reihe = (anzahl: number, von: number, bis: number, laenge: (u: number) => number, breite: number, versatz: number, farbe: (i: number) => string, spitze: (i: number) => string, schicht: number) => {
    for (let i = 0; i < anzahl; i += 1) {
      const u = von + ((bis - von) * (i + 0.5)) / anzahl;
      const [x, y, z] = kante(seite, u);
      // Außen fächern die Handschwingen auf.
      const auf = Math.max(0, (u - 0.6) / 0.4);
      const winkel = auf * auf * 1.35 + u * 0.16;
      const l = laenge(u);
      const wurzel: V = [x, y + versatz, z - 0.03];
      const ende: V = [x + seite * Math.sin(winkel) * l, y + versatz - 0.05 - auf * 0.02, z - Math.cos(winkel) * l];
      const quer: V = [seite * Math.cos(winkel) * breite, 0.012, Math.sin(winkel) * breite];
      // Angelegt: Wurzel an der Flanke, Federspitze schräg nach hinten unten.
      const w = angelegt(seite, u, schicht * 0.5, 0.03 + versatz);
      const s = angelegt(seite, Math.min(1.12, u + l * 0.28), schicht * 0.5 + l * 0.45, 0.03 + versatz);
      const b = Math.min(breite, 0.2) * 0.5;
      const seitlich = (t: number, v: number): V => [w[0] + (s[0] - w[0]) * t, w[1] + (s[1] - w[1]) * t + v, w[2] + (s[2] - w[2]) * t];
      blatt(n, wurzel, ende, quer, farbe(i), spitze(i), fluegelGewicht(seite, u), [w, seitlich(0.62, b), s, seitlich(0.62, -b)]);
    }
  };
  const zahl = fein ? 1 : 0.6;
  reihe(Math.round(22 * zahl), 0.02, 0.86, (u) => 1.35 + Math.max(0, u - 0.55) * 0.9, 0.24 / Math.sqrt(zahl), 0, (i) => (i % 2 ? SCHWINGE : FELL_DUNKEL), () => SPITZE, 1);
  // Die „Finger“: einzeln stehende Handschwingen an der Spitze, leicht nach oben gebogen.
  const finger = fein ? 7 : 5;
  for (let i = 0; i < finger; i += 1) {
    const q = i / (finger - 1);
    const u = 0.86 + q * 0.14;
    const [x, y, z] = kante(seite, u);
    const winkel = 0.55 + q * 0.95;
    const l = 1.75 - Math.abs(q - 0.55) * 0.5;
    const wurzel: V = [x, y + 0.005 * i, z - 0.03];
    const ende: V = [x + seite * Math.sin(winkel) * l, y + 0.1 + q * 0.1, z - Math.cos(winkel) * l];
    const quer: V = [seite * Math.cos(winkel) * 0.15, 0.012, Math.sin(winkel) * 0.15];
    const w = angelegt(seite, u, 0.5, 0.03);
    const s = angelegt(seite, Math.min(1.12, u + l * 0.22), 0.5 + l * 0.4, 0.03);
    const seitlich = (t: number, v: number): V => [w[0] + (s[0] - w[0]) * t, w[1] + (s[1] - w[1]) * t + v, w[2] + (s[2] - w[2]) * t];
    blatt(n, wurzel, ende, quer, i % 2 ? SCHWINGE : FELL_DUNKEL, SPITZE, fluegelGewicht(seite, u), [w, seitlich(0.62, 0.05), s, seitlich(0.62, -0.05)]);
  }
  reihe(Math.round(18 * zahl), 0.02, 0.92, (u) => 0.82 - u * 0.14, 0.26 / Math.sqrt(zahl), 0.035, (i) => (i % 2 ? FELL : SCHWINGE), () => GOLD, 0.55);
  reihe(Math.round(14 * zahl), 0.02, 0.84, (u) => 0.46 - u * 0.1, 0.28 / Math.sqrt(zahl), 0.07, (i) => (i % 2 ? CREME : GOLD), () => CREME, 0.2);
}

/* ---------- Körper ---------- */

function koerper(n: Netz, fein: boolean): void {
  const seiten = fein ? 14 : 8;
  const rumpf = an('rumpf');
  schlauch(
    n,
    [
      { p: [0, 1.12, -1.06], rx: 0.02, ry: 0.02, farbe: FELL, g: rumpf },
      { p: [0, 1.11, -0.96], rx: 0.27, ry: 0.28, farbe: FELL, unten: FELL_HELL, g: rumpf },
      { p: [0, 1.08, -0.7], rx: 0.42, ry: 0.42, farbe: FELL, unten: FELL_HELL, g: rumpf },
      { p: [0, 1.06, -0.3], rx: 0.37, ry: 0.36, farbe: FELL, unten: FELL_HELL, g: rumpf },
      { p: [0, 1.08, 0.1], rx: 0.43, ry: 0.42, farbe: FELL, unten: CREME, g: rumpf },
      { p: [0, 1.11, 0.46], rx: 0.48, ry: 0.49, farbe: CREME, unten: WEISS, g: rumpf },
      { p: [0, 1.2, 0.74], rx: 0.37, ry: 0.41, farbe: CREME, unten: WEISS, g: rumpf },
      { p: [0, 1.3, 0.92], rx: 0.02, ry: 0.02, farbe: CREME, g: rumpf },
    ],
    seiten,
  );
  // Hals.
  schlauch(
    n,
    [
      { p: [0, 1.14, 0.56], rx: 0.33, ry: 0.33, farbe: CREME, g: rumpf },
      { p: [0, 1.38, 0.76], rx: 0.25, ry: 0.26, farbe: CREME, unten: WEISS, g: an('hals1') },
      { p: [0, 1.6, 0.94], rx: 0.2, ry: 0.21, farbe: WEISS, g: an('hals2') },
      { p: [0, 1.8, 1.07], rx: 0.18, ry: 0.19, farbe: WEISS, g: zwischen('hals2', 'kopf', 0.6) },
      { p: [0, 1.9, 1.14], rx: 0.02, ry: 0.02, farbe: WEISS, g: an('kopf') },
    ],
    seiten,
  );
  // Federkragen in zwei Lagen.
  for (const [lage, anzahl, z, y, r, g] of [
    [0, fein ? 18 : 9, 0.8, 1.32, 0.34, 'rumpf'],
    [1, fein ? 14 : 8, 0.92, 1.56, 0.22, 'hals1'],
  ] as const) {
    for (let i = 0; i < anzahl; i += 1) {
      const w = ((i + lage * 0.5) / anzahl) * Math.PI * 2;
      const [c, s] = [Math.cos(w), Math.sin(w)];
      const wurzel: V = [c * r * 0.82, y + s * r * 0.62 + lage * 0.02, z - s * r * 0.55];
      const ende: V = [c * (r + 0.16), y + s * (r + 0.12) * 0.7 - 0.14, z - s * r * 0.55 - 0.36];
      blatt(n, wurzel, ende, [-s * 0.16, c * 0.16, 0], i % 2 ? CREME : WEISS, lage ? WEISS : GOLD, an(g));
    }
  }
  // Kopf, Stirnschopf, Ohren.
  const kopf = an('kopf');
  schlauch(
    n,
    [
      { p: [0, 1.85, 0.9], rx: 0.02, ry: 0.02, farbe: WEISS, g: kopf },
      { p: [0, 1.87, 0.99], rx: 0.2, ry: 0.21, farbe: WEISS, g: kopf },
      { p: [0, 1.89, 1.14], rx: 0.25, ry: 0.245, farbe: WEISS, unten: CREME, g: kopf },
      { p: [0, 1.87, 1.3], rx: 0.2, ry: 0.19, farbe: WEISS, unten: CREME, g: kopf },
      { p: [0, 1.85, 1.41], rx: 0.12, ry: 0.12, farbe: SCHNABEL, g: kopf },
    ],
    seiten,
  );
  for (const s of [1, -1] as const) {
    blatt(n, [s * 0.13, 2.04, 1.1], [s * 0.27, 2.3, 0.86], [s * 0.13, -0.03, 0.05], FELL, SPITZE, kopf);
    blatt(n, [s * 0.09, 2.08, 1.13], [s * 0.11, 2.18, 0.78], [s * 0.09, 0, 0], CREME, GOLD, kopf);
    // Augenbraue, Auge (bernsteinfarben) und Pupille, dazu ein Glanzpunkt.
    blatt(n, [s * 0.16, 1.98, 1.34], [s * 0.27, 2.0, 1.1], [0, 0.07, 0], FELL_DUNKEL, FELL_DUNKEL, kopf);
    quader(n, [s * 0.215, 1.925, 1.27], [0.022, 0.048, 0.055], '#f5a316', kopf);
    quader(n, [s * 0.235, 1.925, 1.285], [0.012, 0.028, 0.028], '#1b130c', kopf);
    quader(n, [s * 0.248, 1.942, 1.298], [0.004, 0.009, 0.009], WEISS, kopf);
  }
  // Hakenschnabel und Unterschnabel (öffnet sich beim Ruf).
  schlauch(
    n,
    [
      { p: [0, 1.87, 1.34], rx: 0.13, ry: 0.12, farbe: SCHNABEL, g: kopf },
      { p: [0, 1.875, 1.52], rx: 0.095, ry: 0.105, farbe: SCHNABEL, g: kopf },
      { p: [0, 1.84, 1.66], rx: 0.062, ry: 0.078, farbe: SCHNABEL, g: kopf },
      { p: [0, 1.76, 1.73], rx: 0.03, ry: 0.038, farbe: SCHNABEL_DUNKEL, g: kopf },
      { p: [0, 1.69, 1.71], rx: 0.004, ry: 0.004, farbe: SPITZE, g: kopf },
    ],
    fein ? 10 : 6,
  );
  const kiefer = an('kiefer');
  schlauch(
    n,
    [
      { p: [0, 1.79, 1.34], rx: 0.1, ry: 0.05, farbe: SCHNABEL_DUNKEL, g: kiefer },
      { p: [0, 1.775, 1.5], rx: 0.065, ry: 0.035, farbe: SCHNABEL_DUNKEL, g: kiefer },
      { p: [0, 1.775, 1.62], rx: 0.004, ry: 0.004, farbe: SCHNABEL_DUNKEL, g: kiefer },
    ],
    fein ? 8 : 5,
  );
}

function beine(n: Netz, fein: boolean): void {
  const seiten = fein ? 10 : 6;
  for (const s of [1, -1] as const) {
    const seite = s > 0 ? 'L' : 'R';
    const [vo, vu, ho, hu] = [`vorn${seite}`, `vornUnten${seite}`, `hinten${seite}`, `hintenUnten${seite}`] as const;
    // Vorne: befiederte „Hose“, gelber Lauf, Fänge.
    schlauch(
      n,
      [
        { p: [s * 0.27, 1.14, 0.5], rx: 0.16, ry: 0.2, farbe: CREME, g: an('rumpf') },
        { p: [s * 0.32, 0.86, 0.54], rx: 0.16, ry: 0.18, farbe: CREME, g: an(vo) },
        { p: [s * 0.33, 0.55, 0.6], rx: 0.085, ry: 0.095, farbe: CREME, g: zwischen(vo, vu, 0.5) },
        { p: [s * 0.33, 0.45, 0.62], rx: 0.07, ry: 0.07, farbe: SCHNABEL, g: an(vu) },
        { p: [s * 0.33, 0.11, 0.66], rx: 0.062, ry: 0.066, farbe: SCHNABEL, g: an(vu) },
      ],
      seiten,
    );
    for (const [dx, dz] of [[-0.14, 0.24], [0, 0.3], [0.14, 0.24], [0, -0.2]] as const) {
      const zeh: V = [s * 0.33 + dx, 0.06, 0.66 + dz];
      schlauch(
        n,
        [
          { p: [s * 0.33, 0.12, 0.66], rx: 0.055, ry: 0.05, farbe: SCHNABEL, g: an(vu) },
          { p: zeh, rx: 0.038, ry: 0.038, farbe: SCHNABEL, g: an(vu) },
        ],
        fein ? 6 : 4,
      );
      blatt(n, [zeh[0], zeh[1] + 0.03, zeh[2]], [zeh[0] + dx * 0.4, 0, zeh[2] + Math.sign(dz) * 0.11], [0.045, 0, 0], SPITZE, SPITZE, an(vu));
    }
    // Hinten: Löwenschenkel, Sprunggelenk, Pranke.
    schlauch(
      n,
      [
        { p: [s * 0.24, 1.22, -0.6], rx: 0.18, ry: 0.24, farbe: FELL, g: an('rumpf') },
        { p: [s * 0.36, 0.92, -0.66], rx: 0.18, ry: 0.24, farbe: FELL, g: an(ho) },
        { p: [s * 0.36, 0.54, -0.91], rx: 0.1, ry: 0.11, farbe: FELL, g: zwischen(ho, hu, 0.5) },
        { p: [s * 0.36, 0.28, -0.9], rx: 0.085, ry: 0.09, farbe: FELL, g: an(hu) },
        { p: [s * 0.36, 0.09, -0.8], rx: 0.11, ry: 0.1, farbe: FELL_HELL, g: an(hu) },
      ],
      seiten,
    );
    schlauch(
      n,
      [
        { p: [s * 0.36, 0.1, -0.94], rx: 0.02, ry: 0.02, farbe: FELL_HELL, g: an(hu) },
        { p: [s * 0.36, 0.1, -0.8], rx: 0.15, ry: 0.1, farbe: FELL_HELL, g: an(hu) },
        { p: [s * 0.36, 0.08, -0.62], rx: 0.14, ry: 0.08, farbe: FELL_HELL, g: an(hu) },
        { p: [s * 0.36, 0.06, -0.53], rx: 0.02, ry: 0.02, farbe: FELL_DUNKEL, g: an(hu) },
      ],
      seiten,
    );
  }
}

function schweif(n: Netz, fein: boolean): void {
  const seiten = fein ? 9 : 5;
  schlauch(
    n,
    [
      { p: [0, 1.15, -0.95], rx: 0.11, ry: 0.11, farbe: FELL, g: an('schweif1') },
      { p: [0, 1.04, -1.2], rx: 0.08, ry: 0.08, farbe: FELL, g: an('schweif1') },
      { p: [0, 1.02, -1.42], rx: 0.07, ry: 0.07, farbe: FELL, g: zwischen('schweif1', 'schweif2', 0.5) },
      { p: [0, 1.01, -1.65], rx: 0.062, ry: 0.062, farbe: FELL, g: an('schweif2') },
      { p: [0, 1.04, -1.86], rx: 0.058, ry: 0.058, farbe: FELL, g: zwischen('schweif2', 'schweif3', 0.5) },
      { p: [0, 1.1, -2.08], rx: 0.055, ry: 0.055, farbe: FELL, g: an('schweif3') },
    ],
    seiten,
  );
  const q = an('schweif3');
  schlauch(
    n,
    [
      { p: [0, 1.09, -2.04], rx: 0.05, ry: 0.05, farbe: FELL_DUNKEL, g: q },
      { p: [0, 1.15, -2.24], rx: 0.17, ry: 0.19, farbe: FELL_DUNKEL, g: q },
      { p: [0, 1.22, -2.46], rx: 0.11, ry: 0.12, farbe: SPITZE, g: q },
      { p: [0, 1.3, -2.66], rx: 0.004, ry: 0.004, farbe: SPITZE, g: q },
    ],
    seiten,
  );
}

function sattel(n: Netz, decke: string, fein: boolean): void {
  const g = an('rumpf');
  // Decke in der Farbe der Heimatstation, darunter fällt sie über die Flanken.
  const bogen = fein ? 10 : 6;
  for (const [z0, z1, r, farbe] of [[-0.36, 0.34, 0.015, decke], [-0.29, 0.27, 0.045, LEDER], [-0.96, -0.52, 0.02, decke]] as const) {
    const anfang = n.ecken.length;
    const hinten = z1 < -0.4;
    for (let i = 0; i <= bogen; i += 1) {
      const w = -0.25 + (i / bogen) * (Math.PI + 0.5);
      for (const z of [z0, z1]) {
        const dick = hinten ? 0.42 : 0.41;
        n.ecke({ p: [Math.cos(w) * (dick + r), 1.09 + Math.sin(w) * (dick + r), z], farbe: i === 0 || i === bogen ? GOLD : farbe, g });
      }
    }
    for (let i = 0; i < bogen; i += 1) n.viereck(anfang + i * 2, anfang + i * 2 + 1, anfang + i * 2 + 3, anfang + i * 2 + 2);
  }
  // Sattelknauf und Lehne.
  quader(n, [0, 1.57, 0.3], [0.09, 0.07, 0.045], LEDER, g);
  quader(n, [0, 1.66, 0.31], [0.035, 0.035, 0.035], GOLD, g);
  quader(n, [0, 1.56, -0.34], [0.24, 0.07, 0.04], LEDER, g);
  // Bauchgurt und Brustgurt.
  for (const [z, r] of [[0.04, 0.445], [-0.74, 0.455]] as const) {
    const anfang = n.ecken.length;
    const k = fein ? 16 : 10;
    for (let i = 0; i <= k; i += 1) {
      const w = (i / k) * Math.PI * 2;
      for (const dz of [-0.035, 0.035]) n.ecke({ p: [Math.cos(w) * r, 1.075 + Math.sin(w) * r, z + dz], farbe: LEDER, g });
    }
    for (let i = 0; i < k; i += 1) n.viereck(anfang + i * 2, anfang + i * 2 + 1, anfang + i * 2 + 3, anfang + i * 2 + 2);
  }
  // Körbchen fürs Begleittier: Boden mit Kissen und niedriger Rand.
  quader(n, [0, 1.495, -0.74], [0.27, 0.035, 0.25], '#a5733c', g);
  quader(n, [0, 1.535, -0.74], [0.22, 0.012, 0.2], decke, g);
  for (const s of [1, -1] as const) {
    quader(n, [s * 0.28, 1.58, -0.74], [0.028, 0.075, 0.27], '#c99a58', g);
    quader(n, [0, s > 0 ? 1.56 : 1.6, -0.74 + s * 0.26], [0.27, s > 0 ? 0.055 : 0.095, 0.028], '#c99a58', g);
  }
  // Satteltaschen mit Schnalle.
  for (const s of [1, -1] as const) {
    quader(n, [s * 0.47, 0.96, -0.36], [0.075, 0.15, 0.17], '#8a5a30', g);
    quader(n, [s * 0.552, 1.0, -0.36], [0.012, 0.035, 0.035], GOLD, g);
  }
}

function baueNetz(decke: string, fein: boolean): Netz {
  const n = new Netz();
  koerper(n, fein);
  beine(n, fein);
  schweif(n, fein);
  sattel(n, decke, fein);
  fluegel(n, 1, fein);
  fluegel(n, -1, fein);
  return n;
}

function geometrie(n: Netz): BufferGeometry {
  const pos: number[] = [];
  const falt: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const gew: number[] = [];
  const c = new Color();
  for (const e of n.ecken) {
    pos.push(...e.p);
    falt.push(...(e.f ?? e.p));
    c.set(e.farbe);
    col.push(c.r, c.g, c.b);
    idx.push(e.g[0], e.g[2], 0, 0);
    gew.push(e.g[1], e.g[3], 0, 0);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.setAttribute('skinIndex', new Uint16BufferAttribute(idx, 4));
  g.setAttribute('skinWeight', new Float32BufferAttribute(gew, 4));
  g.setIndex(n.dreiecke);
  g.computeVertexNormals();
  const zweite = new BufferGeometry();
  zweite.setAttribute('position', new Float32BufferAttribute(falt, 3));
  zweite.setIndex(n.dreiecke);
  zweite.computeVertexNormals();
  g.morphAttributes.position = [zweite.getAttribute('position')];
  g.morphAttributes.normal = [zweite.getAttribute('normal')];
  zweite.dispose();
  return g;
}

/** Die Form eines Greifs; `fein` mit mehr Federn und runderen Körperteilen (nicht für VR und kleine Geräte). */
export function greifGeometrie(decke: string, fein: boolean): BufferGeometry {
  return geometrie(baueNetz(decke, fein));
}

export interface GreifKoerper {
  mesh: SkinnedMesh;
  gelenke: Record<Gelenk, Bone>;
}

/** Ein Greif mit eigenem Gerüst; Form und Material dürfen geteilt sein. */
export function greifKoerper(geo: BufferGeometry, material: Material): GreifKoerper {
  const gelenke = {} as Record<Gelenk, Bone>;
  for (const name of GELENK_NAMEN) {
    const [eltern, p] = GELENKE[name];
    const b = new Bone();
    b.name = name;
    const e = eltern ? GELENKE[eltern as Gelenk][1] : [0, 0, 0];
    b.position.set(p[0] - e[0]!, p[1] - e[1]!, p[2] - e[2]!);
    gelenke[name] = b;
    if (eltern) gelenke[eltern as Gelenk].add(b);
  }
  const mesh = new SkinnedMesh(geo, material);
  mesh.add(gelenke.wurzel);
  mesh.updateMatrixWorld(true);
  mesh.bind(new Skeleton(GELENK_NAMEN.map((n) => gelenke[n])));
  mesh.updateMorphTargets();
  mesh.frustumCulled = false;
  return { mesh, gelenke };
}

/** Lage eines Sitzpunkts im Modell relativ zum Rumpfgelenk (er wippt mit ihm). */
export function amRumpf(punkt: V): V {
  const r = GELENKE.rumpf[1];
  return [punkt[0] - r[0], punkt[1] - r[1], punkt[2] - r[2]];
}
