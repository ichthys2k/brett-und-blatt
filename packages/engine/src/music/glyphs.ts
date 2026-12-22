/*
 * Notenzeichen als eigene SVG-Pfade (#2006), kein Notenschrift-Font. Einheit ist der Abstand zweier Notenlinien (1 = ein Zwischenraum), die
 * y-Achse zeigt wie im SVG nach unten. Geschwungene Zeichen entstehen wie mit der Feder: eine Mittellinie mit wechselnder Strichbreite
 * (`brush`), daraus rechnet der Code einmal beim Laden den Umriss.
 */

/** Punkt der Mittellinie: x, y, Strichbreite. */
type Nib = readonly [number, number, number];
type Pt = [number, number];

const n = (x: number): string => String(Math.round(x * 1000) / 1000 + 0);

/** Geglätteter Punkt (zentripetaler Catmull-Rom) zwischen p1 und p2. */
function spline(p0: Nib, p1: Nib, p2: Nib, p3: Nib, t: number): [number, number, number] {
  const knot = (a: Nib, b: Nib) => Math.max(1e-4, Math.hypot(b[0] - a[0], b[1] - a[1]) ** 0.5);
  const t1 = knot(p0, p1);
  const t2 = t1 + knot(p1, p2);
  const t3 = t2 + knot(p2, p3);
  const s = t1 + (t2 - t1) * t;
  const mix = (a: readonly number[], b: readonly number[], ta: number, tb: number) => a.map((v, i) => ((tb - s) * v + (s - ta) * b[i]!) / (tb - ta));
  const a1 = mix(p0, p1, 0, t1);
  const a2 = mix(p1, p2, t1, t2);
  const a3 = mix(p2, p3, t2, t3);
  const b1 = mix(a1, a2, 0, t2);
  const b2 = mix(a2, a3, t1, t3);
  return mix(b1, b2, t1, t2) as [number, number, number];
}

/** Umriss eines Federstrichs durch die Punkte, als geschlossener Pfad. */
function brush(nibs: readonly Nib[], per = 7): string {
  const ext = (a: Nib, b: Nib): Nib => [2 * a[0] - b[0], 2 * a[1] - b[1], a[2]];
  const pts: [number, number, number][] = [];
  for (let i = 0; i + 1 < nibs.length; i++) {
    const p0 = nibs[i - 1] ?? ext(nibs[i]!, nibs[i + 1]!);
    const p3 = nibs[i + 2] ?? ext(nibs[i + 1]!, nibs[i]!);
    for (let k = 0; k < per; k++) pts.push(spline(p0, nibs[i]!, nibs[i + 1]!, p3, k / per));
  }
  pts.push([...nibs[nibs.length - 1]!]);
  const left: Pt[] = [];
  const right: Pt[] = [];
  pts.forEach(([x, y, w], i) => {
    const a = pts[Math.max(0, i - 1)]!;
    const b = pts[Math.min(pts.length - 1, i + 1)]!;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = (-(b[1] - a[1]) / len) * (w / 2);
    const ny = ((b[0] - a[0]) / len) * (w / 2);
    left.push([x + nx, y + ny]);
    right.push([x - nx, y - ny]);
  });
  return `M${[...right, ...left.reverse()].map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}Z`;
}

/** Ellipse als Pfad, um `deg` Grad gedreht. */
function ellipse(cx: number, cy: number, rx: number, ry: number, deg = 0, reverse = false): string {
  const a = (deg * Math.PI) / 180;
  const [dx, dy] = [Math.cos(a) * rx, Math.sin(a) * rx];
  const sweep = reverse ? 0 : 1;
  return `M${n(cx - dx)} ${n(cy - dy)}A${rx} ${ry} ${deg} 1 ${sweep} ${n(cx + dx)} ${n(cy + dy)}A${rx} ${ry} ${deg} 1 ${sweep} ${n(cx - dx)} ${n(cy - dy)}Z`;
}
const disc = (cx: number, cy: number, r: number): string => ellipse(cx, cy, r, r);
const quad = (...p: Pt[]): string => `M${p.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}Z`;

