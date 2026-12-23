/** Die Gegenüber am Meer (Akt 3) in 3D aus Grundkörpern, Bauweise wie in `three.ts`. */
import { BoxGeometry, CatmullRomCurve3, CircleGeometry, ConeGeometry, CylinderGeometry, type Group, SphereGeometry, TorusGeometry, TubeGeometry, Vector3 } from 'three';
import type { SeaId } from './sea';
import { blushes, type Kit, type Parts } from './three';
import type { Mood } from './types';

const INK = '#2b2233';
type Vec = [number, number, number];

/** Schlauch durch die Stützpunkte, verjüngt von `r0` auf `r1`: ein einziges Netz für Arme, Tentakel, Leiber. */
function tube({ make }: Kit, points: readonly Vec[], r0: number, r1: number, color: string, parent: Group, segments = 20) {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
  const geometry = new TubeGeometry(curve, segments, 1, 10);
  const position = geometry.getAttribute('position');
  const at = new Vector3();
  const centre = new Vector3();
  for (let i = 0; i <= segments; i++) {
    curve.getPointAt(i / segments, centre);
    const radius = r0 + (r1 - r0) * (i / segments);
    for (let j = 0; j <= 10; j++) {
      const n = i * 11 + j;
      at.fromBufferAttribute(position, n).sub(centre).multiplyScalar(radius).add(centre);
      position.setXYZ(n, at.x, at.y, at.z);
    }
  }
  return make(geometry, color, [0, 0, 0], parent);
}

/** Spitze, die von der Kugelmitte weg zeigt. */
function thorn({ make }: Kit, direction: Vec, centre: Vec, distance: number, radius: number, length: number, color: string, parent: Group) {
  const d = new Vector3(...direction).normalize();
  const spike = make(new ConeGeometry(radius, length, 7), color, [centre[0] + d.x * distance, centre[1] + d.y * distance, centre[2] + d.z * distance], parent);
  spike.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), d);
}

function crab(k: Kit, mood: Mood, root: Group): Parts {
  const { make, sub, ball, bow, laugh, eyes } = k;
  const red = '#d9513f';
  const dark = '#a83429';
  const light = '#f08a6d';
  const y = mood === 'down' ? 0.68 : 0.85;
  for (const side of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const z = 0.35 - i * 0.38;
      tube(k, [[0.75 * side, y - 0.1, z], [(1.25 - i * 0.04) * side, y - 0.05, z], [(1.35 - i * 0.05) * side, 0.04, z + 0.05]], 0.13, 0.05, dark, root, 10);
    }
  ball(1.0, red, [0, y, 0], root, [1.12, 0.6, 0.8]);
  ball(0.7, light, [0, y - 0.18, 0.38], root, [1.1, 0.5, 0.7]);
  // Gesicht vorn auf dem Panzer.
  if (mood === 'won') {
    laugh(0.38, [0, y + 0.1, 0.87], root);
    blushes(k, root, 0.6, y + 0.08, 0.72);
  } else if (mood === 'down') bow(0.24, [0, y - 0.12, 0.86], root, true, 0.035);
  else {
    make(new CircleGeometry(0.34, 24, Math.PI, Math.PI), '#7a3b52', [0.02, y + 0.07, 0.87], root, [1, 0.72, 1], 0.22);
    make(new ConeGeometry(0.055, 0.12, 4), '#fff', [-0.12, y - 0.02, 0.89], root, [1, 1, 0.3], Math.PI);
  }
  const head = sub([0, y + 0.45, 0.1], root);
  for (const side of [-1, 1]) {
    const top: Vec = mood === 'down' ? [0.62 * side, 0.22, 0.25] : [(mood === 'won' ? 0.3 : 0.33) * side, mood === 'won' ? 1.15 : side < 0 ? 1.05 : 0.85, 0.12];
    tube(k, [[0.28 * side, -0.05, 0], [0.34 * side, top[1] * 0.55, 0.04], top], 0.12, 0.1, red, head, 10);
    ball(0.23, red, top, head);
    const eye = sub([top[0], top[1], top[2] + 0.13], head);
    eyes(mood, eye, 0, 0, 0.04, 0.17, red);
    if (mood !== 'won') make(new BoxGeometry(0.36, 0.07, 0.08), INK, [0, 0.29, 0.14], eye, [1, 1, 1], (mood === 'down' ? -0.3 : 0.3) * side);
  }
  let arm = root;
  for (const side of [-1, 1]) {
    const limb = sub([0.8 * side, y + 0.05, 0.3], root);
    const end: Vec = mood === 'won' ? [0.4 * side, 1.1, 0.15] : mood === 'down' ? [0.2 * side, -0.2, 0.65] : [0.42 * side, side < 0 ? 0.72 : 0.55, 0.25];
    tube(k, [[0, 0, 0], [0.4 * side, mood === 'down' ? -0.05 : 0.2, 0.2], end], 0.15, 0.13, dark, limb, 12);
    const claw = sub(end, limb);
    claw.rotation.z = mood === 'down' ? -1.9 * side : -0.25 * side;
    ball(0.31, red, [0, 0.14, 0], claw, [1, 1.05, 0.65]);
    const open = mood === 'won' ? 0.55 : mood === 'down' ? 0.05 : 0.32;
    // Die Schere: ein breiter und ein schmaler Finger.
    for (const s of [-1, 1]) make(new ConeGeometry(s === side ? 0.23 : 0.16, s === side ? 0.62 : 0.48, 12), red, [(0.15 + open * 0.14) * s, s === side ? 0.52 : 0.46, 0], claw, [1, 1, 0.6], -open * s);
    arm = limb;
  }
  return { head, arm, yaw: -0.25 };
}

