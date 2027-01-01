/**
 * Dieselben Figuren in 3D aus Grundkörpern. `group` stellt die Bühne auf, `head` und `arm`
 * sind die beweglichen Teile; `applyPose` setzt eine Stellung aus `figurePose`.
 */
import {
  BoxGeometry,
  BufferGeometry,
  CapsuleGeometry,
  CatmullRomCurve3,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PerspectiveCamera,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import type { Pose } from './pose';
import { STYLE_FIGURES } from './stile';
import { MATH_BUILDERS } from './threeMath';
import { SEA_BUILDERS } from './threeSea';
import { FIGURE_IDS, MOODS, type FigureId, type FigureStyle, type Mood } from './types';

export * from './types';
export { ACTION_MS, figurePose, type Pose } from './pose';

const INK = '#2b2233';
const UP = new Vector3(0, 1, 0);

export interface Figure3d {
  id: FigureId;
  mood: Mood;
  /** Wurzel zum Einhängen in die Szene; Füße bei y = 0, Blick nach +z (leicht zur Bühnenmitte gedreht). */
  group: Group;
  head: Group;
  /** Der rechte (vom Betrachter aus) Arm bzw. Flügel. */
  arm: Group;
  applyPose(pose: Pose): void;
  dispose(): void;
}

type Vec = [number, number, number];

/** `edge` gibt den Gegenübern der Stile „kantig“ und „wild“ ihren Blick; die Heldinnen und Helden bleiben sanft. */
export function kit(edge?: 'kantig' | 'wild') {
  const make = (geometry: BufferGeometry, color: string, position: Vec, parent: Group, scale: Vec = [1, 1, 1], rz = 0, rx = 0) => {
    const mesh = new Mesh(geometry, new MeshLambertMaterial({ color }));
    mesh.position.set(...position);
    mesh.scale.set(...scale);
    mesh.rotation.set(rx, 0, rz);
    parent.add(mesh);
    return mesh;
  };
  const sub = (position: Vec, parent: Group) => {
    const group = new Group();
    group.position.set(...position);
    parent.add(group);
    return group;
  };
  const ball = (radius: number, color: string, position: Vec, parent: Group, scale: Vec = [1, 1, 1]) => make(new SphereGeometry(radius, 22, 16), color, position, parent, scale);
  /** Bogen aus Draht: `up` wölbt sich nach oben (lachendes Auge, Schmollmund), sonst nach unten (Lächeln). */
  const bow = (radius: number, position: Vec, parent: Group, up: boolean, thickness = 0.03) =>
    make(new TorusGeometry(radius, thickness, 8, 20, Math.PI), INK, position, parent, [1, 1, 1], up ? 0 : Math.PI);
  /** Offener, lachender Mund als Halbscheibe. */
  const laugh = (radius: number, position: Vec, parent: Group) => make(new CircleGeometry(radius, 24, Math.PI, Math.PI), '#7a3b52', position, parent);
  /** Ersetzt den Stoff durch einen, der kein Licht braucht. */
  const glow = (mesh: Mesh) => {
    const { color } = mesh.material as MeshLambertMaterial;
    (mesh as Mesh<BufferGeometry, MeshBasicMaterial>).material = new MeshBasicMaterial({ color });
  };
  const eyes = (mood: Mood, parent: Group, dx: number, y: number, z: number, size: number, lid: string) => {
    for (const x of [-dx, dx]) {
      if (mood === 'won') {
        bow(size * 0.85, [x, y - size * 0.3, z + size * 0.75], parent, true, size * 0.28);
        continue;
      }
      if (edge === 'wild') {
        // Glühende Schlitze statt Augapfel und Pupille; das Leuchten braucht kein Licht.
        glow(ball(size, '#ffd23f', [x, y, z], parent, [1.1, 0.7, 0.7]));
        glow(ball(size * 0.3, '#fff', [x, y, z + size * 0.65], parent));
      } else {
        ball(size, '#fff', [x, y, z], parent, [1, 1, 0.7]);
        ball(size * 0.62, INK, [x, y, z + size * 0.75], parent, [1, 1, 0.6]);
      }
      // Schräges Lid, zur Mitte hin gesenkt.
      if (edge && mood === 'normal') make(new SphereGeometry(size * 1.16, 22, 8, 0, Math.PI * 2, 0, Math.PI * 0.4), lid, [x, y, z], parent, [1, 1, 1.15], 0.5 * Math.sign(x), 0.25);
      if (mood === 'down') make(new SphereGeometry(size * 1.08, 22, 8, 0, Math.PI * 2, 0, Math.PI / 2), lid, [x, y, z], parent, [1, 1, 1.2]);
    }
  };
  /** Brauen: `tilt` > 0 senkt die inneren Enden (grimmig), < 0 hebt sie (geknickt). */
  const brows = (parent: Group, dx: number, y: number, z: number, width: number, tilt: number) => {
    for (const side of [-1, 1]) make(new BoxGeometry(width, 0.07, 0.08), INK, [dx * side, y, z], parent, [1, 1, 1], tilt * side);
  };
  return { make, sub, ball, bow, laugh, eyes, brows };
}
export type Kit = ReturnType<typeof kit>;
export type Parts = { head: Group; arm: Group; yaw: number };

function bear({ make, sub, ball, bow, laugh, eyes, brows }: Kit, mood: Mood, root: Group): Parts {
  const fur = '#9a5f34';
  const dark = '#6d3f22';
  const muzzle = '#e9bd8a';
  for (const x of [-0.4, 0.4]) ball(0.3, dark, [x, 0.18, 0.15], root, [1, 0.65, 1.3]);
  ball(0.75, fur, [0, 0.95, 0], root, [1, 1.05, 0.9]);
  ball(0.48, muzzle, [0, 0.85, 0.42], root, [1, 1.1, 0.6]);
  make(new ConeGeometry(0.95, 1.6, 24, 1, true), '#2f7d4f', [0, 1.05, -0.28], root, [1, 1, 0.55]);
  make(new TorusGeometry(0.5, 0.11, 10, 28), '#2f7d4f', [0, 1.55, 0], root, [1, 1, 1], 0, Math.PI / 2);
  const head = sub([0, 2.15, 0], root);
  ball(0.72, fur, [0, 0, 0], head, [1.08, 0.98, 0.95]);
  for (const x of [-0.55, 0.55]) {
    ball(0.26, fur, [x, 0.55, 0], head, [1, 1, 0.7]);
    ball(0.13, muzzle, [x, 0.56, 0.16], head, [1, 1, 0.5]);
  }
  ball(0.34, muzzle, [0, -0.2, 0.56], head, [1.15, 0.85, 0.8]);
  ball(0.13, INK, [0, -0.08, 0.85], head, [1.2, 0.8, 0.8]);
  eyes(mood, head, 0.26, 0.13, 0.63, 0.12, fur);
  const blush = mood === 'won' ? 0.14 : 0.1;
  for (const x of [-0.5, 0.5]) ball(blush, '#ff8f8a', [x, -0.14, 0.56], head, [1, 0.7, 0.35]);
  if (mood === 'won') laugh(0.17, [0, -0.24, 0.86], head);
  else bow(0.1, [0, mood === 'down' ? -0.36 : -0.24, 0.83], head, mood === 'down', 0.022);
  if (mood === 'down') brows(head, 0.27, 0.32, 0.68, 0.24, -0.25);
  ball(0.14, '#6fbf4a', [0.05, 0.72, 0.15], head, [1.6, 0.5, 0.8]);
  let arm = root;
  for (const side of [-1, 1]) {
    const limb = sub([0.66 * side, 1.35, 0.05], root);
    make(new CapsuleGeometry(0.17, 0.45, 6, 14), fur, [0.2 * side, -0.25, 0.05], limb, [1, 1, 1], 0.6 * side);
    ball(0.2, dark, [0.38 * side, -0.52, 0.1], limb);
    arm = limb;
  }
  make(new CylinderGeometry(0.06, 0.06, 1.2, 14), '#a86a38', [0.45, -0.1, 0.18], arm, [1, 1, 1], -0.15);
  ball(0.24, '#ffc93c', [0.54, 0.55, 0.18], arm, [0.85, 1.2, 0.6]);
  if (mood === 'down') {
    head.position.y -= 0.14;
    head.rotation.set(0.2, 0, -0.14);
    arm.rotation.z = -0.3;
  }
  return { head, arm, yaw: 0.45 };
}

function mushroom({ make, sub, ball, bow, laugh, eyes, brows }: Kit, mood: Mood, root: Group): Parts {
  const stem = '#f4e3c5';
  for (const x of [-0.35, 0.35]) ball(0.28, '#c9a57c', [x, 0.16, 0.15], root, [1, 0.6, 1.3]);
  make(new CylinderGeometry(0.55, 0.68, 1.5, 24), stem, [0, 0.95, 0], root);
  eyes(mood, root, 0.23, 1.15, 0.6, 0.13, stem);
  if (mood === 'won') {
    brows(root, 0.25, 1.43, 0.63, 0.2, -0.1);
    laugh(0.22, [0, 0.84, 0.69], root);
    for (const x of [-0.42, 0.42]) ball(0.11, '#ff8f8a', [x, 0.9, 0.5], root, [1, 0.7, 0.5]);
  } else if (mood === 'down') {
    brows(root, 0.25, 1.36, 0.66, 0.28, -0.25);
    bow(0.12, [0, 0.72, 0.65], root, true, 0.03);
  } else {
    brows(root, 0.24, 1.38, 0.66, 0.34, 0.35);
    bow(0.17, [0, 0.68, 0.65], root, true, 0.035);
  }
  const head = sub([0, 1.7, 0], root);
  make(new SphereGeometry(1.25, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), '#c4475a', [0, 0, 0], head, [1, 0.85, 1]);
  make(new CircleGeometry(1.25, 32), '#e4cda6', [0, 0, 0], head, [1, 1, 1], 0, Math.PI / 2);
  for (const [x, y, z, r] of [
    [-0.6, 0.75, 0.68, 0.2],
    [0.45, 0.95, 0.45, 0.16],
    [0.95, 0.45, 0.55, 0.17],
    [-1, 0.4, 0.3, 0.13],
    [0, 0.45, 1.1, 0.14],
  ] as const)
    ball(r, '#fbe9d0', [x, y, z], head, [1, 1, 0.6]);
  const tilt = mood === 'won' ? 2.1 : mood === 'down' ? 0.35 : 0.85;
  let arm = root;
  for (const side of [-1, 1]) {
    const limb = sub([0.55 * side, 1.1, 0.1], root);
    make(new CapsuleGeometry(0.11, 0.4, 6, 12), stem, [0.24 * side * Math.sin(tilt), -0.24 * Math.cos(tilt), 0], limb, [1, 1, 1], tilt * side);
    arm = limb;
  }
  if (mood === 'down') {
    head.position.y -= 0.08;
    head.rotation.set(-0.06, 0, 0.17);
  }
  return { head, arm, yaw: -0.4 };
}

function crow({ make, sub, ball, bow, eyes, brows }: Kit, mood: Mood, root: Group): Parts {
  const black = '#4a4468';
  const dark = '#2c2845';
  const beak = '#e0a03c';
  for (const x of [-0.25, 0.25]) {
    make(new CylinderGeometry(0.06, 0.06, 0.6, 14), beak, [x, 0.35, 0], root);
    ball(0.18, beak, [x, 0.08, 0.14], root, [1, 0.4, 1.5]);
  }
  ball(0.7, black, [0, 1.15, 0], root, [1, 1.05, 0.95]);
  ball(0.4, '#6a628f', [0, 0.98, 0.42], root, [1, 1.1, 0.7]);
  const head = sub([0, 2.15, 0], root);
  ball(0.6, black, [0, 0, 0], head, [1, 1, 0.95]);
  // Lachende Augen brauchen einen hellen Grund, sonst verschwinden sie im Gefieder.
  if (mood === 'won') for (const x of [-0.24, 0.24]) ball(0.17, '#8d85b3', [x, 0.1, 0.48], head, [1, 1, 0.55]);
  eyes(mood, head, 0.24, 0.1, 0.52, 0.13, black);
  const cone = (radius: number, length: number, color: string, position: Vec, scale: Vec, pitch: number) => make(new ConeGeometry(radius, length, 16), color, position, head, scale, 0, pitch);
  if (mood === 'won') {
    // Offener Schnabel: oben angehoben, unten gesenkt, rote Backen.
    cone(0.2, 0.62, beak, [0, -0.04, 0.76], [1.25, 1, 0.55], Math.PI / 2 - 0.2);
    cone(0.16, 0.46, '#c4842a', [0, -0.3, 0.66], [1.2, 1, 0.5], Math.PI / 2 + 0.55);
    for (const x of [-0.38, 0.38]) ball(0.11, '#ff8f8a', [x, -0.1, 0.45], head, [1, 0.7, 0.45]);
    brows(head, 0.25, 0.34, 0.54, 0.2, -0.1);
  } else {
    cone(0.22, 0.7, beak, [0, mood === 'down' ? -0.2 : -0.08, mood === 'down' ? 0.7 : 0.78], [1.2, 1, 0.8], Math.PI / 2 + (mood === 'down' ? 0.65 : 0));
    brows(head, 0.25, mood === 'down' ? 0.33 : 0.3, 0.57, 0.3, mood === 'down' ? -0.28 : 0.3);
  }
  for (const side of [-1, 1]) cone(0.12, 0.45, dark, [0.14 * side, 0.66, 0], [1, 1, 1], 0).rotation.z = -0.45 * side;
  const lift = mood === 'won' ? 0.55 : mood === 'down' ? -0.7 : -0.35;
  let arm = root;
  for (const side of [-1, 1]) {
    const wing = sub([0.55 * side, 1.45, -0.05], root);
    ball(0.55, dark, [0.45 * side * Math.cos(lift), 0.45 * Math.sin(lift), 0], wing, [1.25, 0.55, 0.3]).rotation.z = lift * side;
    arm = wing;
  }
  if (mood === 'down') {
    head.position.y -= 0.16;
    head.rotation.set(0.22, 0, 0.12);
  }
  return { head, arm, yaw: -0.4 };
}

/** Ein weicher „Schlauch“ aus Kugeln entlang von Stützpunkten; Schwänze, Hälse, Hörner. */
export function chain({ ball }: Kit, points: readonly Vec[], radii: readonly [number, number], color: string, parent: Group, steps = 6, belly = 0) {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
  const count = (points.length - 1) * steps;
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const at = curve.getPoint(t);
    ball(radii[0] + (radii[1] - radii[0]) * t + belly * Math.sin(t * Math.PI), color, [at.x, at.y, at.z], parent);
  }
}

