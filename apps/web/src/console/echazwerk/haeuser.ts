/*
 * Gebäude des Echazwerks aus einfachen Körpern: nah je Art eigene Teile (höchstens 800 Dreiecke), mittel Wände, Dach und
 * Zeichen (höchstens 150), fern ein Klotz mit Dach. Platzhalter, bis A2 die richtigen Modelle bringt. Maße in Feldern,
 * Mitte der Grundfläche im Ursprung.
 */
import { BUILDINGS, RECIPES, defaultRecipe, type BuildingKey } from '@brett-und-blatt/fabrik';
import { BufferAttribute, BufferGeometry, Color } from 'three';
import type { Stufe } from './stufen';

/** Farbe je Ware, in der Reihenfolge des Katalogs. */
export const WARENFARBE: readonly string[] = [
  '#e8c34a', '#4aa3e8', '#8a5a2b', '#b86f4a', '#c9bfa8', '#f4f1e6', '#e6eef5', '#c2374b',
  '#fbf3dc', '#ead7a4', '#d98a35', '#a8694a', '#cf6a3a', '#dcd6f0', '#9fb6dd', '#d23b3b',
  '#fffdf4', '#f7e58a', '#b5452f', '#c99a5b', '#7fae5a', '#e58fb0', '#8d6fc0', '#f0a93b',
];

