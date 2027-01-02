/*
 * Werkzeug für die eigenen Wahrzeichen-Modelle (#2577): flach schattierte Dreiecke mit Farbe je Ecke, ohne three und DOM.
 * Meter, y = 0 am Boden, Schauseite nach Süden (+z). Vorderseite = gegen den Uhrzeigersinn von außen.
 */
export type V3 = readonly [number, number, number];
/** Farbton sRGB 0..255. */
export type F = readonly [number, number, number];
export type Blick = 's' | 'n' | 'o' | 'w';

const NACH: Record<Blick, readonly [number, number]> = { s: [0, 1], n: [0, -1], o: [1, 0], w: [-1, 0] };

/** Fester „Zufall“ 0..1, damit jedes Gerät dasselbe Modell baut. */
export const rauschen = (i: number): number => {
  const v = Math.sin(i * 12.9898 + 4.1414) * 43758.5453;
  return v - Math.floor(v);
};
export const ton = (f: F, k: number): F => [Math.min(255, f[0] * k), Math.min(255, f[1] * k), Math.min(255, f[2] * k)];

/** Ring eines Lofts: Mitte (x, y, z) und Halbmesser in x und z. */
export type Ring = readonly [x: number, y: number, z: number, rx: number, rz: number];

export class Netz {
  readonly p: number[] = [];
  readonly n: number[] = [];
  readonly c: number[] = [];

