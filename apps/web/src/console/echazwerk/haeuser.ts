/*
 * Gebäude des Echazwerks aus einfachen Körpern. Jedes hat eine eigene Gestalt mit einem großen Wahrzeichen (Windrad, Sägeblatt,
 * Backkuppel …), damit man es schon am Umriss erkennt: nah höchstens 800 Dreiecke, mittel 150, fern 40, und das Wahrzeichen
 * bleibt auf allen drei Stufen. Maße in Feldern, Mitte der Grundfläche im Ursprung, Schauseite nach +z.
 */
import { BUILDINGS, RECIPES, WARE, defaultRecipe, type BuildingKey } from '@brett-und-blatt/fabrik';
import { BufferAttribute, BufferGeometry, Color } from 'three';
import type { Stufe } from './stufen';

/** Farbe je Ware, in der Reihenfolge des Katalogs. */
export const WARENFARBE: readonly string[] = [
  '#e8c34a', '#4aa3e8', '#8a5a2b', '#b86f4a', '#c9bfa8', '#f4f1e6', '#e6eef5', '#c2374b',
  '#fbf3dc', '#ead7a4', '#d98a35', '#a8694a', '#cf6a3a', '#dcd6f0', '#9fb6dd', '#d23b3b',
  '#fffdf4', '#f7e58a', '#b5452f', '#c99a5b', '#7fae5a', '#e58fb0', '#8d6fc0', '#f0a93b',
];

/** Waren aus dem Gelände, für die es oben keine Farbe gibt: Steine, Sande, Erze und Erde. */
const GELAENDEFARBE: Partial<Record<number, string>> = { [WARE.limestone]: '#efe8cf', [WARE.ashlar]: '#e0d6bb', [WARE.gravel]: '#a9a196', [WARE.soil]: '#8a6446',
  [WARE['river-sand']]: '#d9b877', [WARE['quartz-sand']]: '#f2d79a', [WARE['bog-iron']]: '#8f4a2e', [WARE['copper-ore']]: '#3f9d84', [WARE['oil-shale']]: '#4d4a52',
  [WARE.charcoal]: '#3a3438', [WARE.copper]: '#c87a45', [WARE.bell]: '#d8a53a',
  [WARE.resin]: '#e39a2e', [WARE.bamboo]: '#7fae5a', [WARE.rubber]: '#d8cdb6', [WARE.oil]: '#8a6a2a', [WARE.ink]: '#2f3f8f', [WARE.flax]: '#7ea6e8',
  [WARE.rope]: '#d9b877', [WARE.scaffold]: '#e0a562', [WARE['drive-belt']]: '#5a4a3c',
};
export const warenfarbe = (ware: number): string => WARENFARBE[ware] ?? GELAENDEFARBE[ware] ?? '#ffffff';

export class Koerper {
  /** Ohne die beweglichen Teile: Die zeichnet die Fabrik im Gelände selbst und bewegt sie (`workScene.ts`). */
  bewegt = false;
  private readonly p: number[] = [];
  private readonly f: number[] = [];
  private readonly farbe = new Color();

  dreieck(a: readonly number[], b: readonly number[], c: readonly number[], farbe: string, hell = 1): void {
    this.p.push(...a, ...b, ...c);
    this.farbe.set(farbe).multiplyScalar(hell);
    for (let i = 0; i < 3; i++) this.f.push(this.farbe.r, this.farbe.g, this.farbe.b);
  }

  viereck(a: readonly number[], b: readonly number[], c: readonly number[], d: readonly number[], farbe: string): void {
    this.dreieck(a, b, c, farbe);
    this.dreieck(a, c, d, farbe);
  }

  /** Quader ohne Boden, `y` ist die Unterkante. */
  quader(x: number, y: number, z: number, b: number, h: number, t: number, farbe: string, deckel = farbe): void {
    const [x0, x1, y1, z0, z1] = [x - b / 2, x + b / 2, y + h, z - t / 2, z + t / 2];
    this.viereck([x0, y, z1], [x1, y, z1], [x1, y1, z1], [x0, y1, z1], farbe);
    this.viereck([x1, y, z0], [x0, y, z0], [x0, y1, z0], [x1, y1, z0], farbe);
    this.viereck([x1, y, z1], [x1, y, z0], [x1, y1, z0], [x1, y1, z1], farbe);
    this.viereck([x0, y, z0], [x0, y, z1], [x0, y1, z1], [x0, y1, z0], farbe);
    this.viereck([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], deckel);
  }

  /** Satteldach mit First entlang x. */
  dach(x: number, y: number, z: number, b: number, h: number, t: number, farbe: string, giebel: string): void {
    const [x0, x1, z0, z1, y1] = [x - b / 2, x + b / 2, z - t / 2, z + t / 2, y + h];
    this.viereck([x0, y, z1], [x1, y, z1], [x1, y1, z], [x0, y1, z], farbe);
    this.viereck([x1, y, z0], [x0, y, z0], [x0, y1, z], [x1, y1, z], farbe);
    this.dreieck([x1, y, z1], [x1, y, z0], [x1, y1, z], giebel);
    this.dreieck([x0, y, z0], [x0, y, z1], [x0, y1, z], giebel);
  }

  /** Kegel (`oben` = 0) oder Säule um die Hochachse, ohne Boden. */
  rund(x: number, y: number, z: number, unten: number, oben: number, h: number, ecken: number, farbe: string, deckel = farbe): void {
    const punkt = (i: number, r: number, hoehe: number): number[] => {
      const w = (i / ecken) * Math.PI * 2;
      return [x + Math.cos(w) * r, hoehe, z - Math.sin(w) * r];
    };
    for (let i = 0; i < ecken; i++) {
      if (oben > 0) {
        this.viereck(punkt(i, unten, y), punkt(i + 1, unten, y), punkt(i + 1, oben, y + h), punkt(i, oben, y + h), farbe);
        this.dreieck([x, y + h, z], punkt(i, oben, y + h), punkt(i + 1, oben, y + h), deckel);
      } else this.dreieck(punkt(i, unten, y), punkt(i + 1, unten, y), [x, y + h, z], farbe);
    }
  }

  /** Scheibe oder Rad, das in der x-y-Ebene steht. */
  rad(x: number, y: number, z: number, r: number, dicke: number, speichen: number, farbe: string): void {
    for (let i = 0; i < speichen; i++) {
      const w = (i / speichen) * Math.PI * 2;
      const [c, s] = [Math.cos(w), Math.sin(w)];
      const q = r * 0.16;
      const ecke = (l: number, k: number, zz: number): number[] => [x + c * l - s * k, y + s * l + c * k, zz];
      const [v, h] = [z + dicke / 2, z - dicke / 2];
      this.viereck(ecke(0, -q, v), ecke(r, -q, v), ecke(r, q, v), ecke(0, q, v), farbe);
      this.viereck(ecke(r, -q, h), ecke(0, -q, h), ecke(0, q, h), ecke(r, q, h), farbe);
      this.viereck(ecke(r, -q, v), ecke(r, -q, h), ecke(r, q, h), ecke(r, q, v), farbe);
    }
  }

  /** Balken von `a` nach `b` mit quadratischem Querschnitt, ohne Stirnflächen (8 Dreiecke). */
  latte(a: Punkt, b: Punkt, dicke: number, farbe: string): void {
    const r = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
    // Zwei Richtungen quer zum Balken.
    const hilf = Math.abs(r[2]) > Math.abs(r[0]) ? [1, 0, 0] : [0, 0, 1];
    const quer = (u: readonly number[], v: readonly number[]): number[] => {
      const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
      const l = Math.hypot(...n) || 1;
      return n.map((w) => (w / l) * (dicke / 2));
    };
    const q = quer(r, hilf);
    const p = quer(r, q);
    const ecke = (o: Punkt, i: number, j: number): number[] => [0, 1, 2].map((k) => o[k]! + q[k]! * i + p[k]! * j);
    const um = [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const;
    um.forEach(([i, j], n) => {
      const [x, y] = um[(n + 1) % 4]!;
      this.viereck(ecke(a, i, j), ecke(a, x, y), ecke(b, x, y), ecke(b, i, j), farbe);
    });
  }

  /** Dünnes Brett oder Tuch, von beiden Seiten sichtbar (4 Dreiecke). Ecken im Umlauf. */
  platte(a: Punkt, b: Punkt, c: Punkt, d: Punkt, farbe: string): void {
    this.viereck(a, b, c, d, farbe);
    this.viereck(d, c, b, a, farbe);
  }

  /** Drehkörper um die Hochachse aus `[Halbmesser, Höhe]` von unten nach oben; oben mit Deckel, wenn er nicht spitz endet. */
  dreh(x: number, y: number, z: number, profil: readonly (readonly [number, number])[], ecken: number, farbe: string, deckel = farbe): void {
    for (let i = 1; i < profil.length; i++) {
      const [[r0, h0], [r1, h1]] = [profil[i - 1]!, profil[i]!];
      const punkt = (n: number, r: number, h: number): number[] => {
        const w = (n / ecken) * Math.PI * 2;
        return [x + Math.cos(w) * r, y + h, z - Math.sin(w) * r];
      };
      for (let n = 0; n < ecken; n++) {
        if (r1 > 0) this.viereck(punkt(n, r0, h0), punkt(n + 1, r0, h0), punkt(n + 1, r1, h1), punkt(n, r1, h1), farbe);
        else this.dreieck(punkt(n, r0, h0), punkt(n + 1, r0, h0), [x, y + h1, z], farbe);
        if (r1 > 0 && i === profil.length - 1) this.dreieck([x, y + h1, z], punkt(n, r1, h1), punkt(n + 1, r1, h1), deckel);
      }
    }
  }

  /** Aufrechte Scheibe mit Zacken (`innen` < `r`) wie Stern oder Sägeblatt, Schauseite nach +z. */
  zacken(x: number, y: number, z: number, r: number, innen: number, zahl: number, dicke: number, farbe: string, rand = true): void {
    const punkt = (i: number, zz: number): number[] => {
      const w = (i / (zahl * 2)) * Math.PI * 2;
      const l = i % 2 ? innen : r;
      return [x + Math.cos(w) * l, y + Math.sin(w) * l, zz];
    };
    const [v, h] = [z + dicke / 2, z - dicke / 2];
    for (let i = 0; i < zahl * 2; i++) {
      this.dreieck([x, y, v], punkt(i, v), punkt(i + 1, v), farbe);
      this.dreieck([x, y, h], punkt(i + 1, h), punkt(i, h), farbe);
      if (rand) this.viereck(punkt(i, v), punkt(i, h), punkt(i + 1, h), punkt(i + 1, v), farbe);
    }
  }

  fertig(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.f), 3));
    g.computeVertexNormals();
    return g;
  }
}