class Koerper {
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

/** Dachfarbe je Werkstatt, damit man die Arten auch von weitem unterscheidet. */
const DACH: Partial<Record<BuildingKey, string>> = {
  mill: '#b5532f', 'kneading-room': '#d08a3e', oven: '#8e3327', pottery: '#c7714a', kiln: '#6e4038', 'spinning-room': '#7e6bb0',
  loom: '#4c74b0', 'dye-works': '#b8324a', 'paper-mill': '#6f9a86', 'print-shop': '#3f6a6d', brickworks: '#a84a33', sawmill: '#7c8b45',
  joinery: '#5f7f3e', lathe: '#b98a4a', 'sewing-room': '#a7659c', 'game-packer': '#d0a02e', store: '#6b5a45', yard: '#35618f', target: '#2f8a57',
};

const ertrag = (type: number): string => {
  const ware = RECIPES[defaultRecipe(type)]?.outputs[0]?.[0];
  return ware === undefined ? '#ffffff' : WARENFARBE[ware]!;
};

/** Haus mit Fachwerk, Tür, Fenstern, Kamin und einem Schild in der Farbe der Ware. */
function haus(k: Koerper, dach: string, schild: string, stufe: Stufe): void {
  const [b, h, t] = [1.62, 0.95, 1.4];
  if (stufe === 2) {
    k.quader(0, 0, 0, b, h, t, PUTZ, dach);
    return k.dach(0, h, 0, b + 0.2, 0.75, t + 0.24, dach, PUTZ);
  }
  k.quader(0, 0, 0, b + 0.1, 0.18, t + 0.1, STEIN);
  k.quader(0, 0.18, 0, b, h - 0.18, t, PUTZ);
  k.dach(0, h, 0, b + 0.24, 0.8, t + 0.28, dach, PUTZ);
  k.quader(0.45, h + 0.25, -0.3, 0.24, 0.8, 0.24, STEIN, DUNKEL);
  k.quader(-0.25, h + 0.62, 0.2, 0.62, 0.36, 0.1, schild);
  if (stufe === 1) return;
  for (const z of [-t / 2, t / 2]) {
    for (const x of [-b / 2 + 0.05, 0, b / 2 - 0.05]) k.quader(x, 0.18, z, 0.1, h - 0.18, 0.06, HOLZ);
    k.quader(0, h - 0.1, z, b, 0.1, 0.07, HOLZ);
    k.quader(0, 0.52, z, b, 0.06, 0.05, HOLZ);
  }
  for (const x of [-b / 2, b / 2]) {
    k.quader(x, 0.18, 0, 0.06, h - 0.18, 0.1, HOLZ);
    k.quader(x, h - 0.1, 0, 0.07, 0.1, t, HOLZ);
    for (const z of [-0.35, 0.35]) k.quader(x, 0.56, z, 0.05, 0.24, 0.24, '#6fa9c9');
  }
  k.quader(-0.4, 0.18, t / 2, 0.34, 0.56, 0.08, DUNKEL);
  k.quader(0.4, 0.58, t / 2, 0.3, 0.24, 0.06, '#6fa9c9');
  k.quader(0.4, 0.58, -t / 2, 0.3, 0.24, 0.06, '#6fa9c9');
  k.quader(0, h + 0.78, 0, b + 0.26, 0.06, 0.1, DUNKEL);
}

function werkstatt(k: Koerper, key: BuildingKey, type: number, stufe: Stufe): void {
  haus(k, DACH[key] ?? '#8a4b3a', ertrag(type), stufe);
  if (stufe === 2) return;
  if (key === 'mill' || key === 'paper-mill' || key === 'sawmill') k.rad(-0.1, 0.55, 0.8, 0.52, 0.14, stufe === 0 ? 10 : 5, HOLZ);
  if (key === 'oven' || key === 'kiln' || key === 'brickworks') {
    k.rund(0.55, 0, 0.55, 0.42, 0.2, 0.75, stufe === 0 ? 10 : 6, '#a8553a', DUNKEL);
    k.quader(0.55, 0.1, 0.94, 0.24, 0.22, 0.06, '#ffb340');
  }
  if (stufe === 1) return;
  // Vorrat vor dem Haus: je Zutat ein paar Kisten in der Farbe der Ware.
  RECIPES[defaultRecipe(type)]!.inputs.forEach(([ware], i) => {
    k.quader(-0.8 + i * 0.3, 0, -0.84, 0.24, 0.2, 0.24, HOLZ, WARENFARBE[ware]!);
    k.quader(-0.8 + i * 0.3, 0.2, -0.86, 0.18, 0.12, 0.18, WARENFARBE[ware]!);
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
      boden(ERDE);
      return stufe === 2 ? k.quader(0, 0.08, 0, 1.6, 0.3, 1.6, WARENFARBE[0]!) : reihen(WARENFARBE[0]!, 0.42);
    case 'madder-garden':
      boden(ERDE);
      return stufe === 2 ? k.quader(0, 0.08, 0, 1.6, 0.25, 1.6, WARENFARBE[7]!) : reihen(WARENFARBE[7]!, 0.32);
    case 'well':
      boden('#c9c2b2');
      k.rund(0, 0.08, 0, 0.62, 0.58, 0.5, stufe === 0 ? 14 : stufe === 1 ? 8 : 5, STEIN, '#3f8fd0');
      if (stufe === 2) return;
      k.quader(-0.6, 0.08, 0, 0.1, 1.25, 0.1, HOLZ);
      k.quader(0.6, 0.08, 0, 0.1, 1.25, 0.1, HOLZ);
      k.dach(0, 1.3, 0, 1.6, 0.42, 1, '#8e4a32', HOLZ);
      if (nah) {
        k.quader(0, 1.05, 0, 1.2, 0.08, 0.08, DUNKEL);
        k.quader(0, 0.72, 0, 0.2, 0.22, 0.2, HOLZ, '#3f8fd0');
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
      boden('#7fb25c');
      for (const [x, z] of [[-0.45, -0.3], [0.4, 0.35], [0.35, -0.5]] as const) {
        k.quader(x, 0.24, z, 0.44, 0.28, 0.28, WARENFARBE[5]!);
        if (!nah) continue;
        k.quader(x + 0.27, 0.34, z, 0.16, 0.18, 0.18, DUNKEL);
        for (const [a, b] of [[-0.14, -0.08], [0.14, -0.08], [-0.14, 0.08], [0.14, 0.08]] as const) k.quader(x + a, 0.08, z + b, 0.06, 0.18, 0.06, DUNKEL);
      }
      if (nah) for (let i = 0; i <= 6; i++) for (const z of [-0.92, 0.92]) k.quader(-0.9 + i * 0.3, 0.08, z, 0.07, 0.36, 0.05, HOLZ);
      return;
    default: {
      const farbe = ertrag(BUILDINGS.findIndex((b) => b.key === key));
      boden(ERDE);
      k.rund(-0.3, 0.08, -0.3, 0.55, 0.1, 0.55, nah ? 9 : 5, farbe);
      k.rund(0.4, 0.08, 0.25, 0.42, 0.08, 0.4, nah ? 9 : 5, farbe);
      if (nah) for (let i = 0; i < 4; i++) k.quader(-0.7 + i * 0.25, 0.08, 0.72, 0.2, 0.2, 0.2, HOLZ, farbe);
    }
  }
}

function sonst(k: Koerper, key: BuildingKey, stufe: Stufe): void {
  const nah = stufe === 0;
  switch (key) {
    case 'splitter':
    case 'merger':
    case 'sorter': {
      const farbe = key === 'splitter' ? '#e0b437' : key === 'merger' ? '#5fa86a' : '#8a5fb8';
      k.quader(0, 0, 0, 0.98, 0.3, 0.98, HOLZ, '#c8a878');
      if (stufe === 2) return;
      k.rund(0, 0.3, 0, 0.34, 0.26, 0.3, nah ? 10 : 6, farbe);
      if (nah) k.quader(0, 0.6, 0, 0.5, 0.07, 0.12, DUNKEL);
      return;
    }
    case 'store':
      k.quader(0, 0, 0, 1.75, 0.8, 1.6, HOLZ);
      k.dach(0, 0.8, 0, 1.95, 0.6, 1.85, DACH.store!, HOLZ);
      if (nah) {
        k.quader(0, 0, 0.82, 0.8, 0.66, 0.06, DUNKEL);
        for (const x of [-0.72, 0.72]) k.rund(x, 0, 0.92, 0.16, 0.16, 0.34, 8, '#9b7148', DUNKEL);
      }
      return;
    case 'yard':
      k.quader(0, 0, 0, 2.9, 0.12, 2.9, STEIN, '#cdbf9f');
      k.quader(-0.7, 0.12, -0.7, 1.2, 0.9, 1.2, PUTZ);
      k.dach(-0.7, 1.02, -0.7, 1.4, 0.7, 1.4, DACH.yard!, PUTZ);
      if (stufe < 2) for (const [x, z] of [[0.8, 0.6], [0.3, 0.9], [0.9, -0.2]] as const) k.quader(x, 0.12, z, 0.4, 0.4, 0.4, HOLZ, '#c9a26a');
      return;
    default:
      // Marktstand als Ziel: vier Pfosten und eine gestreifte Plane.
      k.quader(0, 0, 0, 1.92, 0.08, 1.92, STEIN, '#d8cba8');
      k.quader(0, 0.08, 0.1, 1.5, 0.55, 0.8, HOLZ, '#d9b27c');
      if (stufe < 2) for (const x of [-0.8, 0.8]) for (const z of [-0.7, 0.7]) k.quader(x, 0.08, z, 0.09, 1.2, 0.09, DUNKEL);
      for (let i = 0; i < (stufe === 2 ? 1 : 6); i++) {
        const b = stufe === 2 ? 1.9 : 1.9 / 6;
        k.dach(-0.95 + b / 2 + i * b, 1.25, 0, b, 0.45, 1.75, i % 2 ? '#fff6e4' : DACH.target!, '#fff6e4');
      }
      if (nah) for (let i = 0; i < 5; i++) k.rund(-0.56 + i * 0.28, 0.63, 0.1 + (i % 2) * 0.2, 0.12, 0.09, 0.12, 7, WARENFARBE[10]!);
  }
}

export function hausGeometrie(type: number, stufe: Stufe): BufferGeometry {
  const art = BUILDINGS[type]!;
  const key = art.key as BuildingKey;
  const k = new Koerper();
  if (art.kind !== 'machine') sonst(k, key, stufe);
  else if (RECIPES[defaultRecipe(type)]!.inputs.length === 0) quelle(k, key, stufe);
  else werkstatt(k, key, type, stufe);
  return k.fertig();
}
