/*
 * Das Netz des Schönbergturms: `aussen` steht immer, `innen` (Stufen, Spindeln, Handläufe, Boden des Gangs) nur aus der
 * Nähe. Beide nutzen den Atlas der Häuser (`ui/fachwerkAtlas.ts`). Rein, ohne three und DOM.
 */
import { farbe, FELD, Netz, uvVon } from '../fachwerk/bauen';
import { BODEN, gangBoden, LOCH_AB, M, SEITEN, STUFEN, STEIGUNG_JE_RUNDE, treppenHoehe, treppenPunkt, WAENDE, type P2, type P3, type Seite } from './plan';

type Farbe = ReturnType<typeof farbe>;

const WEISS = farbe('#f4f1e8');
const SOCKEL = farbe('#ebe2cc');
const STEIN = farbe('#d6cdb8');
const STUFE = farbe('#b8ae9c');
const BODENGRAU = farbe('#9c958a');
const KUPFER = farbe('#6fa68b');
const KUPFER_2 = farbe('#5d9179');
const DUNKEL = farbe('#26211d');
const HOLZ = farbe('#7a4334');
const BLAU = farbe('#2f4f86');
const GRUEN = farbe('#3f7a52');
const EISEN = farbe('#55504a');

class Bau {
  readonly n = new Netz();
  constructor(
    private readonly x: number,
    private readonly y: number,
    private readonly z: number,
  ) {}

  p(q: P3): [number, number, number] {
    return [this.x + q[0], this.y + q[1], this.z + q[2]];
  }

  tri(a: P3, b: P3, c: P3, col: Farbe, feld: number = FELD.putz): void {
    this.n.tri(this.p(a), this.p(b), this.p(c), uvVon(feld, 0, 0), uvVon(feld, 1, 0), uvVon(feld, 0.5, 1), col);
  }

  quad(a: P3, b: P3, c: P3, d: P3, col: Farbe, feld: number = FELD.putz): void {
    this.n.quad(this.p(a), this.p(b), this.p(c), this.p(d), feld, col);
  }

  /** Mauerstück von `a` nach `b`, in Lagen geteilt, damit die Körnung nicht zieht. */
  mauer(a: P2, b: P2, y0: number, y1: number, dick: number, col: Farbe, feld: number = FELD.putz): void {
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
    if (l < 0.01 || y1 - y0 < 0.01) return;
    const lagen = Math.max(1, Math.ceil((y1 - y0) / 2.4));
    const h = (y1 - y0) / lagen;
    for (let i = 0; i < lagen; i += 1) this.n.box(this.p([(a[0] + b[0]) / 2, y0 + h * (i + 0.5), (a[1] + b[1]) / 2]), [dx / 2, 0, dz / 2], [0, h / 2, 0], [(-dz / l) * (dick / 2), 0, (dx / l) * (dick / 2)], feld, col);
  }

  kasten(m: P3, w: number, h: number, d: number, col: Farbe, feld: number = FELD.putz): void {
    this.n.box(this.p(m), [w / 2, 0, 0], [0, h / 2, 0], [0, 0, d / 2], feld, col);
  }

  /** Runde Scheibe an einer Wand, die nach `z` schaut. */
  scheibe(m: P3, r: number, col: Farbe, ecken = 10): void {
    for (let i = 0; i < ecken; i += 1) {
      const w = (k: number): P3 => [m[0] + Math.cos((k / ecken) * Math.PI * 2) * r, m[1] + Math.sin((k / ecken) * Math.PI * 2) * r, m[2]];
      this.tri(m, w(i), w(i + 1), col);
    }
  }
}

/** Schmale Fenster: Seite des Beins (Kante des Umrisses) und Höhen. */
const SCHLITZE: readonly (readonly [Seite, number, readonly number[]])[] = [
  [-1, 0, [12, 17.4]], [1, 0, [12, 17.4]], [-1, 4, [12, 17.4]], [1, 4, [12, 17.4]],
  [-1, 1, [4.4, 13.1]], [-1, 2, [5.6, 9.3]], [-1, 3, [6.7, 14.8]],
  [1, 1, [6.7, 14.8]], [1, 2, [5.6, 9.3]], [1, 3, [4.4, 13.1]],
];