const HOLZ = '#8a5f3a';
const DUNKEL = '#5a3d28';
const PUTZ = '#f0e3c8';
const STEIN = '#a9a398';
const ERDE = '#8c6a45';

type Punkt = readonly number[];

const ZIEGEL = '#b04a32';
const EISEN = '#4b4f57';
const STAHL = '#c6ccd4';
const WASSER = '#3f8fd0';
const WEISS = '#f6f2e4';

const ertrag = (type: number): string => {
  const ware = RECIPES[defaultRecipe(type)]?.outputs[0]?.[0];
  return ware === undefined ? '#ffffff' : WARENFARBE[ware]!;
};

/** Ecken eines runden Teils je Stufe. */
const rundung = (s: Stufe, nah = 10): number => (s === 0 ? nah : s === 1 ? 6 : 4);

/** Ein Häuschen als Beiwerk: Wände und Satteldach, nah mit Tür. */
function huette(k: Koerper, s: Stufe, x: number, z: number, b: number, h: number, t: number, wand: string, dach: string): void {
  k.quader(x, 0, z, b, h, t, wand);
  k.dach(x, h, z, b + 0.16, t * 0.45, t + 0.18, dach, wand);
  if (s === 0) k.quader(x, 0, z + t / 2, Math.min(0.3, b / 3), h * 0.66, 0.05, DUNKEL);
}

/** Wasserrad vor der Schauseite. */
function muehlrad(k: Koerper, s: Stufe, x: number, y: number, z: number, r: number): void {
  if (s === 2) return k.zacken(x, y, z, r, r * 0.92, 4, 0.1, HOLZ, false);
  const n = s === 0 ? 12 : 6;
  const punkt = (i: number): Punkt => [x + Math.cos((i / n) * Math.PI * 2) * r, y + Math.sin((i / n) * Math.PI * 2) * r, z];
  for (let i = 0; i < n; i++) k.latte(punkt(i), punkt(i + 1), 0.12, DUNKEL);
  k.rad(x, y, z, r * 0.95, 0.12, s === 0 ? 8 : 3, HOLZ);
}