/** Violinschlüssel; Ursprung auf der g-Linie (zweite von unten). */
const trebleClef = brush([
  [0.03, 0.46, 0.05], [-0.33, 0.22, 0.13], [-0.4, -0.22, 0.17], [-0.05, -0.66, 0.24], [0.5, -0.66, 0.34], [0.95, -0.15, 0.36],
  [0.86, 0.5, 0.27], [0.3, 0.96, 0.16], [-0.4, 0.94, 0.2], [-1.05, 0.45, 0.36], [-1.22, -0.3, 0.42], [-0.9, -1.15, 0.38],
  [-0.25, -1.95, 0.32], [0.32, -2.7, 0.32], [0.52, -3.45, 0.28], [0.4, -4.1, 0.2], [0.18, -4.3, 0.08], [-0.12, -3.95, 0.12],
  [-0.28, -3.2, 0.15], [-0.2, -2.3, 0.15], [0.06, -0.9, 0.14], [0.36, 0.7, 0.14], [0.52, 1.7, 0.14], [0.36, 2.35, 0.14],
  [-0.1, 2.58, 0.13], [-0.52, 2.42, 0.12], [-0.7, 2.1, 0.08],
], 8) + disc(-0.45, 1.98, 0.32);

/** Bassschlüssel; Ursprung auf der f-Linie (vierte von unten). */
const bassClef = brush([
  [-0.84, -0.05, 0.06], [-0.8, -0.5, 0.13], [-0.35, -0.93, 0.18], [0.25, -0.88, 0.32], [0.75, -0.35, 0.5], [0.76, 0.4, 0.5],
  [0.35, 1.25, 0.36], [-0.35, 1.95, 0.2], [-1.05, 2.4, 0.06],
], 8) + disc(-0.55, -0.02, 0.37) + disc(1.5, -0.5, 0.2) + disc(1.5, 0.5, 0.2);

/** Viertelpause, senkrecht mittig um die Mittellinie. */
const quarterRest = `M-0.3 -1.48L0.38 -0.62C0.42 -0.56 0.42 -0.5 0.37 -0.44C0.06 -0.1 0.06 0.18 0.5 0.72C0.55 0.79 0.48 0.86 0.41 0.81C0.05 0.62 -0.2 0.68 -0.18 0.95C-0.17 1.12 -0.03 1.27 0.12 1.41C0.18 1.47 0.12 1.54 0.05 1.49C-0.3 1.29 -0.56 0.98 -0.5 0.64C-0.45 0.38 -0.22 0.27 0.08 0.36L-0.39 -0.2C-0.44 -0.26 -0.44 -0.31 -0.39 -0.37C-0.07 -0.72 -0.08 -0.95 -0.4 -1.38C-0.46 -1.46 -0.36 -1.55 -0.3 -1.48Z`;

/** Ein Häkchen der Achtel- und Sechzehntelpause: Punkt links, Bogen nach rechts. */
const restHook = (x: number, y: number): string => disc(x - 0.36, y - 0.1, 0.235) + brush([[x - 0.5, y - 0.02, 0.1], [x - 0.22, y + 0.17, 0.13], [x + 0.12, y + 0.06, 0.12], [x + 0.42, y - 0.24, 0.07]], 5);
const eighthRest = restHook(0, -0.4) + quad([0.38, -0.68], [0.5, -0.64], [-0.02, 1.0], [-0.18, 1.0]);
const sixteenthRest = restHook(0.14, -0.4) + restHook(-0.14, 0.6) + quad([0.5, -0.68], [0.62, -0.64], [-0.2, 2.0], [-0.36, 2.0]);