function jellyfish(k: Kit, mood: Mood, root: Group): Parts {
  const { make, sub, ball, bow, laugh, eyes, brows } = k;
  const violet = '#9a72cf';
  const dark = '#70499f';
  const light = '#c8abee';
  const rim = mood === 'down' ? 1.4 : 1.7;
  // Dünne Tentakel.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.5;
    const x = Math.sin(a) * 0.55;
    const z = Math.cos(a) * 0.45;
    const sway = i % 2 ? 0.18 : -0.18;
    const points: Vec[] =
      mood === 'down'
        ? [[x, rim, z], [x * 1.05, 0.7, z], [x * 1.15, 0.12, z], [x * 1.9, 0.06, z * 1.4]]
        : mood === 'won'
          ? [[x, rim, z], [x * 1.6 + sway, 1.25, z], [x * 1.9 - sway, 0.85, z], [x * 2.5, 0.8, z]]
          : [[x, rim, z], [x + sway, 1.25, z], [x * 1.1 - sway, 0.75, z], [x * 1.2 + sway, 0.3, z]];
    tube(k, points, 0.085, 0.04, dark, root, 22);
  }
  const head = sub([0, rim + 0.1, 0], root);
  const h = mood === 'down' ? 0.85 : 1.15;
  make(new SphereGeometry(1.0, 30, 14, 0, Math.PI * 2, 0, Math.PI / 2), violet, [0, 0, 0], head, [1, h * 1.2, 0.9]);
  make(new CircleGeometry(1.0, 30), light, [0, 0, 0], head, [1, 0.9, 1], 0, Math.PI / 2);
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2;
    ball(0.2, violet, [Math.sin(a) * 0.86, -0.01, Math.cos(a) * 0.77], head, [1, 0.8, 1]);
  }
  ball(0.11, light, [0.45, h * 0.88, 0.5], head, [1, 1, 0.5]);
  ball(0.07, light, [0.7, h * 0.55, 0.52], head, [1, 1, 0.5]);
  eyes(mood, head, 0.3, h * 0.48, 0.8, 0.16, violet);
  if (mood === 'won') {
    laugh(0.2, [0, h * 0.27, 0.92], head);
    blushes(k, head, 0.55, h * 0.24, 0.75);
    for (const [x, sy] of [
      [-1.25, 1.0],
      [1.2, 1.3],
    ] as const)
      for (const rz of [0, Math.PI / 2]) make(new SphereGeometry(0.16, 8, 6), '#ffe27a', [x, sy, 0.1], head, [0.22, 1, 0.22], rz);
  } else {
    bow(0.11, [0, h * (mood === 'down' ? 0.17 : 0.23), 0.93], head, true, 0.026);
    brows(head, 0.31, h * 0.48 + 0.23, 0.87, 0.34, mood === 'down' ? -0.28 : 0.38);
  }
  // Zwei dicke Arme.
  let arm = root;
  for (const side of [-1, 1]) {
    const limb = sub([0.72 * side, rim, 0.2], root);
    const points: Vec[] =
      mood === 'won'
        ? [[0, 0, 0], [0.45 * side, -0.1, 0.1], [0.75 * side, 0.25, 0.15], [0.7 * side, 0.6, 0.15]]
        : mood === 'down'
          ? [[0, 0, 0], [0.12 * side, -0.9, 0.2], [0.25 * side, -rim + 0.14, 0.35], [0.75 * side, -rim + 0.12, 0.4]]
          : [[0, 0, 0], [0.3 * side, -0.45, 0.25], [0.15 * side, -0.9, 0.3], [0.5 * side, -1.25, 0.3]];
    tube(k, points, 0.17, 0.08, violet, limb, 24);
    ball(0.085, violet, points[points.length - 1]!, limb);
    arm = limb;
  }
  if (mood === 'down') head.rotation.set(0.12, 0, -0.1);
  return { head, arm, yaw: -0.25 };
}

