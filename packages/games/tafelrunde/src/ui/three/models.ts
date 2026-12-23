/*
 * Die Figuren der Tafelrunde als kleine 3D-Spielsteine aus Grundkörpern. Form = Spielart, Kopfschmuck = Zunft,
 * Farben aus `look.ts` – wie in den 2D-Zeichnungen (`figures.tsx`). Nur dieser Ordner lädt three.js; die Oberfläche
 * holt ihn über `React.lazy`.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { FigureKind, Guild } from '../../data';
import { figureLook, GUILD_COLOR, SPECIES_TONE } from '../look';

/** Geometrien und Materialien werden geteilt; `dispose` gibt alle auf einmal frei. */
export function createKit() {
  const geometries = new Map<string, THREE.BufferGeometry>();
  const materials = new Map<string, THREE.MeshLambertMaterial>();
  const geo = (key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry => {
    let g = geometries.get(key);
    if (!g) geometries.set(key, (g = make()));
    return g;
  };
  const mat = (color: string, opacity = 1, glow = 0): THREE.MeshLambertMaterial => {
    const key = `${color}:${opacity}:${glow}`;
    let m = materials.get(key);
    if (!m) {
      m = new THREE.MeshLambertMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
      if (glow > 0) {
        m.emissive.set(color);
        m.emissiveIntensity = glow;
      }
      materials.set(key, m);
    }
    return m;
  };
  return {
    geo,
    mat,
    dispose(): void {
      for (const g of geometries.values()) g.dispose();
      for (const m of materials.values()) m.dispose();
      geometries.clear();
      materials.clear();
    },
  };
}
export type Kit = ReturnType<typeof createKit>;

type Vec = readonly [number, number, number];

function builder(kit: Kit, into: THREE.Group) {
  const add = (geometry: THREE.BufferGeometry, color: string, at: Vec, rotate?: Vec, scale?: Vec): THREE.Mesh => {
    const mesh = new THREE.Mesh(geometry, kit.mat(color));
    mesh.position.set(...at);
    if (rotate) mesh.rotation.set(...rotate);
    if (scale) mesh.scale.set(...scale);
    into.add(mesh);
    return mesh;
  };
  return {
    group: into,
    add,
    ball: (r: number, color: string, at: Vec, scale?: Vec) => add(kit.geo(`s${r}`, () => new THREE.SphereGeometry(r, 20, 14)), color, at, undefined, scale),
    box: (w: number, h: number, d: number, color: string, at: Vec, round = 0.03, rotate?: Vec) =>
      add(kit.geo(`b${w},${h},${d},${round}`, () => new RoundedBoxGeometry(w, h, d, 3, round)), color, at, rotate),
    tube: (top: number, bottom: number, h: number, color: string, at: Vec, rotate?: Vec, sides = 24) =>
      add(kit.geo(`c${top},${bottom},${h},${sides}`, () => new THREE.CylinderGeometry(top, bottom, h, sides)), color, at, rotate),
    cone: (r: number, h: number, color: string, at: Vec, rotate?: Vec) => add(kit.geo(`k${r},${h}`, () => new THREE.ConeGeometry(r, h, 20)), color, at, rotate),
    ring: (r: number, tube: number, color: string, at: Vec) => add(kit.geo(`t${r},${tube}`, () => new THREE.TorusGeometry(r, tube, 8, 28)), color, at, [Math.PI / 2, 0, 0]),
  };
}
type Build = ReturnType<typeof builder>;

const INK = '#2b2118';

/** Augen und Lächeln auf der Vorderseite (+z). */
function face(b: Build, x: number, y: number, z: number, gap = 0.16): void {
  for (const side of [-1, 1]) {
    b.ball(0.046, INK, [x + (side * gap) / 2, y, z]);
    b.ball(0.014, '#ffffff', [x + (side * gap) / 2 + 0.014, y + 0.016, z + 0.04]);
  }
  b.box(0.08, 0.022, 0.02, INK, [x, y - 0.085, z + 0.005], 0.01);
}

/** Kopfschmuck der Zunft; `y` ist die Oberkante des Kopfes. */
function hat(into: Build, kit: Kit, guild: Guild, top: number): void {
  // Etwas kleiner als in 2D: Von schräg oben verdecken große Krempen sonst das Gesicht.
  const group = new THREE.Group();
  // Nach hinten geschoben und gekippt, damit die Krempe vorn hochsteht.
  group.position.set(0, top + 0.03, -0.05);
  group.rotation.x = -0.3;
  group.scale.setScalar(0.82);
  into.group.add(group);
  const b = builder(kit, group);
  const y = 0;
  const c = GUILD_COLOR[guild];
  switch (guild) {
    case 'baker':
      b.tube(0.17, 0.17, 0.12, '#fffaf0', [0, y + 0.05, 0]);
      b.tube(0.176, 0.176, 0.045, c, [0, y + 0.035, 0]);
      for (const [dx, dz] of [[-0.11, 0], [0.11, 0], [0, -0.08], [0, 0.07]] as const) b.ball(0.12, '#fffaf0', [dx, y + 0.17, dz]);
      b.ball(0.13, '#fffaf0', [0, y + 0.2, 0]);
      return;
    case 'tanner':
      b.ball(0.23, c, [0, y - 0.01, 0], [1, 0.72, 1]);
      b.tube(0.33, 0.33, 0.04, c, [0, y + 0.01, 0]);
      b.ring(0.225, 0.014, '#f3ddb4', [0, y + 0.06, 0]);
      return;
    case 'weaver':
      b.ball(0.19, c, [0, y + 0.13, 0]);
      for (const tilt of [0.5, -0.6, 0.05]) b.add(kit.geo('thread', () => new THREE.TorusGeometry(0.192, 0.011, 6, 28)), '#f8d6e6', [0, y + 0.13, 0], [Math.PI / 2 + tilt, tilt, 0]);
      b.tube(0.014, 0.014, 0.42, INK, [0.14, y + 0.3, 0], [0, 0, -0.7], 6);
      return;
    case 'fisher':
      b.tube(0.15, 0.22, 0.18, c, [0, y + 0.07, 0]);
      b.tube(0.24, 0.38, 0.07, c, [0, y - 0.005, 0]);
      return;
    case 'orchard':
      b.tube(0.37, 0.37, 0.03, '#e8c46a', [0, y + 0.005, 0]);
      b.tube(0.17, 0.21, 0.14, '#e8c46a', [0, y + 0.08, 0]);
      b.ball(0.11, '#d23c35', [0.09, y + 0.22, 0.04]);
      b.ball(0.07, c, [0.18, y + 0.3, 0.02], [1.2, 0.35, 0.6]);
      return;
    case 'juggler':
      b.tube(0.2, 0.22, 0.07, c, [0, y + 0.02, 0]);
      for (const [dx, tilt] of [[-0.19, 0.95], [0, 0], [0.19, -0.95]] as const) {
        const h = dx === 0 ? 0.36 : 0.32;
        b.cone(0.095, h, c, [dx, y + (dx === 0 ? 0.22 : 0.13), 0], [0, 0, tilt]);
        b.ball(0.055, '#f4c430', [dx === 0 ? 0 : dx * 1.68, y + (dx === 0 ? 0.42 : 0.22), 0]);
      }
      return;
  }
}
/** Brustschild in der Farbe der Zunft. */
function badge(b: Build, guild: Guild, at: Vec): void {
  b.tube(0.1, 0.1, 0.035, '#ffffff', at, [Math.PI / 2, 0, 0]);
  b.tube(0.078, 0.078, 0.05, GUILD_COLOR[guild], at, [Math.PI / 2, 0, 0]);
}

function chess(b: Build, kit: Kit, guild: Guild): void {
  const t = SPECIES_TONE.chess;
  b.tube(0.3, 0.34, 0.11, t.shade, [0, 0.055, 0]);
  const profile = [[0.27, 0.11], [0.2, 0.2], [0.15, 0.34], [0.14, 0.48], [0.17, 0.54]] as const;
  b.add(kit.geo('pawn', () => new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 24)), t.fill, [0, 0, 0]);
  b.tube(0.23, 0.23, 0.06, t.shade, [0, 0.56, 0]);
  badge(b, guild, [0, 0.36, 0.2]);
  switch (guild) {
    case 'baker':
      b.ball(0.23, t.fill, [0, 0.78, 0]);
      face(b, 0, 0.81, 0.215);
      return;
    case 'tanner':
      b.tube(0.24, 0.21, 0.36, t.fill, [0, 0.76, 0]);
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        b.box(0.12, 0.12, 0.08, t.fill, [Math.sin(a) * 0.19, 0.99, Math.cos(a) * 0.19], 0.015, [0, a, 0]);
      }
      face(b, 0, 0.8, 0.232);
      return;
    case 'weaver':
      b.tube(0.27, 0.19, 0.32, t.fill, [0, 0.75, 0]);
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        b.cone(0.07, 0.19, t.fill, [Math.sin(a) * 0.22, 1, Math.cos(a) * 0.22]);
        b.ball(0.05, GUILD_COLOR.weaver, [Math.sin(a) * 0.22, 1.11, Math.cos(a) * 0.22]);
      }
      face(b, 0, 0.77, 0.245);
      return;
    case 'fisher':
      // Rössel: Hals, Kopf mit Schnauze nach rechts, zwei Ohren und Mähne.
      b.box(0.26, 0.46, 0.24, t.fill, [-0.05, 0.76, 0], 0.09, [0, 0, -0.2]);
      b.box(0.46, 0.26, 0.26, t.fill, [0.1, 0.95, 0.01], 0.11, [0, 0, -0.28]);
      for (const z of [-0.07, 0.07]) b.cone(0.055, 0.17, t.fill, [-0.03, 1.15, z]);
      b.box(0.08, 0.5, 0.14, t.shade, [-0.2, 0.84, 0], 0.03, [0, 0, -0.25]);
      face(b, 0.08, 0.99, 0.14, 0.14);
      return;
    case 'orchard':
      b.ball(0.25, t.fill, [0, 0.76, 0], [1, 0.92, 1]);
      b.box(0.09, 0.26, 0.09, GUILD_COLOR.orchard, [0, 1.11, 0], 0.02);
      b.box(0.24, 0.09, 0.09, GUILD_COLOR.orchard, [0, 1.13, 0], 0.02);
      face(b, 0, 0.78, 0.235);
      return;
    case 'juggler':
      b.ball(0.22, t.fill, [0, 0.76, 0], [1, 1.15, 1]);
      b.cone(0.12, 0.18, t.fill, [0, 1.04, 0]);
      b.ball(0.06, '#f4c430', [0, 1.14, 0]);
      face(b, 0, 0.77, 0.215);
      return;
  }
}