/** Je Werkstatt die eigene Gestalt. */
const WERKSTATT: Partial<Record<BuildingKey, (k: Koerper, s: Stufe) => void>> = {
  // Turmwindmühle mit vier großen Flügeln.
  mill(k, s) {
    k.dreh(0, 0, -0.15, [[0.72, 0], [0.46, 1.75]], rundung(s), PUTZ);
    k.dreh(0, 1.75, -0.15, [[0.58, 0], [0, 0.6]], rundung(s), ZIEGEL);
    const [y, z] = [1.62, 0.55];
    for (const [dx, dy] of [[0.72, 0.72], [-0.72, 0.72], [-0.72, -0.72], [0.72, -0.72]] as const) {
      const ende: Punkt = [dx * 1.3, y + dy * 1.3, z];
      if (k.bewegt) continue;
      if (s === 2) {
        k.platte([0, y, z], [ende[0] - dy * 0.3, ende[1] + dx * 0.3, z], ende, [ende[0] * 0.3, y + dy * 0.4, z], WEISS);
        continue;
      }
      k.latte([0, y, z], ende, 0.09, DUNKEL);
      // Segeltuch an einer Seite der Rute.
      const an = (t: number, q: number): Punkt => [dx * 1.3 * t - dy * q, y + dy * 1.3 * t + dx * q, z - 0.02];
      k.platte(an(0.28, 0.02), an(0.28, 0.4), an(1, 0.4), an(1, 0.02), WEISS);
      if (s === 0) for (const t of [0.45, 0.65, 0.85]) k.latte(an(t, 0.02), an(t, 0.4), 0.03, HOLZ);
    }
    if (s === 0) k.quader(0, 0, 0.55, 0.32, 0.6, 0.06, DUNKEL);
  },
  // Riesiger Backtrog mit Teigberg und Rührholz.
  'kneading-room'(k, s) {
    k.dreh(0, 0, 0.1, [[0.66, 0], [0.92, 0.72]], rundung(s, 12), '#9b6b3e', '#7a5230');
    k.dreh(0, 0.72, 0.1, [[0.72, 0], [0.56, 0.3], [0, 0.55]], rundung(s, 12), '#f3dfae');
    if (!k.bewegt) k.latte([0.15, 1.05, 0.1], [0.85, 2.05, -0.2], 0.16, DUNKEL);
    if (s === 2) return;
    if (!k.bewegt) k.quader(0.92, 2.0, -0.23, 0.34, 0.22, 0.3, HOLZ);
    if (s === 0) for (const r of [0.73, 0.86]) k.dreh(0, r - 0.55, 0.1, [[r, 0], [r + 0.02, 0.08]], 12, EISEN);
  },
  // Backofen: Steinsockel, rote Kuppel, glühendes Maul und obenauf eine Mutschel.
  oven(k, s) {
    k.quader(0, 0, 0, 1.8, 0.45, 1.7, STEIN);
    k.dreh(0, 0.45, 0, s === 2 ? [[0.85, 0], [0, 1]] : [[0.85, 0], [0.74, 0.5], [0.4, 0.85], [0, 0.98]], rundung(s, 12), ZIEGEL);
    k.zacken(0, 1.95, 0, 0.62, 0.3, s === 2 ? 4 : 8, 0.14, '#f0b23c', s !== 2);
    if (s === 2) return;
    k.quader(0, 0.45, 0.8, 0.62, 0.48, 0.12, DUNKEL);
    k.quader(0, 0.5, 0.86, 0.42, 0.32, 0.04, '#ffb340');
    k.quader(-0.65, 0.9, -0.5, 0.26, 0.9, 0.26, STEIN, DUNKEL);
  },
  // Töpferei: ein mannshoher Krug neben der Hütte.
  pottery(k, s) {
    huette(k, s, -0.45, -0.4, 0.95, 0.7, 0.95, PUTZ, '#c7714a');
    const e = rundung(s, 12);
    k.dreh(0.35, 0, 0.3, s === 2 ? [[0.3, 0], [0.66, 0.8], [0.28, 1.6]] : [[0.32, 0], [0.62, 0.45], [0.66, 0.85], [0.24, 1.4], [0.2, 1.62], [0.34, 1.82]], e, '#c4643a', '#5c2d1c');
    if (s === 2) return;
    k.latte([0.62, 1.72, 0.3], [0.98, 1.35, 0.3], 0.11, '#a9522f');
    k.latte([0.98, 1.35, 0.3], [0.9, 0.98, 0.3], 0.11, '#a9522f');
    if (s === 0) for (const x of [-0.7, -0.3]) k.dreh(x, 0, 0.6, [[0.12, 0], [0.18, 0.18], [0.09, 0.34]], 8, WARENFARBE[11]!);
  },
  // Brennofen: hoher, bauchiger Flaschenofen mit Glut und Rauch.
  kiln(k, s) {
    k.dreh(0, 0, 0, s === 2 ? [[0.85, 0], [0.7, 0.9], [0.3, 2.3]] : [[0.82, 0], [0.9, 0.6], [0.62, 1.35], [0.3, 1.85], [0.3, 2.45]], rundung(s, 12), '#9a5a44', '#241712');
    if (s !== 2) {
      k.quader(0, 0, 0.84, 0.5, 0.55, 0.14, DUNKEL);
      k.quader(0, 0.04, 0.92, 0.32, 0.34, 0.03, '#ff8a2a');
    }
    if (s !== 2) k.dreh(0.1, 2.6, 0, [[0, 0], [0.26, 0.2], [0, 0.42]], rundung(s, 8), '#cfccc6');
    k.dreh(0.35, 2.95, -0.1, [[0, 0], [0.34, 0.26], [0, 0.55]], rundung(s, 8), '#e2dfda');
  },
  // Spinnstube: ein riesiges Spinnrad mit Garnspule.
  'spinning-room'(k, s) {
    const [x, y, r] = [-0.2, 1.15, 0.85];
    const n = s === 0 ? 16 : s === 1 ? 8 : 4;
    const punkt = (i: number, l = r): Punkt => [x + Math.cos((i / n) * Math.PI * 2) * l, y + Math.sin((i / n) * Math.PI * 2) * l, 0.15];
    for (let i = 0; i < n; i++) {
      if (s === 2) k.platte(punkt(i), punkt(i + 1), punkt(i + 1, r * 0.66), punkt(i, r * 0.66), HOLZ);
      else k.latte(punkt(i), punkt(i + 1), 0.13, HOLZ);
      if (s !== 2 && i % 2 === 0) k.latte([x, y, 0.15], punkt(i), 0.06, DUNKEL);
    }
    k.quader(0.15, 0, 0.15, 1.7, 0.2, 0.5, DUNKEL);
    k.quader(0.78, 0.2, 0.15, 0.3, 0.75, 0.3, WARENFARBE[13]!);
    if (s === 2) return;
    k.latte([x, 0.2, 0.15], [x, y, 0.15], 0.14, DUNKEL);
    k.latte([x, y + r, 0.15], [0.78, 0.95, 0.15], 0.03, WARENFARBE[13]!);
    k.dach(0, 0, -0.65, 1.5, 0.55, 0.55, '#7e6bb0', PUTZ);
  },
  // Webstuhl: ein hoher Rahmen mit gestreiftem Tuch.
  loom(k, s) {
    for (const x of [-0.85, 0.85]) k.latte([x, 0, 0], [x, 2.15, 0], 0.18, HOLZ);
    k.latte([-0.98, 2.1, 0], [0.98, 2.1, 0], 0.18, DUNKEL);
    const streifen = s === 2 ? 2 : 6;
    for (let i = 0; i < streifen; i++) {
      const [u, o] = [0.55 + (i * 1.45) / streifen, 0.55 + ((i + 1) * 1.45) / streifen];
      k.platte([-0.74, u, 0], [0.74, u, 0], [0.74, o, 0], [-0.74, o, 0], i % 2 ? WEISS : '#3f6fc0');
    }
    if (s === 2) return;
    k.latte([-0.98, 0.5, 0.18], [0.98, 0.5, 0.18], 0.24, DUNKEL);
    for (let i = 0; i < (s === 0 ? 9 : 4); i++) {
      const x = -0.66 + i * (s === 0 ? 0.165 : 0.44);
      k.latte([x, 0.5, 0.18], [x, 0.55, 0.01], 0.03, WARENFARBE[13]!);
    }
    for (const x of [-0.85, 0.85]) k.latte([x, 0, -0.7], [x, 1.2, 0], 0.12, DUNKEL);
  },
  // Färberei: drei bunte Bottiche und zum Trocknen gehängte Bahnen.
  'dye-works'(k, s) {
    const e = rundung(s);
    for (const [x, z, farbe] of [[-0.55, 0.45, '#c2374b'], [0.15, 0.6, '#3b62c4'], [0.68, 0.1, '#e0a52c']] as const) {
      if (s === 2) k.rund(x, 0, z, 0.36, 0, 0.55, 4, farbe);
      else k.dreh(x, 0, z, [[0.3, 0], [0.34, 0.48]], e, HOLZ, farbe);
    }
    if (s !== 2) {
      for (const x of [-0.92, 0.92]) k.latte([x, 0, -0.55], [x, 2, -0.55], 0.1, DUNKEL);
      k.latte([-0.92, 1.95, -0.55], [0.92, 1.95, -0.55], 0.1, DUNKEL);
    }
    ([['#c2374b', 0.55], ['#3b62c4', 0.85], ['#c2374b', 0.7]] as const).forEach(([farbe, u], i) => {
      const x = -0.8 + i * 0.57;
      k.platte([x, u, -0.55], [x + 0.46, u, -0.55], [x + 0.46, 1.92, -0.55], [x, 1.92, -0.55], farbe);
    });
  },
  // Papiermühle: Wasserrad und ein Stapel großer weißer Bögen.
  'paper-mill'(k, s) {
    if (s === 2) k.dach(-0.4, 0.85, -0.35, 1.2, 0.45, 1.15, '#5f8f7c', PUTZ);
    else huette(k, s, -0.4, -0.35, 1.05, 0.85, 1, PUTZ, '#5f8f7c');
    muehlrad(k, s, -0.4, 0.66, 0.42, 0.66);
    if (s !== 2) k.quader(-0.3, 0, 0.6, 1.3, 0.08, 0.55, STEIN, WASSER);
    const n = s === 0 ? 6 : s === 1 ? 3 : 1;
    for (let i = 0; i < n; i++) k.quader(0.58 + (i % 2) * 0.05, (i * 1.2) / n, 0.2 - (i % 2) * 0.05, 0.68, 1.2 / n - (n > 1 ? 0.05 : 0), 0.9, WEISS);
    if (s === 0) k.quader(0.58, 1.2, 0.2, 0.8, 0.12, 1, DUNKEL);
  },
  // Druckerei: Spindelpresse mit mächtiger Schraube und einem bedruckten Bogen.
  'print-shop'(k, s) {
    k.quader(0, 0, 0, 1.75, 0.35, 1.2, DUNKEL);
    for (const x of [-0.74, 0.74]) {
      if (s === 2) k.platte([x - 0.11, 0.35, -0.2], [x + 0.11, 0.35, -0.2], [x + 0.11, 2.05, -0.2], [x - 0.11, 2.05, -0.2], HOLZ);
      else k.quader(x, 0.35, -0.2, 0.22, 1.7, 0.28, HOLZ);
    }
    k.quader(0, 2.05, -0.2, 1.8, 0.26, 0.4, EISEN);
    if (s === 2) return k.platte([-0.14, 0.35, -0.2], [0.14, 0.35, -0.2], [0.14, 2.05, -0.2], [-0.14, 2.05, -0.2], STAHL);
    k.dreh(0, 1.05, -0.2, [[0.14, 0], [0.14, 1.35]], rundung(s, 8), STAHL);
    k.quader(0, 0.85, -0.2, 1.1, 0.22, 0.7, EISEN);
    k.latte([-0.75, 2.45, -0.2], [0.75, 2.45, -0.2], 0.1, EISEN);
    k.quader(0, 0.35, 0.22, 1.15, 0.05, 0.72, WEISS);
    for (let i = 0; i < (s === 0 ? 4 : 2); i++) k.quader(0, 0.4, -0.02 + i * (s === 0 ? 0.16 : 0.32), 0.85, 0.015, 0.06, DUNKEL);
  },
  // Ziegelei: hoher eckiger Schlot und Stufenstapel roter Ziegel.
  brickworks(k, s) {
    k.quader(-0.6, 0, -0.55, 0.52, 2.6, 0.52, ZIEGEL, DUNKEL);
    k.quader(-0.6, 2.25, -0.55, 0.66, 0.16, 0.66, WEISS);
    const stufen = s === 2 ? 2 : 4;
    for (let i = 0; i < stufen; i++) {
      const h = 1 / stufen;
      k.quader(0.25, i * h, 0.4, 1.4 * (1 - i / (stufen + 0.6)), h - (s === 0 ? 0.04 : 0), 0.75, i % 2 ? '#c95c3c' : '#a63f2a');
    }
    if (s === 2) return;
    k.quader(0.45, 0.55, -0.55, 1.1, 0.12, 0.8, '#8c4533');
    for (const x of [-0.02, 0.92]) k.quader(x, 0, -0.55, 0.1, 0.55, 0.7, HOLZ);
  },
  // Sägewerk: ein riesiges Sägeblatt, das einen Stamm zerteilt.
  sawmill(k, s) {
    if (!k.bewegt) k.zacken(0, 0.95, 0.05, 0.98, 0.8, s === 0 ? 16 : s === 1 ? 8 : 5, 0.09, STAHL, s !== 2);
    if (s === 0 && !k.bewegt) k.zacken(0, 0.95, 0.11, 0.2, 0.2, 4, 0.06, EISEN);
    for (const x of [-0.58, 0.58]) k.latte([x, 0.36, -0.9], [x, 0.36, 0.9], 0.44, WARENFARBE[2]!);
    if (s === 2) return;
    for (const x of [-0.58, 0.58]) {
      k.quader(x, 0.2, 0.91, 0.32, 0.32, 0.03, '#d9b27c');
      for (const z of [-0.6, 0.6]) k.quader(x, 0, z, 0.56, 0.16, 0.14, DUNKEL);
    }
  },
  // Schreinerei: offene Werkstatt, obenauf ein großes Spielbrett, schräg zum Zeigen.
  joinery(k, s) {
    if (s === 2) k.platte([-0.8, 0, 0.25], [0.8, 0, 0.25], [0.8, 0.75, 0.25], [-0.8, 0.75, 0.25], HOLZ);
    else k.quader(0, 0, -0.25, 1.6, 0.6, 1, HOLZ, DUNKEL);
    const n = s === 2 ? 2 : 4;
    // Ecke (i, j) des schrägen Bretts.
    const an = (i: number, j: number): Punkt => [-0.9 + (1.8 * i) / n, 0.75 + (1.45 * j) / n, 0.35 - (0.9 * j) / n];
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) k.platte(an(i, j), an(i + 1, j), an(i + 1, j + 1), an(i, j + 1), (i + j) % 2 ? '#4a2f1c' : '#f0d9a8');
    for (const x of [-0.75, 0.75]) k.latte([x, 0.6, -0.65], [x, 2.1, -0.52], 0.12, DUNKEL);
    if (s === 0) k.quader(0, 0, 0.55, 1.5, 0.35, 0.45, '#b98a4a');
  },
  // Drechselbank: eine riesige Spielfigur.
  lathe(k, s) {
    k.quader(0, 0, 0, 1.5, 0.25, 1.5, DUNKEL, HOLZ);
    const e = rundung(s, 12);
    k.dreh(0, 0.25, 0, s === 2 ? [[0.68, 0], [0.16, 1.45]] : [[0.68, 0], [0.62, 0.22], [0.26, 0.5], [0.18, 1.2], [0.4, 1.35]], e, '#e0a85c');
    k.dreh(0, 1.6, 0, s === 2 ? [[0, 0], [0.5, 0.42], [0, 0.85]] : [[0.16, 0], [0.45, 0.2], [0.45, 0.55], [0.24, 0.8], [0, 0.88]], e, '#e0a85c');
    if (s !== 0) return;
    for (const [x, z, farbe] of [[-0.55, 0.55, '#d23b3b'], [0.55, 0.55, '#3b62c4']] as const) {
      k.dreh(x, 0.25, z, [[0.16, 0], [0.05, 0.28], [0.12, 0.38], [0, 0.48]], 8, farbe);
    }
  },
  // Näherei: ein praller, zugeschnürter Beutel mit einer großen Nadel.
  'sewing-room'(k, s) {
    const e = rundung(s, 12);
    k.dreh(-0.1, 0, 0.05, s === 2 ? [[0.55, 0], [0.82, 0.6], [0.22, 1.35], [0.45, 1.75]] : [[0.5, 0], [0.84, 0.35], [0.84, 0.75], [0.55, 1.15], [0.22, 1.35], [0.46, 1.75]], e, '#b5609e', '#7d3b6c');
    if (s !== 2) k.dreh(-0.1, 1.27, 0.05, [[0.27, 0], [0.27, 0.16]], e, '#f0b23c');
    k.latte([0.95, 0, 0.55], [0.35, 2.55, -0.35], 0.09, STAHL);
    if (s === 2) return;
    k.latte([0.41, 2.3, -0.26], [-0.1, 1.35, 0.32], 0.035, '#d23b3b');
    if (s === 0) k.zacken(0.33, 2.62, -0.38, 0.14, 0.14, 4, 0.06, STAHL);
  },
  // Spielepackerei: ein Turm aus Spieleschachteln mit Schleife.
  'game-packer'(k, s) {
    const schachtel = (x: number, y: number, z: number, b: number, h: number, farbe: string): void => {
      k.quader(x, y, z, b, h, b, farbe);
      if (s === 2) return;
      k.quader(x, y, z, b * 0.18, h + 0.02, b + 0.02, WEISS);
      k.quader(x, y, z, b + 0.02, h + 0.015, b * 0.18, WEISS);
    };
    schachtel(-0.2, 0, 0, 1.35, 0.65, '#d23b3b');
    schachtel(-0.15, 0.67, -0.05, 1, 0.55, '#2f6fb8');
    schachtel(-0.2, 1.24, 0, 0.68, 0.48, '#e0a52c');
    if (s === 2) return;
    // Schleife auf der obersten Schachtel und ein Kran daneben.
    for (const d of [-0.28, 0.28]) k.latte([-0.2, 1.74, 0], [-0.2 + d, 2.02, 0], 0.13, WEISS);
    k.latte([0.82, 0, -0.7], [0.82, 2.35, -0.7], 0.13, DUNKEL);
    k.latte([0.82, 2.3, -0.7], [0.05, 2.3, -0.2], 0.1, DUNKEL);
  },
};