function pufferfish(k: Kit, mood: Mood, root: Group): Parts {
  const { make, sub, ball, bow, laugh, eyes, brows } = k;
  const yellow = '#f2c53d';
  const dark = '#c78d22';
  const orange = '#f29a3a';
  const [y, r, sy] = mood === 'down' ? [0.62, 0.95, 0.65] : mood === 'won' ? [1.6, 0.95, 1] : [1.55, 1.08, 1];
  if (mood !== 'down') make(new ConeGeometry(0.4, 0.7, 4), orange, [0, 0.32, -0.2], root, [1.1, 1, 0.3]);
  const head = sub([0, y, 0], root);
  const body = sub([0, 0, 0], head);
  body.scale.y = sy;
  ball(r, yellow, [0, 0, 0], body);
  ball(r * 0.7, '#fbeeb8', [0, -r * 0.35, r * 0.4], body, [1.1, 0.8, 0.85]);
  // Stacheln rundum, vorn frei.
  const reach = mood === 'down' ? r + 0.04 : r + 0.1;
  for (let i = 0; i < 56; i++) {
    const h = 1 - (2 * (i + 0.5)) / 56;
    const ring = Math.sqrt(1 - h * h);
    const a = i * 2.39996;
    const d: Vec = [Math.cos(a) * ring, h, Math.sin(a) * ring];
    if (d[2] > 0.55) continue;
    thorn(k, d, [0, 0, 0], reach, 0.11, mood === 'down' ? 0.18 : 0.34, dark, body);
  }
  const front = r * 0.88;
  eyes(mood, head, 0.34, 0.24 * sy, front, 0.18, yellow);
  if (mood === 'won') {
    laugh(0.36, [0, -0.06, r + 0.02], head);
    blushes(k, head, 0.62, -0.02, r * 0.8);
  } else if (mood === 'down') {
    brows(head, 0.35, 0.44, front + 0.08, 0.34, -0.28);
    bow(0.17, [0, -0.2, r + 0.01], head, true, 0.032);
  } else {
    brows(head, 0.34, 0.5, front + 0.08, 0.42, 0.4);
    for (const x of [-0.45, 0.45]) {
      ball(0.27, '#f7d35c', [x, -0.18, r * 0.82], head, [1, 0.95, 0.7]);
      ball(0.12, '#ff8f8a', [x, -0.2, r * 0.82 + 0.18], head, [1.1, 0.7, 0.35]);
    }
    make(new TorusGeometry(0.1, 0.055, 10, 20), '#e8766a', [0, -0.18, r + 0.06], head);
    ball(0.07, '#7a3b52', [0, -0.18, r + 0.02], head);
  }
  let arm = root;
  for (const side of [-1, 1]) {
    const fin = sub([r * 0.95 * side, y - 0.1, 0.15], root);
    const lift = mood === 'won' ? 0.8 : mood === 'down' ? -0.55 : 0.05;
    const blade = make(new ConeGeometry(0.34, 0.65, 10), orange, [0.3 * side * Math.cos(lift), 0.3 * Math.sin(lift), 0], fin, [1, 1, 0.25]);
    blade.rotation.z = (Math.PI / 2) * side + lift * side;
    arm = fin;
  }
  if (mood === 'down') head.rotation.set(0.1, 0, -0.08);
  return { head, arm, yaw: -0.3 };
}