function schlitze(b: Bau): void {
  const { bogen, ecke, lang, tief, stirn } = M;
  for (const [s, kante, hoehen] of SCHLITZE) {
    const u: P2[] = [[s * bogen, tief], [s * ecke, tief], [s * lang, stirn], [s * lang, -stirn], [s * ecke, -tief], [s * bogen, -tief]];
    const p = u[kante]!, q = u[kante + 1]!;
    const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2;
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    let nx = -(q[1] - p[1]) / l, nz = (q[0] - p[0]) / l;
    if (nx * (mx - s * M.bein) + nz * mz < 0) [nx, nz] = [-nx, -nz];
    const ax = ((q[0] - p[0]) / l) * 0.13, az = ((q[1] - p[1]) / l) * 0.13;
    for (const y of hoehen) {
      const e = (k: number, h: number): P3 => [mx + ax * k + nx * 0.012, y + h, mz + az * k + nz * 0.012];
      b.quad(e(-1, 0), e(1, 0), e(1, 0.5), e(-1, 0.5), DUNKEL);
    }
  }
}

/** Wand über dem großen Bogen (vorn und hinten), Gewölbe und die Kappen der inneren Beinflächen. */
function bogen(b: Bau): void {
  const { bogen: r, kaempfer: k, gang, tief, spalt, stirn } = M;
  const teile = 14;
  const punkt = (i: number): P2 => [-Math.cos((i / teile) * Math.PI) * r, k + Math.sin((i / teile) * Math.PI) * r];
  for (let i = 0; i < teile; i += 1) {
    const [x0, y0] = punkt(i), [x1, y1] = punkt(i + 1);
    for (const z of [tief - 0.002, -tief + 0.002]) b.quad([x0, y0, z], [x1, y1, z], [x1, gang, z], [x0, gang, z], WEISS);
    b.quad([x0, y0, tief], [x1, y1, tief], [x1, y1, -tief], [x0, y0, -tief], SOCKEL);
  }
  for (const s of SEITEN) {
    const spitze: P3 = [s * r, k + 0.75, 0];
    const u: P3[] = [[s * r, k, -tief], [s * spalt, k, -stirn], [s * spalt, k, stirn], [s * r, k, tief]];
    for (let i = 0; i < 3; i += 1) b.tri(u[i]!, u[i + 1]!, spitze, WEISS);
  }
}

/** Vorbau mit Vordach, Tür, Türflügeln, Gitterfenstern und dem Fenster auf der Rückseite. */
function vorbau(b: Bau): void {
  const { vorbau: v, vorn: f, vorbauHoch: h, tuer: t, tuerHoch, tief } = M;
  // Rundbogen im Türsturz.
  const kaempfer = tuerHoch - t;
  for (let i = 0; i < 8; i += 1) {
    const p = (i / 8) * Math.PI, q = ((i + 1) / 8) * Math.PI;
    const x0 = -Math.cos(p) * t, x1 = -Math.cos(q) * t, y0 = kaempfer + Math.sin(p) * t, y1 = kaempfer + Math.sin(q) * t;
    b.quad([x0, y0, f + 0.005], [x1, y1, f + 0.005], [x1, tuerHoch, f + 0.005], [x0, tuerHoch, f + 0.005], SOCKEL);
    b.quad([x0 * 1.16, y0 + 0.1, f + 0.02], [x1 * 1.16, y1 + 0.1, f + 0.02], [x1, y1, f + 0.02], [x0, y0, f + 0.02], STEIN, FELD.stein);
  }
  for (const s of SEITEN) {
    b.kasten([s * (t + 0.08), kaempfer / 2, f + 0.03], 0.16, kaempfer, 0.08, STEIN, FELD.stein);
    // Offener Türflügel mit blauer Tafel.
    b.kasten([s * (t + 0.48), 1.05, f + 0.07], 0.6, 2.1, 0.07, HOLZ, FELD.holz);
    b.kasten([s * (t + 0.48), 1.25, f + 0.115], 0.3, 0.42, 0.02, BLAU);
    b.scheibe([s * 1.55, 2.3, f + 0.012], 0.17, DUNKEL);
    b.kasten([s * 1.55, 2.3, f + 0.025], 0.34, 0.03, 0.01, GRUEN);
    b.kasten([s * 1.55, 2.3, f + 0.025], 0.03, 0.34, 0.01, GRUEN);
  }
  b.kasten([0, h + 0.03, (tief + f) / 2 + 0.05], 2 * v + 0.15, 0.1, f - tief + 0.15, STEIN, FELD.holz);
  // Vordach aus Kupfer.
  const unten = h + 0.08, oben = h + 1.9;
  const a: P3 = [-v - 0.25, unten, f + 0.6], c: P3 = [v + 0.25, unten, f + 0.6];
  const d: P3 = [1.25, oben, tief + 0.02], e: P3 = [-1.25, oben, tief + 0.02];
  for (let i = 0; i < 9; i += 1) {
    const mix = (p: P3, q: P3, s: number): P3 => [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s, p[2] + (q[2] - p[2]) * s];
    b.quad(mix(a, c, i / 9), mix(a, c, (i + 1) / 9), mix(e, d, (i + 1) / 9), mix(e, d, i / 9), i % 2 ? KUPFER : KUPFER_2);
  }
  for (const s of SEITEN) b.tri([s * (v + 0.25), unten, f + 0.6], [s * 1.25, oben, tief + 0.02], [s * (v + 0.25), unten, tief + 0.02], KUPFER_2);
  // Fenster mit grünem Rahmen auf der Rückseite.
  const z = -tief - 0.02;
  b.kasten([0, 1.55, z], 1.1, 1.25, 0.04, GRUEN);
  b.kasten([0, 1.55, z - 0.025], 0.86, 1.02, 0.02, DUNKEL);
  b.kasten([0, 1.55, z - 0.04], 0.05, 1.02, 0.02, GRUEN);
  b.kasten([0, 1.55, z - 0.04], 0.86, 0.05, 0.02, GRUEN);
}