/** Beide Arme als Kapseln; `lift` in Radiant ab „hängt herunter“. Gibt den rechten zurück (bewegt sich). */
export function arms({ make, sub, ball }: Kit, root: Group, x: number, y: number, z: number, lift: number, color: string, paw: string, length = 0.4, radius = 0.13): Group {
  let arm = root;
  for (const side of [-1, 1]) {
    const limb = sub([x * side, y, z], root);
    const dx = Math.sin(lift) * side;
    const dy = -Math.cos(lift);
    const reach = length / 2 + radius;
    make(new CapsuleGeometry(radius, length, 6, 12), color, [dx * reach, dy * reach, 0.05], limb, [1, 1, 1], lift * side);
    ball(radius * 1.15, paw, [dx * reach * 1.9, dy * reach * 1.9, 0.12], limb);
    arm = limb;
  }
  return arm;
}

export const blushes = ({ ball }: Kit, parent: Group, dx: number, y: number, z: number) => {
  for (const x of [-dx, dx]) ball(0.11, '#ff8f8a', [x, y, z], parent, [1, 0.7, 0.4]);
};

function hedgehog(k: Kit, mood: Mood, root: Group): Parts {
  const { make, sub, ball, bow, laugh, eyes, brows } = k;
  const spine = '#6b4a34';
  const skin = '#f0d2a4';
  for (const x of [-0.4, 0.4]) ball(0.24, '#d9ae7c', [x, 0.14, 0.45], root, [1, 0.6, 1.3]);
  ball(0.86, '#8d6648', [0, 1.12, -0.12], root, [1.05, 1, 0.85]);
  // Stacheln: Kegel rundum, außer vorn, gleichmäßig über die Kugel verteilt.
  const reach = mood === 'down' ? 0.95 : 1.1;
  for (let i = 0; i < 150; i++) {
    const y = 1 - (2 * (i + 0.5)) / 150;
    const r = Math.sqrt(1 - y * y);
    const a = i * 2.39996;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (z > 0.3 || y < -0.65) continue;
    const spike = make(new ConeGeometry(0.09, 0.42, 7), i % 3 ? spine : '#4f3424', [x * reach * 0.95, 1.12 + y * reach * 0.92, -0.12 + z * reach * 0.8], root);
    spike.quaternion.setFromUnitVectors(UP, new Vector3(x, y, z).normalize());
  }
  ball(0.6, skin, [0, 0.82, 0.3], root, [1, 0.95, 0.75]);
  const head = sub([0, 1.6, 0.42], root);
  ball(0.56, skin, [0, 0, 0], head, [1.05, 1, 0.85]);
  make(new ConeGeometry(0.24, 0.55, 18), skin, [0, -0.14, 0.64], head, [1, 1, 1], 0, Math.PI / 2);
  ball(0.11, INK, [0, -0.14, 0.93], head);
  eyes(mood, head, 0.23, 0.12, 0.46, 0.13, skin);
  if (mood === 'won') {
    laugh(0.13, [0, -0.3, 0.52], head);
    blushes(k, head, 0.38, -0.12, 0.42);
  } else bow(0.08, [0, -0.4, 0.47], head, true, 0.022);
  brows(head, 0.25, mood === 'won' ? 0.36 : 0.3, 0.55, 0.3, mood === 'down' ? -0.3 : mood === 'won' ? -0.08 : 0.38);
  // Nachtmütze mit Streifen und Bommel, kippt zur Seite.
  const cap = sub([0.02, 0.4, -0.02], head);
  cap.rotation.z = mood === 'down' ? -0.75 : -0.35;
  make(new CylinderGeometry(0.28, 0.46, 0.22, 22), '#fffaf0', [0, 0.06, 0], cap);
  make(new CylinderGeometry(0.17, 0.3, 0.28, 22), '#3f6fb0', [0, 0.3, 0], cap);
  make(new CylinderGeometry(0.11, 0.17, 0.14, 22), '#fffaf0', [0, 0.5, 0], cap);
  make(new ConeGeometry(0.11, 0.36, 18), '#3f6fb0', [0.08, 0.72, 0], cap, [1, 1, 1], -0.5);
  ball(0.12, '#fffaf0', [0.2, 0.86, 0], cap);
  const arm = arms(k, root, 0.5, 1.0, 0.6, mood === 'won' ? 2.3 : 0.25, skin, skin, 0.22, 0.1);
  if (mood === 'down') {
    head.position.y -= 0.12;
    head.rotation.set(0.18, 0, 0.1);
  }
  return { head, arm, yaw: -0.4 };
}

function frog(k: Kit, mood: Mood, root: Group): Parts {
  const { make, sub, ball, bow, laugh, eyes, brows } = k;
  const green = '#69a83c';
  const dark = '#4a7f2a';
  for (const side of [-1, 1]) {
    ball(0.44, dark, [0.75 * side, 0.45, -0.05], root, [0.8, 1, 1.1]);
    ball(0.26, green, [0.9 * side, 0.09, 0.42], root, [1.3, 0.35, 1.3]);
  }
  ball(0.74, green, [0, 0.82, 0], root, [1.05, 0.95, 0.85]);
  ball(0.54, '#d6e8a0', [0, 0.72, 0.32], root, [1, 0.95, 0.75]);
  const head = sub([0, 1.72, 0.08], root);
  ball(0.82, green, [0, 0, 0], head, [1.18, 0.68, 0.9]);
  for (const x of [-0.48, 0.48]) ball(0.35, green, [x, 0.46, 0.12], head);
  eyes(mood, head, 0.48, 0.52, 0.42, 0.21, green);
  for (const x of [-0.09, 0.09]) ball(0.03, dark, [x, 0.14, 0.73], head);
  // Kehlsack.
  ball(mood === 'down' ? 0.26 : 0.46, '#f2d04e', [0, mood === 'down' ? -0.46 : -0.45, 0.36], head, mood === 'down' ? [1.2, 0.5, 0.8] : [1.15, 0.7, 0.85]);
  if (mood === 'won') {
    laugh(0.42, [0, -0.02, 0.83], head);
    blushes(k, head, 0.72, -0.02, 0.58);
  } else {
    bow(0.36, [0, mood === 'down' ? -0.34 : -0.42, 0.78], head, true, 0.038);
    brows(head, 0.46, 0.8, 0.5, 0.38, mood === 'down' ? -0.3 : 0.35);
  }
  // Seerosenblatt mit Blüte.
  const pad = sub([0, mood === 'down' ? 0.74 : 0.88, -0.05], head);
  pad.rotation.z = mood === 'down' ? -0.35 : 0.08;
  make(new CylinderGeometry(0.55, 0.55, 0.06, 28, 1, false, 0.3, Math.PI * 1.85), '#2f8a5a', [0, 0, 0], pad);
  for (let i = 0; i < 5; i++) ball(0.085, '#ff9fc0', [-0.24 + Math.cos(i * 1.26) * 0.1, 0.1, 0.16 + Math.sin(i * 1.26) * 0.1], pad, [1, 0.6, 1]);
  ball(0.07, '#ffd84a', [-0.24, 0.14, 0.16], pad);
  const arm = arms(k, root, 0.55, 0.98, 0.5, mood === 'won' ? 2.35 : 0.15, green, green, 0.42, 0.11);
  if (mood === 'down') {
    head.position.y -= 0.14;
    head.rotation.set(0.1, 0, -0.08);
  }
  return { head, arm, yaw: -0.4 };
}