function seagull(k: Kit, mood: Mood, root: Group): Parts {
  const { make, sub, ball, eyes, brows } = k;
  const white = '#fbfbf7';
  const grey = '#8d99a8';
  const beak = '#f5bc2f';
  const orange = '#ee8a2b';
  for (const x of [-0.28, 0.28]) {
    make(new CylinderGeometry(0.06, 0.06, 0.6, 10), orange, [x, 0.34, 0.05], root);
    make(new ConeGeometry(0.22, 0.42, 3), orange, [x, 0.05, 0.22], root, [1, 1, 0.22], 0, Math.PI / 2);
  }
  ball(0.66, white, [0, 1.05, -0.05], root, [1, 0.92, 1.05]);
  make(new ConeGeometry(0.34, 0.9, 12), grey, [0.55, 1.05, -0.65], root, [1, 1, 0.35], -1.3, -0.5);
  make(new ConeGeometry(0.14, 0.35, 8), INK, [1.0, 1.16, -0.88], root, [1, 1, 0.35], -1.3, -0.5);
  tube(k, [[0, 1.3, 0.15], [0, 1.75, 0.22], [0, 2.1, 0.2]], 0.36, 0.3, white, root, 10);
  const head = sub([0, 2.25, 0.2], root);
  ball(0.54, white, [0, 0, 0], head);
  make(new ConeGeometry(0.09, 0.34, 8), white, [0.04, 0.6, 0], head, [1, 1, 0.7], -0.35);
  const bill = (radius: number, length: number, color: string, position: Vec, pitch: number) => make(new ConeGeometry(radius, length, 12), color, position, head, [1.2, 1, 0.6], 0, pitch);
  const fry = (position: Vec, parent: Group, rz: number) => make(new BoxGeometry(0.74, 0.13, 0.13), '#ffd44f', position, parent, [1, 1, 1], rz);
  eyes(mood, head, 0.21, 0.1, 0.45, 0.13, white);
  if (mood === 'down') {
    bill(0.17, 0.55, beak, [0, -0.25, 0.6], Math.PI / 2 + 0.75);
    brows(head, 0.22, 0.33, 0.5, 0.25, -0.3);
    fry([-0.55, 0.09, 0.75], root, 0.12);
  } else {
    bill(0.18, 0.64, beak, [0, -0.07, 0.72], Math.PI / 2 - (mood === 'won' ? 0.25 : 0));
    bill(0.13, 0.46, '#d9961f', [0, -0.27, 0.62], Math.PI / 2 + (mood === 'won' ? 0.55 : 0.18));
    if (mood === 'won') blushes(k, head, 0.34, -0.1, 0.38);
    else {
      brows(head, 0.22, 0.31, 0.52, 0.28, 0.4);
      fry([0.02, -0.17, 0.92], head, -0.12);
    }
  }
  const lift = mood === 'won' ? 0.75 : mood === 'down' ? -1.05 : -0.55;
  let arm = root;
  for (const side of [-1, 1]) {
    const limb = sub([0.55 * side, 1.3, 0], root);
    const wing = sub([0, 0, 0], limb);
    wing.rotation.z = lift * side;
    ball(0.45, grey, [0.45 * side, 0, 0], wing, [1.25, 0.5, 0.3]);
    for (let i = 0; i < 3; i++) ball(0.19, grey, [(0.85 - i * 0.23) * side, -0.14 - i * 0.05, 0], wing, [1.6, 0.5, 0.35]).rotation.z = (-0.25 - i * 0.15) * side;
    arm = limb;
  }
  if (mood === 'won') fry([1.0, 0.68, 0.1], arm, 1.1);
  if (mood === 'down') {
    head.position.y -= 0.3;
    head.rotation.set(0.2, 0, 0.14);
  }
  return { head, arm, yaw: -0.4 };
}

