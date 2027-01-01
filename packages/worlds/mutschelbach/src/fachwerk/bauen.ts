/*
 * Netze eines Hauses in drei Detailstufen (#2577): 0 = nah (echte Balken, Läden, einzelne Ziegel), 1 = mittel (Fachwerk aus
 * dem Atlas auf flachen Wänden), 2 = fern (Umriss und Farben). Ergebnis sind nackte Zahlenlisten; die Farben sind linear,
 * wie three sie für Eckfarben erwartet. Rein, ohne three und DOM.
 */
import { BH, BW, GEFACHE, GIEBEL, SOCKEL, zufall, type Balken, type GefachBild, type HausRezept } from './rezept';

export type Stufe = 0 | 1 | 2;

/** Kacheln des Atlas (4 × 4), siehe `ui/fachwerkAtlas.ts`. */
export const ATLAS_REIHE = 4;
export const ATLAS_KACHEL = 256;
export const FELD = { glatt: 0, strebeL: 1, strebeR: 2, mann: 3, fenster: 4, kreuz: 5, putz: 6, holz: 7, dach: 8, stein: 9, tuer: 10, giebel: 11, glas: 12, steinfenster: 13 } as const;

type V3 = readonly [number, number, number];
type Farbe = readonly [number, number, number];
type UV = readonly [number, number];

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mal = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
/** `p + a·s` */
const plus = (p: V3, a: V3, s = 1): V3 => [p[0] + a[0] * s, p[1] + a[1] * s, p[2] + a[2] * s];

const linear = (c: number): number => (c < 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const farbe = (hex: string, faktor = 1): Farbe => {
  const n = parseInt(hex.slice(1), 16);
  return [linear((n >> 16) / 255) * faktor, linear(((n >> 8) & 255) / 255) * faktor, linear((n & 255) / 255) * faktor];
};
const hsl = (h: number, s: number, l: number): Farbe => {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => linear(l - a * Math.max(-1, Math.min((n + h * 12) % 12 - 3, 9 - ((n + h * 12) % 12), 1)));
  return [f(0), f(8), f(4)];
};
const WEISS: Farbe = [1, 1, 1];

export function uvVon(feld: number, u: number, v: number): UV {
  const rand = 2.5;
  const groesse = ATLAS_REIHE * ATLAS_KACHEL;
  return [
    ((feld % ATLAS_REIHE) * ATLAS_KACHEL + rand + u * (ATLAS_KACHEL - 2 * rand)) / groesse,
    1 - (Math.floor(feld / ATLAS_REIHE) * ATLAS_KACHEL + rand + (1 - v) * (ATLAS_KACHEL - 2 * rand)) / groesse,
  ];
}

export class Netz {
  readonly p: number[] = [];
  readonly n: number[] = [];
  readonly c: number[] = [];
  readonly t: number[] = [];

  get dreiecke(): number {
    return this.p.length / 9;
  }

  tri(a: V3, b: V3, c: V3, ua: UV, ub: UV, uc: UV, col: Farbe): void {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    for (const [q, u] of [[a, ua], [b, ub], [c, uc]] as const) {
      this.p.push(q[0], q[1], q[2]);
      this.n.push(nx / l, ny / l, nz / l);
      this.t.push(u[0], u[1]);
      this.c.push(col[0], col[1], col[2]);
    }
  }

  /** Viereck gegen den Uhrzeigersinn von außen: unten links, unten rechts, oben rechts, oben links. */
  quad(a: V3, b: V3, c: V3, d: V3, feld: number, col: Farbe): void {
    const A = uvVon(feld, 0, 0), B = uvVon(feld, 1, 0), C = uvVon(feld, 1, 1), D = uvVon(feld, 0, 1);
    this.tri(a, b, c, A, B, C, col);
    this.tri(a, c, d, A, C, D, col);
  }

  /** Quader aus Mitte und drei Halbachsen; `ohne`: `h` Rückseite, `u` Unterseite weglassen. */
  box(m: V3, a: V3, b: V3, c: V3, feld: number, col: Farbe, ohne = ''): void {
    // Gespiegelte Achsen kehrten die Flächen nach innen.
    const det = a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
    const x = det < 0 ? mal(a, -1) : a;
    const P = (i: number, j: number, k: number): V3 => plus(plus(plus(m, x, i), b, j), c, k);
    this.quad(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), feld, col);
    if (!ohne.includes('h')) this.quad(P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1), feld, col);
    this.quad(P(1, -1, 1), P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), feld, col);
    this.quad(P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), feld, col);
    this.quad(P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1), feld, col);
    if (!ohne.includes('u')) this.quad(P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1), feld, col);
  }

  block(x: number, y: number, z: number, w: number, h: number, d: number, feld: number, col: Farbe): void {
    this.box([x, y + h / 2, z], [w / 2, 0, 0], [0, h / 2, 0], [0, 0, d / 2], feld, col);
  }
}

