/*
 * Die Netze der Ammerauen: je Ort ein zusammengefasstes Netz mit Farben je Ecke (ein Zeichenaufruf) und eines für alles,
 * was abends leuchtet (Fenster, Herd). Flach schattiert und ohne Texturen. Rein, ohne three und DOM.
 */
import { BAEUME, ROSECK, ROSECK_BAU, reben, roseckMauer, BAHNSTEIG, ERDHAEUSER, FESTTISCHE, GLEIS, HECKEN, HOEFE, AMMER_KIRCHE, LINDE, SCHLOSS, STUBE, STUBE_RAUM, STUBE_TUER, TURMDACH_FARBE, AMMER_SCHILDER, stirnZ, vorgarten, type Erdhaus, type Hof } from './ammerauen';
import { wiesenFarbe } from './gelaende';
import { hash2 } from './rng';

type P = readonly [number, number, number];

const linear = (c: number): number => (c / 255) ** 2.2;
const farben = new Map<string, P>();
function farbe(hex: string): P {
  let f = farben.get(hex);
  if (!f) farben.set(hex, (f = [linear(parseInt(hex.slice(1, 3), 16)), linear(parseInt(hex.slice(3, 5), 16)), linear(parseInt(hex.slice(5, 7), 16))]));
  return f;
}

/** Sammelt Dreiecke; Ecken gegen den Uhrzeigersinn, von außen gesehen. */
export class Netz {
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly colors: number[] = [];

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
  kegel(x: number, y0: number, z: number, r0: number, y1: number, r1: number, n: number, hex: string, deckel = true): void {
    const pt = (i: number, r: number, y: number): P => [x + Math.cos((i / n) * Math.PI * 2) * r, y, z - Math.sin((i / n) * Math.PI * 2) * r];
    for (let i = 0; i < n; i += 1) {
      this.quad(pt(i, r0, y0), pt(i + 1, r0, y0), pt(i + 1, r1, y1), pt(i, r1, y1), hex);
      if (deckel && r1 > 0) this.tri([x, y1, z], pt(i, r1, y1), pt(i + 1, r1, y1), hex);
    }
  }

  /** Rundes Blätterdach oder Busch: Doppelpyramide in Ringen. */
  ball(x: number, y: number, z: number, rx: number, ry: number, hex: string, n = 7, ringe = 4): void {
    for (let j = 0; j < ringe; j += 1) {
      const [a, b] = [-Math.PI / 2 + (j / ringe) * Math.PI, -Math.PI / 2 + ((j + 1) / ringe) * Math.PI];
      this.kegel(x, y + Math.sin(a) * ry, z, Math.max(0, Math.cos(a)) * rx, y + Math.sin(b) * ry, Math.max(0, Math.cos(b)) * rx, n, hex, false);
    }
  }