function octopus(k: Kit, mood: Mood, root: Group): Parts {
  const { make, sub, ball, bow, laugh, eyes, brows } = k;
  const teal = '#2ba89a';
  const dark = '#1b7a72';
  const light = '#8fe0d0';
  ball(0.65, dark, [0, 0.95, -0.05], root, [1.15, 0.8, 0.95]);
  const head = sub([0, mood === 'down' ? 1.7 : 1.95, 0.05], root);
  ball(0.86, teal, [0, 0, 0], head, [1, 1.12, 0.92]);
  for (const [x, y, r] of [
    [0.42, 0.68, 0.1],
    [0.6, 0.45, 0.07],
    [0.2, 0.84, 0.05],
  ] as const)
    ball(r, light, [x, y, Math.sqrt(Math.max(0, 0.74 - x * x - (y * 0.85) ** 2)) + 0.02], head, [1, 1, 0.5]);
  eyes(mood, head, 0.3, 0.1, 0.72, 0.19, teal);
  if (mood === 'won') {
    laugh(0.24, [0, -0.22, 0.81], head);
    blushes(k, head, 0.57, -0.18, 0.64);
  } else {
    bow(0.13, [0, -0.38, 0.73], head, true, 0.032);
    brows(head, 0.31, 0.38, 0.82, 0.38, mood === 'down' ? -0.3 : 0.4);
  }
  // Acht Dinge, je eines je Arm.
  const things: ((g: Group) => void)[] = [
    // Muschel
    (g) => void make(new SphereGeometry(0.2, 12, 8), '#f4a9b8', [0, 0, 0], g, [1.1, 0.9, 0.45]),
    // Seestern
    (g) => {
      for (let i = 0; i < 5; i++) make(new ConeGeometry(0.08, 0.24, 6), '#f08c3c', [-Math.sin(i * 1.2566) * 0.11, Math.cos(i * 1.2566) * 0.11, 0], g, [1, 1, 0.5], i * 1.2566);
    },
    // Tasse
    (g) => {
      make(new CylinderGeometry(0.15, 0.12, 0.27, 14), '#e2574c', [0, 0, 0], g);
      make(new TorusGeometry(0.08, 0.025, 6, 12), '#e2574c', [0.17, 0, 0], g);
    },
    // Gummistiefel
    (g) => {
      make(new CylinderGeometry(0.11, 0.11, 0.3, 12), '#f5bc2f', [0, 0.05, 0], g);
      ball(0.13, '#f5bc2f', [0.09, -0.11, 0], g, [1.5, 0.75, 1]);
    },
    // Schlüssel
    (g) => {
      make(new TorusGeometry(0.1, 0.035, 8, 16), '#c9941f', [-0.13, 0, 0], g);
      make(new BoxGeometry(0.3, 0.06, 0.06), '#c9941f', [0.1, 0, 0], g);
      make(new BoxGeometry(0.06, 0.13, 0.06), '#c9941f', [0.22, -0.07, 0], g);
    },
    // Flaschenpost
    (g) => {
      make(new CylinderGeometry(0.11, 0.11, 0.32, 12), '#9fd89a', [0, 0, 0], g);
      make(new CylinderGeometry(0.05, 0.05, 0.14, 8), '#a86a38', [0, 0.22, 0], g);
    },
    // Fischchen
    (g) => {
      ball(0.15, '#5b86c4', [0, 0, 0], g, [1.3, 0.8, 0.6]);
      make(new ConeGeometry(0.11, 0.18, 4), '#5b86c4', [0.24, 0, 0], g, [1, 1, 0.3], Math.PI / 2);
      ball(0.035, INK, [-0.09, 0.03, 0.09], g);
    },
    // Ball
    (g) => {
      ball(0.18, '#fff', [0, 0, 0], g);
      make(new TorusGeometry(0.17, 0.035, 6, 20), '#e2574c', [0, 0, 0], g, [1, 1, 1], 0, Math.PI / 2);
    },
  ];
  // [Seite, Ansatzhöhe, Ende x, y, z] in Weltmaß (rechte Hälfte, x wird gespiegelt).
  const ends: [number, number, number][] =
    mood === 'won'
      ? [
          [1.0, 2.95, 0.0],
          [1.4, 2.05, 0.15],
          [1.45, 0.9, 0.4],
          [0.75, 0.55, 1.05],
        ]
      : mood === 'down'
        ? [
            [1.45, 0.14, -0.2],
            [1.35, 0.14, 0.45],
            [0.95, 0.14, 0.9],
            [0.35, 0.14, 1.15],
          ]
        : [
            [1.3, 2.4, 0.0],
            [1.45, 1.35, 0.25],
            [1.25, 0.35, 0.55],
            [0.45, 0.25, 1.1],
          ];
  let arm = root;
  for (const side of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const base: Vec = [(0.5 - i * 0.11) * side, 1.05 - i * 0.05, i * 0.17 - 0.1];
      const limb = sub(base, root);
      const [ex, ey, ez] = ends[i]!;
      const end: Vec = [ex * side - base[0], ey - base[1], ez - base[2]];
      const mid: Vec = [end[0] * 0.65, mood === 'down' ? end[1] * 0.9 : Math.min(end[1] * 0.2, 0.2) - 0.3, end[2] * 0.7];
      tube(k, [[0, 0, 0], mid, end], 0.17, 0.085, teal, limb, 16);
      ball(0.1, teal, end, limb);
      const thing = sub([end[0], end[1] + (mood === 'down' ? 0.02 : 0.17), end[2] + 0.06], limb);
      if (mood === 'down') thing.rotation.z = side * (0.9 + i * 0.2);
      things[side < 0 ? i : 7 - i]!(thing);
      if (side > 0 && i === 1) arm = limb;
    }
  if (mood === 'down') head.rotation.set(0.2, 0, 0.14);
  return { head, arm, yaw: -0.2 };
}