function goat(k: Kit, mood: Mood, root: Group): Parts {
  const { make, sub, ball, bow, laugh, eyes, brows } = k;
  const wool = '#f7f4ee';
  const shade = '#ded7cc';
  const hoof = '#5a4a42';
  for (const x of [-0.36, 0.36]) {
    make(new CylinderGeometry(0.14, 0.13, 0.55, 14), wool, [x, 0.42, 0.1], root);
    make(new CylinderGeometry(0.14, 0.19, 0.2, 14), hoof, [x, 0.1, 0.1], root);
  }
  ball(0.68, wool, [0, 1.05, -0.05], root, [1.05, 0.95, 0.9]);
  for (const [x, y, z] of [
    [-0.55, 1.25, 0.1],
    [0.55, 1.25, 0.1],
    [-0.6, 0.85, 0.15],
    [0.6, 0.85, 0.15],
    [-0.28, 0.6, 0.35],
    [0.28, 0.6, 0.35],
    [0, 0.95, 0.52],
  ] as const)
    ball(0.24, wool, [x, y, z], root);
  const head = sub([0, 2.05, 0.18], root);
  ball(0.48, wool, [0, 0, 0], head, [1, 1.2, 0.95]);
  ball(0.33, '#efe3d6', [0, -0.3, 0.3], head, [1, 0.85, 1]);
  for (const x of [-0.12, 0.12]) ball(0.045, INK, [x, -0.22, 0.62], head, [0.8, 1.2, 0.6]);
  make(new ConeGeometry(0.15, 0.45, 14), shade, [0, -0.72, 0.36], head, [1, 1, 0.7], Math.PI);
  ball(0.16, shade, [0, 0.55, 0.22], head, [1.5, 0.8, 1]);
  const droop = mood === 'down' ? -0.7 : mood === 'won' ? 0.45 : 0.1;
  for (const side of [-1, 1]) {
    chain(k, [[0.2 * side, 0.48, 0], [0.4 * side, 0.88, -0.1], [0.72 * side, 0.9, -0.15], [0.86 * side, 0.62, -0.05]], [0.12, 0.05], '#b98a52', head, 7);
    const ear = ball(0.24, wool, [0.64 * side, 0.12 + droop * 0.25, 0], head, [1.35, 0.55, 0.45]);
    ear.rotation.z = droop * side;
    ball(0.14, '#e8b7a8', [0.66 * side, 0.12 + droop * 0.26, 0.1], head, [1.2, 0.45, 0.35]).rotation.z = droop * side;
  }
  eyes(mood, head, 0.2, 0.13, 0.42, 0.13, wool);
  if (mood === 'won') {
    laugh(0.15, [0, -0.36, 0.64], head);
    blushes(k, head, 0.36, -0.08, 0.4);
  } else {
    bow(0.11, [0, -0.46, 0.57], head, true, 0.022);
    if (mood === 'down') brows(head, 0.21, 0.34, 0.5, 0.24, -0.3);
    else {
      // Eine Braue hochgezogen.
      make(new BoxGeometry(0.26, 0.07, 0.08), INK, [-0.22, 0.4, 0.5], head, [1, 1, 1], 0.22);
      make(new BoxGeometry(0.26, 0.07, 0.08), INK, [0.22, 0.28, 0.52], head, [1, 1, 1], -0.06);
    }
  }
  // Angeknabbertes Gänseblümchen: im Maul, bei „müde“ am Boden.
  const flower = sub(mood === 'down' ? [-0.75, 0.1, 0.75] : [-0.44, -0.36, 0.66], mood === 'down' ? root : head);
  if (mood !== 'down') make(new CylinderGeometry(0.025, 0.025, 0.42, 8), '#4f8a3a', [0.2, -0.04, 0], flower, [1, 1, 1], -1.35);
  for (let i = 0; i < 5; i++) ball(0.09, '#fff', [Math.cos(i * 1.05) * 0.13, Math.sin(i * 1.05) * 0.13, 0], flower, [1, 1, 0.35]);
  ball(0.08, '#ffc93c', [0, 0, 0.04], flower);
  const arm = arms(k, root, 0.55, 1.35, 0.2, mood === 'won' ? 2.3 : 0.3, wool, hoof, 0.36, 0.13);
  if (mood === 'down') {
    head.position.y -= 0.2;
    head.rotation.set(0.25, 0, 0.12);
  }
  return { head, arm, yaw: -0.4 };
}

function badger(k: Kit, mood: Mood, root: Group): Parts {
  const { make, sub, ball, bow, laugh, eyes, brows } = k;
  const black = '#35303f';
  const white = '#f6f3ee';
  const robe = '#8a3f6b';
  const stripe = '#f0c36a';
  for (const x of [-0.32, 0.32]) ball(0.25, '#5b86a8', [x, 0.13, 0.42], root, [1, 0.55, 1.4]);
  make(new CylinderGeometry(0.5, 0.8, 1.35, 28), robe, [0, 0.82, 0], root);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const bar = make(new CylinderGeometry(0.035, 0.035, 1.34, 8), stripe, [Math.sin(a) * 0.65, 0.82, Math.cos(a) * 0.65], root);
    bar.rotation.set(-Math.cos(a) * 0.22, 0, Math.sin(a) * 0.22);
  }
  make(new TorusGeometry(0.67, 0.07, 8, 32), stripe, [0, 0.82, 0], root, [1, 1, 1], 0, Math.PI / 2);
  for (const side of [-1, 1]) make(new BoxGeometry(0.13, 0.66, 0.1), '#b86a94', [0.15 * side, 1.3, 0.56], root, [1, 1, 1], -0.48 * side, -0.2);
  const head = sub([0, 2.05, 0.05], root);
  ball(0.64, white, [0, 0, 0], head, [1.08, 0.98, 0.92]);
  for (const side of [-1, 1]) {
    ball(0.2, black, [0.52 * side, 0.46, -0.05], head, [1, 1, 0.6]);
    ball(0.09, white, [0.52 * side, 0.47, 0.08], head, [1, 1, 0.5]);
    // Schwarzer Streifen über das Auge.
    ball(0.3, black, [0.28 * side, 0.1, 0.36], head, [0.85, 1.55, 0.75]).rotation.z = 0.28 * side;
  }
  ball(0.3, white, [0, -0.22, 0.47], head, [1, 0.85, 0.9]);
  ball(0.13, INK, [0, -0.1, 0.77], head, [1.2, 0.85, 0.8]);
  // Halb geschlossene Augen auch wie immer: Morgenmuffel.
  eyes(mood === 'won' ? 'normal' : 'down', head, 0.27, 0.13, 0.57, 0.13, black);
  if (mood === 'won') {
    laugh(0.15, [0, -0.26, 0.76], head);
    blushes(k, head, 0.46, -0.18, 0.48);
  } else if (mood === 'down') ball(0.08, '#7a3b52', [0, -0.34, 0.69], head, [1, 1.3, 0.5]);
  else {
    bow(0.1, [0, -0.38, 0.69], head, true, 0.022);
    brows(head, 0.28, 0.34, 0.62, 0.3, 0.25);
  }
  for (const [x, rz, len] of [
    [-0.24, 0.55, 0.36],
    [-0.05, 0.12, 0.48],
    [0.15, -0.3, 0.4],
    [0.3, -0.75, 0.32],
  ] as const)
    make(new ConeGeometry(0.11, len, 10), '#77747f', [x, 0.66, 0.02], head, [1, 1, 0.8], rz);
  const arm = arms(k, root, 0.56, 1.35, 0.15, mood === 'won' ? 2.2 : 0.7, robe, black, 0.36, 0.16);
  // Teetasse in der rechten Pfote (bewegt sich mit dem Arm).
  const cup = sub(mood === 'won' ? [0.62, 0.5, 0.2] : [0.56, -0.38, 0.28], arm);
  make(new CylinderGeometry(0.19, 0.15, 0.3, 20), '#4fa3b8', [0, 0, 0], cup);
  make(new TorusGeometry(0.09, 0.028, 8, 16), '#4fa3b8', [0.21, 0, 0], cup);
  make(new CircleGeometry(0.17, 20), '#c98b4b', [0, 0.152, 0], cup, [1, 1, 1], 0, -Math.PI / 2);
  if (mood !== 'down')
    for (const [x, y] of [
      [-0.05, 0.3],
      [0.04, 0.43],
      [-0.03, 0.56],
    ] as const)
      ball(0.04, '#fffaf0', [x, y, 0], cup, [1, 1.4, 1]);
  if (mood === 'down') {
    head.position.y -= 0.16;
    head.rotation.set(0.2, 0, 0.18);
  }
  return { head, arm, yaw: -0.4 };
}

