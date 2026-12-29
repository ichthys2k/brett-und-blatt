/* Grundlagen der Ammerauen-Netze: Dreiecke sammeln, Farben, runde Fenster. Rein, ohne three und DOM. */
export type P = readonly [number, number, number];

const linear = (c: number): number => (c / 255) ** 2.2;
const farben = new Map<string, P>();
export function farbe(hex: string): P {
  let f = farben.get(hex);
  if (!f) farben.set(hex, (f = [linear(parseInt(hex.slice(1, 3), 16)), linear(parseInt(hex.slice(3, 5), 16)), linear(parseInt(hex.slice(5, 7), 16))]));
  return f;
}

/** Sammelt Dreiecke; Ecken gegen den Uhrzeigersinn, von außen gesehen. */
export class Netz {
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly colors: number[] = [];
  /** Sparsame Fassung: weniger Ecken an Rundem. */
  constructor(readonly schlicht = false) {}

  get dreiecke(): number {
    return this.positions.length / 9;
  }

  tri(a: P, b: P, c: P, hex: string): void {
    const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx] as const;
    const l = Math.hypot(...n);
    if (l < 1e-9) return;
    const f = farbe(hex);
    for (const p of [a, b, c]) {
      this.positions.push(...p);
      this.normals.push(n[0] / l, n[1] / l, n[2] / l);
      this.colors.push(...f);
    }
  }

  /** Ecke mit eigener Normale und Farbe (linear): für Grasdächer, die wie der Boden gezeichnet werden. */
  ecke(p: P, n: P, f: P): void {
    this.positions.push(...p);
    this.normals.push(...n);
    this.colors.push(...f);
  }

  quad(a: P, b: P, c: P, d: P, hex: string): void {
    this.tri(a, b, c, hex);
    this.tri(a, c, d, hex);
  }

  /** Quader aus zwei Ecken; `unten` lässt die Unterseite weg. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, hex: string, unten = false): void {
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], hex);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], hex);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], hex);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], hex);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], hex);
    if (unten) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], hex);
  }

  /** Stehender Kegelstumpf mit `n` Seiten; `r1` = 0 ergibt eine Spitze. */
  kegel(x: number, y0: number, z: number, r0: number, y1: number, r1: number, ecken: number, hex: string, deckel = true): void {
    const n = this.schlicht ? Math.min(ecken, 5) : ecken;
    const pt = (i: number, r: number, y: number): P => [x + Math.cos((i / n) * Math.PI * 2) * r, y, z - Math.sin((i / n) * Math.PI * 2) * r];
    for (let i = 0; i < n; i += 1) {
      this.quad(pt(i, r0, y0), pt(i + 1, r0, y0), pt(i + 1, r1, y1), pt(i, r1, y1), hex);
      if (deckel && r1 > 0) this.tri([x, y1, z], pt(i, r1, y1), pt(i + 1, r1, y1), hex);
    }
  }

  /** Rundes Blätterdach oder Busch: Doppelpyramide in Ringen. */
  ball(x: number, y: number, z: number, rx: number, ry: number, hex: string, n = 7, ringe = 4): void {
    if (this.schlicht) ringe = Math.min(ringe, 3);
    for (let j = 0; j < ringe; j += 1) {
      const [a, b] = [-Math.PI / 2 + (j / ringe) * Math.PI, -Math.PI / 2 + ((j + 1) / ringe) * Math.PI];
      this.kegel(x, y + Math.sin(a) * ry, z, Math.max(0, Math.cos(a)) * rx, y + Math.sin(b) * ry, Math.max(0, Math.cos(b)) * rx, n, hex, false);
    }
  }

  /** Kreisscheibe in einer Wand mit Blick nach Süden (+z); `innen` > 0 ergibt einen Ring. */
  scheibe(x: number, y: number, z: number, r: number, hex: string, innen = 0, ecken = 16): void {
    const n = this.schlicht ? Math.min(ecken, 8) : ecken;
    const pt = (i: number, s: number): P => [x + Math.cos((i / n) * Math.PI * 2) * s, y + Math.sin((i / n) * Math.PI * 2) * s, z];
    for (let i = 0; i < n; i += 1) {
      if (innen > 0) this.quad(pt(i, innen), pt(i, r), pt(i + 1, r), pt(i + 1, innen), hex);
      else this.tri([x, y, z], pt(i, r), pt(i + 1, r), hex);
    }
  }

  /** Satteldach über einem Rechteck, First entlang der längeren Seite, samt Giebeln. */
  satteldach(x0: number, z0: number, x1: number, z1: number, y: number, hoch: number, hex: string, giebel: string): void {
    const [mx, mz, u] = [(x0 + x1) / 2, (z0 + z1) / 2, 0.5];
    if (x1 - x0 >= z1 - z0) {
      this.quad([x0 - u, y, z1 + u], [x1 + u, y, z1 + u], [x1 + u, y + hoch, mz], [x0 - u, y + hoch, mz], hex);
      this.quad([x1 + u, y, z0 - u], [x0 - u, y, z0 - u], [x0 - u, y + hoch, mz], [x1 + u, y + hoch, mz], hex);
      this.tri([x1, y, z1], [x1, y, z0], [x1, y + hoch, mz], giebel);
      this.tri([x0, y, z0], [x0, y, z1], [x0, y + hoch, mz], giebel);
    } else {
      this.quad([x1 + u, y, z1 + u], [x1 + u, y, z0 - u], [mx, y + hoch, z0 - u], [mx, y + hoch, z1 + u], hex);
      this.quad([x0 - u, y, z0 - u], [x0 - u, y, z1 + u], [mx, y + hoch, z1 + u], [mx, y + hoch, z0 - u], hex);
      this.tri([x0, y, z1], [x1, y, z1], [mx, y + hoch, z1], giebel);
      this.tri([x1, y, z0], [x0, y, z0], [mx, y + hoch, z0], giebel);
    }
  }
}


/** Sparsam leuchtet nichts: Fensterglas wandert blau ins feste Netz, ein Zeichenaufruf weniger je Ort. */
export class Glas extends Netz {
  constructor(private readonly ziel: Netz) {
    super(true);
  }

  override tri(a: P, b: P, c: P): void {
    this.ziel.tri(a, b, c, '#5d7f96');
  }
}

export const HOLZ = '#7a5233';
export const HOLZ_HELL = '#a87c4f';
export const STEIN = '#b9ad97';
export const PUTZ = '#e8d6ae';
export const GLUT = '#ffffff';

/** Rundes Fenster mit Rahmen und Sprossen; das Glas leuchtet. */
export function fenster(n: Netz, licht: Netz, x: number, y: number, z: number, r: number): void {
  n.scheibe(x, y, z + 0.04, r * 1.25, HOLZ, r);
  licht.scheibe(x, y, z + 0.03, r, GLUT);
  n.box(x - 0.04, y - r, z + 0.02, x + 0.04, y + r, z + 0.08, HOLZ);
  n.box(x - r, y - 0.04, z + 0.02, x + r, y + 0.04, z + 0.08, HOLZ);
}