function body(b: Build, kit: Kit, species: 'cards' | 'dice' | 'ducks' | 'blocks', guild: Guild, cost: number): void {
  const t = SPECIES_TONE[species];
  switch (species) {
    case 'cards':
      for (const x of [-0.12, 0.12]) {
        b.tube(0.035, 0.035, 0.18, t.line, [x, 0.09, 0]);
        b.box(0.13, 0.06, 0.16, t.line, [x * 1.15, 0.03, 0.04], 0.025);
      }
      b.box(0.54, 0.74, 0.13, t.line, [0, 0.54, -0.012], 0.06);
      b.box(0.5, 0.7, 0.14, t.fill, [0, 0.54, 0.008], 0.06);
      for (const [x, y] of [[-0.17, 0.8], [0.17, 0.28]] as const) b.box(0.07, 0.07, 0.02, '#c8402f', [x, y, 0.08], 0.008, [0, 0, Math.PI / 4]);
      face(b, 0, 0.66, 0.085, 0.19);
      badge(b, guild, [0, 0.39, 0.085]);
      hat(b, kit, guild, 0.9);
      return;
    case 'dice':
      b.box(0.6, 0.6, 0.56, t.fill, [0, 0.31, 0], 0.1);
      face(b, -0.06, 0.45, 0.285, 0.2);
      for (let i = 0; i < cost; i += 1) b.ball(0.033, t.line, [(i - (cost - 1) / 2) * 0.085 - 0.06, 0.13, 0.275]);
      badge(b, guild, [0.18, 0.27, 0.285]);
      hat(b, kit, guild, 0.61);
      return;
    case 'ducks':
      b.ball(0.3, t.fill, [-0.04, 0.27, 0], [1.2, 0.86, 1]);
      b.cone(0.13, 0.3, t.fill, [-0.39, 0.39, 0], [0, 0, 0.95]);
      for (const z of [-0.27, 0.27]) b.ball(0.15, t.shade, [-0.09, 0.28, z], [1.25, 0.65, 0.35]);
      b.ball(0.23, t.fill, [0.11, 0.66, 0.04]);
      b.cone(0.085, 0.2, '#f08427', [0.29, 0.6, 0.2], [Math.PI / 2 - 0.15, 0, -0.85]);
      face(b, 0.12, 0.71, 0.255, 0.16);
      badge(b, guild, [0.02, 0.27, 0.305]);
      hat(b, kit, guild, 0.85);
      return;
    case 'blocks':
      b.box(0.32, 0.28, 0.34, t.shade, [-0.17, 0.14, 0], 0.035);
      b.box(0.32, 0.28, 0.34, '#7fae6a', [0.17, 0.14, 0], 0.035);
      b.box(0.44, 0.4, 0.36, t.fill, [0, 0.49, 0], 0.045);
      face(b, 0, 0.55, 0.185, 0.19);
      badge(b, guild, [-0.17, 0.15, 0.175]);
      hat(b, kit, guild, 0.69);
      return;
  }
}