function squirrel(k: Kit, mood: Mood, root: Group): Parts {
  const { make, sub, ball, bow, laugh, eyes, brows } = k;
  const red = '#c2602c';
  const light = '#f2c590';
  const dark = '#8f4420';
  // Buschiger Schwanz hinter der Figur.
  chain(
    k,
    mood === 'down'
      ? [[0.2, 0.4, -0.5], [1.0, 0.28, -0.3], [1.3, 0.3, 0.2]]
      : [[0.2, 0.45, -0.55], [1.05, 0.75, -0.55], [1.25, 1.6, -0.55], [0.9, 2.35, -0.55], [1.0, 2.85, -0.5], [1.4, 2.9, -0.4]],
    mood === 'down' ? [0.26, 0.3] : [0.24, 0.3],
    dark,
    root,
    18,
    mood === 'down' ? 0.08 : 0.16,
  );
  chain(k, mood === 'down' ? [[0.4, 0.55, -0.12], [1.0, 0.45, 0.06]] : [[0.75, 0.8, -0.14], [1.14, 1.55, -0.1], [0.9, 2.3, -0.1], [1.04, 2.74, -0.08]], [0.09, 0.12], light, root, 18, 0.04);
  for (const x of [-0.32, 0.32]) ball(0.24, dark, [x, 0.14, 0.25], root, [1, 0.6, 1.5]);
  ball(0.56, red, [0, 0.88, 0], root, [1, 1.1, 0.9]);
  ball(0.4, light, [0, 0.82, 0.29], root, [1, 1.15, 0.7]);
  const head = sub([0, 1.85, 0.08], root);
  ball(0.58, red, [0, 0, 0], head, [1.1, 0.98, 0.95]);
  const cheekSize = mood === 'down' ? 0.24 : 0.34;
  for (const side of [-1, 1]) {
    ball(cheekSize, light, [0.4 * side, -0.24, 0.26], head, [1, 0.95, 0.9]);
    make(new ConeGeometry(0.2, 0.5, 14), red, [0.38 * side, 0.62, -0.05], head, [1, 1, 0.6], -0.3 * side);
    make(new ConeGeometry(0.09, 0.3, 10), light, [0.37 * side, 0.6, 0.06], head, [1, 1, 0.4], -0.3 * side);
    make(new ConeGeometry(0.05, 0.3, 8), dark, [0.48 * side, 0.94, -0.05], head, [1, 1, 1], -0.35 * side);
  }
  ball(0.22, light, [0, -0.22, 0.46], head, [1.1, 0.85, 0.7]);
  ball(0.09, INK, [0, -0.13, 0.63], head, [1.2, 0.85, 0.8]);
  eyes(mood, head, 0.23, 0.14, 0.51, 0.14, red);
  if (mood === 'won') {
    laugh(0.14, [0, -0.25, 0.64], head);
    blushes(k, head, 0.55, -0.2, 0.52);
  } else {
    for (const x of [-0.045, 0.045]) make(new BoxGeometry(0.075, 0.11, 0.04), '#fff', [x, -0.36, 0.58], head);
    brows(head, 0.23, 0.36, 0.56, 0.26, mood === 'down' ? -0.28 : 0.38);
  }
  const arm = arms(k, root, 0.46, 1.18, 0.3, mood === 'won' ? 2.25 : mood === 'down' ? 0.15 : -0.45, red, dark, 0.26, 0.12);
  // Haselnuss: umklammert, hochgehalten oder heruntergekullert.
  const nut = sub(mood === 'won' ? [0.34, 0.45, 0.2] : mood === 'down' ? [-0.62, 0.22, 0.7] : [0, 0.9, 0.72], mood === 'won' ? arm : root);
  ball(0.24, '#b7793a', [0, 0, 0], nut, [1, 1.05, 0.95]);
  make(new SphereGeometry(0.26, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2.6), '#6f4a22', [0, 0.03, 0], nut);
  make(new CylinderGeometry(0.035, 0.035, 0.14, 8), '#6f4a22', [0, 0.32, 0], nut);
  if (mood === 'down') {
    head.position.y -= 0.14;
    head.rotation.set(0.2, 0, 0.14);
  }
  return { head, arm, yaw: -0.4 };
}

function owl(k: Kit, mood: Mood, root: Group): Parts {
  const { make, sub, ball, eyes, brows } = k;
  const brown = '#8a7562';
  const dark = '#5d4c40';
  const light = '#e8dac2';
  const gold = '#d9a62e';
  const beak = '#e0a03c';
  for (const x of [-0.35, 0.35]) ball(0.2, beak, [x, 0.08, 0.4], root, [1.2, 0.45, 1.4]);
  ball(0.86, brown, [0, 1.02, 0], root, [1, 1.08, 0.88]);
  ball(0.6, light, [0, 0.9, 0.34], root, [1, 1.15, 0.75]);
  for (const [x, y] of [
    [-0.2, 1.2],
    [0.2, 1.2],
    [0, 0.95],
    [-0.24, 0.68],
    [0.24, 0.68],
  ] as const)
    for (const side of [-1, 1]) make(new BoxGeometry(0.14, 0.045, 0.04), brown, [x + side * 0.05, y, 0.8 - Math.abs(x) * 0.3 - (y < 0.8 ? 0.06 : 0)], root, [1, 1, 1], 0.6 * side);
  const head = sub([0, 2.2, 0.05], root);
  ball(0.72, brown, [0, 0, 0], head, [1.18, 0.9, 0.85]);
  for (const side of [-1, 1]) {
    ball(0.36, light, [0.33 * side, 0, 0.36], head, [1, 1, 0.65]);
    make(new ConeGeometry(0.2, 0.75, 12), dark, [0.66 * side, mood === 'down' ? 0.34 : 0.66, -0.05], head, [1, 1, 0.55], (mood === 'down' ? -1.35 : -0.55) * side);
  }
  eyes(mood, head, 0.34, 0.02, 0.58, 0.16, light);
  const glassesY = mood === 'down' ? -0.13 : 0.02;
  for (const x of [-0.34, 0.34]) make(new TorusGeometry(0.26, 0.032, 8, 28), gold, [x, glassesY, 0.78], head);
  make(new TorusGeometry(0.09, 0.028, 8, 14, Math.PI), gold, [0, glassesY + 0.04, 0.79], head);
  make(new ConeGeometry(0.11, 0.26, 12), beak, [0, -0.3, 0.7], head, [1, 1, 0.8], Math.PI);
  if (mood === 'won') {
    ball(0.1, '#7a3b52', [0, -0.46, 0.62], head, [1.1, 0.8, 0.5]);
    blushes(k, head, 0.55, -0.24, 0.56);
  } else brows(head, 0.34, 0.31, 0.72, 0.42, mood === 'down' ? -0.25 : 0.36);
  const lift = mood === 'won' ? 2.3 : mood === 'down' ? 0.15 : 0.45;
  let arm = root;
  for (const side of [-1, 1]) {
    const wing = sub([0.74 * side, 1.35, 0], root);
    ball(0.5, dark, [0.42 * side * Math.sin(lift), -0.42 * Math.cos(lift), 0.05], wing, [0.5, 1.25, 0.35]).rotation.z = lift * side;
    arm = wing;
  }
  // Dickes Buch unterm rechten Flügel.
  const book = sub(mood === 'down' ? [0.95, 0.3, 0.55] : [0.68, 0.82, 0.68], root);
  book.rotation.z = mood === 'down' ? 0.5 : -0.12;
  make(new BoxGeometry(0.56, 0.72, 0.22), '#c04a40', [0, 0, 0], book);
  make(new BoxGeometry(0.52, 0.66, 0.16), '#fffaf0', [0.05, 0, 0], book);
  make(new BoxGeometry(0.28, 0.1, 0.02), gold, [-0.03, 0.16, 0.12], book);
  if (mood === 'down') {
    head.position.y -= 0.18;
    head.rotation.set(0.2, 0, 0.12);
  }
  return { head, arm, yaw: -0.4 };
}

function yawnDragon(k: Kit, mood: Mood, root: Group): Parts {
  const { make, sub, ball, bow, eyes } = k;
  const sage = '#8fb48a';
  const dark = '#5f8663';
  const belly = '#e9e3b4';
  const cap = '#b8455a';
  for (const x of [-0.05, 0.95]) ball(0.34, dark, [x, 0.17, 0.25], root, [1, 0.55, 1.4]);
  ball(0.86, sage, [0.45, 0.95, -0.2], root, [1.05, 1, 0.95]);
  ball(0.56, belly, [0.28, 0.85, 0.36], root, [0.95, 1.15, 0.7]);
  for (const [x, y] of [
    [0.75, 1.82],
    [1.15, 1.56],
    [1.34, 1.16],
    [1.4, 0.7],
  ] as const)
    make(new ConeGeometry(0.16, 0.4, 8), dark, [x, y, -0.2], root, [1, 1, 0.6], -(x - 0.45) * 1.1);
  chain(k, [[0.25, 1.4, 0], [-0.05, 1.9, 0.1], [-0.2, mood === 'down' ? 1.85 : 2.3, 0.15]], [0.42, 0.32], sage, root, 14);
  // Flügel.
  for (const side of [-1, 1]) {
    const lift = mood === 'won' ? 0.85 : 0.35;
    const wing = make(new ConeGeometry(0.42, 1.0, 3), dark, [0.45 + side * 0.98, 1.55 + lift * 0.35, -0.6], root, [1, 1, 0.14]);
    wing.rotation.z = -side * (1.5 - lift);
  }
  const head = sub([-0.3, 2.55, 0.25], root);
  ball(0.58, sage, [0, 0, 0], head, [1.05, 0.95, 0.9]);
  ball(0.42, sage, [-0.08, -0.22, 0.45], head, [1.1, 0.85, 1]);
  for (const x of [-0.28, 0.1]) ball(0.06, dark, [x, 0.02, 0.83], head);
  eyes(mood, head, 0.25, 0.2, 0.47, 0.14, sage);
  if (mood === 'won') {
    make(new CircleGeometry(0.28, 24, Math.PI, Math.PI), '#5a2440', [-0.08, -0.25, 0.89], head);
    blushes(k, head, 0.45, -0.1, 0.55);
  } else if (mood === 'down') bow(0.14, [-0.08, -0.36, 0.85], head, false, 0.025);
  else {
    // Riesiges Gähnmaul.
    ball(0.27, '#5a2440', [-0.08, -0.35, 0.74], head, [1, 1, 0.55]);
    ball(0.15, '#ff8f8a', [-0.08, -0.48, 0.84], head, [1.3, 0.6, 0.5]);
    for (const x of [-0.22, 0.06]) make(new ConeGeometry(0.055, 0.14, 8), '#fff', [x, -0.14, 0.9], head, [1, 1, 1], Math.PI);
  }
  const nightcap = sub([0.05, 0.45, -0.05], head);
  nightcap.rotation.z = mood === 'down' ? -0.55 : -0.2;
  make(new TorusGeometry(0.42, 0.1, 10, 28), '#fffaf0', [0, 0, 0], nightcap, [1, 1, 1], 0, Math.PI / 2);
  make(new CylinderGeometry(0.2, 0.42, 0.42, 22), cap, [0, 0.2, 0], nightcap);
  chain(k, [[0, 0.4, 0], [0.35, 0.58, 0], [0.75, 0.42, 0], [0.92, 0.08, 0]], [0.2, 0.07], cap, nightcap, 14);
  ball(0.16, '#fffaf0', [0.95, -0.06, 0], nightcap);
  // Das gesprenkelte Ei, vom Schwanz umschlungen.
  const egg = sub([-0.95, 0.62, 0.75], root);
  ball(0.42, '#fbf0d4', [0, 0, 0], egg, [1, 1.3, 1]);
  for (const [x, y, z, c, r] of [
    [-0.15, 0.22, 0.36, '#d98c4a', 0.09],
    [0.22, 0.05, 0.35, '#d98c4a', 0.07],
    [-0.1, -0.15, 0.4, '#7fb0c4', 0.06],
    [0.12, 0.36, 0.26, '#7fb0c4', 0.05],
  ] as const)
    ball(r, c, [x, y, z], egg, [1, 1, 0.4]);
  chain(k, [[1.1, 0.55, -0.3], [1.35, 0.2, 0.55], [0.4, 0.17, 1.15], [-0.7, 0.18, 1.3], [-1.4, 0.3, 0.9], [-1.5, 0.75, 0.55]], [0.3, 0.1], sage, root, 18);
  make(new ConeGeometry(0.2, 0.35, 4), dark, [-1.52, 0.98, 0.52], root, [1, 1, 0.4]);
  const arm = sub([0.1, 1.25, 0.55], root);
  make(new CapsuleGeometry(0.15, 0.45, 6, 12), sage, mood === 'won' ? [0.3, 0.22, 0.1] : [-0.3, -0.18, 0.15], arm, [1, 1, 1], mood === 'won' ? -0.9 : -1.05);
  ball(0.19, dark, mood === 'won' ? [0.56, 0.42, 0.14] : [-0.6, -0.35, 0.22], arm);
  if (mood === 'down') {
    head.position.y -= 0.45;
    head.rotation.set(0.15, 0, 0.14);
  }
  return { head, arm, yaw: -0.15 };
}