/** Fähnchen; Ursprung am oberen Halsende, Hals nach oben. Für Hälse nach unten gespiegelt. */
const flagUp = 'M0 0L0.06 0C0.12 0.62 0.38 0.86 0.68 1.28C1.12 1.88 1.14 2.5 0.8 3.2C0.76 3.28 0.66 3.24 0.69 3.15C0.94 2.36 0.72 1.72 0 1.02Z';
/** Kürzeres Fähnchen für Sechzehntel, zweimal untereinander. */
const flagShort = 'M0 0L0.06 0C0.14 0.42 0.42 0.62 0.74 0.98C1.04 1.34 1.08 1.8 0.86 2.3C0.84 1.7 0.5 1.12 0 0.6Z';

export const GLYPHS = {
  violinschluessel: trebleClef,
  bassschluessel: bassClef,
  /** Gefüllter Kopf (Viertel und kürzer). */
  kopf: ellipse(0, 0, 0.64, 0.42, -22),
  /** Hohler Kopf der Halben: das Loch ist schmal und schräg. */
  kopfHalbe: ellipse(0, 0, 0.66, 0.44, -22) + ellipse(0, 0, 0.55, 0.2, -30, true),
  /** Hohler, breiter Kopf der Ganzen: das Loch steht steil. */
  kopfGanze: ellipse(0, 0, 0.86, 0.5) + ellipse(0, 0, 0.43, 0.29, 55, true),
  kreuz: quad([-0.24, -1.28], [-0.13, -1.28], [-0.13, 1.44], [-0.24, 1.44]) + quad([0.13, -1.44], [0.24, -1.44], [0.24, 1.28], [0.13, 1.28]) + quad([-0.48, -0.36], [0.48, -0.66], [0.48, -0.32], [-0.48, -0.02]) + quad([-0.48, 0.32], [0.48, 0.02], [0.48, 0.36], [-0.48, 0.66]),
  be: 'M-0.4 -1.75L-0.28 -1.75L-0.3 -0.28C-0.12 -0.48 0.08 -0.56 0.24 -0.52C0.5 -0.45 0.54 -0.1 0.36 0.18C0.2 0.42 -0.12 0.56 -0.36 0.74ZM-0.3 -0.02L-0.28 0.46C0 0.24 0.18 0.02 0.18 -0.2C0.17 -0.36 0 -0.4 -0.14 -0.26C-0.24 -0.17 -0.3 -0.1 -0.3 -0.02Z',
  aufloesung: quad([-0.33, -1.38], [-0.22, -1.38], [-0.22, 0.66], [-0.33, 0.66]) + quad([0.22, -0.66], [0.33, -0.66], [0.33, 1.38], [0.22, 1.38]) + quad([-0.28, -0.42], [0.28, -0.62], [0.28, -0.28], [-0.28, -0.08]) + quad([-0.28, 0.28], [0.28, 0.08], [0.28, 0.42], [-0.28, 0.62]),
  /** Kreuz aus vier keilförmigen Armen mit eckigen Enden. */
  doppelkreuz: 'M-0.5 -0.5L-0.2 -0.5L-0.14 -0.2L0 -0.07L0.14 -0.2L0.2 -0.5L0.5 -0.5L0.5 -0.2L0.2 -0.14L0.07 0L0.2 0.14L0.5 0.2L0.5 0.5L0.2 0.5L0.14 0.2L0 0.07L-0.14 0.2L-0.2 0.5L-0.5 0.5L-0.5 0.2L-0.2 0.14L-0.07 0L-0.2 -0.14L-0.5 -0.2Z',
  pauseViertel: quarterRest,
  pauseAchtel: eighthRest,
  pauseSechzehntel: sixteenthRest,
  faehnchen: flagUp,
  faehnchenKurz: flagShort,
  fermate: 'M-1.3 0C-1.3 -1.6 1.3 -1.6 1.3 0L1.2 0C1.05 -1.15 -1.05 -1.15 -1.2 0Z' + disc(0, -0.2, 0.19),
} as const;
export type GlyphName = keyof typeof GLYPHS;