// Häuser aus dem Gelände. Sie stehen getrennt, weil sie auch ohne Stufen gezeichnet werden.
Object.assign(WERKSTATT, {
  // Steinmetz: ein Stapel heller Quader und ein riesiger Holzklöpfel unter einem Pultdach.
  stonemason(k, s) {
    const stein = warenfarbe(WARE.ashlar);
    if (s === 2) {
      k.quader(-0.35, 0, -0.1, 1.2, 0.55, 1.2, stein);
      k.quader(-0.35, 0.55, -0.1, 0.65, 0.55, 0.65, stein);
    } else {
      // Zwei, dann ein Quader übereinander, mit Fugen.
      for (const [x, y] of [[-0.68, 0], [-0.04, 0], [-0.36, 0.47]] as const) k.quader(x, y, -0.15, 0.6, 0.45, 0.75, stein, '#f1eada');
      k.quader(-0.36, 0.94, -0.15, 0.5, 0.4, 0.6, stein, '#f1eada');
      for (const x of [-0.92, 0.2]) k.latte([x, 0, -0.75], [x, 1.85, -0.75], 0.11, DUNKEL);
      k.platte([-1, 1.95, -0.85], [0.28, 1.95, -0.85], [0.28, 1.55, -0.2], [-1, 1.55, -0.2], '#8e4a32');
    }
    // Der Klöpfel steht mit dem Kopf nach oben.
    if (!k.bewegt) {
      k.latte([0.58, 0, 0.3], [0.58, 1.3, 0.3], 0.17, DUNKEL);
      k.quader(0.58, 1.2, 0.3, 0.72, 0.52, 0.52, '#b98a4a', '#d9b27c');
    }
    if (s !== 0) return;
    // Werkstück mit Meißel und Abschlag.
    k.quader(-0.15, 0, 0.55, 0.55, 0.34, 0.4, stein);
    k.latte([-0.2, 0.34, 0.55], [0.02, 0.72, 0.5], 0.07, STAHL);
    for (const [x, z] of [[0.28, 0.72], [-0.6, 0.62], [0.16, 0.42]] as const) k.rund(x, 0, z, 0.11, 0, 0.13, 4, stein);
  },
  // Brecher: ein großer Trichter auf Beinen, zwei Zahnwalzen und ein Schotterhaufen.
  crusher(k, s) {
    const schotter = warenfarbe(WARE.gravel);
    if (s === 2) {
      k.rund(-0.25, 0.9, -0.15, 0.2, 0.85, 1.1, 4, '#6d5138', '#2b2118');
      if (!k.bewegt) k.zacken(-0.25, 0.65, 0.35, 0.45, 0.3, 3, 0.1, EISEN, false);
      k.rund(0.6, 0, 0.45, 0.5, 0, 0.6, 4, schotter);
      k.quader(-0.25, 0, -0.15, 0.9, 0.9, 0.6, DUNKEL);
      return;
    }
    for (const x of [-0.85, 0.35]) for (const z of [-0.65, 0.3]) k.latte([x, 0, z], [x, 1.35, z], 0.13, DUNKEL);
    k.dreh(-0.25, 1.05, -0.18, [[0.25, 0], [0.82, 0.95], [0.86, 1.08]], rundung(s, 12), '#8a6a48', '#2b2118');
    for (const x of k.bewegt ? [] : [-0.6, 0.12]) {
      k.zacken(x, 0.68, 0.34, 0.37, 0.25, s === 0 ? 9 : 5, 0.14, EISEN, s === 0);
      if (s === 0) k.zacken(x, 0.68, 0.43, 0.09, 0.09, 4, 0.04, STAHL);
    }
    k.rund(0.55, 0, 0.45, 0.45, 0, 0.6, s === 0 ? 11 : 5, schotter);
    if (s !== 0) return;
    k.platte([-0.3, 0.45, 0.2], [0.05, 0.45, 0.2], [0.55, 0.3, 0.55], [0.2, 0.3, 0.65], HOLZ);
    for (const [x, z, r] of [[0.15, 0.78, 0.13], [0.9, 0.2, 0.11], [0.8, 0.8, 0.09]] as const) k.rund(x, 0, z, r, 0, r * 1.2, 5, schotter);
  },
  // Kalkofen: ein gemauerter Kegel, oben weiß von Kalk.
  'lime-kiln'(k, s) {
    k.dreh(0, 0, 0, [[0.9, 0], [0.55, 1.5]], rundung(s, 10), STEIN, '#f4f1e8');
    if (s === 2) return;
    k.quader(0, 0, 0.8, 0.5, 0.55, 0.2, DUNKEL);
    k.rund(0, 1.5, 0, 0.5, 0, 0.45, rundung(s, 10), '#f4f1e8');
  },
  // Mörtelhütte: Hütte mit Rührbottich.
  'mortar-hut'(k, s) {
    huette(k, s, -0.45, -0.4, 0.95, 0.75, 0.95, '#d8d2c4', '#7c7a75');
    k.rund(0.4, 0, 0.35, 0.55, 0.62, 0.5, rundung(s, 10), HOLZ, '#b9b4a8');
    if (s === 0) k.latte([0.4, 0.4, 0.35], [0.85, 1.25, 0.1], 0.09, DUNKEL);
  },
  // Stellmacherei: ein großes hölzernes Zahnrad vor der Werkstatt.
  wheelwright(k, s) {
    huette(k, s, -0.35, -0.45, 1.1, 0.85, 0.9, PUTZ, HOLZ);
    k.zacken(0.35, 0.72, 0.4, 0.68, 0.52, s === 0 ? 10 : 5, 0.16, '#c9975a', s === 0);
    if (s === 0) k.zacken(0.35, 0.72, 0.5, 0.14, 0.14, 4, 0.05, DUNKEL);
  },
  // Schmelzofen: hoher Steinschacht mit glühender Öffnung.
  furnace(k, s) {
    k.quader(0, 0, 0, 1.6, 0.6, 1.6, STEIN);
    k.dreh(0, 0.6, 0, [[0.68, 0], [0.4, 1.7]], rundung(s, 8), '#6e5a50', '#ff8a2a');
    if (s === 2) return;
    k.quader(0, 0.12, 0.8, 0.5, 0.45, 0.05, '#ffb340');
    k.latte([0.85, 0, 0.75], [0.4, 1.9, 0.1], 0.12, HOLZ);
  },
  // Nagelschmiede: Amboss und eine Kiste voller Nägel.
  'nail-forge'(k, s) {
    huette(k, s, -0.4, -0.45, 1, 0.75, 0.9, '#b9a890', '#4b4f57');
    k.quader(0.45, 0, 0.45, 0.3, 0.4, 0.3, DUNKEL);
    k.quader(0.45, 0.4, 0.45, 0.75, 0.2, 0.32, EISEN);
    if (s === 2) return;
    k.quader(-0.5, 0, 0.55, 0.45, 0.3, 0.4, HOLZ, STAHL);
    for (const x of s === 0 ? [-0.62, -0.5, -0.38] : [-0.5]) k.latte([x, 0.3, 0.55], [x, 0.62, 0.55], 0.04, STAHL);
  },
  // Werkzeugschmiede: offenes Dach auf Pfosten, Esse und Hammer.
  smithy(k, s) {
    k.dach(0, 1.2, 0, 1.9, 0.55, 1.7, '#7a3f2f', DUNKEL);
    k.quader(-0.5, 0, -0.4, 0.6, 1.9, 0.5, STEIN, DUNKEL);
    if (s === 2) return;
    for (const [x, z] of [[-0.8, 0.7], [0.8, 0.7], [0.8, -0.7]] as const) k.latte([x, 0, z], [x, 1.2, z], 0.12, HOLZ);
    k.quader(-0.5, 0.2, -0.12, 0.34, 0.34, 0.04, '#ff8a2a');
    k.quader(0.3, 0, 0.3, 0.5, 0.45, 0.3, EISEN);
    k.latte([0.55, 0.5, 0.45], [0.2, 1, 0.45], 0.07, HOLZ);
  },
  // Aschenhaus: Hütte mit Fässern voll Pottasche.
  'ash-house'(k, s) {
    huette(k, s, -0.35, -0.45, 1.1, 0.7, 0.9, '#cfc6b6', '#5f5b55');
    for (const [x, z] of s === 2 ? ([[0.45, 0.45]] as const) : ([[0.45, 0.45], [-0.15, 0.55], [0.6, -0.15]] as const)) k.rund(x, 0, z, 0.26, 0.22, 0.55, rundung(s, 8), HOLZ, '#e6e3da');
  },
  // Glashütte: runde Kuppel und blaue Scheiben.
  glassworks(k, s) {
    k.dreh(-0.2, 0, -0.2, [[0.75, 0], [0.62, 0.8], [0.16, 1.45]], rundung(s, 10), '#c9b18a', '#ff9a3a');
    for (const x of s === 2 ? [0.7] : [0.45, 0.72]) k.quader(x, 0, 0.55, 0.16, 0.85, 0.55, '#8fd0e8', '#d6f2fb');
    if (s !== 2) k.quader(-0.2, 0, 0.55, 0.4, 0.45, 0.06, '#ff9a3a');
  },
  // Gerberei: Häute auf Rahmen neben der Grube.
  tannery(k, s) {
    huette(k, s, -0.45, -0.45, 0.95, 0.75, 0.9, '#c7a57a', '#5a3d28');
    k.platte([0.15, 0.2, 0.55], [0.85, 0.2, 0.55], [0.85, 1, 0.35], [0.15, 1, 0.35], '#b97a48');
    if (s === 2) return;
    for (const x of [0.12, 0.88]) k.latte([x, 0, 0.62], [x, 1.1, 0.32], 0.07, DUNKEL);
    k.rund(-0.4, 0, 0.55, 0.38, 0.42, 0.28, rundung(s, 8), HOLZ, '#6a4a2a');
  },
  // Zahnradschmiede: zwei eiserne Zahnräder, ineinandergreifend.
  'gear-forge'(k, s) {
    huette(k, s, -0.3, -0.5, 1.2, 0.85, 0.8, '#9a938a', '#3b3f47');
    k.zacken(-0.3, 0.55, 0.35, 0.48, 0.36, s === 0 ? 8 : 5, 0.14, EISEN, s === 0);
    if (s !== 2) k.zacken(0.45, 0.95, 0.35, 0.36, 0.26, s === 0 ? 7 : 5, 0.14, STAHL, s === 0);
  },
  // Buchpresse: ein mannshohes rotes Buch vor dem Haus.
  'book-press'(k, s) {
    huette(k, s, -0.4, -0.45, 1, 0.9, 0.9, PUTZ, '#4a5f8f');
    k.quader(0.45, 0, 0.45, 0.2, 1.2, 0.75, WEISS);
    if (s === 2) return;
    k.quader(0.31, 0, 0.45, 0.08, 1.28, 0.82, '#a8323a');
    k.quader(0.59, 0, 0.45, 0.08, 1.28, 0.82, '#a8323a');
    if (s === 0) k.quader(0.64, 0.75, 0.45, 0.02, 0.18, 0.4, '#e8c65a');
  },
  // Zimmerei: ein Stapel dicker Balken.
  carpentry(k, s) {
    huette(k, s, -0.45, -0.45, 0.95, 0.8, 0.9, '#c8955c', '#2f6b4a');
    for (let i = 0; i < (s === 2 ? 1 : 3); i++) for (const z of s === 2 ? [0.45] : [0.3, 0.62]) k.quader(0.1, i * 0.2, z, 1.6, 0.18, 0.22, i % 2 ? '#d9a866' : '#b9824a');
  },
  // Walzwerk: zwei Walzen, dazwischen läuft eine Schiene heraus.
  'rolling-mill'(k, s) {
    k.quader(-0.45, 0, -0.3, 0.8, 1.3, 1.1, '#8c4533', DUNKEL);
    for (const y of s === 2 ? [0.7] : [0.45, 0.95]) k.latte([0.3, y, -0.55], [0.3, y, 0.55], 0.4, EISEN);
    k.quader(0.45, 0.66, 0, 0.95, 0.09, 0.14, STAHL);
    if (s === 2) return;
    for (const z of [-0.62, 0.62]) k.quader(0.3, 0, z, 0.18, 1.2, 0.14, DUNKEL);
  },
  // Schwellenwerk: Ölkessel und gekreuzt gestapelte Schwellen.
  'sleeper-works'(k, s) {
    k.rund(-0.45, 0, -0.35, 0.45, 0.45, 1.1, rundung(s, 10), '#3b3f47', '#1f1a14');
    for (let i = 0; i < (s === 2 ? 2 : 4); i++) for (const o of s === 2 ? [0] : [-0.22, 0.22]) {
      if (i % 2) k.quader(0.35 + o, i * 0.17, 0.35, 0.18, 0.16, 0.95, '#6b4a30');
      else k.quader(0.35, i * 0.17, 0.35 + o, 0.95, 0.16, 0.18, '#7c583a');
    }
  },
} satisfies Partial<Record<BuildingKey, (k: Koerper, s: Stufe) => void>>);