/** Offene Weste als Kugelschale mit Spalt vorn. */
function vest({ make }: Kit, color: string, position: Vec, radius: number, scale: Vec, parent: Group) {
  const gap = 0.55;
  make(new SphereGeometry(radius, 28, 16, Math.PI / 2 + gap, Math.PI * 2 - gap * 2, Math.PI * 0.2, Math.PI * 0.55), color, position, parent, scale);
}

/** Gesicht der Helden in 3D; `front` ist die Tiefe der Augen, `mouth` die Lage des Mundes. */
function heroFace3d(k: Kit, mood: Mood, head: Group, fur: string, eyeY: number, front: number, mouth: Vec) {
  const { bow, laugh, eyes, brows } = k;
  eyes(mood, head, 0.25, eyeY, front, 0.12, fur);
  const blush = mood === 'won' ? 0.14 : 0.1;
  for (const x of [-0.5, 0.5]) k.ball(blush, '#ff8f8a', [x, -0.12, front - 0.1], head, [1, 0.7, 0.35]);
  const [x, y, z] = mouth;
  if (mood === 'won') laugh(0.17, [x, y, z + 0.03], head);
  else bow(0.1, [x, mood === 'down' ? y - 0.12 : y, z], head, mood === 'down', 0.022);
  if (mood === 'down') brows(head, 0.27, eyeY + 0.19, front + 0.07, 0.24, -0.25);
}

/** Kopf und Arm bei „müde“ gesenkt, wie beim Bären. */
function heroDown(mood: Mood, head: Group, arm: Group): Parts {
  if (mood === 'down') {
    head.position.y -= 0.14;
    head.rotation.set(0.2, 0, -0.14);
    arm.rotation.z = -0.3;
  }
  return { head, arm, yaw: 0.45 };
}

function fox(k: Kit, mood: Mood, root: Group): Parts {
  const { make, sub, ball } = k;
  const fur = '#d0632a';
  const dark = '#7d3418';
  const cream = '#fff1dc';
  chain(k, [[-0.25, 0.45, -0.55], [-0.95, 0.4, -0.45], [-1.3, 0.95, -0.3], [-1.25, 1.5, -0.25]], [0.2, 0.3], fur, root, 14, 0.1);
  chain(k, [[-1.25, 1.6, -0.25], [-1.17, 1.88, -0.23], [-1.02, 2.05, -0.2]], [0.3, 0.05], cream, root, 10);
  for (const x of [-0.36, 0.36]) ball(0.27, dark, [x, 0.16, 0.18], root, [1, 0.65, 1.35]);
  ball(0.66, fur, [0, 0.95, 0], root, [1, 1.1, 0.9]);
  ball(0.43, cream, [0, 0.9, 0.34], root, [1, 1.2, 0.65]);
  vest(k, '#24747f', [0, 0.98, 0.02], 0.7, [1.02, 1.08, 0.96], root);
  for (const y of [0.9, 0.68]) ball(0.055, '#ffc93c', [0.4, y, 0.55], root);
  const head = sub([0, 2.15, 0], root);
  ball(0.66, fur, [0, 0, 0], head, [1.1, 0.95, 0.92]);
  for (const side of [-1, 1]) {
    make(new ConeGeometry(0.28, 0.66, 16), fur, [0.45 * side, 0.67, -0.05], head, [1, 1, 0.55], -0.36 * side);
    make(new ConeGeometry(0.14, 0.4, 12), dark, [0.44 * side, 0.64, 0.1], head, [1, 1, 0.3], -0.36 * side);
    make(new ConeGeometry(0.18, 0.32, 12), cream, [0.63 * side, -0.27, 0.12], head, [1, 1, 0.55], -2.0 * side);
  }
  ball(0.6, cream, [0, -0.24, 0.1], head, [1.1, 0.6, 0.97]);
  ball(0.25, cream, [0, -0.21, 0.65], head, [1.05, 0.75, 1.1]);
  ball(0.11, INK, [0, -0.09, 0.9], head, [1.2, 0.85, 0.85]);
  heroFace3d(k, mood, head, fur, 0.15, 0.57, [0, -0.26, 0.92]);
  const arm = arms(k, root, 0.56, 1.35, 0.1, 0.65, fur, dark, 0.42, 0.14);
  // Zusammengerollte Karte mit Band.
  const map = sub([0.46, -0.45, 0.28], arm);
  map.rotation.z = -0.4;
  make(new CylinderGeometry(0.13, 0.13, 0.95, 18), '#f6e3b4', [0, 0.14, 0], map);
  for (const y of [-0.34, 0.62]) make(new TorusGeometry(0.1, 0.03, 8, 18), '#c9a564', [0, y, 0], map, [1, 1, 1], 0, Math.PI / 2);
  make(new CylinderGeometry(0.142, 0.142, 0.13, 18), '#c4475a', [0, 0.28, 0], map);
  return heroDown(mood, head, arm);
}

function hare(k: Kit, mood: Mood, root: Group): Parts {
  const { make, sub, ball } = k;
  const fur = '#c4a57e';
  const dark = '#8c6c4a';
  const cream = '#f6ecda';
  const scarf = '#ffcc33';
  for (const x of [-0.42, 0.42]) ball(0.27, dark, [x, 0.13, 0.34], root, [0.95, 0.5, 1.7]);
  ball(0.24, cream, [-0.45, 0.6, -0.55], root);
  ball(0.6, fur, [0, 0.93, 0], root, [1, 1.15, 0.9]);
  ball(0.39, cream, [0, 0.86, 0.32], root, [1, 1.2, 0.65]);
  const head = sub([0, 2.05, 0], root);
  ball(0.62, fur, [0, 0, 0], head, [1.08, 0.97, 0.95]);
  for (const side of [-1, 1]) {
    const ear = sub([0.24 * side, 0.45, -0.05], head);
    ear.rotation.z = (mood === 'down' ? -2.15 : mood === 'won' ? -0.1 : side < 0 ? -0.2 : -0.3) * side;
    ball(0.2, fur, [0, 0.42, 0], ear, [0.98, 2.5, 0.55]);
    ball(0.12, '#eeaaa0', [0, 0.42, 0.09], ear, [0.82, 3, 0.35]);
    ball(0.11, dark, [0, 0.84, 0], ear, [1, 1.1, 0.7]);
    ball(0.21, cream, [0.14 * side, -0.24, 0.45], head, [1.1, 0.85, 0.85]);
    for (const [y, rz] of [
      [-0.19, 0.12],
      [-0.29, -0.12],
    ] as const)
      make(new CylinderGeometry(0.01, 0.01, 0.42, 6), dark, [0.55 * side, y, 0.52], head, [1, 1, 1], Math.PI / 2 + rz * side);
  }
  ball(0.09, '#b8606a', [0, -0.11, 0.66], head, [1.3, 0.85, 0.8]);
  if (mood !== 'won') for (const x of [-0.055, 0.055]) make(new BoxGeometry(0.09, 0.13, 0.04), '#fff', [x, -0.45, 0.57], head);
  heroFace3d(k, mood, head, fur, 0.13, 0.55, [0, -0.29, 0.66]);
  // Halstuch mit Zipfel und Knoten.
  make(new TorusGeometry(0.4, 0.11, 10, 28), scarf, [0, 1.5, 0.02], root, [1, 1, 1], 0, Math.PI / 2);
  make(new ConeGeometry(0.28, 0.48, 4), scarf, [0.04, 1.25, 0.56], root, [1, 1, 0.3], Math.PI, -0.15);
  ball(0.11, '#e8ae12', [0.04, 1.46, 0.53], root);
  const arm = arms(k, root, 0.52, 1.3, 0.1, 0.65, fur, dark, 0.42, 0.12);
  // Windrädchen.
  make(new CylinderGeometry(0.035, 0.035, 1.3, 10), '#a86a38', [0.5, -0.02, 0.2], arm, [1, 1, 1], -0.18);
  const wheel = sub([0.62, 0.64, 0.26], arm);
  wheel.rotation.y = -0.4;
  wheel.scale.setScalar(1.2);
  ['#e2574c', '#3f8fc4', '#6fbf4a', '#ffcc33'].forEach((color, i) => {
    const a = (i * Math.PI) / 2 + 0.5;
    make(new ConeGeometry(0.17, 0.4, 3), color, [Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0], wheel, [1, 1, 0.2], a + Math.PI / 2);
  });
  ball(0.07, '#fffaf0', [0, 0, 0.06], wheel);
  return heroDown(mood, head, arm);
}