/** Eine Wandseite: Ursprung unten links (von außen), Richtung entlang und nach außen. */
interface Seite {
  o: V3;
  u: V3;
  f: V3;
  len: number;
}

const P = (s: Seite, a: number, b: number, t = 0): V3 => [s.o[0] + s.u[0] * a + s.f[0] * t, s.o[1] + b, s.o[2] + s.u[2] * a + s.f[2] * t];

/** Die vier Seiten eines Kastens von `z0` (hinten) bis `z1` (Schauseite, +z). */
function seiten(w: number, z0: number, z1: number, y: number) {
  const x = w / 2;
  return {
    vorne: { o: [-x, y, z1], u: [1, 0, 0], f: [0, 0, 1], len: w },
    rechts: { o: [x, y, z1], u: [0, 0, -1], f: [1, 0, 0], len: z1 - z0 },
    hinten: { o: [x, y, z0], u: [-1, 0, 0], f: [0, 0, -1], len: w },
    links: { o: [-x, y, z0], u: [0, 0, 1], f: [-1, 0, 0], len: z1 - z0 },
  } as const satisfies Record<string, Seite>;
}
const NAMEN = ['vorne', 'rechts', 'hinten', 'links'] as const;

/** Höhe der Traufe und des Firsts über dem Boden. */
export function hausHoehe(h: HausRezept): { trauf: number; first: number } {
  const y = SOCKEL + h.stock * BH;
  return { trauf: y, first: y + (h.w / 2) * h.neig };
}