function shark(k: Kit, mood: Mood, root: Group): Parts {
  const { make, sub, ball, bow, eyes, brows } = k;
  const grey = '#7b8b9b';
  const dark = '#566373';
  const white = '#f4f7f8';
  // Schwanzflosse hinten und zwei Standflossen.
  tube(k, [[0, 0.6, -0.4], [0.65, 0.35, -0.65], [1.15, 0.55, -0.6]], 0.34, 0.12, grey, root, 10);
  make(new ConeGeometry(0.22, 0.85, 8), grey, [1.3, 0.95, -0.6], root, [1, 1, 0.35], -0.35);
  make(new ConeGeometry(0.16, 0.5, 8), grey, [1.35, 0.3, -0.6], root, [1, 1, 0.35], -2.4);
  for (const x of [-0.45, 0.45]) ball(0.32, grey, [x, 0.12, 0.3], root, [1, 0.42, 1.5]);
  ball(0.8, grey, [0, 1.05, -0.05], root, [1, 1.12, 0.9]);
  ball(0.66, white, [0, 0.95, 0.24], root, [0.95, 1.2, 0.85]);
  const head = sub([0, 2.0, 0], root);
  ball(0.78, grey, [0, 0.05, -0.02], head, [1.04, 1.1, 0.92]);
  make(new ConeGeometry(0.5, 0.75, 20), grey, [0, 0.8, -0.1], head, [1, 1, 0.8]);
  ball(0.68, white, [0, -0.32, 0.2], head, [1.08, 0.7, 0.93]);
  // Rückenflosse, hoch und nach hinten gebogen; bei „müde“ geknickt.
  const dorsal = sub([0.15, 0.8, -0.45], head);
  dorsal.rotation.z = mood === 'down' ? -1.5 : -0.5;
  make(new ConeGeometry(0.34, 1.15, 10), grey, [0, 0.45, 0], dorsal, [1, 1, 0.3]);
  eyes(mood, head, 0.3, 0.27, 0.68, 0.14, grey);
  const tooth = (x: number, y: number, z: number, down: boolean) => make(new ConeGeometry(0.075, 0.17, 4), '#fff', [x, y, z], head, [1, 1, 0.5], down ? Math.PI : 0);
  if (mood === 'down') {
    brows(head, 0.31, 0.5, 0.74, 0.3, -0.28);
    bow(0.3, [0, -0.5, 0.83], head, true, 0.035);
    tooth(-0.12, -0.3, 0.86, true);
  } else {
    const won = mood === 'won';
    make(new CircleGeometry(0.52, 28, Math.PI, Math.PI), '#7a3b52', [0, -0.12, 0.86], head, [1, won ? 1.05 : 0.72, 1]);
    for (let i = 0; i < 7; i++) tooth(-0.42 + i * 0.14, -0.19, 0.88, true);
    if (won) {
      ball(0.2, '#ff8f8a', [0, -0.52, 0.83], head, [1.3, 0.5, 0.3]);
      blushes(k, head, 0.62, 0.02, 0.56);
    } else {
      for (let i = 0; i < 5; i++) tooth(-0.26 + i * 0.13, -0.4, 0.89, false);
      brows(head, 0.3, 0.48, 0.74, 0.34, 0.42);
    }
  }
  let arm = root;
  for (const side of [-1, 1]) {
    const limb = sub([0.72 * side, 1.3, 0.1], root);
    const lift = mood === 'won' ? 0.75 : mood === 'down' ? -1.25 : -0.45;
    const fin = make(new ConeGeometry(0.28, 0.95, 10), grey, [0.42 * side * Math.cos(lift), 0.42 * Math.sin(lift), 0.05], limb, [1, 1, 0.3]);
    fin.rotation.z = (-Math.PI / 2) * side + lift * side;
    arm = limb;
  }
  for (const side of [-1, 1]) for (const y of [-0.05, -0.2]) make(new BoxGeometry(0.03, 0.11, 0.2), dark, [0.79 * side, y, 0.15], head, [1, 1, 1], 0.2 * side);
  if (mood === 'down') {
    head.position.y -= 0.18;
    head.rotation.set(0.18, 0, 0.1);
  }
  return { head, arm, yaw: -0.35 };
}

