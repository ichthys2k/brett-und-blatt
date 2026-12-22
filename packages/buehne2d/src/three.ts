/**
 * Dieselben Figuren in 3D aus Grundkörpern. `group` stellt die Bühne auf, `head` und `arm`
 * sind die beweglichen Teile; `applyPose` setzt eine Stellung aus `figurePose`.
 */
import {
  BoxGeometry,
  BufferGeometry,
  CapsuleGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshLambertMaterial,
  PerspectiveCamera,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import type { Pose } from './pose';
import { FIGURE_IDS, MOODS, type FigureId, type Mood } from './types';

export * from './types';
export { ACTION_MS, figurePose, type Pose } from './pose';

const INK = '#2b2233';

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

function kit() {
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
  const eyes = (mood: Mood, parent: Group, dx: number, y: number, z: number, size: number, lid: string) => {
    for (const x of [-dx, dx]) {
      if (mood === 'won') {
        bow(size * 0.85, [x, y - size * 0.3, z + size * 0.75], parent, true, size * 0.28);
        continue;
      }
      ball(size, '#fff', [x, y, z], parent, [1, 1, 0.7]);
      ball(size * 0.62, INK, [x, y, z + size * 0.75], parent, [1, 1, 0.6]);
      if (mood === 'down') make(new SphereGeometry(size * 1.08, 22, 8, 0, Math.PI * 2, 0, Math.PI / 2), lid, [x, y, z], parent, [1, 1, 1.2]);
    }
  };
  /** Brauen: `tilt` > 0 senkt die inneren Enden (grimmig), < 0 hebt sie (geknickt). */
  const brows = (parent: Group, dx: number, y: number, z: number, width: number, tilt: number) => {
    for (const side of [-1, 1]) make(new BoxGeometry(width, 0.07, 0.08), INK, [dx * side, y, z], parent, [1, 1, 1], tilt * side);
  };
  return { make, sub, ball, bow, laugh, eyes, brows };
}
type Kit = ReturnType<typeof kit>;
type Parts = { head: Group; arm: Group; yaw: number };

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

const BUILDERS: Record<FigureId, (k: Kit, mood: Mood, root: Group) => Parts> = { bear, mushroom, crow };

/** Baut eine Figur in der gewünschten Stimmung; `ground` legt die runde Standfläche darunter. */
export function buildFigure(id: FigureId, mood: Mood = 'normal', { ground = true }: { ground?: boolean } = {}): Figure3d {
  if (!FIGURE_IDS.includes(id) || !MOODS.includes(mood)) throw new Error('Unbekannte Figur oder Stimmung');
  const tools = kit();
  const group = new Group();
  const rig = tools.sub([0, 0, 0], group);
  const model = tools.sub([0, 0, 0], rig);
  const { head, arm, yaw } = BUILDERS[id](tools, mood, model);
  model.rotation.y = yaw;
  if (ground) tools.make(new CircleGeometry(1.1, 32), '#4d5d3a', [0, 0, 0], group, [1, 1, 1], 0, -Math.PI / 2);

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
        (object.material as MeshLambertMaterial).dispose();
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