/** Haus um den Ursprung, Schauseite +z, First entlang z (Giebel zur Gasse). */
export function bauHaus(h: HausRezept, stufe: Stufe): Netz {
  const n = new Netz();
  const r = zufall(h.seed * 7 + 1);
  const holz = farbe(h.holz), putz = farbe(h.putz), putzFern = farbe(h.putz, 0.82), rahmenHell = farbe('#e8d5c0');

  const flaeche = (s: Seite, a0: number, b0: number, a1: number, b1: number, feld: number, col: Farbe, t = 0) =>
    n.quad(P(s, a0, b0, t), P(s, a1, b0, t), P(s, a1, b1, t), P(s, a0, b1, t), feld, col);
  const quader = (s: Seite, a0: number, b0: number, a1: number, b1: number, t0: number, t1: number, feld: number, col: Farbe) =>
    n.box(P(s, (a0 + a1) / 2, (b0 + b1) / 2, (t0 + t1) / 2), mal(s.u, (a1 - a0) / 2), [0, (b1 - b0) / 2, 0], mal(s.f, (t1 - t0) / 2), feld, col, 'h');
  const balken = (s: Seite, a: number, sc: number, seg: Balken) => {
    const [x0, y0, x1, y1, b] = seg;
    const dx = (x1 - x0) * sc, dy = y1 - y0, l = Math.hypot(dx, dy);
    if (l < 0.01) return;
    // Handbehauen: nichts ganz gerade.
    const j = () => (r() - 0.5) * 0.022;
    const m = P(s, a + ((x0 + x1) / 2) * sc + j(), (y0 + y1) / 2 + j(), 0.037);
    const entlang: V3 = [(s.u[0] * dx) / 2, dy / 2, (s.u[2] * dx) / 2];
    const quer: V3 = [((-s.u[0] * dy) / l) * (b / 2), (dx / l) * (b / 2), ((-s.u[2] * dy) / l) * (b / 2)];
    n.box(m, entlang, quer, mal(s.f, 0.038 + r() * 0.008), FELD.holz, holz, 'h');
  };

  // Sockelgeschoss aus Stein.
  const unten = seiten(h.w, -h.d / 2, h.d / 2, 0);
  for (const name of NAMEN) {
    const s = unten[name];
    if (stufe === 2) {
      flaeche(s, 0, 0, s.len, SOCKEL, FELD.stein, WEISS);
      continue;
    }
    const k = Math.max(1, name === 'vorne' ? h.vorne[0]?.length ?? (h.w > 7.5 ? 5 : 3) : Math.round(s.len / 1.8));
    const bb = s.len / k;
    for (let i = 0; i < k; i++) {
      const tuer = name === 'vorne' && i === Math.floor(k / 2);
      const loch = !tuer && (i + (name === 'links' ? 1 : 0)) % 2 === 0;
      flaeche(s, i * bb, 0, (i + 1) * bb, SOCKEL, tuer ? FELD.tuer : loch ? FELD.steinfenster : FELD.stein, WEISS);
      if (stufe !== 0) continue;
      const m = (i + 0.5) * bb;
      if (tuer) {
        // Gewände, Bogen und Stufe plastisch.
        for (const sg of [-1, 1]) quader(s, m + sg * 0.62 - 0.11, 0, m + sg * 0.62 + 0.11, 1.75, 0, 0.14, FELD.stein, WEISS);
        for (let q = 0; q < 9; q++) {
          const am = Math.PI - ((q + 0.5) / 9) * Math.PI;
          const c = P(s, m + Math.cos(am) * 0.62, 1.75 + Math.sin(am) * 0.62, 0.07);
          const radial: V3 = [s.u[0] * Math.cos(am) * 0.11, Math.sin(am) * 0.11, s.u[2] * Math.cos(am) * 0.11];
          const tangente: V3 = [-s.u[0] * Math.sin(am) * 0.12, Math.cos(am) * 0.12, -s.u[2] * Math.sin(am) * 0.12];
          n.box(c, radial, tangente, mal(s.f, 0.072), FELD.stein, WEISS, 'h');
        }
        quader(s, m - 0.8, 0, m + 0.8, 0.14, 0, 0.25, FELD.stein, WEISS);
      } else if (loch) {
        quader(s, m - 0.45, 0.66, m + 0.45, 0.8, 0, 0.14, FELD.stein, WEISS);
        quader(s, m - 0.45, 2.2, m + 0.45, 2.34, 0, 0.11, FELD.stein, WEISS);
        quader(s, m - 0.03, 0.8, m + 0.03, 2.2, 0, 0.05, FELD.holz, holz);
      }
    }
    if (stufe === 0) quader(s, -0.06, 0, s.len + 0.06, 0.3, 0, 0.07, FELD.stein, farbe('#c8c2b4'));
  }

  // Fachwerkgeschosse, jedes kragt zur Gasse vor.
  let y = SOCKEL;
  let z1 = h.d / 2;
  const z0 = -h.d / 2;
  for (let st = 0; st < h.stock; st++) {
    z1 += h.vor;
    const ss = seiten(h.w, z0, z1, y);
    for (const name of NAMEN) {
      const s = ss[name];
      const reihe = h[name][st]!;
      const k = reihe.length, bb = s.len / k, sc = bb / BW;
      if (stufe === 2) {
        flaeche(s, 0, 0, s.len, BH, FELD.putz, putzFern);
        continue;
      }
      if (stufe === 1) {
        reihe.forEach((g, i) => flaeche(s, i * bb, 0, (i + 1) * bb, BH, FELD[g], putz));
        continue;
      }
      flaeche(s, 0, 0, s.len, BH, FELD.putz, putz);
      reihe.forEach((art, i) => {
        const g: GefachBild = GEFACHE[art];
        const a = i * bb;
        for (const seg of g.balken) balken(s, a, sc, seg);
        const f = g.fenster;
        if (!f) return;
        const a0 = a + f.x0 * sc, a1 = a + f.x1 * sc, am = (a0 + a1) / 2;
        flaeche(s, a0, f.y0, a1, f.y1, FELD.glas, WEISS, 0.02);
        for (const [p0, q0, p1, q1] of [[a0, f.y0, a1, f.y0 + 0.07], [a0, f.y1 - 0.07, a1, f.y1], [a0, f.y0, a0 + 0.07, f.y1], [a1 - 0.07, f.y0, a1, f.y1], [am - 0.03, f.y0, am + 0.03, f.y1], [a0, (f.y0 + f.y1) / 2 + 0.14, a1, (f.y0 + f.y1) / 2 + 0.18]] as const)
          quader(s, p0, q0, p1, q1, 0, 0.11, FELD.holz, rahmenHell);
        quader(s, a0 - 0.08, f.y0 - 0.08, a1 + 0.08, f.y0, 0, 0.17, FELD.holz, holz);
        if (name === 'vorne' && r() < 0.8) {
          // Klappläden, verschieden weit offen.
          for (const sg of [-1, 1]) {
            const an = 0.15 + r() * 0.35, br = (a1 - a0) / 2;
            const gelenk = P(s, sg < 0 ? a0 : a1, (f.y0 + f.y1) / 2, 0.12);
            const richt = plus(mal(s.u, sg * Math.cos(an)), s.f, Math.sin(an));
            const dick: V3 = [-richt[2] * 0.022, 0, richt[0] * 0.022];
            const mitte = plus(gelenk, richt, br / 2);
            n.box(mitte, mal(richt, br / 2), [0, (f.y1 - f.y0) / 2, 0], dick, FELD.holz, farbe(h.laden, 3.2));
            for (const dy of [-0.32, 0.32]) n.box(add(mitte, [0, dy, 0]), mal(richt, br / 2), [0, 0.035, 0], mal(dick, 1.8), FELD.holz, farbe('#777777'));
          }
        }
        if (h.blumen && name === 'vorne' && st === 0) {
          quader(s, a0 - 0.02, f.y0 - 0.3, a1 + 0.02, f.y0 - 0.1, 0.08, 0.3, FELD.holz, holz);
          for (let q = 0; q < 22; q++) {
            const c = P(s, a0 + r() * (a1 - a0), f.y0 - 0.08 + r() * 0.1, 0.12 + r() * 0.18);
            const gr = 0.035 + r() * 0.03, was = r();
            n.box(c, [gr, 0, 0], [0, gr, 0], [0, 0, gr], FELD.putz, farbe(was < 0.45 ? '#3f7a35' : was < 0.7 ? '#d6343c' : '#e87ba0'), 'hu');
          }
        }
      });
      // Balkenköpfe und Knaggen unter dem Vorsprung.
      if (name === 'vorne') {
        for (let i = 0; i <= k * 2; i++) {
          const a = Math.min(s.len - 0.09, Math.max(0.09, (i * bb) / 2));
          quader(s, a - 0.07, -0.14, a + 0.07, 0.02, -h.vor, 0.07, FELD.holz, holz);
          if (i % 2 === 0) n.box(P(s, a, -0.3, -h.vor + 0.11), mal(s.u, 0.06), add([0, 0.19, 0], mal(s.f, 0.13)), add(mal(s.f, 0.05), [0, -0.04, 0]), FELD.holz, holz);
        }
      }
    }
    // Untersicht des Vorsprungs.
    if (stufe < 2) n.quad([-h.w / 2, y, z0], [h.w / 2, y, z0], [h.w / 2, y, z1], [-h.w / 2, y, z1], FELD.holz, holz);
    y += BH;
  }

  // Satteldach mit First entlang z, nah leicht durchhängend und mit einzelnen Biberschwänzen.
  const ue = 0.42, x0 = h.w / 2 + ue, first = y + (h.w / 2) * h.neig, traufe = y - ue * h.neig, dz0 = z0 - 0.3, dz1 = z1 + 0.3;
  const hang = (z: number) => (stufe === 0 ? -0.14 * Math.sin(((z - dz0) / (dz1 - dz0)) * Math.PI) : 0);
  for (const sg of [-1, 1]) {
    const pkt = (t: number, z: number, ab = 0): V3 => [sg * x0 * (1 - t), traufe + (first - traufe) * t + hang(z) * t + ab, z];
    const dach = (q: readonly [V3, V3, V3, V3], feld: number, col: Farbe) =>
      sg > 0 ? n.quad(q[1], q[0], q[3], q[2], feld, col) : n.quad(q[0], q[1], q[2], q[3], feld, col);
    if (stufe === 2) {
      dach([pkt(0, dz0), pkt(0, dz1), pkt(1, dz1), pkt(1, dz0)], FELD.putz, farbe('#8a3a28'));
      continue;
    }
    const kz = Math.max(1, Math.round((dz1 - dz0) / 2.4)), kt = Math.max(1, Math.round(Math.hypot(x0, first - traufe) / 2.4));
    const ab = stufe === 0 ? -0.04 : 0;
    for (let i = 0; i < kz; i++) {
      for (let j = 0; j < kt; j++) {
        const a = dz0 + (i * (dz1 - dz0)) / kz, b = dz0 + ((i + 1) * (dz1 - dz0)) / kz;
        dach([pkt(j / kt, a, ab), pkt(j / kt, b, ab), pkt((j + 1) / kt, b, ab), pkt((j + 1) / kt, a, ab)], FELD.dach, WEISS);
      }
    }
    if (stufe !== 0) continue;
    const lang = Math.hypot(x0, first - traufe), reihen = Math.round(lang / 0.27), je = Math.round((dz1 - dz0) / 0.23), bz = (dz1 - dz0) / je;
    const raus: V3 = [(sg * (first - traufe)) / lang, x0 / lang, 0];
    const uv = uvVon(FELD.putz, 0.5, 0.5);
    for (let j = 0; j < reihen; j++) {
      for (let i = 0; i <= je; i++) {
        const a = Math.max(dz0, dz0 + (i - (j % 2) * 0.5) * bz), b = Math.min(dz1, dz0 + (i + 1 - (j % 2) * 0.5) * bz - 0.012);
        if (b - a < 0.03) continue;
        const t0 = j / reihen, t1 = Math.min(1, (j + 1.25) / reihen), m = (a + b) / 2;
        const c = hsl(0.025 + r() * 0.028, 0.5 + r() * 0.12, 0.2 + r() * 0.11);
        const u0 = plus(pkt(t0, a), raus, 0.045), u1 = plus(pkt(t0, b), raus, 0.045), sp = plus(pkt(Math.max(0, t0 - 0.28 / reihen), m), raus, 0.045);
        const o0 = pkt(t1, a), o1 = pkt(t1, b);
        const tri = (p: V3, q: V3, s: V3) => (sg > 0 ? n.tri(p, s, q, uv, uv, uv, c) : n.tri(p, q, s, uv, uv, uv, c));
        tri(u0, u1, o1);
        tri(u0, o1, o0);
        tri(u0, sp, u1);
      }
    }
    // Ortgang an beiden Giebeln.
    for (const z of [dz0 + 0.06, dz1 - 0.06]) {
      const p = pkt(0, z, -0.06), q = pkt(1, z, -0.06);
      const a = mal(plus(q, p, -1), 0.5);
      const l = Math.hypot(a[0], a[1]) || 1;
      n.box(mal(add(p, q), 0.5), a, [(-a[1] / l) * 0.1, (a[0] / l) * 0.1, 0], [0, 0, 0.05], FELD.holz, holz);
    }
  }
  if (stufe === 0) {
    const k = Math.round((dz1 - dz0) / 0.34);
    for (let i = 0; i < k; i++) {
      const z = dz0 + ((i + 0.5) * (dz1 - dz0)) / k;
      n.block(0, first + hang(z) - 0.04, z, 0.22, 0.14, (dz1 - dz0) / k - 0.02, FELD.putz, farbe(i % 3 ? '#7c3222' : '#8f412c'));
    }
  }

  // Giebeldreiecke.
  for (const sg of [1, -1]) {
    const z = sg > 0 ? z1 : z0;
    const a: V3 = [(-sg * h.w) / 2, y, z], b: V3 = [(sg * h.w) / 2, y, z], c: V3 = [0, first + hang(z) * 0.7, z];
    const feld = stufe === 1 ? FELD.giebel : FELD.putz;
    n.tri(a, b, c, uvVon(feld, 0, 0), uvVon(feld, 1, 0), uvVon(feld, 0.5, 1), stufe === 2 ? putzFern : putz);
    if (stufe !== 0) continue;
    const hoch = (h.w / 2) * h.neig;
    const s: Seite = { o: a, u: [sg, 0, 0], f: [0, 0, sg], len: h.w };
    for (const [p0, q0, p1, q1, br] of GIEBEL) balken(s, 0, 1, [((p0 + 1) * h.w) / 2, q0 * hoch, ((p1 + 1) * h.w) / 2, q1 * hoch, (br * h.w) / 2]);
    for (const m of [h.w / 2 - 0.3, h.w / 2 + 0.3]) {
      flaeche(s, m - 0.22, hoch * 0.2, m + 0.22, hoch * 0.2 + 0.6, FELD.glas, WEISS, 0.085);
      for (const [p0, q0, p1, q1] of [[-0.26, -0.05, 0.26, 0.01], [-0.26, 0.59, 0.26, 0.65], [-0.26, 0, -0.2, 0.6], [0.2, 0, 0.26, 0.6]] as const)
        quader(s, m + p0, hoch * 0.2 + q0, m + p1, hoch * 0.2 + q1, 0, 0.13, FELD.holz, rahmenHell);
    }
    if (sg > 0) {
      // Aufzugbalken mit Seil.
      quader(s, h.w / 2 - 0.09, hoch * 0.66, h.w / 2 + 0.09, hoch * 0.66 + 0.18, 0, 0.7, FELD.holz, holz);
      quader(s, h.w / 2 - 0.02, hoch * 0.66 - 0.75, h.w / 2 + 0.02, hoch * 0.66, 0.6, 0.64, FELD.holz, farbe('#b09060'));
    }
  }

  // Schornstein.
  if (stufe < 2) {
    const cx = h.w * 0.22, cy = y + (h.w / 2 - cx) * h.neig - 0.3, cz = -h.d * 0.18;
    n.block(cx, cy, cz, 0.55, 1.5, 0.55, FELD.stein, farbe('#d9b9a4'));
    if (stufe === 0) {
      n.block(cx, cy + 1.5, cz, 0.7, 0.12, 0.7, FELD.stein, WEISS);
      for (const q of [-0.13, 0.13]) n.block(cx + q, cy + 1.62, cz, 0.16, 0.3, 0.16, FELD.putz, farbe('#6b3326'));
    }
  }
  return n;
}