/** Boden unten samt Sockel, der den Hang ausgleicht. */
function sockel(b: Bau): void {
  const { x0, x1, z0, z1 } = BODEN;
  b.quad([-M.ecke, 0, z1], [M.ecke, 0, z1], [M.ecke, 0, z0], [-M.ecke, 0, z0], BODENGRAU, FELD.putz);
  const u: P2[] = [[-M.ecke, M.tief], [M.ecke, M.tief], [x1, M.stirn], [x1, -M.stirn], [M.ecke, z0], [-M.ecke, z0], [x0, -M.stirn], [x0, M.stirn]];
  u.forEach((p, i) => b.mauer(p, u[(i + 1) % u.length]!, -2.2, 0.02, 0.18, SOCKEL, FELD.putz));
  b.mauer([-M.vorbau, z1], [M.vorbau, z1], -2.2, 0.02, 0.14, SOCKEL, FELD.putz);
}

function stufen(b: Bau): void {
  STUFEN.forEach(([z, tiefer], i) => {
    const von = i === 0 ? M.vorn : STUFEN[i - 1]![0];
    b.kasten([0, -tiefer - 0.6, (von + z) / 2], 2.2, 1.2, z - von, STEIN);
  });
}

function dach(b: Bau): void {
  const { trauf, first, spitze, bein, lang } = M;
  const t = M.tief + 0.2, cx = bein + 0.07, r = lang + 0.22 - cx;
  const ring = (s: Seite, y: number, k: number, i: number, n: number): P3 => {
    const w = (i / n) * Math.PI * 2;
    return [s * cx + Math.cos(w) * r * k, y, Math.sin(w) * t * k];
  };
  const n = 16;
  for (const s of SEITEN) {
    for (let i = 0; i < n; i += 1) {
      const col = i % 2 ? KUPFER : KUPFER_2;
      // Unten flach ausschwingend, oben steil.
      const lagen: readonly (readonly [number, number])[] = [[trauf, 1], [trauf + 0.7, 0.72], [first - 0.3, 0.43], [spitze, 0]];
      for (let j = 0; j + 1 < lagen.length; j += 1) {
        const [y0, k0] = lagen[j]!, [y1, k1] = lagen[j + 1]!;
        b.quad(ring(s, y0, k0, i, n), ring(s, y0, k0, i + 1, n), ring(s, y1, k1, i + 1, n), ring(s, y1, k1, i, n), col);
      }
      b.tri([s * cx, trauf - 0.02, 0], ring(s, trauf - 0.02, 1, i, n), ring(s, trauf - 0.02, 1, i + 1, n), DUNKEL);
    }
    b.kasten([s * cx, spitze + 0.7, 0], 0.06, 1.6, 0.06, EISEN);
    b.kasten([s * cx, spitze + 0.35, 0], 0.18, 0.18, 0.18, EISEN);
  }
  // Das Satteldach dazwischen.
  const quer: readonly (readonly [number, number])[] = [[t, trauf], [t * 0.56, trauf + 1.05], [0, first], [-t * 0.56, trauf + 1.05], [-t, trauf]];
  const felder = 12;
  for (let i = 0; i < felder; i += 1) {
    const x0 = -cx + (2 * cx * i) / felder, x1 = -cx + (2 * cx * (i + 1)) / felder;
    for (let j = 0; j + 1 < quer.length; j += 1) {
      const [z0, y0] = quer[j]!, [z1, y1] = quer[j + 1]!;
      b.quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z1], [x0, y1, z1], i % 2 ? KUPFER : KUPFER_2);
    }
    b.quad([x0, trauf - 0.02, t], [x0, trauf - 0.02, -t], [x1, trauf - 0.02, -t], [x1, trauf - 0.02, t], SOCKEL);
  }
  // Fahnenstange am Westende.
  b.kasten([-lang - 1.15, 19.25, 0.3], 2.3, 0.07, 0.07, WEISS);
}