function tideDragon(k: Kit, mood: Mood, root: Group): Parts {
  const { make, sub, ball, bow, eyes, brows } = k;
  const sea = '#1f8a93';
  const dark = '#12596b';
  const fin = '#46c9b4';
  const belly = '#d9ecc0';
  const gold = '#f4cf55';
  const horn = '#f6ead0';
  // Leib: eine Windung am Boden, die hinten in den Schwanz aufsteigt.
  tube(k, [[0.1, 1.2, -0.1], [0.85, 0.85, -0.2], [0.95, 0.35, 0.3], [0, 0.26, 0.6], [-0.95, 0.3, 0.2], [-0.8, 0.35, -0.6], [0.3, 0.35, -0.95], [1.25, 0.6, -0.7], [1.45, 1.4, -0.55], [1.25, 1.95, -0.45]], 0.44, 0.09, sea, root, 48);
  make(new ConeGeometry(0.36, 0.7, 5), fin, [1.14, 2.22, -0.45], root, [1, 1, 0.22], 0.55);
  for (const [x, y, z, rz] of [
    [0.82, 1.3, -0.35, -0.8],
    [1.3, 0.75, -0.1, -1.1],
    [1.62, 1.1, -0.65, -1.4],
    [-1.3, 0.62, 0.1, 0.9],
  ] as const)
    make(new ConeGeometry(0.2, 0.5, 4), fin, [x, y, z], root, [1, 1, 0.25], rz);
  const top: Vec = mood === 'down' ? [-0.3, 1.75, 0.45] : mood === 'won' ? [-0.15, 2.65, 0.1] : [-0.2, 2.45, 0.2];
  const neck: Vec[] = [[0.15, 0.9, -0.1], [0.3, 1.45, -0.1], [-0.05, (top[1] + 1.4) / 2, 0.05], top];
  tube(k, neck, 0.46, 0.3, sea, root, 24);
  tube(k, neck.map(([x, y, z]) => [x - 0.02, y - 0.04, z + 0.17] as Vec), 0.34, 0.2, belly, root, 24);
  // Kleine Wellen.
  for (const [x, z] of [
    [-1.25, 0.65],
    [1.2, 0.75],
  ] as const) {
    ball(0.3, '#9bdcea', [x, 0.08, z], root, [1.5, 0.6, 1]);
    ball(0.13, '#fff', [x - 0.15, 0.24, z + 0.1], root);
  }
  const head = sub(top, root);
  ball(0.52, sea, [0, 0.05, 0], head, [1.08, 0.95, 0.95]);
  ball(0.36, sea, [-0.05, -0.1, 0.48], head, [1.15, 0.75, 1.2]);
  ball(0.3, belly, [-0.05, -0.32, 0.38], head, [1.2, 0.55, 1.2]);
  for (const x of [-0.22, 0.12]) ball(0.055, dark, [x, 0.04, 0.89], head);
  for (const side of [-1, 1]) {
    tube(k, [[0.28 * side, 0.4, -0.1], [0.48 * side, 0.82, -0.22], [0.8 * side, 1.0, -0.42]], 0.13, 0.02, horn, head, 10);
    // Flossenkamm seitlich.
    for (let i = 0; i < 3; i++) {
      const a = (mood === 'down' ? -0.55 : mood === 'won' ? 0.65 : 0.35) - i * 0.5;
      make(new ConeGeometry(0.2, 0.75 - i * 0.1, 4), fin, [(0.45 + Math.cos(a) * 0.35) * side, 0.08 + Math.sin(a) * 0.55, -0.22], head, [1, 1, 0.16], (a - Math.PI / 2) * side);
    }
    // Lange Barteln.
    const whisker: Vec[] =
      mood === 'down'
        ? [[0.28 * side, -0.14, 0.8], [0.55 * side, -0.55, 0.75], [0.5 * side, -1.15, 0.7]]
        : mood === 'won'
          ? [[0.28 * side, -0.12, 0.8], [0.85 * side, 0.0, 0.8], [1.1 * side, 0.5, 0.65], [0.95 * side, 0.7, 0.55]]
          : [[0.28 * side, -0.14, 0.8], [0.8 * side, -0.25, 0.8], [0.9 * side, -0.75, 0.65], [0.65 * side, -0.85, 0.65]];
    tube(k, whisker, 0.055, 0.022, gold, head, 18);
  }
  for (const [y, z] of [
    [0.6, -0.05],
    [0.48, -0.36],
    [0.18, -0.52],
  ] as const)
    make(new ConeGeometry(0.15, 0.42, 4), fin, [0, y, z], head, [0.3, 1, 1], 0, z * 1.6);
  if (mood === 'normal') {
    for (const x of [-0.24, 0.24]) {
      ball(0.135, gold, [x, 0.19, 0.44], head, [1.1, 0.9, 0.7]);
      ball(0.075, INK, [x, 0.19, 0.53], head, [0.45, 1.35, 0.5]);
      ball(0.025, '#fff', [x + 0.04, 0.23, 0.58], head);
    }
  } else eyes(mood, head, 0.24, 0.18, 0.46, 0.13, sea);
  if (mood === 'down') {
    brows(head, 0.25, 0.37, 0.53, 0.3, -0.25);
    bow(0.17, [-0.05, -0.33, 0.87], head, true, 0.03);
  } else {
    const won = mood === 'won';
    make(new CircleGeometry(0.3, 24, Math.PI, Math.PI), '#5a2440', [-0.05, -0.12, 0.92], head, [1.05, won ? 1.15 : 0.75, 1]);
    for (const x of [-0.24, 0.14]) make(new ConeGeometry(0.055, 0.15, 6), '#fff', [x, -0.19, 0.94], head, [1, 1, 0.6], Math.PI);
    if (won) {
      ball(0.13, '#ff8f8a', [-0.05, -0.4, 0.9], head, [1.3, 0.55, 0.35]);
      blushes(k, head, 0.44, 0.0, 0.46);
    } else brows(head, 0.25, 0.36, 0.55, 0.36, 0.45);
  }
  // Die Perle zwischen den Krallen.
  const at: Vec = mood === 'down' ? [-0.3, 0.6, 1.1] : mood === 'won' ? [-0.15, 1.5, 0.95] : [-0.2, 1.15, 0.95];
  const pearl = sub(at, root);
  ball(0.32, mood === 'down' ? '#b9c4cc' : '#f6f3ff', [0, 0, 0], pearl);
  ball(0.08, '#fff', [-0.12, 0.14, 0.27], pearl);
  if (mood === 'won') {
    make(new TorusGeometry(0.45, 0.025, 6, 32), gold, [0, 0, -0.05], pearl);
    for (let i = 0; i < 8; i++) make(new ConeGeometry(0.045, 0.18, 6), gold, [Math.cos((i * Math.PI) / 4) * 0.59, Math.sin((i * Math.PI) / 4) * 0.59, -0.05], pearl, [1, 1, 1], (i * Math.PI) / 4 - Math.PI / 2);
  }
  let arm = root;
  for (const side of [-1, 1]) {
    const shoulder: Vec = [0.15 + 0.38 * side, 1.3, 0.1];
    const limb = sub(shoulder, root);
    const hand: Vec = [at[0] + 0.33 * side - shoulder[0], at[1] - 0.15 - shoulder[1], at[2] + 0.02 - shoulder[2]];
    tube(k, [[0, 0, 0], [0.3 * side + hand[0] * 0.3, hand[1] * 0.7 - 0.1, hand[2] * 0.45], hand], 0.17, 0.11, sea, limb, 14);
    ball(0.14, sea, hand, limb);
    for (const dx of [-0.08, 0, 0.08]) make(new ConeGeometry(0.035, 0.17, 6), horn, [hand[0] + dx - 0.05 * side, hand[1] - 0.03, hand[2] + 0.14], limb, [1, 1, 1], 0.6 * side, Math.PI / 2);
    arm = limb;
  }
  if (mood === 'down') head.rotation.set(0.22, 0, 0.14);
  return { head, arm, yaw: -0.25 };
}

// Funktionsdeklarationen: `three.ts` und diese Datei importieren sich gegenseitig.
export const SEA_BUILDERS: Record<SeaId, (k: Kit, mood: Mood, root: Group) => Parts> = { crab, jellyfish, pufferfish, seagull, octopus, shark, 'tide-dragon': tideDragon };