/** Eine Figur, Fuß im Ursprung, Gesicht nach +z, etwa 0,8 bis 1,3 Felder hoch. */
export function buildFigure(figure: FigureKind, kit: Kit): THREE.Group {
  const group = new THREE.Group();
  const b = builder(kit, group);
  const { species, guild, cost } = figureLook(figure);
  if (!species || !guild) {
    const snow = '#f4f8fc';
    if (figure === 'snowman') {
      b.ball(0.3, snow, [0, 0.27, 0]);
      b.ball(0.21, snow, [0, 0.67, 0]);
      b.tube(0.14, 0.16, 0.2, '#44505c', [0, 0.95, 0]);
      b.tube(0.23, 0.23, 0.03, '#44505c', [0, 0.85, 0]);
      b.cone(0.045, 0.22, '#ee8a2a', [0, 0.66, 0.29], [Math.PI / 2, 0, 0]);
      for (const side of [-1, 1]) b.tube(0.022, 0.022, 0.4, '#6b4a2b', [side * 0.4, 0.46, 0], [0, 0, side * -1.05], 6);
      face(b, 0, 0.73, 0.19, 0.14);
    } else {
      b.ball(0.33, snow, [0, 0.32, 0]);
      face(b, 0, 0.4, 0.31, 0.2);
    }
  } else if (species === 'chess') chess(b, kit, guild);
  else body(b, kit, species, guild, cost);
  return group;
}