  /** Kreisscheibe in einer Wand mit Blick nach Süden (+z); `innen` > 0 ergibt einen Ring. */
  scheibe(x: number, y: number, z: number, r: number, hex: string, innen = 0, n = 16): void {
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

export interface AmmerGruppe {
  id: 'pfaeffingen' | 'entringen' | 'auen';
  fest: Netz;
  licht: Netz;
  /** Grasdächer: bekommen den Stoff des Geländes. */
  gras: Netz;
}

export interface AmmerNetze {
  gruppen: AmmerGruppe[];
  /** Mündungen der Schornsteine. */
  rauch: P[];
}

const HOLZ = '#7a5233';
const HOLZ_HELL = '#a87c4f';
const STEIN = '#b9ad97';
const PUTZ = '#e8d6ae';
const GLUT = '#ffffff';

/** Rundes Fenster mit Rahmen und Sprossen; das Glas leuchtet. */
function fenster(n: Netz, licht: Netz, x: number, y: number, z: number, r: number): void {
  n.scheibe(x, y, z + 0.04, r * 1.25, HOLZ, r);
  licht.scheibe(x, y, z + 0.03, r, GLUT);
  n.box(x - 0.04, y - r, z + 0.02, x + 0.04, y + r, z + 0.08, HOLZ);
  n.box(x - r, y - 0.04, z + 0.02, x + r, y + 0.04, z + 0.08, HOLZ);
}

/** Ein Erdhaus: Graskuppel, Stirnwand mit Rundtür und runden Fenstern, Schornstein und Vorgarten. */
export function erdhaus(n: Netz, licht: Netz, gras: Netz, h: Erdhaus, nr: number): P {
  const { x, z, r } = h;
  const y = h.y - 0.15;
  const [rx, ry, rz] = [r, r * 0.76, r * 0.95];
  const f = stirnZ(h);
  const kreis = (dz: number) => Math.sqrt(Math.max(0, 1 - (dz / rz) ** 2));
  const punkt = (dz: number, t: number): P => [x + Math.cos(t) * rx * kreis(dz), y + Math.sin(t) * ry * kreis(dz), z + dz];
  // Kuppel: von hinten bis zur Stirnwand, oben etwas über sie hinaus. Farbe wie die Wiese darunter, weich schattiert.
  const [SCHEIBEN, BOGEN] = [7, 12];
  const grasEcke = (p: P) => {
    const nach = [(p[0] - x) / rx ** 2, (p[1] - y) / ry ** 2, (p[2] - z) / rz ** 2] as const;
    const l = Math.hypot(...nach) || 1;
    gras.ecke(p, [nach[0] / l, nach[1] / l, nach[2] / l], wiesenFarbe(p[0], p[2], h.y));
  };
  for (let i = 0; i < SCHEIBEN; i += 1) {
    const [a, b] = [-rz + ((f + rz) * i) / SCHEIBEN, -rz + ((f + rz) * (i + 1)) / SCHEIBEN];
    for (let k = 0; k < BOGEN; k += 1) {
      const [s, t] = [(k / BOGEN) * Math.PI, ((k + 1) / BOGEN) * Math.PI];
      for (const p of [punkt(a, s), punkt(a, t), punkt(b, t), punkt(a, s), punkt(b, t), punkt(b, s)]) grasEcke(p);
    }
  }
  // Blumen und Büschel auf dem Dach.
  for (let i = 0; i < 14; i += 1) {
    const dz = -rz * 0.8 + hash2(nr + 8861, i, 1) * (rz * 0.8 + f * 0.8);
    const t = 0.5 + hash2(nr + 8862, i, 2) * (Math.PI - 1);
    const [px, py, pz] = punkt(dz, t);
    n.kegel(px, py - 0.1, pz, 0.2, py + 0.3, 0, 4, ['#f2d34a', '#e8776a', '#f4f0e4', '#5a9a3c'][i % 4]!);
  }
  // Stirnwand; in der Stube mit offener Tür.
  const A = rx * kreis(f);
  const B = ry * kreis(f);
  const hoehe = (dx: number) => B * Math.sqrt(Math.max(0, 1 - (dx / A) ** 2));
  const bogen = (dx: number) => (h.offen && Math.abs(dx) < STUBE_TUER - 1e-6 ? 1.65 + Math.sqrt(STUBE_TUER ** 2 - dx * dx) : null);
  const schnitte = [...new Set([...Array.from({ length: 21 }, (_, i) => -A + (A * i) / 10), ...(h.offen ? [-1, -0.8, -0.5, -0.2, 0.2, 0.5, 0.8, 1] : [])])].sort((a, b) => a - b);
  const front = z + f - 0.05;
  for (let i = 0; i + 1 < schnitte.length; i += 1) {
    const [a, b] = [schnitte[i]!, schnitte[i + 1]!];
    const offen = bogen((a + b) / 2) !== null;
    const ya = offen ? y + (bogen(a) ?? 1.65) : y - 0.2;
    const yb = offen ? y + (bogen(b) ?? 1.65) : y - 0.2;
    n.quad([x + a, ya, front], [x + b, yb, front], [x + b, y + hoehe(b), front], [x + a, y + hoehe(a), front], PUTZ);
  }
  // Holzbalken am Rand der Stirnwand.
  for (let i = 0; i < 14; i += 1) {
    const [s, t] = [(i / 14) * Math.PI, ((i + 1) / 14) * Math.PI];
    const rand = (w: number, mehr: number): P => [x + Math.cos(w) * (A + mehr), y + Math.sin(w) * (B + mehr), front + 0.06];
    n.quad(rand(s, -0.35), rand(s, 0.02), rand(t, 0.02), rand(t, -0.35), HOLZ);
  }
  if (h.offen) {
    // Steinbogen um die Öffnung; die Tür steht nach innen offen.
    for (let i = 0; i < 10; i += 1) {
      const [s, t] = [(i / 10) * Math.PI, ((i + 1) / 10) * Math.PI];
      const p = (w: number, rr: number): P => [x + Math.cos(w) * rr, y + 1.65 + Math.sin(w) * rr, front + 0.08];
      n.quad(p(s, STUBE_TUER), p(s, STUBE_TUER + 0.3), p(t, STUBE_TUER + 0.3), p(t, STUBE_TUER), STEIN);
    }
    for (const s of [-1, 1]) n.box(x + s * STUBE_TUER - 0.15, y, front - 0.1, x + s * STUBE_TUER + 0.15, y + 1.65, front + 0.1, STEIN);
    n.box(x - STUBE_TUER, y + 0.1, z + STUBE_RAUM.z1 - 1.9, x - STUBE_TUER + 0.12, y + 2.4, z + STUBE_RAUM.z1, h.tuer);
  } else {
    const d = Math.min(1.15, B * 0.36);
    n.scheibe(x, y + d + 0.15, front + 0.05, d + 0.22, STEIN, d);
    n.scheibe(x, y + d + 0.15, front + 0.04, d, h.tuer);
    for (const s of [-0.4, 0.4]) n.box(x + s * d - 0.02, y + 0.25, front + 0.03, x + s * d + 0.02, y + d * 1.9, front + 0.06, HOLZ);
    // Ein schlichter Riegel an der Seite.
    n.box(x + d * 0.55, y + d + 0.05, front + 0.05, x + d * 0.85, y + d + 0.15, front + 0.14, '#3a3a3e');
  }
  const wx = A * (h.offen ? 0.56 : 0.62);
  const wr = Math.min(h.offen ? 0.75 : r * 0.12, hoehe(wx) * 0.22);
  for (const s of [-1, 1]) fenster(n, licht, x + s * wx, y + Math.max(1.25, B * 0.33), front, wr);
  // Stufe vor der Tür und Schornstein.
  n.box(x - 1.1, y, front, x + 1.1, y + 0.2, front + 0.7, STEIN);
  const cx = x + rx * 0.42;
  const cz = z - rz * 0.25;
  const cy = y + ry * Math.sqrt(Math.max(0, 1 - 0.42 ** 2 - 0.25 ** 2));
  n.box(cx - 0.32, cy - 0.5, cz - 0.32, cx + 0.32, cy + 1.2, cz + 0.32, '#9c6a52');
  n.box(cx - 0.4, cy + 1.2, cz - 0.4, cx + 0.4, cy + 1.38, cz + 0.4, STEIN);
  garten(n, h, nr);
  return [cx, cy + 1.5, cz];
}

function zaun(n: Netz, x0: number, z0: number, x1: number, z1: number, y: number): void {
  const laenge = Math.hypot(x1 - x0, z1 - z0);
  const k = Math.max(1, Math.round(laenge / 0.9));
  for (let i = 0; i <= k; i += 1) {
    const [px, pz] = [x0 + ((x1 - x0) * i) / k, z0 + ((z1 - z0) * i) / k];
    n.box(px - 0.07, y, pz - 0.07, px + 0.07, y + 0.85, pz + 0.07, HOLZ_HELL);
  }
  for (const hoch of [0.35, 0.65]) n.box(Math.min(x0, x1) - 0.04, y + hoch, Math.min(z0, z1) - 0.04, Math.max(x0, x1) + 0.04, y + hoch + 0.09, Math.max(z0, z1) + 0.04, HOLZ_HELL);
}

/** Zaun, Beete mit Gemüse und Blumen, Wäscheleine und Fass. */
function garten(n: Netz, h: Erdhaus, nr: number): void {
  const vorn = h.z + stirnZ(h);
  for (const [x0, z0, x1, z1] of vorgarten(h)) zaun(n, x0, z0, x1, z1, h.y);
  for (const s of h.offen ? [] : [-1, 1]) {
    const [a, b] = [Math.min(s * 1.6, s * (h.r - 0.3)), Math.max(s * 1.6, s * (h.r - 0.3))];
    for (let j = 0; j < 3; j += 1) {
      const z = vorn + 1.5 + j * 1.2;
      n.box(h.x + a, h.y, z, h.x + b, h.y + 0.18, z + 0.7, '#6b4a32');
      const sorte = ['#4f8f3a', '#e8776a', '#f2d34a', '#9b6fb5', '#d98a2c'][Math.floor(hash2(nr + 8863, j, s + 1) * 5)]!;
      for (let px = a + 0.3; px < b - 0.2; px += 0.75) n.kegel(h.x + px, h.y + 0.15, z + 0.35, 0.24, h.y + 0.55, 0, 4, sorte);
    }
  }
  if (h.leine) {
    const [x, z] = [h.x - h.r - 1.2, vorn + 1];
    for (const dz of [0, 4]) n.box(x - 0.08, h.y, z + dz - 0.08, x + 0.08, h.y + 2, z + dz + 0.08, HOLZ);
    n.box(x - 0.015, h.y + 1.88, z, x + 0.015, h.y + 1.91, z + 4, '#d8d0c0');
    ['#f4f0e4', '#5f88b8', '#c9604f'].forEach((c, i) => n.box(x - 0.025, h.y + 1.05 + (i % 2) * 0.2, z + 0.5 + i * 1.15, x + 0.025, h.y + 1.88, z + 1.35 + i * 1.15, c, true));
  }
  if (h.fass) {
    const x = h.x + h.r * 0.75;
    n.kegel(x, h.y, vorn + 0.8, 0.42, h.y + 0.55, 0.52, 9, HOLZ, false);
    n.kegel(x, h.y + 0.55, vorn + 0.8, 0.52, h.y + 1.1, 0.42, 9, HOLZ);
  }
}

/** Die Stube von innen. */
function stube(n: Netz, licht: Netz): void {
  const { x, z, y } = STUBE;
  const { halbX, z0, z1, hoehe } = STUBE_RAUM;
  const [a, b] = [z + z0, z + z1];
  const wand = '#ecdcb6';
  for (let i = 0; i < 10; i += 1) n.box(x - halbX + (i * halbX) / 5, y - 0.05, a, x - halbX + ((i + 1) * halbX) / 5 - 0.04, y + 0.05 + (i % 2) * 0.004, z + stirnZ(STUBE), i % 2 ? '#8a5c38' : '#966843');
  n.box(x - halbX - 0.3, y, a - 0.3, x + halbX + 0.3, y + hoehe, a, wand);
  for (const s of [-1, 1]) {
    n.box(x + s * halbX - (s < 0 ? 0.3 : 0), y, a, x + s * halbX + (s > 0 ? 0.3 : 0), y + hoehe, b, wand);
    n.box(x + (s < 0 ? -halbX : STUBE_TUER), y, b, x + (s < 0 ? -STUBE_TUER : halbX), y + hoehe, b + 0.3, wand);
  }
  n.box(x - STUBE_TUER, y + 2.75, b, x + STUBE_TUER, y + hoehe, b + 0.3, wand);
  n.box(x - halbX - 0.3, y + hoehe, a - 0.3, x + halbX + 0.3, y + hoehe + 0.15, b + 0.3, '#caa877', true);
  for (const dz of [-2.4, -0.2, 1.8]) n.box(x - halbX, y + hoehe - 0.25, z + dz, x + halbX, y + hoehe, z + dz + 0.25, HOLZ, true);
  // Teppich, runder Tisch mit Hockern, Bett, Herd und Regal.
  n.kegel(x, y + 0.05, z - 0.5, 2.1, y + 0.08, 2.1, 14, '#a8473a');
  n.kegel(x, y, z - 0.5, 0.18, y + 0.75, 0.18, 6, HOLZ);
  n.kegel(x, y + 0.75, z - 0.5, 0.9, y + 0.85, 0.9, 12, HOLZ_HELL);
  for (const [dx, dz] of [[-1.35, 0], [1.35, 0], [0, -1.35]] as const) n.kegel(x + dx, y, z - 0.5 + dz, 0.3, y + 0.5, 0.3, 8, HOLZ);
  n.box(x - 3.9, y, z - 3.9, x - 2.3, y + 0.45, z - 1.2, HOLZ);
  n.box(x - 3.85, y + 0.45, z - 3.85, x - 2.35, y + 0.62, z - 1.25, '#5f88b8');
  n.box(x - 3.6, y + 0.62, z - 3.75, x - 2.6, y + 0.8, z - 3.2, '#f4f0e4');
  n.box(x + 2.2, y, z - 4, x + 3.8, y + 1.6, z - 3.2, STEIN);
  n.box(x + 2.55, y + 1.6, z - 4, x + 3.45, y + hoehe, z - 3.6, STEIN);
  licht.box(x + 2.55, y + 0.3, z - 3.22, x + 3.45, y + 0.95, z - 3.17, GLUT);
  n.box(x + 3.5, y + 0.9, z - 1.6, x + 4, y + 2.5, z + 1.2, HOLZ);
  for (let i = 0; i < 9; i += 1) n.box(x + 3.42, y + 1.1 + Math.floor(i / 3) * 0.45, z - 1.45 + (i % 3) * 0.9, x + 3.5, y + 1.4 + Math.floor(i / 3) * 0.45, z - 0.95 + (i % 3) * 0.9, ['#c9604f', '#5f88b8', '#d9b462'][i % 3]!);
  n.box(x - 0.02, y + hoehe - 0.8, z - 0.52, x + 0.02, y + hoehe - 0.2, z - 0.48, '#3a3a3e');
  licht.box(x - 0.18, y + hoehe - 1.1, z - 0.68, x + 0.18, y + hoehe - 0.8, z - 0.32, GLUT);
}

/** Ein langes, niedriges Haus mit Satteldach, Tür und Fenstern. */
function hof(n: Netz, licht: Netz, h: Hof): void {
  const [x0, x1, z0, z1] = [h.x - h.w / 2, h.x + h.w / 2, h.z - h.d / 2, h.z + h.d / 2];
  n.box(x0, h.y - 0.3, z0, x1, h.y + h.wand, z1, h.wandFarbe);
  n.satteldach(x0, z0, x1, z1, h.y + h.wand, h.dach, h.dachFarbe, h.wandFarbe);
  n.box(h.x + h.w * 0.22 - 0.35, h.y + h.wand, h.z - 0.35, h.x + h.w * 0.22 + 0.35, h.y + h.wand + h.dach + 0.7, h.z + 0.35, '#9c6a52');
  // Fenster und Balken an den Längsseiten.
  const quer = h.tuer !== 's';
  const lang = quer ? h.d : h.w;
  const stueck = Math.floor(lang / 3);
  for (let i = 0; i < stueck; i += 1) {
    const m = -lang / 2 + ((i + 0.5) * lang) / stueck;
    const tuer = i === Math.floor(stueck / 2);
    for (const s of [-1, 1]) {
      const vorn = s === (h.tuer === 'w' ? -1 : 1);
      const [hoch, breit, unten] = tuer && vorn ? [2.1, 0.6, 0] : [0.8, 0.45, 1.1];
      const glas = tuer && vorn ? n : licht;
      const c = tuer && vorn ? HOLZ : GLUT;
      if (quer) {
        const wx = h.x + s * (h.w / 2);
        glas.box(wx - 0.05, h.y + unten, h.z + m - breit, wx + 0.05, h.y + unten + hoch, h.z + m + breit, c);
        n.box(wx - 0.07, h.y + unten + hoch, h.z + m - breit - 0.1, wx + 0.07, h.y + unten + hoch + 0.14, h.z + m + breit + 0.1, HOLZ);
      } else {
        const wz = h.z + s * (h.d / 2);
        glas.box(h.x + m - breit, h.y + unten, wz - 0.05, h.x + m + breit, h.y + unten + hoch, wz + 0.05, c);
        n.box(h.x + m - breit - 0.1, h.y + unten + hoch, wz - 0.07, h.x + m + breit + 0.1, h.y + unten + hoch + 0.14, wz + 0.07, HOLZ);
      }
    }
  }
}

/** Die Kirche mit dem grünen Turmdach. */
function kirche(n: Netz, licht: Netz): void {
  const { x, z, y, schiff, turm } = AMMER_KIRCHE;
  const wand = '#efe7d4';
  const [x0, x1, z0, z1] = [x - schiff.w / 2, x + schiff.w / 2, z - schiff.d / 2, z + schiff.d / 2];
  n.box(x0, y - 0.3, z0, x1, y + schiff.wand, z1, wand);
  n.satteldach(x0, z0, x1, z1, y + schiff.wand, schiff.dach, '#8d4a36', wand);
  for (let i = 0; i < 4; i += 1) {
    const wx = x0 + 2.2 + i * 3.5;
    for (const wz of [z0, z1]) {
      licht.box(wx - 0.45, y + 2, wz - 0.05, wx + 0.45, y + 4.4, wz + 0.05, GLUT);
      n.box(wx - 0.6, y + 4.4, wz - 0.08, wx + 0.6, y + 4.6, wz + 0.08, STEIN);
      n.box(wx - 0.04, y + 2, wz - 0.07, wx + 0.04, y + 4.4, wz + 0.07, STEIN);
    }
  }
  const h = turm.w / 2;
  n.box(turm.x - h, y - 0.3, turm.z - h, turm.x + h, y + turm.wand, turm.z + h, wand);
  for (const hoch of [6, turm.wand - 0.3]) n.box(turm.x - h - 0.2, y + hoch, turm.z - h - 0.2, turm.x + h + 0.2, y + hoch + 0.3, turm.z + h + 0.2, STEIN);
  // Das grüne Dach: vier Flächen zur Spitze, darauf Knauf und Wetterfahne.
  const u = h + 0.45;
  const fuss = y + turm.wand;
  const spitze: P = [turm.x, fuss + turm.spitze, turm.z];
  const ecken: P[] = [[turm.x - u, fuss, turm.z + u], [turm.x + u, fuss, turm.z + u], [turm.x + u, fuss, turm.z - u], [turm.x - u, fuss, turm.z - u]];
  ecken.forEach((e, i) => n.tri(e, ecken[(i + 1) % 4]!, spitze, i % 2 ? '#388a66' : TURMDACH_FARBE));
  n.ball(turm.x, spitze[1] + 0.2, turm.z, 0.3, 0.3, '#d9b462');
  n.box(turm.x - 0.04, spitze[1] + 0.4, turm.z - 0.04, turm.x + 0.04, spitze[1] + 1.3, turm.z + 0.04, '#3a3a3e');
  n.box(turm.x + 0.04, spitze[1] + 1, turm.z - 0.02, turm.x + 0.6, spitze[1] + 1.25, turm.z + 0.02, '#d9b462');
  // Zifferblätter und Schallfenster.
  for (const s of [-1, 1]) {
    n.box(turm.x - 0.5, fuss - 3, turm.z + s * h - 0.04, turm.x + 0.5, fuss - 1.3, turm.z + s * h + 0.04, '#3a3430');
    n.box(turm.x + s * h - 0.04, fuss - 3, turm.z - 0.5, turm.x + s * h + 0.04, fuss - 1.3, turm.z + 0.5, '#3a3430');
  }
  n.scheibe(turm.x, y + 8.5, turm.z + h + 0.06, 1, '#f4f0e4');
  n.box(turm.x - 0.05, y + 8.5, turm.z + h + 0.07, turm.x + 0.05, y + 9.3, turm.z + h + 0.1, '#2a2a2e');
  n.box(turm.x, y + 8.45, turm.z + h + 0.07, turm.x + 0.55, y + 8.55, turm.z + h + 0.1, '#2a2a2e');
  // Portal unten im Turm.
  n.box(turm.x - 1, y, turm.z + h - 0.02, turm.x + 1, y + 2.8, turm.z + h + 0.1, HOLZ);
}

/** Gleis, Holzbahnsteig mit Unterstand. */
function bahn(n: Netz, licht: Netz, boden: (x: number, z: number) => number): void {
  const { x0, x1, z } = GLEIS;
  for (let x = x0; x < x1; x += 2) {
    const e = Math.min(x1, x + 2);
    const [a, b] = [boden(x, z), boden(e, z)];
    n.box(x + 0.3, a - 0.1, z - 1.2, x + 0.75, a + 0.1, z + 1.2, '#6b4a32');
    for (const s of [-0.72, 0.72]) n.quad([x, a + 0.18, z + s + 0.07], [e, b + 0.18, z + s + 0.07], [e, b + 0.18, z + s - 0.07], [x, a + 0.18, z + s - 0.07], '#6f747c');
  }
  const s = BAHNSTEIG;
  n.box(s.x0, s.y - 0.2, s.z0, s.x1, s.y + 0.18, s.z1, HOLZ_HELL);
  for (let x = s.x0 + 0.1; x < s.x1; x += 0.8) n.box(x, s.y + 0.18, s.z0, x + 0.06, s.y + 0.19, s.z1, HOLZ);
  const [a, b] = [s.x0 + 7, s.x0 + 15];
  for (const x of [a, b]) for (const pz of [s.z0 + 0.2, s.z0 + 2.2]) n.box(x - 0.1, s.y, pz - 0.1, x + 0.1, s.y + 3, pz + 0.1, HOLZ);
  n.satteldach(a, s.z0, b, s.z0 + 2.4, s.y + 3, 0.9, '#8d4a36', HOLZ_HELL);
  n.box(a + 1.5, s.y + 0.18, s.z0 + 0.4, b - 1.5, s.y + 0.65, s.z0 + 0.95, HOLZ);
  for (const x of [s.x0 + 2, s.x1 - 2]) {
    n.box(x - 0.08, s.y, s.z0 + 0.3, x + 0.08, s.y + 2.6, s.z0 + 0.46, '#3a3a3e');
    licht.box(x - 0.2, s.y + 2.6, s.z0 + 0.18, x + 0.2, s.y + 3, s.z0 + 0.58, GLUT);
  }
}

function schloss(n: Netz, licht: Netz): void {
  const { x, z, y, turm } = SCHLOSS;
  const wand = '#e4d8bd';
  n.box(x - 6, y - 0.5, z - 4, x + 6, y + 6, z + 4, wand);
  n.satteldach(x - 6, z - 4, x + 6, z + 4, y + 6, 4.5, '#9a4434', wand);
  for (const hoch of [1.2, 3.8]) for (let i = 0; i < 4; i += 1) licht.box(x - 4.6 + i * 2.8, y + hoch, z + 3.98, x - 3.8 + i * 2.8, y + hoch + 1.1, z + 4.06, GLUT);
  n.box(x - 0.8, y, z + 4, x + 0.8, y + 2.4, z + 4.12, HOLZ);
  n.kegel(turm.x, y - 0.5, turm.z, turm.r, y + 10, turm.r, 10, wand);
  n.kegel(turm.x, y + 10, turm.z, turm.r + 0.5, y + 15, 0, 10, '#9a4434', false);
  for (const hoch of [3.5, 7.5]) licht.box(turm.x - 0.35, y + hoch, turm.z + turm.r - 0.1, turm.x + 0.35, y + hoch + 1, turm.z + turm.r + 0.02, GLUT);
  n.box(turm.x - 0.04, y + 15, turm.z - 0.04, turm.x + 0.04, y + 16.6, turm.z + 0.04, '#3a3a3e');
  n.box(turm.x + 0.04, y + 16, turm.z - 0.02, turm.x + 1.1, y + 16.55, turm.z + 0.02, '#c9604f');
  // Niedrige Mauer um die Kuppe, vorn offen.
  for (let i = 0; i < 24; i += 1) {
    const w = (i / 24) * Math.PI * 2;
    if (Math.sin(w) > 0.85) continue;
    const [px, pz] = [x + Math.cos(w) * 13.5, z + Math.sin(w) * 13.5];
    n.kegel(px, y - 1.5, pz, 1, y + 0.9, 0.95, 6, STEIN);
  }
}

/** Schloss Roseck: helles Haupthaus mit Staffelgiebeln, viereckiger Turm mit Schieferhelm, Ringmauer mit Zinnen und Weinberg. */
function roseck(n: Netz, licht: Netz, boden: (x: number, z: number) => number): void {
  const { x, z, y } = ROSECK;
  const { haus, fluegel, turm, mauer } = ROSECK_BAU;
  const [wand, ziegel, schiefer] = ['#f3ead2', '#b0503a', '#54606e'];
  for (const t of [haus, fluegel]) {
    n.box(x + t.x0, y - 0.5, z + t.z0, x + t.x1, y + t.wand, z + t.z1, wand);
    n.satteldach(x + t.x0, z + t.z0, x + t.x1, z + t.z1, y + t.wand, t.dach, ziegel, wand);
  }
  // Staffelgiebel an den Enden des Haupthauses.
  const mz = z + (haus.z0 + haus.z1) / 2;
  const tief = (haus.z1 - haus.z0) / 2 + 0.6;
  for (const gx of [x + haus.x0, x + haus.x1]) {
    for (let i = 0; i < 4; i += 1) {
      const halb = tief * (1 - i / 4.2);
      n.box(gx - 0.35, y + haus.wand + i * 1.15, mz - halb, gx + 0.35, y + haus.wand + (i + 1) * 1.15, mz + halb, wand);
    }
  }
  // Fensterreihen nach Süden und Westen, Tür zum Hof.
  for (const hoch of [1.4, 3.9, 6.4]) {
    for (let i = 0; i < 4; i += 1) {
      const wx = x + haus.x0 + 1.6 + i * 3;
      licht.box(wx - 0.4, y + hoch, z + haus.z1 - 0.02, wx + 0.4, y + hoch + 1.2, z + haus.z1 + 0.06, GLUT);
      licht.box(wx - 0.4, y + hoch, z + haus.z0 - 0.06, wx + 0.4, y + hoch + 1.2, z + haus.z0 + 0.02, GLUT);
      n.box(wx - 0.55, y + hoch + 1.2, z + haus.z1, wx + 0.55, y + hoch + 1.36, z + haus.z1 + 0.14, '#a8473a');
    }
  }
  for (const hoch of [1.2, 3.2]) for (const dz of [-0.4, 2]) licht.box(x + fluegel.x0 - 0.06, y + hoch, z + dz, x + fluegel.x0 + 0.02, y + hoch + 1, z + dz + 0.8, GLUT);
  n.box(x - 0.8, y, z + haus.z1, x + 0.8, y + 2.6, z + haus.z1 + 0.14, HOLZ);
  // Turm mit Gesims, Helm und Fahne.
  const [tx, tz, h] = [x + turm.x, z + turm.z, turm.w / 2];
  n.box(tx - h, y - 0.5, tz - h, tx + h, y + turm.wand, tz + h, wand);
  n.box(tx - h - 0.3, y + turm.wand - 0.4, tz - h - 0.3, tx + h + 0.3, y + turm.wand, tz + h + 0.3, STEIN);
  const [u, fuss] = [h + 0.45, y + turm.wand];
  const spitze: P = [tx, fuss + turm.spitze, tz];
  const ecken: P[] = [[tx - u, fuss, tz + u], [tx + u, fuss, tz + u], [tx + u, fuss, tz - u], [tx - u, fuss, tz - u]];
  ecken.forEach((e, i) => n.tri(e, ecken[(i + 1) % 4]!, spitze, i % 2 ? '#48525e' : schiefer));
  n.box(tx - 0.04, spitze[1], tz - 0.04, tx + 0.04, spitze[1] + 1.6, tz + 0.04, '#3a3a3e');
  n.box(tx + 0.04, spitze[1] + 1, tz - 0.02, tx + 1.2, spitze[1] + 1.55, tz + 0.02, '#d9b462');
  for (const hoch of [4, 8, 12]) {
    licht.box(tx - 0.35, y + hoch, tz + h - 0.02, tx + 0.35, y + hoch + 1.1, tz + h + 0.06, GLUT);
    licht.box(tx + h - 0.02, y + hoch, tz - 0.35, tx + h + 0.06, y + hoch + 1.1, tz + 0.35, GLUT);
  }
  // Ringmauer mit Zinnen und zwei Torpfosten.
  roseckMauer().forEach(([mx, mz2], i) => {
    n.box(mx - 1.1, y - 2.5, mz2 - 1.1, mx + 1.1, y + 1.8, mz2 + 1.1, STEIN);
    if (i % 2 === 0) n.box(mx - 0.55, y + 1.8, mz2 - 0.55, mx + 0.55, y + 2.6, mz2 + 0.55, '#cabfa8');
  });
  for (const s of [-1, 1]) {
    const px = x + s * (mauer.tor + 0.5);
    n.box(px - 0.6, y - 1, z + mauer.r - 1, px + 0.6, y + 3.6, z + mauer.r + 0.4, STEIN);
    n.kegel(px, y + 3.6, z + mauer.r - 0.3, 1, y + 5, 0, 4, ziegel, false);
  }
  // Reben an Pfählen.
  reben().forEach(([rx, rz], i) => {
    const b = boden(rx, rz);
    n.box(rx - 0.06, b - 0.2, rz - 0.06, rx + 0.06, b + 1.3, rz + 0.06, HOLZ_HELL);
    n.ball(rx, b + 0.85, rz, 0.65, 0.5, i % 3 ? '#5f9a2f' : '#8aa336', 5, 2);
  });
}

function linde(n: Netz): void {
  const { x, z, y, stamm } = LINDE;
  n.kegel(x, y - 0.2, z, stamm * 1.35, y + 1.2, stamm * 0.95, 9, '#6b4a32', false);
  n.kegel(x, y + 1.2, z, stamm * 0.95, y + 5.5, stamm * 0.65, 9, '#6b4a32');
  const kronen: readonly (readonly [number, number, number, number, string])[] = [
    [0, 9.5, 0, 5.6, '#5c9c3c'],
    [-4.4, 7.4, 0.8, 3.8, '#6aaa46'],
    [4.3, 7.8, -0.6, 4, '#528f38'],
    [0.6, 7.2, 4.2, 3.5, '#63a241'],
    [-0.8, 7.6, -4.2, 3.6, '#5c9c3c'],
    [1.6, 12.4, 0.6, 3.4, '#73b44c'],
  ];
  for (const [dx, dy, dz, r, c] of kronen) n.ball(x + dx, y + dy, z + dz, r, r * 0.78, c, 10, 6);
  // Rundbank um den Stamm.
  n.kegel(x, y + 0.45, z, stamm + 0.9, y + 0.6, stamm + 0.9, 10, HOLZ_HELL);
}

function festtische(n: Netz): void {
  for (const [x, z] of FESTTISCHE) {
    n.box(x - 1.2, 4.72, z - 0.45, x + 1.2, 4.82, z + 0.45, HOLZ_HELL, true);
    for (const s of [-1, 1]) {
      n.box(x + s * 0.9 - 0.08, 4, z - 0.3, x + s * 0.9 + 0.08, 4.72, z + 0.3, HOLZ);
      n.box(x - 1.2, 4.42, z + s * 0.85 - 0.18, x + 1.2, 4.5, z + s * 0.85 + 0.18, HOLZ_HELL, true);
      n.box(x + s * 0.9 - 0.06, 4, z - 0.85, x + s * 0.9 + 0.06, 4.42, z + 0.85, HOLZ);
    }
    for (const dx of [-0.6, 0.5]) n.kegel(x + dx, 4.82, z, 0.11, 5.1, 0.13, 6, '#c9883a');
  }
  // Wimpelschnur zwischen Linde und Masten.
  for (const [ax, az] of [[-1553, -1724], [-1562, -1708], [-1581, -1716]] as const) {
    n.box(ax - 0.1, 4, az - 0.1, ax + 0.1, 8, az + 0.1, HOLZ);
    const k = 14;
    for (let i = 1; i < k; i += 1) {
      const t = i / k;
      const [px, pz] = [ax + (LINDE.x - ax) * t, az + (LINDE.z - az) * t];
      const py = 7.9 - Math.sin(t * Math.PI) * 0.7 - t * 2;
      const c = ['#c9604f', '#f2d34a', '#5f88b8', '#f4f0e4'][i % 4]!;
      n.tri([px - 0.3, py, pz], [px, py - 0.55, pz], [px + 0.3, py, pz], c);
      n.tri([px + 0.3, py, pz], [px, py - 0.55, pz], [px - 0.3, py, pz], c);
    }
  }
}

function baeume(n: Netz, boden: (x: number, z: number) => number): void {
  BAEUME.forEach(({ x, z, art, g }, i) => {
    const y = boden(x, z);
    if (art === 'apfel') {
      n.kegel(x, y - 0.2, z, 0.28 * g, y + 1.9 * g, 0.2 * g, 5, '#6b4a32', false);
      n.ball(x, y + 3 * g, z, 2 * g, 1.5 * g, i % 3 ? '#5a9a3c' : '#69a844');
      for (let k = 0; k < 4; k += 1) {
        const w = k * 1.7 + i;
        n.kegel(x + Math.cos(w) * 1.75 * g, y + (2.6 + (k % 2) * 0.6) * g, z + Math.sin(w) * 1.75 * g, 0.17, y + (2.95 + (k % 2) * 0.6) * g, 0, 4, '#d8483c');
      }
    } else {
      n.kegel(x, y - 0.3, z, 0.32 * g, y + 3 * g, 0.22 * g, 5, '#8a8274', false);
      n.ball(x, y + 5.2 * g, z, 2.5 * g, 3.2 * g, i % 2 ? '#3f7d35' : '#4a8a3a');
    }
  });
}

function hecken(n: Netz, boden: (x: number, z: number) => number): void {
  HECKEN.forEach(([x0, z0, x1, z1], nr) => {
    const k = Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.4);
    for (let i = 0; i <= k; i += 1) {
      const [x, z] = [x0 + ((x1 - x0) * i) / k, z0 + ((z1 - z0) * i) / k];
      const g = 0.8 + hash2(8864, nr, i) * 0.4;
      n.ball(x, boden(x, z) + 0.6 * g, z, g, 0.95 * g, i % 3 ? '#477f33' : '#549040', 6, 3);
    }
  });
}

/** Pfosten unter den freistehenden Schildern. */
function schildPfosten(n: Netz, boden: (x: number, z: number) => number, wo: (x: number, z: number) => boolean): void {
  for (const s of AMMER_SCHILDER) {
    if (s.einseitig || s.stil === 'holz' || !wo(s.x, s.z)) continue;
    const r = (s.drehung * Math.PI) / 180;
    for (const seite of [-1, 1]) {
      const d = seite * (s.breite / 2 - 0.2);
      const [x, z] = [s.x + Math.cos(r) * d, s.z - Math.sin(r) * d];
      n.box(x - 0.08, boden(x, z) - 0.2, z - 0.08, x + 0.08, boden(s.x, s.z) + s.y + 0.4, z + 0.08, HOLZ);
    }
  }
}

/** Baut alle Netze; `boden` ist die Höhe des Geländes. */
export function ammerNetze(boden: (x: number, z: number) => number): AmmerNetze {
  const gruppe = (id: AmmerGruppe['id']): AmmerGruppe => ({ id, fest: new Netz(), licht: new Netz(), gras: new Netz() });
  const [pf, en, auen] = [gruppe('pfaeffingen'), gruppe('entringen'), gruppe('auen')];
  const rauch = ERDHAEUSER.map((h, i) => {
    const g = h.id.startsWith('pf') ? pf : en;
    return erdhaus(g.fest, g.licht, g.gras, h, i);
  });
  stube(en.fest, en.licht);
  for (const h of HOEFE) {
    const g = h.id.startsWith('pf') ? pf : en;
    hof(g.fest, g.licht, h);
    rauch.push([h.x + h.w * 0.22, h.y + h.wand + h.dach + 0.9, h.z]);
  }
  kirche(pf.fest, pf.licht);
  bahn(pf.fest, pf.licht, boden);
  schloss(en.fest, en.licht);
  roseck(auen.fest, auen.licht, boden);
  linde(en.fest);
  festtische(en.fest);
  baeume(auen.fest, boden);
  hecken(auen.fest, boden);
  schildPfosten(auen.fest, boden, () => true);
  return { gruppen: [pf, en, auen], rauch };
}