function beaver(k: Kit, mood: Mood, root: Group): Parts {
  const { make, sub, ball } = k;
  const fur = '#744729';
  const dark = '#4a2a18';
  const muzzle = '#d3a474';
  // Flache Kelle, seitlich hinter der Figur.
  const tail = sub([-1.0, 0.52, -0.1], root);
  tail.rotation.set(0.3, -0.25, 0.85);
  ball(0.5, '#75605a', [0, 0, 0], tail, [0.8, 1.3, 0.16]);
  for (const y of [-0.3, 0, 0.3]) for (const rz of [0.7, -0.7]) make(new BoxGeometry(0.58, 0.025, 0.02), '#3d302c', [0, y, 0.085], tail, [1, 1, 1], rz);
  for (const x of [-0.4, 0.4]) ball(0.28, dark, [x, 0.16, 0.18], root, [1, 0.65, 1.35]);
  ball(0.75, fur, [0, 0.95, 0], root, [1.03, 1.03, 0.9]);
  ball(0.48, muzzle, [0, 0.85, 0.42], root, [1, 1.1, 0.6]);
  vest(k, '#c23b2e', [0, 0.98, 0.04], 0.8, [1.04, 1.02, 0.95], root);
  for (const x of [-0.5, 0.5]) make(new BoxGeometry(0.28, 0.2, 0.08), '#8f2a21', [x, 0.72, 0.6], root).rotation.y = x * 1.3;
  const head = sub([0, 2.1, 0], root);
  ball(0.7, fur, [0, 0, 0], head, [1.12, 0.94, 0.95]);
  for (const side of [-1, 1]) {
    ball(0.19, fur, [0.6 * side, 0.46, -0.05], head, [1, 1, 0.7]);
    ball(0.1, muzzle, [0.6 * side, 0.47, 0.08], head, [1, 1, 0.5]);
    ball(0.26, muzzle, [0.18 * side, -0.22, 0.54], head, [1.1, 0.85, 0.8]);
  }
  ball(0.15, INK, [0, -0.08, 0.77], head, [1.3, 0.85, 0.8]);
  heroFace3d(k, mood, head, fur, 0.15, 0.6, [0, -0.3, 0.76]);
  // Große Nagezähne, vor dem Mund.
  for (const x of [-0.075, 0.075]) make(new BoxGeometry(0.135, 0.22, 0.05), '#fffdf4', [x, mood === 'down' ? -0.5 : -0.43, 0.75], head);
  for (const x of [-0.08, 0.04, 0.16]) make(new ConeGeometry(0.07, 0.24, 8), dark, [x, 0.68, 0.14], head, [1, 1, 0.7], -x * 3);
  const arm = arms(k, root, 0.7, 1.35, 0.1, 0.65, fur, dark, 0.42, 0.16);
  // Holzhammer.
  make(new CylinderGeometry(0.065, 0.065, 1.0, 12), '#a86a38', [0.5, -0.18, 0.22], arm, [1, 1, 1], -0.2);
  const hammer = sub([0.61, 0.38, 0.22], arm);
  hammer.rotation.z = -0.2;
  make(new CylinderGeometry(0.22, 0.22, 0.56, 20), '#c98b4b', [0, 0, 0], hammer, [1, 1, 1], Math.PI / 2);
  for (const x of [-0.18, 0.18]) make(new CylinderGeometry(0.228, 0.228, 0.07, 20), '#8a5a2c', [x, 0, 0], hammer, [1, 1, 1], Math.PI / 2);
  return heroDown(mood, head, arm);
}

function snail(k: Kit, mood: Mood, root: Group): Parts {
  const { make, sub, ball, bow, laugh, eyes, brows } = k;
  const skin = '#8fa6bd';
  const dark = '#66809a';
  const stripe = '#8c4f3b';
  // Kriechfuß.
  chain(k, [[-0.75, 0.2, 0.5], [0.1, 0.22, 0.2], [0.9, 0.18, 0], [1.6, 0.1, 0.1]], [0.3, 0.08], skin, root, 14);
  // Gestreiftes Haus mit Schneckenlinie auf der Vorderseite.
  const shell = sub([0.62, 1.2, -0.2], root);
  ball(1.0, '#c98b5a', [0, 0, 0], shell, [1, 1, 0.55]);
  for (let i = 0; i <= 90; i++) {
    const a = i * 0.155;
    const r = 0.06 + i * 0.0087;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    ball(0.035 + i * 0.0007, stripe, [x, y, 0.55 * Math.sqrt(Math.max(0, 1 - x * x - y * y))], shell);
  }
  make(new TorusGeometry(0.98, 0.07, 8, 40), stripe, [0, 0, 0], shell);
  chain(k, [[-0.5, 0.25, 0.4], [-0.55, 0.8, 0.4], [-0.55, mood === 'down' ? 1.0 : 1.3, 0.45]], [0.34, 0.3], skin, root, 8);
  const head = sub([-0.55, mood === 'down' ? 1.2 : 1.55, 0.45], root);
  ball(0.46, skin, [0, 0, 0], head, [1.05, 1, 0.95]);
  for (const side of [-1, 1]) {
    const top: Vec = mood === 'down' ? [0.66 * side, 0.3, 0.1] : [0.36 * side, mood === 'won' ? 1.02 : 0.88, 0.05];
    chain(k, [[0.18 * side, 0.3, 0], [0.34 * side, mood === 'down' ? 0.68 : 0.62, 0.02], top], [0.09, 0.07], skin, head, 7);
    ball(0.2, skin, top, head);
    const eye = sub([top[0], top[1], top[2] + 0.13], head);
    if (mood === 'won') bow(0.11, [0, 0, 0.08], eye, true, 0.035);
    else {
      ball(0.14, '#fff', [0, 0, 0], eye, [1, 1, 0.75]);
      ball(0.085, INK, [0, 0, 0.11], eye, [1, 1, 0.6]);
      if (mood === 'down') make(new SphereGeometry(0.152, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), skin, [0, 0, 0], eye, [1, 1, 1.1]);
      else make(new BoxGeometry(0.3, 0.065, 0.07), INK, [0, 0.19, 0.08], eye, [1, 1, 1], 0.35 * side);
    }
  }
  if (mood === 'won') {
    laugh(0.19, [0, -0.08, 0.46], head);
    blushes(k, head, 0.3, -0.04, 0.34);
  } else {
    // Schmolllippe.
    ball(0.13, '#d9808c', [0, -0.21, 0.42], head, [1.4, 0.65, 0.8]);
    bow(0.13, [0, -0.18, 0.5], head, true, 0.025);
  }
  // Ärmchen mit Blatt.
  const arm = sub([-0.25, 0.8, 0.65], root);
  make(new CapsuleGeometry(0.11, 0.42, 6, 12), skin, [0.2, mood === 'won' ? 0.12 : -0.06, 0.05], arm, [1, 1, 1], mood === 'won' ? -1.05 : -1.75);
  ball(0.12, dark, [0.45, mood === 'won' ? 0.27 : -0.12, 0.08], arm);
  const leaf = sub([0.5, mood === 'won' ? 0.55 : mood === 'down' ? -0.45 : 0.05, 0.1], arm);
  make(new CylinderGeometry(0.025, 0.025, 0.55, 8), '#4f8a3a', [0, 0.08, 0], leaf, [1, 1, 1], -0.55);
  ball(0.26, '#7fbf4f', [0.24, 0.4, 0], leaf, [1.2, 0.75, 0.2]).rotation.z = 0.5;
  if (mood === 'down') {
    head.rotation.set(0.2, 0, 0.14);
    arm.rotation.z = -0.25;
  }
  return { head, arm, yaw: -0.3 };
}

function goose(k: Kit, mood: Mood, root: Group): Parts {
  const { make, sub, ball, bow, eyes, brows } = k;
  const white = '#fbfaf5';
  const orange = '#ee8a2b';
  const red = '#d0383f';
  for (const x of [-0.28, 0.28]) {
    make(new CylinderGeometry(0.07, 0.07, 0.55, 12), orange, [x, 0.32, 0.05], root);
    make(new ConeGeometry(0.24, 0.46, 3), orange, [x, 0.06, 0.24], root, [1, 1, 0.25], 0, Math.PI / 2);
  }
  ball(0.66, white, [0.05, 0.98, -0.05], root, [1.1, 0.88, 1]);
  make(new ConeGeometry(0.3, 0.75, 14), white, [0.8, 1.15, -0.35], root, [1, 1, 0.45], -1.1);
  const top: Vec = mood === 'down' ? [-0.62, 1.55, 0.62] : mood === 'won' ? [-0.12, 2.75, 0.2] : [-0.38, 2.62, 0.35];
  const bend: Vec = mood === 'down' ? [-0.32, 1.95, 0.42] : mood === 'won' ? [0.02, 2.0, 0.3] : [-0.04, 1.96, 0.34];
  chain(k, [[0, 1.25, 0.3], bend, top], [0.24, 0.19], white, root, 16);
  const head = sub(top, root);
  ball(0.36, white, [0, 0, 0], head, [1.05, 0.95, 1]);
  const bill = (radius: number, length: number, color: string, position: Vec, pitch: number) => make(new ConeGeometry(radius, length, 14), color, position, head, [1.25, 1, 0.55], 0, pitch);
  if (mood === 'down') bill(0.16, 0.5, orange, [0, -0.18, 0.44], Math.PI / 2 + 0.7);
  else {
    bill(0.16, 0.55, orange, [0, 0.0, 0.54], Math.PI / 2 - (mood === 'won' ? 0.22 : 0.15));
    bill(0.13, 0.42, '#d06f1c', [0, -0.22, 0.46], Math.PI / 2 + (mood === 'won' ? 0.55 : 0.4));
  }
  eyes(mood, head, 0.17, 0.11, 0.29, 0.09, white);
  if (mood === 'won') blushes(k, head, 0.27, -0.06, 0.23);
  else brows(head, 0.17, mood === 'down' ? 0.25 : 0.24, 0.34, 0.2, mood === 'down' ? -0.3 : 0.45);
  // Halstuch mit Zipfel.
  make(new TorusGeometry(0.25, 0.09, 10, 24), red, [0, 1.52, 0.33], root, [1, 1, 1], 0, Math.PI / 2);
  make(new ConeGeometry(0.24, 0.45, 4), red, [0, 1.28, 0.66], root, [1, 1, 0.3], Math.PI, -0.2);
  ball(0.09, '#a9272f', [0, 1.5, 0.62], root);
  // Flügel: links angelegt, rechts ausgebreitet.
  ball(0.45, '#e9e9ee', [-0.66, 0.98, 0.1], root, [0.35, 0.8, 1.1]);
  const arm = sub([0.58, 1.25, 0.1], root);
  const lift = mood === 'won' ? 0.85 : mood === 'down' ? -0.95 : 0.35;
  const wing = sub([0, 0, 0], arm);
  wing.rotation.z = lift;
  ball(0.5, white, [0.5, 0, 0], wing, [1.2, 0.5, 0.25]);
  for (let i = 0; i < 4; i++) ball(0.2, i % 2 ? '#e9e9ee' : white, [0.95 - i * 0.22, -0.1 - i * 0.07, 0], wing, [1.6, 0.5, 0.35]).rotation.z = -0.25 - i * 0.15;
  if (mood === 'down') head.rotation.set(0.2, 0, 0.14);
  return { head, arm, yaw: -0.4 };
}

