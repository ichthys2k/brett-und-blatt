/**
 * Teiler-Tapir, Klammer-Chamäleon und Bruch-Pelikan („sanft“) in 3D aus Grundkörpern. Kein Relief: Das braucht den
 * `DOMParser`, und die sanften Figuren entstehen auch ohne Browser.
 */
import { BoxGeometry, CapsuleGeometry, ConeGeometry, type Group, TorusGeometry } from 'three';
import type { Kit, Parts } from './three';
import type { Mood } from './types';

const PINK = '#ff8f8a';

/** Müde hängt der Kopf, der Arm sinkt; fröhlich geht der Arm hoch. */
function settle(mood: Mood, head: Group, arm: Group) {
  if (mood === 'won') arm.rotation.z = 0.35;
  if (mood === 'down') {
    head.position.y -= 0.14;
    head.rotation.set(0.18, 0, 0.1);
    arm.rotation.z = -0.3;
  }
}

function tapir({ make, sub, ball, bow, laugh, eyes, brows }: Kit, mood: Mood, root: Group): Parts {
  const [fur, dark, white, snout, choc] = ['#5d5668', '#433d4f', '#f6f0e4', '#857a8c', '#8a5233'];
  for (const x of [-0.4, 0.4]) ball(0.3, dark, [x, 0.18, 0.15], root, [1, 0.65, 1.3]);
  ball(0.76, fur, [0, 0.95, 0], root, [1, 1.05, 0.9]);
  ball(0.72, white, [0, 0.82, 0.08], root, [1.08, 0.72, 0.98]);
  const head = sub([0, 2.1, 0.05], root);
  ball(0.68, fur, [0, 0, 0], head, [1.05, 1, 0.95]);
  for (const side of [-1, 1]) {
    ball(0.22, fur, [0.52 * side, 0.6, 0], head, [0.85, 1.2, 0.6]);
    ball(0.11, white, [0.54 * side, 0.64, 0.13], head, [0.85, 1.2, 0.5]);
  }
  eyes(mood, head, 0.26, 0.2, 0.6, 0.12, fur);
  if (mood !== 'won') brows(head, 0.27, 0.42, 0.62, 0.24, mood === 'down' ? -0.25 : 0.3);
  // Rüssel aus kleiner werdenden Kugeln.
  [0.3, 0.26, 0.22, 0.19, 0.16].forEach((r, i) => ball(r, snout, [-0.05 * i, -0.06 - 0.17 * i, 0.64 + 0.09 * i], head));
  for (const x of [-0.45, 0.45]) ball(0.11, PINK, [x, -0.14, 0.52], head, [1, 0.7, 0.35]);
  if (mood === 'won') laugh(0.18, [0.24, -0.3, 0.72], head);
  else bow(0.1, [0.24, -0.34, 0.68], head, true, 0.025);
  const bar = (parent: Group, x: number, y: number, cols: number, rows: number) => {
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) if (!(rows > 2 && c === cols - 1 && r === rows - 1)) make(new BoxGeometry(0.23, 0.23, 0.14), choc, [x + c * 0.26, y + r * 0.26, 0.45], parent);
  };
  const left = sub([-0.62, 1.35, 0.1], root);
  make(new CapsuleGeometry(0.16, 0.45, 6, 14), fur, [-0.2, -0.25, 0.1], left, [1, 1, 1], -0.6);
  ball(0.18, dark, [-0.38, -0.5, 0.2], left);
  bar(left, -0.6, -0.55, 2, 1);
  const arm = sub([0.62, 1.35, 0.1], root);
  make(new CapsuleGeometry(0.16, 0.45, 6, 14), fur, [0.2, -0.22, 0.1], arm, [1, 1, 1], 0.7);
  ball(0.18, dark, [0.42, -0.42, 0.25], arm);
  bar(arm, 0.3, -0.25, 2, 3);
  settle(mood, head, arm);
  return { head, arm, yaw: -0.3 };
}