/**
 * Gefaltetes Haus: ein breites Fachwerkhaus mit einem riesigen, bunt gefalteten Fächer als Dach. Er lehnt sich zurück,
 * damit man ihn auch von oben sieht.
 */
function gefaltet(k: Koerper, s: Stufe): void {
  k.quader(0, 0, 0, 1.86, 0.95, 1.5, PUTZ, HOLZ);
  const n = s === 2 ? 5 : 10;
  const [y, r] = [0.95, 1.3];
  const punkt = (i: number, laenge: number): Punkt => {
    const w = Math.PI * (1 - i / n);
    return [Math.cos(w) * laenge, y + 0.08 + Math.sin(w) * laenge * 0.8, 0.5 - Math.sin(w) * laenge * 0.75 + (i % 2 ? 0.12 : -0.12)];
  };
  for (let i = 0; i < n; i++) k.platte([0, y + 0.08, 0.5], punkt(i + 1, r), punkt(i, r), [0, y + 0.08, 0.5], i % 2 ? '#ffd23f' : '#8a4b7a');
  if (s === 2) return;
  k.rund(0, y, 0.52, 0.26, 0.2, 0.2, 8, '#f0b23c');
  for (const x of [-0.93, -0.31, 0.31, 0.93]) k.quader(x * 0.97, 0, 0.76, 0.11, 0.95, 0.05, DUNKEL);
  k.quader(0, 0.5, 0.77, 1.86, 0.09, 0.05, DUNKEL);
  if (s !== 0) return;
  k.quader(0, 0, 0.8, 0.36, 0.48, 0.05, HOLZ);
  for (const x of [-0.62, 0.62]) {
    k.quader(x, 0.62, 0.77, 0.3, 0.24, 0.05, WASSER);
    k.latte([x - 0.25, 0.04, 0.78], [x + 0.25, 0.48, 0.78], 0.07, DUNKEL);
  }
}