function mole(k: Kit, mood: Mood, root: Group): Parts {
  const { make, sub, ball, bow, laugh, eyes, brows } = k;
  const fur = '#55525e';
  const paw = '#f0b3a6';
  const soil = '#8a5a36';
  // Erdhügel.
  make(new SphereGeometry(1.3, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), soil, [0, 0, 0], root, [1, 0.42, 0.85]);
  for (const [x, y, z, r] of [
    [-0.95, 0.24, 0.6, 0.2],
    [0.9, 0.2, 0.7, 0.17],
    [-0.3, 0.3, 1.0, 0.13],
    [0.42, 0.34, 0.95, 0.11],
    [1.15, 0.14, 0.1, 0.16],
  ] as const)
    ball(r, '#a2704a', [x, y, z], root);
  ball(0.7, fur, [0, 0.9, 0], root, [1, 1.05, 0.9]);
  ball(0.45, '#77737f', [0, 0.85, 0.38], root, [1, 1, 0.65]);
  const head = sub([0, 1.85, 0.05], root);
  ball(0.68, fur, [0, 0, 0], head, [1.05, 1.02, 0.95]);
  ball(0.2, '#f2a0ac', [0, -0.16, 0.66], head, [1.25, 0.9, 1]);
  eyes(mood, head, 0.26, 0.13, 0.6, 0.09, fur);
  const glasses = mood === 'down' ? 0.02 : 0.13;
  for (const x of [-0.27, 0.27]) make(new TorusGeometry(0.19, 0.028, 8, 28), '#d9a62e', [x, glasses, 0.73], head);
  make(new TorusGeometry(0.08, 0.024, 8, 14, Math.PI), '#d9a62e', [0, glasses + 0.02, 0.74], head);
  if (mood === 'won') {
    laugh(0.17, [0, -0.33, 0.68], head);
    blushes(k, head, 0.47, -0.17, 0.48);
  } else {
    bow(0.11, [0, -0.46, 0.57], head, true, 0.022);
    brows(head, 0.27, mood === 'down' ? 0.34 : 0.36, 0.68, 0.28, mood === 'down' ? -0.28 : 0.35);
  }
  for (const side of [-1, 1]) for (const rz of [0.14, -0.14]) make(new CylinderGeometry(0.01, 0.01, 0.4, 6), '#cfcbd8', [0.44 * side, -0.17 + rz * 0.5, 0.66], head, [1, 1, 1], Math.PI / 2 + rz * side);
  let arm = root;
  for (const side of [-1, 1]) {
    const limb = sub([0.58 * side, 1.15, 0.25], root);
    const end: Vec = mood === 'won' ? [0.55 * side, 0.35, 0.2] : mood === 'down' ? [0.4 * side, -0.55, 0.55] : [0.45 * side, -0.25, 0.5];
    chain(k, [[0, 0, 0], end], [0.17, 0.14], fur, limb, 8);
    const shovel = sub(end, limb);
    shovel.rotation.z = mood === 'won' ? -0.4 * side : mood === 'down' ? Math.PI : -0.2 * side;
    ball(0.25, paw, [0, 0, 0], shovel, [1.1, 0.95, 0.5]);
    for (const x of [-0.17, -0.06, 0.06, 0.17]) make(new ConeGeometry(0.055, 0.22, 8), '#fff4e0', [x * 1.15, 0.28, 0.02], shovel, [1, 1, 0.6], -x * 1.6);
    arm = limb;
  }
  if (mood === 'down') {
    head.position.y -= 0.16;
    head.rotation.set(0.18, 0, 0.14);
  }
  return { head, arm, yaw: -0.3 };
}

function sheep(k: Kit, mood: Mood, root: Group): Parts {
  const { make, sub, ball, bow, laugh, eyes, brows } = k;
  const wool = '#fbf3df';
  const face = '#4b4048';
  const scarf = '#5b86c4';
  for (const x of [-0.32, 0.32]) {
    make(new CylinderGeometry(0.11, 0.11, 0.55, 12), face, [x, 0.35, 0.1], root);
    ball(0.16, '#2c2530', [x, 0.09, 0.18], root, [1, 0.6, 1.3]);
  }
  ball(0.66, wool, [0, 1.02, -0.05], root);
  for (let i = 0; i < 34; i++) {
    const y = 1 - (2 * (i + 0.5)) / 34;
    const r = Math.sqrt(1 - y * y);
    const a = i * 2.39996;
    ball(0.25, wool, [Math.cos(a) * r * 0.62, 1.02 + y * 0.55, -0.05 + Math.sin(a) * r * 0.55], root);
  }
  const head = sub([0, 2.1, 0.15], root);
  ball(0.5, face, [0, 0, 0], head, [1, 1.12, 0.95]);
  for (const [x, y, z, r] of [
    [-0.36, 0.42, 0.05, 0.22],
    [-0.14, 0.56, 0.14, 0.25],
    [0.16, 0.56, 0.14, 0.25],
    [0.37, 0.42, 0.05, 0.22],
    [0, 0.5, -0.2, 0.3],
  ] as const)
    ball(r, wool, [x, y, z], head);
  const droop = mood === 'down' ? 1.3 : mood === 'won' ? 0.2 : 0.85;
  for (const side of [-1, 1]) {
    const ear = sub([0.45 * side, 0.12, 0], head);
    ear.rotation.z = -droop * side;
    ball(0.2, face, [0.24 * side, 0, 0], ear, [1.6, 0.6, 0.45]);
    ball(0.12, '#c98f95', [0.26 * side, 0, 0.08], ear, [1.6, 0.5, 0.3]);
  }
  ball(0.075, '#c98f95', [0, -0.12, 0.49], head, [1.3, 0.85, 0.7]);
  if (mood === 'won') {
    for (const x of [-0.2, 0.2]) make(new TorusGeometry(0.1, 0.032, 8, 18, Math.PI), '#fff', [x, 0.08, 0.5], head);
    make(new CircleGeometry(0.17, 24, Math.PI, Math.PI), '#c9687c', [0, -0.23, 0.48], head);
    blushes(k, head, 0.33, -0.12, 0.37);
  } else {
    eyes(mood, head, 0.2, 0.09, 0.42, 0.12, face);
    make(new TorusGeometry(0.11, 0.022, 8, 16, Math.PI), '#fff', [0, -0.37, 0.42], head);
    for (const side of [-1, 1]) make(new BoxGeometry(0.22, 0.05, 0.06), '#fff', [0.2 * side, 0.29, 0.47], head, [1, 1, 1], -0.35 * side);
    if (mood === 'normal') ball(0.06, '#8fd0f0', [-0.33, -0.08, 0.42], head, [0.8, 1.4, 0.6]);
  }
  // Schal.
  make(new TorusGeometry(0.42, 0.13, 10, 28), scarf, [0, 1.55, 0.08], root, [1, 1, 1], 0, Math.PI / 2);
  make(new BoxGeometry(0.24, 0.62, 0.1), scarf, [-0.3, 1.2, 0.68], root, [1, 1, 1], -0.14);
  for (const y of [1.0, 1.14]) make(new BoxGeometry(0.25, 0.05, 0.11), '#fffaf0', [-0.32 + (y - 1) * 0.14, y, 0.69], root, [1, 1, 1], -0.14);
  const left = sub([-0.6, 1.25, 0.3], root);
  const leftEnd: Vec = mood === 'won' ? [-0.45, 0.45, 0.2] : [-0.1, -0.45, 0.35];
  chain(k, [[0, 0, 0], leftEnd], [0.11, 0.1], face, left, 8);
  ball(0.14, face, leftEnd, left);
  const arm = sub([0.6, 1.25, 0.3], root);
  const end: Vec = mood === 'won' ? [0.5, 0.5, 0.2] : mood === 'down' ? [0.2, -0.6, 0.35] : [-0.22, 0.22, 0.55];
  chain(k, mood === 'normal' ? [[0, 0, 0], [0.22, -0.2, 0.35], end] : [[0, 0, 0], end], [0.11, 0.1], face, arm, 10);
  ball(0.14, face, end, arm);
  // Taschentuch.
  const hanky = sub([end[0], end[1] + (mood === 'down' ? -0.2 : 0.02), end[2] + 0.15], arm);
  make(new ConeGeometry(0.24, 0.42, 4), '#fff', [0, -0.08, 0], hanky, [1, 1, 0.3], Math.PI);
  ball(0.1, '#fff', [0, 0.12, 0], hanky, [1.3, 0.8, 0.8]);
  ball(0.035, '#8fb4d8', [0, -0.05, 0.08], hanky);
  if (mood === 'down') {
    head.position.y -= 0.18;
    head.rotation.set(0.22, 0, 0.14);
  }
  return { head, arm, yaw: -0.4 };
}

function peacock(k: Kit, mood: Mood, root: Group): Parts {
  const { make, sub, ball, eyes, brows } = k;
  const blue = '#2563a8';
  const dark = '#1b4478';
  const gold = '#e8b93a';
  const beak = '#e0a03c';
  for (const x of [-0.22, 0.22]) {
    make(new CylinderGeometry(0.05, 0.05, 0.55, 10), '#c99a5a', [x, 0.3, 0.05], root);
    ball(0.14, '#c99a5a', [x, 0.06, 0.18], root, [1, 0.4, 1.7]);
  }
  // Federrad hinter der Figur; bei „müde“ hängt es als Schleppe.
  const fan = sub([0, 1.2, -0.5], root);
  const feather = (deg: number, length: number, color: string, size: number, z: number) => {
    const a = (deg * Math.PI) / 180;
    const holder = sub([0, 0, z], fan);
    holder.rotation.z = a - Math.PI / 2;
    make(new CylinderGeometry(0.022, 0.022, length, 6), '#7fbf6a', [0, length / 2, 0], holder);
    ball(0.26 * size, color, [0, length - 0.18 * size, 0], holder, [0.9, 1.6, 0.18]);
    ball(0.15 * size, gold, [0, length, 0.06], holder, [1, 1.2, 0.3]);
    ball(0.105 * size, '#1f9184', [0, length - 0.01, 0.1], holder, [1, 1.15, 0.3]);
    ball(0.055 * size, '#1d2350', [0, length - 0.03, 0.14], holder, [1, 1, 0.4]);
  };
  if (mood === 'down') for (const deg of [-52, -30, -10, 190, 210, 232]) feather(deg, 1.35, '#3f9d5a', 0.8, 0);
  else {
    const spread = mood === 'won' ? 0.96 : 0.92;
    for (let i = 0; i < 11; i++) feather(-8 + i * 19.6, 1.68 * spread, '#3f9d5a', 1, (i % 2) * 0.03);
    for (let i = 0; i < 8; i++) feather(6 + i * 24, 1.1 * spread, '#1f9184', 0.85, 0.14);
  }
  ball(0.55, blue, [0, 0.95, 0], root, [1, 1.08, 0.9]);
  ball(0.37, '#1f9184', [0, 0.85, 0.3], root, [1, 1.1, 0.7]);
  chain(k, [[0, 1.3, 0.1], [0, 1.75, 0.16], [0, 2.15, 0.12]], [0.25, 0.18], blue, root, 10);
  const head = sub([0, 2.3, 0.12], root);
  ball(0.42, blue, [0, 0, 0], head);
  for (const x of [-0.18, 0.18]) ball(0.16, '#f4f7fb', [x, 0.06, 0.3], head, [1, 1, 0.5]);
  eyes(mood, head, 0.18, 0.06, 0.39, 0.1, blue);
  if (mood === 'won') {
    make(new ConeGeometry(0.11, 0.22, 12), beak, [0, -0.11, 0.46], head, [1.1, 1, 0.8], 0, Math.PI / 2);
    ball(0.11, '#7a3b52', [0, -0.25, 0.37], head, [1.1, 0.8, 0.5]);
    blushes(k, head, 0.3, -0.12, 0.28);
  } else {
    make(new ConeGeometry(0.11, 0.3, 12), beak, [0, -0.18, 0.43], head, [1, 1, 0.8], Math.PI);
    brows(head, 0.18, 0.21, 0.43, 0.2, mood === 'down' ? -0.3 : 0.18);
  }
  // Krönchen.
  const crown = sub([mood === 'down' ? 0.22 : 0, mood === 'down' ? 0.34 : 0.39, 0], head);
  crown.rotation.z = mood === 'down' ? -0.6 : 0;
  make(new CylinderGeometry(0.23, 0.2, 0.12, 20), gold, [0, 0.03, 0], crown);
  for (const [x, z, h] of [
    [-0.19, 0.05, 0.24],
    [0, 0.19, 0.32],
    [0.19, 0.05, 0.24],
    [0, -0.19, 0.24],
  ] as const) {
    make(new ConeGeometry(0.07, h, 8), gold, [x, 0.09 + h / 2, z], crown);
    ball(0.045, '#e2574c', [x, 0.1 + h, z], crown);
  }
  let arm = root;
  const lift = mood === 'won' ? 2.2 : mood === 'down' ? 0.12 : 0.7;
  for (const side of [-1, 1]) {
    const wing = sub([0.48 * side, 1.25, 0.1], root);
    const up = side < 0 && mood !== 'won' ? 0.25 : lift;
    ball(0.34, dark, [0.3 * side * Math.sin(up), -0.3 * Math.cos(up), 0.02], wing, [0.55, 1.35, 0.35]).rotation.z = up * side;
    arm = wing;
  }
  if (mood === 'down') {
    head.position.y -= 0.22;
    head.rotation.set(0.2, 0, 0.16);
  }
  return { head, arm, yaw: -0.18 };
}