function chameleon({ make, sub, ball, bow, laugh, eyes, brows }: Kit, mood: Mood, root: Group): Parts {
  const [g, dark, belly, gold] = ['#6cc08a', '#45956a', '#e4efac', '#f3c24f'];
  for (const x of [-0.42, 0.42]) ball(0.28, dark, [x, 0.14, 0.2], root, [1.1, 0.55, 1.3]);
  ball(0.66, g, [0, 0.9, 0], root, [0.95, 1.15, 0.9]);
  ball(0.45, belly, [0, 0.82, 0.38], root, [0.95, 1.3, 0.6]);
  // Eingerollter Schwanz als Spirale aus Bögen.
  make(new TorusGeometry(0.46, 0.13, 10, 28, Math.PI * 1.6), g, [-0.9, 0.55, -0.2], root, [1, 1, 1], 0.2);
  make(new TorusGeometry(0.22, 0.1, 10, 24, Math.PI * 1.5), g, [-0.88, 0.52, -0.2], root, [1, 1, 1], 2);
  const head = sub([0, 1.95, 0.05], root);
  ball(0.66, g, [0, 0, 0], head, [1.2, 0.82, 0.95]);
  make(new ConeGeometry(0.5, 0.75, 24), g, [0, 0.66, -0.08], head, [1, 1, 0.55]);
  // Die beiden Klammern als Hörner.
  for (const side of [-1, 1]) make(new TorusGeometry(0.62, 0.09, 10, 28, Math.PI * 0.6), gold, [0.18 * side, 0.82, 0], head, [1, 1, 1], side < 0 ? Math.PI * 0.7 : -Math.PI * 0.3);
  for (const x of [-0.56, 0.56]) ball(0.33, dark, [x, 0.2, 0.34], head);
  eyes(mood, head, 0.56, 0.2, 0.62, 0.17, dark);
  if (mood !== 'won') brows(head, 0.56, 0.55, 0.62, 0.3, mood === 'down' ? -0.25 : 0.3);
  if (mood === 'won') {
    laugh(0.28, [0, -0.16, 0.65], head);
    make(new CapsuleGeometry(0.07, 0.4, 6, 12), PINK, [-0.3, -0.42, 0.68], head, [1, 1, 1], -0.9);
    ball(0.12, PINK, [-0.52, -0.54, 0.68], head);
  } else bow(0.24, [0, mood === 'down' ? -0.34 : -0.38, 0.6], head, true, 0.028);
  let arm = root;
  for (const side of [-1, 1]) {
    const limb = sub([0.55 * side, 1.25, 0.15], root);
    make(new CapsuleGeometry(0.11, 0.45, 6, 12), g, [0.2 * side, -0.2, 0.05], limb, [1, 1, 1], 0.8 * side);
    ball(0.16, dark, [0.42 * side, -0.4, 0.12], limb, [1.2, 0.9, 1]);
    arm = limb;
  }
  settle(mood, head, arm);
  return { head, arm, yaw: -0.3 };
}

function pelican({ make, sub, ball, bow, eyes, brows }: Kit, mood: Mood, root: Group): Parts {
  const [w, shade, or, pouch, line] = ['#f8f4ee', '#d9d3e0', '#ee9a3a', '#ffcb58', '#6b3d2e'];
  for (const x of [-0.3, 0.35]) {
    make(new CapsuleGeometry(0.07, 0.35, 4, 10), or, [x, 0.3, 0], root);
    ball(0.26, or, [x - 0.08, 0.07, 0.18], root, [1.1, 0.3, 1.3]);
  }
  ball(0.72, w, [0.15, 0.98, 0], root, [1.1, 0.95, 0.95]);
  make(new ConeGeometry(0.34, 0.8, 16), shade, [1.05, 1.22, 0], root, [1, 1, 0.45], -1.1);
  ball(0.4, shade, [-0.45, 0.95, 0.15], root, [0.5, 1.2, 1]);
  make(new CapsuleGeometry(0.2, 0.6, 6, 14), w, [0.28, 1.65, 0], root, [1, 1, 1], -0.2);
  const head = sub([0.18, 2.22, 0.05], root);
  ball(0.46, w, [0, 0, 0], head);
  make(new ConeGeometry(0.1, 0.45, 10), w, [0.16, 0.54, 0], head, [1, 1, 0.6], -0.5);
  eyes(mood, head, 0.18, 0.12, 0.4, 0.1, w);
  if (mood !== 'won') brows(head, 0.18, 0.3, 0.42, 0.18, mood === 'down' ? -0.25 : 0.3);
  // Schnabel nach vorn links, darunter der Kehlsack mit dem Bruchstrich.
  const beak = sub([-0.12, -0.1, 0.34], head);
  beak.rotation.y = -0.75;
  make(new ConeGeometry(0.27, 1.3, 16), or, [0, -0.08, 0.6], beak, [1.2, 1, 0.6], 0, Math.PI / 2 + 0.3);
  const drop = mood === 'won' ? -0.56 : -0.42;
  ball(0.42, pouch, [0, drop, 0.42], beak, [0.75, mood === 'won' ? 1.15 : 0.95, 1.15]);
  for (const side of [-1, 1]) {
    make(new BoxGeometry(0.04, 0.07, 0.52), line, [0.33 * side, drop, 0.45], beak);
    ball(0.075, line, [0.31 * side, drop + 0.2, 0.45], beak);
    for (const z of [0.31, 0.6]) ball(0.065, line, [0.29 * side, drop - 0.2, z], beak);
  }
  if (mood === 'won') bow(0.09, [0.2, -0.16, 0.42], head, false, 0.022);
  for (const x of [-0.34, 0.34]) ball(0.08, PINK, [x, -0.08, 0.36], head, [1, 0.7, 0.35]);
  const arm = sub([0.7, 1.35, 0.3], root);
  ball(0.42, shade, [0.14, -0.38, 0.05], arm, [0.55, 1.25, 0.4]).rotation.z = 0.5;
  settle(mood, head, arm);
  return { head, arm, yaw: -0.3 };
}

export const MATH_BUILDERS = { tapir, chameleon, pelican };