function treppe(b: Bau, s: Seite): void {
  const jeRunde = 16;
  const schritt = (Math.PI * 2) / jeRunde;
  const auf = STEIGUNG_JE_RUNDE / jeRunde;
  for (let i = 0; i < M.umdrehungen * jeRunde; i += 1) {
    const w0 = i * schritt, w1 = w0 + schritt;
    const y = treppenHoehe(w0 + schritt / 2);
    const p = (w: number, r: number, h: number): P3 => {
      const [x, z] = treppenPunkt(s, w, r);
      return [x, h, z];
    };
    b.quad(p(w0, M.spindel, y), p(w0, M.treppe, y), p(w1, M.treppe, y), p(w1, M.spindel, y), i % 2 ? STUFE : BODENGRAU, FELD.putz);
    b.quad(p(w0, M.spindel, y - auf - 0.04), p(w0, M.treppe, y - auf - 0.04), p(w0, M.treppe, y), p(w0, M.spindel, y), WEISS);
    b.quad(p(w0, M.spindel, y - auf - 0.04), p(w1, M.spindel, y - 0.04), p(w1, M.treppe, y - 0.04), p(w0, M.treppe, y - auf - 0.04), SOCKEL);
    // Grüner Handlauf an der Außenwand.
    const r = M.treppe - 0.04;
    b.quad(p(w0, r, treppenHoehe(w0) + 0.85), p(w1, r, treppenHoehe(w1) + 0.85), p(w1, r, treppenHoehe(w1) + 0.92), p(w0, r, treppenHoehe(w0) + 0.92), GRUEN);
  }
  for (let i = 0; i < 8; i += 1) {
    const [ax, az] = treppenPunkt(s, (i / 8) * Math.PI * 2, M.spindel), [bx, bz] = treppenPunkt(s, ((i + 1) / 8) * Math.PI * 2, M.spindel);
    for (let y = 0; y < M.gang - 0.1; y += 3.1) b.quad([ax, y, az], [bx, y, bz], [bx, Math.min(M.gang, y + 3.1), bz], [ax, Math.min(M.gang, y + 3.1), az], WEISS);
  }
}

export interface Turmnetze {
  aussen: Netz;
  innen: Netz;
}

/** Baut den Turm mit der Mitte bei `(x, z)` und dem Boden auf Höhe `y`. */
export function bauSchoenbergturm(x: number, y: number, z: number): Turmnetze {
  const aussen = new Bau(x, y, z);
  const innen = new Bau(x, y, z);
  const ton = { putz: WEISS, sockel: SOCKEL, gruen: GRUEN } as const;
  for (const w of WAENDE) {
    if (w.sichtbar === false) continue;
    // Absperrungen und die Mauer unter der Treppe sieht man nur von innen.
    const drin = w.art === 'gruen' || w.dick === 0.1;
    (drin ? innen : aussen).mauer(w.a, w.b, w.y0, w.y1, w.dick, ton[w.art]);
  }
  sockel(aussen);
  vorbau(aussen);
  stufen(aussen);
  bogen(aussen);
  schlitze(aussen);
  dach(aussen);
  for (const s of SEITEN) treppe(innen, s);
  // Am oberen Loch ein Geländer aus zwei Holmen und Pfosten (fest ist dort eine ganze Wand, `plan.ts`).
  for (const s of SEITEN) {
    const a = treppenPunkt(s, LOCH_AB, M.spindel), e = treppenPunkt(s, LOCH_AB, M.treppe);
    for (const h of [0.5, 0.9]) innen.mauer(a, e, M.gang + h, M.gang + h + 0.06, 0.05, GRUEN);
    for (const t of [0.02, 0.5, 0.98]) innen.kasten([a[0] + (e[0] - a[0]) * t, M.gang + 0.48, a[1] + (e[1] - a[1]) * t], 0.06, 0.96, 0.06, GRUEN);
  }
  for (const [x0, x1, z0, z1] of gangBoden()) innen.quad([x0, M.gang, z1], [x1, M.gang, z1], [x1, M.gang, z0], [x0, M.gang, z0], BODENGRAU, FELD.putz);
  return { aussen: aussen.n, innen: innen.n };
}