function werkstatt(k: Koerper, key: BuildingKey, type: number, stufe: Stufe): void {
  WERKSTATT[key]!(k, stufe);
  if (stufe !== 0) return;
  // Vorrat vorn: je Zutat eine Kiste in der Farbe der Ware.
  RECIPES[defaultRecipe(type)]!.inputs.forEach(([ware], i) => {
    k.quader(-0.82 + i * 0.3, 0, 0.86, 0.24, 0.2, 0.22, HOLZ, warenfarbe(ware));
  });
}

/** Quellen: ein Stück Land mit dem, was dort wächst oder liegt. */
function quelle(k: Koerper, key: BuildingKey, stufe: Stufe): void {
  const nah = stufe === 0;
  const boden = (farbe: string): void => k.quader(0, 0, 0, 1.92, 0.08, 1.92, HOLZ, farbe);
  const reihen = (farbe: string, h: number): void => {
    const [n, m] = nah ? [5, 7] : [4, 1];
    for (let i = 0; i < n; i++) {
      const x = -0.76 + (i * 1.52) / (n - 1);
      for (let j = 0; j < m; j++) k.quader(x, 0.08, m === 1 ? 0 : -0.78 + (j * 1.56) / (m - 1), 0.2, h * (0.85 + ((i * 3 + j * 5) % 4) * 0.08), m === 1 ? 1.7 : 0.19, farbe);
    }
  };
  switch (key) {
    case 'field':
      // Reihen voll Korn und eine hohe, gebundene Garbe.
      boden(ERDE);
      if (stufe === 2) k.quader(0, 0.08, 0.35, 1.6, 0.25, 0.9, WARENFARBE[0]!);
      else reihen(WARENFARBE[0]!, 0.32);
      if (stufe === 2) k.rund(0, 0.08, -0.35, 0.56, 0, 1.6, 4, '#d9a92f');
      else {
        k.rund(0, 0.3, -0.35, 0.56, 0.16, 0.7, nah ? 9 : 5, '#d9a92f');
        k.dreh(0, 1, -0.35, [[0.16, 0], [0.45, 0.45], [0, 0.72]], nah ? 9 : 5, '#f1d062');
      }
      return;
    case 'madder-garden':
      // Runde Büsche mit roten Blüten und ein Trockengestell mit den Wurzeln.
      boden(ERDE);
      for (const [x, z] of [[-0.5, 0.45], [0.45, 0.5], [0.05, -0.05]] as const) {
        if (stufe < 2) k.rund(x, 0.08, z, 0.42, 0.26, 0.36, nah ? 8 : 4, '#4c8a46');
        k.rund(x, stufe < 2 ? 0.44 : 0.08, z, stufe < 2 ? 0.26 : 0.42, 0, stufe < 2 ? 0.3 : 0.66, nah ? 8 : 4, WARENFARBE[7]!);
      }
      if (stufe < 2) {
        for (const x of [-0.7, 0.7]) k.latte([x, 0.08, -0.65], [x, 1.35, -0.65], 0.11, DUNKEL);
        k.latte([-0.8, 1.3, -0.65], [0.8, 1.3, -0.65], 0.11, DUNKEL);
      }
      for (let i = 0; i < (stufe === 2 ? 1 : 4); i++) {
        const [x, b] = stufe === 2 ? [-0.55, 1.1] : [-0.6 + i * 0.34, 0.2];
        k.platte([x, 0.65, -0.65], [x + b, 0.65, -0.65], [x + b, 1.25, -0.65], [x, 1.25, -0.65], '#8e2436');
      }
      return;
    case 'well':
      boden('#c9c2b2');
      k.rund(0, 0.08, 0, 0.62, 0.58, 0.5, stufe === 0 ? 14 : stufe === 1 ? 8 : 5, STEIN, '#3f8fd0');
      if (stufe === 2) return;
      k.quader(-0.6, 0.08, 0, 0.1, 1.25, 0.1, HOLZ);
      k.quader(0.6, 0.08, 0, 0.1, 1.25, 0.1, HOLZ);
      k.dach(0, 1.3, 0, 1.6, 0.42, 1, '#8e4a32', HOLZ);
      if (nah) {
        k.quader(0, 1.05, 0, 1.2, 0.08, 0.08, DUNKEL);
        if (!k.bewegt) k.quader(0, 0.72, 0, 0.2, 0.22, 0.2, HOLZ, '#3f8fd0');
      }
      return;
    case 'woodlot':
      boden('#6f8f4c');
      for (const [x, z, h] of [[-0.55, -0.5, 1.7], [0.5, -0.6, 1.4], [0.62, 0.35, 1.6]] as const) {
        if (stufe < 2) k.quader(x, 0.08, z, 0.14, 0.4, 0.14, DUNKEL);
        k.rund(x, 0.4, z, 0.42, 0, h, nah ? 8 : stufe === 1 ? 5 : 4, '#3f7a45');
        if (nah) k.rund(x, 0.85, z, 0.34, 0, h - 0.2, 8, '#4c8a50');
      }
      if (stufe < 2) for (let i = 0; i < (nah ? 5 : 2); i++) k.quader(-0.35, 0.08 + (i > 2 ? 0.16 : 0), 0.3 + (i % 3) * 0.2 + (i > 2 ? 0.1 : 0), 0.9, 0.15, 0.17, WARENFARBE[2]!);
      return;
    case 'pasture':
    case 'hill-pasture':
      boden(key === 'pasture' ? '#7fb25c' : '#9db98a');
      // Die Albweide erkennt man an der Herde mehr und am Felsen.
      if (key === 'hill-pasture' && stufe < 2) {
        k.rund(-0.55, 0.08, 0.5, 0.34, 0.12, 0.9, nah ? 7 : 4, '#c9c5b8');
        k.quader(-0.05, 0.24, 0.05, 0.44, 0.28, 0.28, WARENFARBE[5]!);
      }
      for (const [x, z] of [[-0.45, -0.3], [0.4, 0.35], [0.35, -0.5]] as const) {
        k.quader(x, 0.24, z, 0.44, 0.28, 0.28, WARENFARBE[5]!);
        if (!nah) continue;
        k.quader(x + 0.27, 0.34, z, 0.16, 0.18, 0.18, DUNKEL);
        for (const [a, b] of [[-0.14, -0.08], [0.14, -0.08], [-0.14, 0.08], [0.14, 0.08]] as const) k.quader(x + a, 0.08, z + b, 0.06, 0.18, 0.06, DUNKEL);
      }
      if (nah) for (let i = 0; i <= 6; i++) for (const z of [-0.92, 0.92]) k.quader(-0.9 + i * 0.3, 0.08, z, 0.07, 0.36, 0.05, HOLZ);
      return;
    case 'clay-pit': {
      // Abbauwand in Stufen mit einem großen Spaten.
      boden(WARENFARBE[3]!);
      k.quader(0, 0.08, -0.62, 1.8, 0.4, 0.6, '#a2603f', '#c98a64');
      if (stufe < 2) k.quader(-0.2, 0.48, -0.72, 1.3, 0.4, 0.4, '#8c4f34', '#b86f4a');
      k.latte([0.5, 0.2, 0.35], [0.15, 1.75, 0.15], 0.13, HOLZ);
      k.platte([0.32, 0.08, 0.4], [0.76, 0.08, 0.4], [0.68, 0.62, 0.33], [0.3, 0.62, 0.33], STAHL);
      if (stufe === 2) return;
      k.latte([-0.05, 1.75, 0.15], [0.35, 1.75, 0.15], 0.11, DUNKEL);
      if (nah) k.dreh(-0.5, 0.08, 0.35, [[0.42, 0], [0.2, 0.28], [0, 0.36]], 8, '#c98a64');
      return;
    }
    case 'rag-collector': {
      // Handkarren mit buntem Lumpenberg und Fahne.
      boden(ERDE);
      if (stufe < 2) k.quader(-0.1, 0.45, 0, 1.3, 0.3, 0.95, HOLZ);
      else k.platte([-0.75, 0.3, 0.48], [0.55, 0.3, 0.48], [0.55, 0.75, 0.48], [-0.75, 0.75, 0.48], HOLZ);
      for (const [x, z, r, h, farbe] of [[-0.42, 0, 0.45, 0.75, '#c9bfa8'], [0.15, -0.15, 0.4, 0.6, '#7e6bb0'], [0.2, 0.2, 0.36, 0.5, '#c2574b']] as const) {
        if (stufe === 2) k.rund(x, 0.72, z, r, 0, h, 4, farbe);
        else k.dreh(x, 0.72, z, [[r, 0], [r * 0.85, h * 0.55], [0, h * 0.85]], nah ? 8 : 5, farbe);
      }
      k.latte([0.82, 0.08, -0.55], [0.82, 1.9, -0.55], 0.08, DUNKEL);
      k.platte([0.82, 1.4, -0.55], [0.3, 1.5, -0.55], [0.34, 1.82, -0.55], [0.82, 1.9, -0.55], '#e9e2cf');
      if (stufe === 2) return;
      for (const z of [-0.54, 0.54]) k.rad(-0.2, 0.42, z, 0.4, 0.1, nah ? 8 : 4, DUNKEL);
      k.latte([0.55, 0.6, 0], [0.95, 0.35, 0], 0.09, DUNKEL);
      return;
    }
    default: {
      // Salzquelle: ein hohes Gradierwerk aus Holz und Reisig, davor helle Salzhaufen.
      boden('#d8d4c8');
      k.quader(0, 0.08, -0.4, 1.7, 1.35, 0.42, '#6f5a3c');
      k.dach(0, 1.43, -0.4, 1.9, 0.35, 0.72, DUNKEL, HOLZ);
      if (stufe < 2) for (const x of [-0.85, -0.28, 0.28, 0.85]) for (const z of [-0.16, -0.64]) k.latte([x, 0.08, z], [x, 1.45, z], 0.09, DUNKEL);
      if (nah) for (const y of [0.55, 1]) k.latte([-0.86, y, -0.16], [0.86, y, -0.16], 0.06, '#e6eef5');
      for (const [x, z, r] of [[-0.45, 0.45, 0.4], [0.35, 0.55, 0.32]] as const) k.rund(x, 0.08, z, r, 0, r * 1.3, nah ? 9 : 4, WARENFARBE[6]!);
    }
  }
}