function hatchling(k: Kit, mood: Mood, root: Group): Parts {
  const { make, sub, ball, bow, laugh, eyes, brows } = k;
  const sage = '#9cc298';
  const dark = '#668f68';
  const belly = '#eae5b8';
  const shell = '#fbf0d4';
  const spots = [
    ['#d98c4a', 0.13],
    ['#7fb0c4', 0.09],
  ] as const;
  // Untere Eierschale mit Zackenrand.
  make(new SphereGeometry(1.15, 32, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), shell, [0, 0.9, 0], root, [1, 0.8, 0.95]);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    make(new ConeGeometry(0.22, 0.34, 4), shell, [Math.sin(a) * 1.12, 1.05, Math.cos(a) * 1.06], root, [1, 1, 0.35]).rotation.y = a;
  }
  for (let i = 0; i < 9; i++) {
    const a = -1.5 + i * 0.37;
    const y = i % 2 ? 0.45 : 0.68;
    const r = 1.14 * Math.sqrt(1 - ((y - 0.9) / 0.92) ** 2);
    const [color, size] = spots[i % 2]!;
    ball(size, color, [Math.sin(a) * r, y, Math.cos(a) * r * 0.95], root, [1, 1, 0.45]).rotation.y = a;
  }
  ball(0.7, sage, [0, 1.2, 0], root, [1, 0.95, 0.9]);
  ball(0.5, belly, [0, 1.15, 0.3], root, [1, 0.95, 0.8]);
  for (const side of [-1, 1]) {
    const lift = mood === 'won' ? 0.85 : mood === 'down' ? -0.45 : 0.3;
    const wing = make(new ConeGeometry(0.45, 1.05, 3), dark, [side * 1.18, 1.3 + lift * 0.45, -0.35], root, [1, 1, 0.14]);
    wing.rotation.z = -side * (1.5 - lift);
  }
  const head = sub([0, 2.25, 0.15], root);
  ball(0.76, sage, [0, 0, 0], head, [1.12, 0.95, 0.9]);
  ball(0.44, '#b3d3ac', [0, -0.22, 0.42], head, [1.15, 0.8, 0.85]);
  for (const x of [-0.09, 0.09]) ball(0.035, dark, [x, -0.1, 0.8], head);
  for (const side of [-1, 1]) make(new ConeGeometry(0.24, 0.62, 3), dark, [0.94 * side, 0.02, -0.1], head, [1, 1, 0.3], -1.35 * side);
  eyes(mood, head, 0.34, 0.12, 0.6, 0.18, sage);
  if (mood === 'won') {
    make(new CircleGeometry(0.26, 24, Math.PI, Math.PI), '#5a2440', [0, -0.25, 0.81], head);
    blushes(k, head, 0.6, -0.16, 0.54);
  } else {
    ball(0.12, '#d9808c', [0, -0.38, 0.73], head, [1.4, 0.55, 0.7]);
    bow(0.14, [0, -0.36, 0.8], head, true, 0.028);
    brows(head, 0.34, 0.38, 0.73, 0.4, mood === 'down' ? -0.26 : 0.36);
  }
  // Eierschale als Hut.
  const hat = sub([mood === 'down' ? 0.3 : 0, mood === 'down' ? 0.45 : 0.52, -0.02], head);
  hat.rotation.z = mood === 'down' ? -0.55 : mood === 'won' ? 0.18 : 0;
  make(new SphereGeometry(0.52, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), shell, [0, 0, 0], hat, [1, 0.95, 1]);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    make(new ConeGeometry(0.15, 0.22, 4), shell, [Math.sin(a) * 0.49, -0.08, Math.cos(a) * 0.49], hat, [1, 1, 0.3], Math.PI).rotation.y = a;
  }
  ball(0.08, '#d98c4a', [-0.2, 0.3, 0.36], hat, [1, 1, 0.5]);
  ball(0.06, '#7fb0c4', [0.22, 0.2, 0.42], hat, [1, 1, 0.5]);
  // Ärmchen: trotzig verschränkt, jubelnd oder schlaff.
  let arm = root;
  for (const side of [-1, 1]) {
    const limb = sub([0.62 * side, 1.5, 0.45], root);
    const end: Vec = mood === 'won' ? [0.55 * side, 0.45, 0.25] : mood === 'down' ? [-0.05 * side, -0.4, 0.55] : [-0.95 * side, side > 0 ? -0.04 : -0.2, side > 0 ? 0.66 : 0.52];
    chain(k, mood === 'normal' ? [[0, 0, 0], [-0.1 * side, -0.3, 0.45], end] : [[0, 0, 0], end], [0.17, 0.14], mood === 'normal' && side < 0 ? '#8ab386' : sage, limb, 12);
    ball(0.17, dark, end, limb);
    arm = limb;
  }
  if (mood === 'down') {
    head.position.y -= 0.18;
    head.rotation.set(0.2, 0, 0.12);
  }
  return { head, arm, yaw: -0.15 };
}

const BUILDERS: Record<FigureId, (k: Kit, mood: Mood, root: Group) => Parts> = { bear, mushroom, crow, hedgehog, frog, goat, badger, squirrel, owl, 'yawn-dragon': yawnDragon, fox, hare, beaver, snail, goose, mole, sheep, peacock, hatchling, ...SEA_BUILDERS, ...MATH_BUILDERS };

/** Dunklere, sattere Farben für „kantig“, noch mehr für „wild“; Leuchtendes und Augenweiß bleiben. */
function toughen(model: Group, edge: 'kantig' | 'wild'): void {
  const [saturation, lightness] = edge === 'wild' ? [1.15, 0.7] : [1.05, 0.82];
  const hsl = { h: 0, s: 0, l: 0 };
  model.traverse((object) => {
    if (!(object instanceof Mesh) || !(object.material instanceof MeshLambertMaterial)) return;
    const { color } = object.material;
    color.getHSL(hsl);
    if (hsl.l < 0.98) color.setHSL(hsl.h, Math.min(1, hsl.s * saturation), hsl.l * lightness);
  });
}

/**
 * Baut eine Figur in der gewünschten Stimmung; `ground` legt die runde Standfläche darunter. Die Stile „kantig“ und
 * „wild“ nutzen dieselben Körper mit strengerem Blick und dunkleren Farben, damit die Gegenüber so plastisch sind
 * wie die Heldinnen und Helden.
 */
export function buildFigure(id: FigureId, mood: Mood = 'normal', { ground = true, style = 'sanft' }: { ground?: boolean; style?: FigureStyle } = {}): Figure3d {
  if (!FIGURE_IDS.includes(id) || !MOODS.includes(mood)) throw new Error('Unbekannte Figur oder Stimmung');
  // Nur Figuren mit eigener Zeichnung je Stil (die Gegenüber) ändern sich; die Helden bleiben, wie sie sind.
  const edge = style !== 'sanft' && STYLE_FIGURES[style][id] ? style : undefined;
  const tools = kit(edge);
  const group = new Group();
  const rig = tools.sub([0, 0, 0], group);
  const model = tools.sub([0, 0, 0], rig);
  const { head, arm, yaw } = BUILDERS[id](tools, mood, model);
  if (edge) toughen(model, edge);
  model.rotation.y = yaw;
  if (ground) tools.make(new CircleGeometry(id === 'yawn-dragon' || id === 'hatchling' ? 1.7 : 1.1, 32), '#4d5d3a', [0, 0, 0], group, [1, 1, 1], 0, -Math.PI / 2);

  const rest = { headY: head.position.y, headRoll: head.rotation.z, arm: arm.rotation.z };
  return {
    id,
    mood,
    group,
    head,
    arm,
    applyPose(pose) {
      rig.position.set(pose.x, pose.y, 0);
      rig.rotation.z = pose.roll;
      rig.scale.y = pose.stretch;
      head.position.y = rest.headY + pose.headY;
      head.rotation.z = rest.headRoll + pose.headRoll;
      arm.rotation.z = rest.arm + pose.arm;
    },
    dispose() {
      group.traverse((object) => {
        if (!(object instanceof Mesh)) return;
        object.geometry.dispose();
        (object.material as MeshLambertMaterial | MeshBasicMaterial).dispose();
      });
    },
  };
}

/** Licht wie im Entwurf: warmer Himmel und ein Scheinwerfer von vorn rechts. */
export function stageLights(): Group {
  const lights = new Group();
  const sun = new DirectionalLight('#fff', 1.6);
  sun.position.set(3, 5, 4);
  lights.add(new HemisphereLight('#fff6e0', '#6b5a7a', 2.2), sun);
  return lights;
}

/** Kamera, die eine einzelne Figur im Verhältnis 360 × 414 ausfüllt. */
export function figureCamera(aspect = 360 / 414): PerspectiveCamera {
  const camera = new PerspectiveCamera(26, aspect, 0.1, 50);
  camera.position.set(0, 2.3, 9.4);
  camera.lookAt(0, 1.45, 0);
  return camera;
}