  tri(a: V3, b: V3, c: V3, f: F): void {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) return;
    for (const q of [a, b, c]) {
      this.p.push(q[0], q[1], q[2]);
      this.n.push(nx / l, ny / l, nz / l);
      this.c.push(f[0] / 255, f[1] / 255, f[2] / 255);
    }
  }

  quad(a: V3, b: V3, c: V3, d: V3, f: F): void {
    this.tri(a, b, c, f);
    this.tri(a, c, d, f);
  }

  /** Kegelstumpf mit `n` Seiten; `r1 = 0` ergibt eine Spitze. `dreh` in Grad. */
  prisma(x: number, y: number, z: number, n: number, r0: number, r1: number, h: number, f: F, dreh = 180 / n, deckel = true): void {
    const P = (i: number, r: number, yy: number): V3 => {
      const a = (dreh * Math.PI) / 180 + (i * 2 * Math.PI) / n;
      return [x + r * Math.cos(a), yy, z - r * Math.sin(a)];
    };
    for (let i = 0; i < n; i += 1) {
      this.quad(P(i, r0, y), P(i + 1, r0, y), P(i + 1, r1, y + h), P(i, r1, y + h), f);
      if (deckel && r1 > 0) this.tri([x, y + h, z], P(i, r1, y + h), P(i + 1, r1, y + h), f);
    }
  }

  /** Quader (ohne Boden): Mitte (x, z), Unterkante y. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, f: F): void {
    const [a, b, c, e, g, i] = [x - w / 2, x + w / 2, z - d / 2, z + d / 2, y, y + h];
    this.quad([a, g, e], [b, g, e], [b, i, e], [a, i, e], f);
    this.quad([b, g, c], [a, g, c], [a, i, c], [b, i, c], f);
    this.quad([b, g, e], [b, g, c], [b, i, c], [b, i, e], f);
    this.quad([a, g, c], [a, g, e], [a, i, e], [a, i, c], f);
    this.quad([a, i, e], [b, i, e], [b, i, c], [a, i, c], f);
  }

  /** Quadratischer Schaft bzw. Pyramide (`w1 = 0`). */
  turm(x: number, y: number, z: number, w0: number, w1: number, h: number, f: F): void {
    this.prisma(x, y, z, 4, w0 * Math.SQRT1_2, w1 * Math.SQRT1_2, h, f, 45);
  }

  /** Stab mit quadratischem Querschnitt von `a` nach `b` (Rippen, Strebebögen, Zweige). */
  stab(a: V3, b: V3, dicke: number, f: F): void {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
    const l = Math.hypot(...d) || 1;
    const u = [d[0] / l, d[1] / l, d[2] / l] as const;
    const h: V3 = Math.abs(u[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const kreuz = (p: V3, q: V3): V3 => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
    const s0 = kreuz(u, h);
    const ls = Math.hypot(...s0) || 1;
    const s: V3 = [(s0[0] / ls) * (dicke / 2), (s0[1] / ls) * (dicke / 2), (s0[2] / ls) * (dicke / 2)];
    const t = kreuz(u, s);
    const E = (p: V3, i: number, j: number): V3 => [p[0] + s[0] * i + t[0] * j, p[1] + s[1] * i + t[1] * j, p[2] + s[2] * i + t[2] * j];
    const ecken = [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const;
    for (let k = 0; k < 4; k += 1) {
      const [i, j] = ecken[k]!;
      const [m, n] = ecken[(k + 1) % 4]!;
      this.quad(E(a, i, j), E(a, m, n), E(b, m, n), E(b, i, j), f);
    }
  }

  /** Satteldach über `w × d`; First entlang x (`laengs = 'x'`) oder z. Giebeldreiecke in `wand`. */
  sattel(x: number, y: number, z: number, w: number, d: number, h: number, dach: F, wand: F, laengs: 'x' | 'z' = 'x', ueber = 0.35): void {
    if (laengs === 'x') {
      const [a, b, c, e] = [x - w / 2, x + w / 2, z - d / 2, z + d / 2];
      this.quad([a - ueber, y, e + ueber], [b + ueber, y, e + ueber], [b + ueber, y + h, z], [a - ueber, y + h, z], dach);
      this.quad([b + ueber, y, c - ueber], [a - ueber, y, c - ueber], [a - ueber, y + h, z], [b + ueber, y + h, z], ton(dach, 0.85));
      this.tri([b, y, e], [b, y, c], [b, y + h, z], wand);
      this.tri([a, y, c], [a, y, e], [a, y + h, z], wand);
    } else {
      const [a, b, c, e] = [x - w / 2, x + w / 2, z - d / 2, z + d / 2];
      this.quad([b + ueber, y, e + ueber], [b + ueber, y, c - ueber], [x, y + h, c - ueber], [x, y + h, e + ueber], ton(dach, 0.9));
      this.quad([a - ueber, y, c - ueber], [a - ueber, y, e + ueber], [x, y + h, e + ueber], [x, y + h, c - ueber], dach);
      this.tri([a, y, e], [b, y, e], [x, y + h, e], wand);
      this.tri([b, y, c], [a, y, c], [x, y + h, c], wand);
    }
  }

  /** Walmdach: First entlang x, an beiden Enden um `walm` eingerückt. */
  walmdach(x: number, y: number, z: number, w: number, d: number, h: number, walm: number, f: F): void {
    const [a, b, c, e] = [x - w / 2 - 0.3, x + w / 2 + 0.3, z - d / 2 - 0.3, z + d / 2 + 0.3];
    const l: V3 = [x - w / 2 + walm, y + h, z];
    const r: V3 = [x + w / 2 - walm, y + h, z];
    this.quad([a, y, e], [b, y, e], r, l, f);
    this.quad([b, y, c], [a, y, c], l, r, ton(f, 0.85));
    this.tri([b, y, e], [b, y, c], r, ton(f, 0.92));
    this.tri([a, y, c], [a, y, e], l, ton(f, 0.92));
  }

  /** Fenster oder Tor auf einer Wand: `(x, z)` auf der Wandfläche, `y` Unterkante; `spitz` setzt einen Spitzbogen auf. */
  fenster(x: number, y: number, z: number, w: number, h: number, f: F, blick: Blick = 's', spitz = 0): void {
    const [nx, nz] = NACH[blick];
    const P = (a: number, yy: number): V3 => [x + nz * a + nx * 0.06, yy, z - nx * a + nz * 0.06];
    this.quad(P(-w / 2, y), P(w / 2, y), P(w / 2, y + h), P(-w / 2, y + h), f);
    if (spitz > 0) this.tri(P(-w / 2, y + h), P(w / 2, y + h), P(0, y + h + spitz), f);
  }

  /** Reihe gleicher Fenster, mittig um `x` (bei `o`/`w` um `z`). */
  reihe(x: number, y: number, z: number, anzahl: number, abstand: number, w: number, h: number, f: F, blick: Blick = 's', spitz = 0, laden?: F): void {
    const [nx, nz] = NACH[blick];
    for (let i = 0; i < anzahl; i += 1) {
      const a = (i - (anzahl - 1) / 2) * abstand;
      this.fenster(x + nz * a, y, z - nx * a, w, h, f, blick, spitz);
      if (laden) for (const s of [-1, 1]) this.fenster(x + nz * (a + s * w * 0.82), y, z - nx * (a + s * w * 0.82), w * 0.5, h, laden, blick);
    }
  }

  /** Gerundeter Körper aus Ringen mit `n` Ecken; `unruhe` verschiebt die Ecken für Fels und Laub. */
  loft(ringe: readonly Ring[], n: number, f: F, unruhe = 0, saat = 1): void {
    const pts = ringe.map(([x, y, z, rx, rz], k) =>
      Array.from({ length: n }, (_, i): V3 => {
        const a = (i * 2 * Math.PI) / n;
        const j = 1 + unruhe * (rauschen(saat + k * 31 + i) - 0.5) * 2;
        return [x + rx * j * Math.cos(a), y, z - rz * j * Math.sin(a)];
      }),
    );
    for (let k = 0; k + 1 < pts.length; k += 1)
      for (let i = 0; i < n; i += 1) {
        const m = (i + 1) % n;
        const g = unruhe ? ton(f, 0.9 + rauschen(saat + k * 7 + i * 3) * 0.2) : f;
        this.quad(pts[k]![i]!, pts[k]![m]!, pts[k + 1]![m]!, pts[k + 1]![i]!, g);
      }
    const top = ringe[ringe.length - 1]!;
    for (let i = 0; i < n; i += 1) this.tri([top[0], top[1], top[2]], pts[pts.length - 1]![i]!, pts[pts.length - 1]![(i + 1) % n]!, f);
  }
}