/** Gruben und Brüche fürs Gelände: ein Stück freigelegter Boden in der Farbe der Ware, dazu je Art ein eigenes Gerüst. */
const GRUBEN: ReadonlySet<BuildingKey> = new Set<BuildingKey>(['gravel-bank', 'sand-pit', 'ore-mine', 'shale-quarry', 'trading-post']);
function grube(k: Koerper, key: BuildingKey, type: number, stufe: Stufe): void {
  const nah = stufe === 0;
  const farbe = warenfarbe(RECIPES[defaultRecipe(type)]!.outputs[0]![0]);
  k.quader(0, 0, 0, 1.92, 0.08, 1.92, HOLZ, farbe);
  if (key === 'ore-mine') {
    // Ein Stollen im Hügel mit hölzernem Tor, davor ein Haufen Erz.
    k.rund(0, 0.08, -0.35, 0.92, 0.35, 1.35, nah ? 10 : 5, '#7d7466');
    k.quader(0, 0.08, 0.42, 0.7, 0.85, 0.12, '#1d1712');
    if (stufe < 2) for (const x of [-0.42, 0.42]) k.quader(x, 0.08, 0.46, 0.14, 0.98, 0.16, DUNKEL);
    if (stufe < 2) k.quader(0, 1.02, 0.46, 1.06, 0.16, 0.2, HOLZ);
    k.rund(0.62, 0.08, 0.7, 0.26, 0, 0.34, nah ? 7 : 4, farbe);
    return;
  }
  if (key === 'trading-post') {
    // Eine offene Hütte mit Körben voller Ware.
    huette(k, stufe, -0.2, -0.35, 1.2, 0.95, 0.9, PUTZ, '#2f8a57');
    if (stufe === 2) return k.quader(0, 0.08, 0.62, 1.6, 0.35, 0.44, HOLZ, farbe);
    for (const x of [-0.6, 0, 0.6]) k.rund(x, 0.08, 0.62, 0.24, 0.17, 0.3, nah ? 8 : 4, HOLZ);
    for (const x of [-0.6, 0, 0.6]) k.rund(x, 0.36, 0.62, 0.22, 0, 0.2, nah ? 8 : 4, farbe);
    return;
  }
  // Haufen vorn; dahinter bei Sand und Kies ein schräges Sieb, beim Schiefer flache Platten.
  k.rund(-0.4, 0.08, 0.3, 0.52, 0, 0.72, nah ? 11 : 5, farbe);
  k.rund(0.5, 0.08, 0.55, 0.32, 0, 0.42, nah ? 9 : 4, farbe);
  if (key === 'shale-quarry') {
    for (let i = 0; i < (stufe === 2 ? 1 : 4); i++) k.quader(0.15 - i * 0.12, 0.08 + i * 0.24, -0.55, 1.3 - i * 0.2, stufe === 2 ? 0.9 : 0.2, 0.7 - i * 0.08, farbe, i % 2 ? '#6b6772' : '#5a5660');
    return;
  }
  k.platte([-0.7, 0.2, -0.2], [0.7, 0.2, -0.2], [0.7, 1.35, -0.75], [-0.7, 1.35, -0.75], key === 'sand-pit' ? '#c9a26a' : '#9d978a');
  if (stufe < 2) for (const x of [-0.7, 0.7]) {
    k.latte([x, 0.08, -0.15], [x, 1.45, -0.78], 0.11, DUNKEL);
    k.latte([x, 0.08, -0.88], [x, 1.2, -0.7], 0.09, DUNKEL);
  }
}

function sonst(k: Koerper, key: BuildingKey, stufe: Stufe): void {
  const nah = stufe === 0;
  switch (key) {
    case 'sorter':
      // Ein großes, schräges Rüttelsieb auf vier Beinen mit Trichter und zwei Pfeilschildern.
      k.quader(0, 0, 0, 0.98, 0.14, 0.98, HOLZ, '#c8a878');
      k.dreh(0, 0.45, 0, [[0.14, 0], [0.48, 0.55]], rundung(stufe, 12), '#8a5fb8', '#3d2a57');
      if (stufe === 2) return;
      for (const x of [-0.34, 0.34]) for (const z of [-0.34, 0.34]) k.latte([x, 0.14, z], [x * 0.55, 0.68, z * 0.55], 0.08, DUNKEL);
      if (nah) for (let i = -2; i <= 2; i++) k.latte([i * 0.16, 1.02, -0.36], [i * 0.16, 1.02, 0.36], 0.04, STAHL);
      k.platte([-0.05, 1.05, 0], [0.05, 1.05, 0], [0.05, 1.45, 0], [-0.05, 1.45, 0], DUNKEL);
      k.dreieck([-0.3, 1.4, 0], [0.3, 1.4, 0], [0, 1.75, 0], '#ffd36b');
      k.dreieck([0.3, 1.4, 0], [-0.3, 1.4, 0], [0, 1.75, 0], '#ffd36b');
      return;
    case 'splitter':
    case 'merger': {
      const farbe = key === 'splitter' ? '#e0b437' : '#5fa86a';
      k.quader(0, 0, 0, 0.98, 0.3, 0.98, HOLZ, '#c8a878');
      if (stufe === 2) return;
      k.rund(0, 0.3, 0, 0.34, 0.26, 0.3, nah ? 10 : 6, farbe);
      if (nah) k.quader(0, 0.6, 0, 0.5, 0.07, 0.12, DUNKEL);
      return;
    }
    case 'stack-yard':
      // Offener Platz: flaches Bretterpodest, gestapelte Kisten und ein hoher Mast mit Wimpel.
      k.quader(0, 0, 0, 1.92, 0.14, 1.92, HOLZ, '#c8a878');
      k.quader(-0.4, 0.14, -0.35, 0.85, 0.5, 0.85, '#9b7148', '#c9a26a');
      k.latte([0.72, 0.14, -0.72], [0.72, 2.05, -0.72], 0.1, DUNKEL);
      k.platte([0.72, 2.05, -0.72], [0.02, 1.85, -0.72], [0.02, 1.83, -0.72], [0.72, 1.62, -0.72], '#e0662f');
      if (stufe === 2) return;
      k.quader(-0.4, 0.64, -0.35, 0.5, 0.42, 0.5, '#b98a57', '#dcb67c');
      for (const x of [0.15, 0.55]) k.latte([x, 0.3, 0.05], [x, 0.3, 0.85], 0.3, '#8a5a2b');
      k.latte([0.35, 0.56, 0.05], [0.35, 0.56, 0.85], 0.3, '#a9744a');
      if (nah) for (const [x, z] of [[-0.62, 0.55], [-0.22, 0.66]] as const) k.rund(x, 0.14, z, 0.2, 0.16, 0.36, 8, '#9b7148', DUNKEL);
      return;
    case 'warehouse':
      // Hohes Haus mit steilem Dach und Kranbalken über dem Tor.
      k.quader(0, 0, -0.12, 1.8, 1.45, 1.55, PUTZ);
      k.dach(0, 1.45, -0.12, 1.95, 0.95, 1.75, '#8f3b2a', PUTZ);
      k.latte([0, 1.72, 0.4], [0, 1.72, 1.12], 0.14, DUNKEL);
      if (!k.bewegt) k.quader(0, 0.72, 1.02, 0.36, 0.34, 0.36, HOLZ, '#c9a26a');
      if (stufe === 2) return;
      if (!k.bewegt) k.latte([0, 1.06, 1.02], [0, 1.72, 1.02], 0.04, DUNKEL);
      k.quader(0, 0, 0.66, 0.78, 0.82, 0.06, DUNKEL);
      for (const x of [-0.62, 0.62]) k.quader(x, 0.72, 0.66, 0.26, 0.34, 0.05, '#35618f');
      if (nah) {
        for (const y of [0.52, 1.02]) k.quader(0, y, -0.12, 1.84, 0.08, 1.59, HOLZ);
        k.quader(-0.7, 0, 0.82, 0.34, 0.34, 0.34, HOLZ, '#c9a26a');
      }
      return;
    case 'landing':
      // Steg auf Pfählen mit Poller, Kran und Kisten.
      k.quader(0, 0.3, 0, 1.9, 0.14, 1.5, HOLZ, '#c8a878');
      k.latte([0.7, 0.44, -0.4], [0.7, 1.55, -0.4], 0.14, DUNKEL);
      k.latte([0.7, 1.5, -0.4], [0.7, 1.5, 0.75], 0.1, HOLZ);
      if (stufe === 2) return;
      for (const x of [-0.75, 0, 0.75]) for (const z of [-0.55, 0.55]) k.latte([x, 0, z], [x, 0.3, z], 0.16, DUNKEL);
      k.quader(-0.45, 0.44, -0.3, 0.55, 0.45, 0.55, '#9b7148', '#c9a26a');
      if (nah) for (const x of [-0.8, 0.1]) k.rund(x, 0.44, 0.6, 0.1, 0.1, 0.28, 8, DUNKEL, DUNKEL);
      return;
    case 'griffin-roost':
      // Runder Steinturm mit breitem Nest obenauf und einer Fahne.
      // Aus der Ferne reichen zwei Kisten.
      if (stufe === 2) {
        k.quader(0, 0, 0, 1.1, 1.5, 1.1, STEIN);
        k.quader(0, 1.5, 0, 1.6, 0.3, 1.6, '#8a6a3f', '#b9935a');
        return;
      }
      k.rund(0, 0, 0, 0.72, 0.56, 1.5, nah ? 10 : 6, STEIN);
      k.rund(0, 1.5, 0, 0.7, 0.95, 0.3, nah ? 10 : 6, '#8a6a3f', '#b9935a');
      k.latte([-0.7, 1.7, -0.5], [-0.7, 2.6, -0.5], 0.09, DUNKEL);
      k.platte([-0.7, 2.6, -0.5], [-0.05, 2.44, -0.5], [-0.05, 2.42, -0.5], [-0.7, 2.24, -0.5], '#35618f');
      k.quader(0, 0, 0.68, 0.42, 0.7, 0.06, DUNKEL);
      if (nah) for (const [x, z] of [[0.3, 0.1], [0.05, -0.25]] as const) k.rund(x, 1.8, z, 0.14, 0.1, 0.22, 6, '#efe9dd');
      return;
    case 'store':
      k.quader(0, 0, 0, 1.75, 0.8, 1.6, HOLZ);
      k.dach(0, 0.8, 0, 1.95, 0.6, 1.85, '#6b5a45', HOLZ);
      if (nah) {
        k.quader(0, 0, 0.82, 0.8, 0.66, 0.06, DUNKEL);
        for (const x of [-0.72, 0.72]) k.rund(x, 0, 0.92, 0.16, 0.16, 0.34, 8, '#9b7148', DUNKEL);
      }
      return;
    case 'yard':
      k.quader(0, 0, 0, 2.9, 0.12, 2.9, STEIN, '#cdbf9f');
      k.quader(-0.7, 0.12, -0.7, 1.2, 0.9, 1.2, PUTZ);
      k.dach(-0.7, 1.02, -0.7, 1.4, 0.7, 1.4, '#35618f', PUTZ);
      if (stufe < 2) for (const [x, z] of [[0.8, 0.6], [0.3, 0.9], [0.9, -0.2]] as const) k.quader(x, 0.12, z, 0.4, 0.4, 0.4, HOLZ, '#c9a26a');
      return;
    case 'water-wheel':
      // Ein mannshohes Schaufelrad über dem Wasser, auf zwei steinernen Pfeilern.
      for (const x of [-0.82, 0.82]) k.quader(x, 0, 0, 0.26, 1.35, 0.5, STEIN, DUNKEL);
      muehlrad(k, stufe, 0, 1.3, 0.34, 1.28);
      if (stufe === 2) return;
      k.latte([-0.82, 1.3, 0.1], [0.82, 1.3, 0.1], 0.2, DUNKEL);
      k.quader(0, 0.02, 0.34, 1.3, 0.08, 0.7, WASSER);
      if (nah) for (let i = 0; i < 8; i++) {
        const w = (i / 8) * Math.PI * 2 + 0.2;
        k.quader(Math.cos(w) * 1.22, 1.22 + Math.sin(w) * 1.22, 0.34, 0.3, 0.16, 0.42, HOLZ);
      }
      return;
    case 'tip':
      // Eine Rutsche aus Brettern auf Böcken, darunter ein Erdhäufchen.
      k.quader(0, 0, 0, 1.92, 0.08, 1.92, HOLZ, '#c8a878');
      k.platte([-0.45, 1.22, -0.8], [0.45, 1.22, -0.8], [0.45, 0.52, 0.65], [-0.45, 0.52, 0.65], '#c9a26a');
      if (stufe === 2) return;
      for (const x of [-0.45, 0.45]) {
        k.latte([x, 0.08, -0.75], [x, 1.2, -0.75], 0.12, DUNKEL);
        k.latte([x, 1.15, -0.8], [x, 0.45, 0.65], 0.1, DUNKEL);
      }
      k.rund(0, 0.08, 0.55, 0.5, 0, 0.4, nah ? 10 : 6, warenfarbe(WARE.soil));
      return;
    case 'earth-loader':
      // Ein Drehkran aus Balken auf einem Bohlenboden; die Schaufel daran bewegt `workScene.ts`.
      k.quader(0, 0, 0, 1.92, 0.08, 1.92, HOLZ, '#c8a878');
      k.quader(0, 0.08, 0, 0.3, 1.3, 0.3, DUNKEL);
      if (stufe === 2) return;
      for (const [x, z] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]] as const) k.latte([x, 0.08, z], [0, 0.95, 0], 0.1, HOLZ);
      k.rund(-0.65, 0.08, 0, 0.32, 0, 0.26, nah ? 10 : 6, warenfarbe(WARE.soil));
      return;
    case 'farm-field':
    case 'hen-run':
    case 'sheep-pen':
    case 'goat-pen':
    case 'cow-pen':
    case 'ranch': {
      // Ein Holzstall mit Tor und Strohballen; die Dachfarbe sagt, welcher Hof es ist.
      const dach = { 'farm-field': '#d8a53a', 'hen-run': '#c4453f', 'sheep-pen': '#5f86b8', 'goat-pen': '#8a6a4a', 'cow-pen': '#4f7d3a', ranch: '#8f3f5f' }[key];
      k.quader(0, 0, -0.2, 1.7, 0.85, 1.3, HOLZ, '#c8955c');
      k.dach(0, 0.85, -0.2, 1.85, 0.7, 1.55, dach, '#c8955c');
      if (stufe === 2) return;
      k.quader(0, 0, 0.47, 0.6, 0.62, 0.06, DUNKEL);
      k.rund(0.6, 0, 0.72, 0.22, 0.3, 0.22, nah ? 8 : 5, '#e8c65a');
      return;
    }
    case 'fence':
      // Pfosten mit Latten nach beiden Seiten; in der Fabrik zeichnet `farmScene.ts` die Latten zu den Nachbarn.
      k.quader(0, 0, 0, 0.16, 0.85, 0.16, DUNKEL);
      k.latte([-0.5, 0.55, 0], [0.5, 0.55, 0], 0.09, HOLZ);
      return;
    case 'field-plot':
      k.quader(0, 0, 0, 0.96, 0.06, 0.96, HOLZ, '#8a6446');
      return;
    case 'shaft':
      // Ein Holzbalken auf zwei Böcken, in beide Richtungen, mit Zahnrad in der Mitte.
      k.latte([-0.5, 0.62, 0], [0.5, 0.62, 0], 0.2, HOLZ);
      k.latte([0, 0.62, -0.5], [0, 0.62, 0.5], 0.2, HOLZ);
      if (stufe === 2) return;
      k.quader(0, 0, 0, 0.18, 0.55, 0.18, DUNKEL);
      if (!k.bewegt) k.zacken(0, 0.9, 0, 0.3, 0.22, nah ? 8 : 5, 0.1, '#c9a26a', nah);
      return;
    default:
      // Marktstand als Ziel: vier Pfosten und eine gestreifte Plane.
      k.quader(0, 0, 0, 1.92, 0.08, 1.92, STEIN, '#d8cba8');
      k.quader(0, 0.08, 0.1, 1.5, 0.55, 0.8, HOLZ, '#d9b27c');
      if (stufe < 2) for (const x of [-0.8, 0.8]) for (const z of [-0.7, 0.7]) k.quader(x, 0.08, z, 0.09, 1.2, 0.09, DUNKEL);
      for (let i = 0; i < (stufe === 2 ? 1 : 6); i++) {
        const b = stufe === 2 ? 1.9 : 1.9 / 6;
        k.dach(-0.95 + b / 2 + i * b, 1.25, 0, b, 0.45, 1.75, i % 2 ? '#fff6e4' : '#2f8a57', '#fff6e4');
      }
      if (nah) for (let i = 0; i < 5; i++) k.rund(-0.56 + i * 0.28, 0.63, 0.1 + (i % 2) * 0.2, 0.12, 0.09, 0.12, 7, WARENFARBE[10]!);
  }
}

export function hausGeometrie(type: number, stufe: Stufe, bewegt = false): BufferGeometry {
  const art = BUILDINGS[type]!;
  const key = art.key as BuildingKey;
  const k = new Koerper();
  k.bewegt = bewegt;
  if (key === 'folded') gefaltet(k, stufe);
  else if (GRUBEN.has(key)) grube(k, key, type, stufe);
  // Von den Gebäuden fürs Gelände haben sonst nur Steinmetz und Brecher eine eigene Gestalt; die übrigen werden nirgends angeboten.
  else if (art.kind !== 'machine' || (art.terrain && !WERKSTATT[key])) sonst(k, key, stufe);
  else if (RECIPES[defaultRecipe(type)]!.inputs.length === 0) quelle(k, key, stufe);
  else werkstatt(k, key, type, stufe);
  return k.fertig();
}
