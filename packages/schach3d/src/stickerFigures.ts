/**
 * Sticker-Bande in 3D: die sechs Schachfiguren als knuffige Figuren mit Gesicht, Händchen und Füßen, mit Toon-Farben,
 * Tuschekontur und weißem Aufkleber-Rand. Alles im Code gebaut, ohne Modelldateien. Je bewegtem Teil ein Netz mit
 * Farben je Ecke, damit 32 Figuren auch auf dem Handy wenig Zeichenaufrufe kosten. Die Bewegungen heißen wie bei den
 * Fabeltieren (Idle, Walk, Jump, Punch, Weapon, HitReact, Death, Yes, No), der Ablauf der Szenen bleibt derselbe.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { PieceType } from './choreo';

const INK = '#2b2233';
const GOLD = '#f0b429';
const WOOD = '#a8713d';
const WHITE = '#fbf6ea';
const PINK = '#ff8a8a';

type V3 = [number, number, number];

interface Part {
  geometry: THREE.BufferGeometry;
  color: string;
}

function part(geometry: THREE.BufferGeometry, color: string, at: V3 = [0, 0, 0], turn: V3 = [0, 0, 0], scale: V3 = [1, 1, 1]): Part {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...scale)));
  return { geometry: g, color };
}

const ball = (r: number) => new THREE.SphereGeometry(r, 20, 14);
const tube = (r: number, length: number) => new THREE.CapsuleGeometry(r, length, 4, 12);
const cone = (r: number, h: number) => new THREE.ConeGeometry(r, h, 14);
const lathe = (points: [number, number][]) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), 24);

/** Alle Teile zu einem Netz mit Farben je Ecke (Positionen relativ zum Drehpunkt `pivot`). */
function merge(parts: Part[], pivot: V3): THREE.BufferGeometry {
  const list = parts.map(({ geometry, color }) => {
    const g = geometry.clone();
    g.deleteAttribute('uv');
    g.translate(-pivot[0], -pivot[1], -pivot[2]);
    const c = new THREE.Color(color);
    const count = g.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) colors.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return g;
  });
  return mergeGeometries(list)!;
}

/** Hülle um `width` nach außen geschoben (gleiche Punkte gemeinsam, damit keine Lücken aufreißen). */
function inflate(geometry: THREE.BufferGeometry, width: number): THREE.BufferGeometry {
  const g = geometry.clone();
  g.deleteAttribute('color');
  const position = g.getAttribute('position') as THREE.BufferAttribute;
  const normal = g.getAttribute('normal') as THREE.BufferAttribute;
  const sums = new Map<string, THREE.Vector3>();
  const key = (i: number) => `${position.getX(i).toFixed(3)},${position.getY(i).toFixed(3)},${position.getZ(i).toFixed(3)}`;
  const n = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    const k = key(i);
    const sum = sums.get(k) ?? new THREE.Vector3();
    sums.set(k, sum.add(n.fromBufferAttribute(normal, i)));
  }
  const keys = Array.from({ length: position.count }, (_, i) => key(i));
  for (let i = 0; i < position.count; i++) {
    n.copy(sums.get(keys[i]!)!).normalize().multiplyScalar(width);
    position.setXYZ(i, position.getX(i) + n.x, position.getY(i) + n.y, position.getZ(i) + n.z);
  }
  return g;
}

let toonRamp: THREE.DataTexture | null = null;
/** Drei Helligkeitsstufen wie auf einem gezeichneten Aufkleber. */
function ramp(): THREE.DataTexture {
  if (!toonRamp) {
    toonRamp = new THREE.DataTexture(new Uint8Array([125, 190, 240]), 3, 1, THREE.RedFormat);
    toonRamp.needsUpdate = true;
  }
  return toonRamp;
}

interface Materials {
  fill: THREE.Material;
  ink: THREE.Material;
  rim: THREE.Material;
}

let shared: Materials | null = null;
function materials(): Materials {
  shared ??= {
    fill: new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp(), name: 'Sticker' }),
    ink: new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide, name: 'Tusche' }),
    rim: new THREE.MeshBasicMaterial({ color: WHITE, side: THREE.BackSide, name: 'Rand' }),
  };
  return shared;
}

/** Ein bewegtes Teil: Knoten am Drehpunkt mit Netz, Tuschekontur und wahlweise weißem Rand. */
function node(name: string, parts: Part[], pivot: V3, outline: { ink?: boolean; rim?: boolean } = { ink: true }): THREE.Group {
  const group = new THREE.Group();
  group.name = name;
  group.position.set(...pivot);
  const m = materials();
  const geometry = merge(parts, pivot);
  group.add(new THREE.Mesh(geometry, m.fill));
  const shell = (width: number, material: THREE.Material) => {
    const mesh = new THREE.Mesh(inflate(geometry, width), material);
    mesh.name = 'kontur';
    group.add(mesh);
  };
  if (outline.ink) shell(0.017, m.ink);
  if (outline.rim) shell(0.036, m.rim);
  return group;
}

/** Augen mit Glanzpunkt, Bäckchen und Lächeln auf der Vorderseite (+z) in Höhe `y`, `z` = Oberfläche. */
function face(y: number, z: number, x = 0, gap = 0.085): { eyes: Part[]; rest: Part[]; pivot: V3 } {
  const eyes = [-1, 1].flatMap((s) => [
    part(ball(0.058), WHITE, [x + s * gap, y, z - 0.02], [0, 0, 0], [1, 1.15, 0.6]),
    part(ball(0.036), INK, [x + s * gap, y - 0.004, z + 0.014], [0, 0, 0], [1, 1.2, 0.6]),
    part(ball(0.012), WHITE, [x + s * gap + 0.014, y + 0.018, z + 0.036]),
  ]);
  const rest = [
    ...[-1, 1].map((s) => part(ball(0.032), PINK, [x + s * (gap + 0.055), y - 0.07, z - 0.04], [0, s * 0.5, 0], [1, 0.8, 0.4])),
    part(new THREE.TorusGeometry(0.038, 0.009, 6, 12, Math.PI), INK, [x, y - 0.07, z + 0.008], [0, 0, Math.PI]),
  ];
  return { eyes, rest, pivot: [x, y, z] };
}

interface Design {
  body: Part[];
  face: ReturnType<typeof face>;
  /** Schulterhöhe und halbe Schulterbreite. */
  shoulder: [number, number];
  right?: (hand: V3) => Part[];
  left?: (hand: V3) => Part[];
}

interface Colors {
  body: string;
  accent: string;
}

const star = (r: number): THREE.BufferGeometry => {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const d = i % 2 ? r * 0.45 : r;
    if (i === 0) shape.moveTo(Math.cos(a) * d, Math.sin(a) * d);
    else shape.lineTo(Math.cos(a) * d, Math.sin(a) * d);
  }
  return new THREE.ExtrudeGeometry(shape, { depth: r * 0.35, bevelEnabled: false }).translate(0, 0, -r * 0.17);
};

const staff = (hand: V3, color: string, from: number, to: number): Part => part(tube(0.022, to - from), color, [hand[0], hand[1] + (from + to) / 2, hand[2]]);

const DESIGNS: Record<PieceType, (c: Colors) => Design> = {
  p: (c) => ({
    body: [
      part(lathe([[0, 0.09], [0.22, 0.1], [0.24, 0.16], [0.17, 0.3], [0.11, 0.42], [0, 0.44]]), c.body),
      part(ball(0.23), c.body, [0, 0.6, 0]),
      part(new THREE.SphereGeometry(0.245, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.36), c.accent, [0, 0.61, -0.01], [-0.12, 0, 0]),
      part(ball(0.045), GOLD, [0, 0.87, -0.03]),
    ],
    face: face(0.6, 0.225),
    shoulder: [0.34, 0.17],
    right: (h) => [
      part(tube(0.028, 0.28), WOOD, [h[0], h[1] + 0.19, h[2]]),
      part(cone(0.035, 0.08), WOOD, [h[0], h[1] + 0.39, h[2]]),
      part(tube(0.022, 0.09), GOLD, [h[0], h[1] + 0.05, h[2]], [0, 0, Math.PI / 2]),
    ],
  }),
  n: (c) => ({
    body: [
      part(lathe([[0, 0.09], [0.24, 0.1], [0.25, 0.16], [0.16, 0.34], [0.13, 0.5], [0, 0.55]]), c.body),
      part(tube(0.17, 0.16), c.body, [0, 0.6, -0.01], [0.15, 0, 0]),
      part(tube(0.12, 0.2), c.body, [0, 0.57, 0.17], [1.8, 0, 0]),
      ...[-1, 1].map((s) => part(ball(0.02), INK, [s * 0.05, 0.57, 0.38])),
      ...[-1, 1].map((s) => part(cone(0.065, 0.18), c.body, [s * 0.1, 0.89, -0.02], [-0.1, 0, -s * 0.22])),
      ...[0.86, 0.74, 0.61, 0.48].map((y, i) => part(ball(0.095), c.accent, [0, y, -0.14 - (i === 1 || i === 2 ? 0.05 : 0)])),
      part(ball(0.07), c.accent, [0, 0.86, 0.05], [0, 0, 0], [1, 0.8, 1]),
    ],
    face: face(0.75, 0.17, 0, 0.085),
    shoulder: [0.36, 0.17],
  }),
  b: (c) => ({
    body: [
      part(lathe([[0, 0.09], [0.22, 0.1], [0.23, 0.17], [0.15, 0.3], [0.2, 0.42], [0.25, 0.56], [0.23, 0.68], [0.15, 0.82], [0.06, 0.92], [0, 0.94]]), c.body),
      part(ball(0.06), GOLD, [0, 0.97, 0]),
      part(tube(0.028, 0.2), c.accent, [0.02, 0.77, 0.175], [-0.5, 0, -0.65]),
      part(new THREE.TorusGeometry(0.18, 0.038, 8, 24), c.accent, [0, 0.33, 0], [Math.PI / 2, 0, 0]),
    ],
    face: face(0.58, 0.245),
    shoulder: [0.38, 0.19],
    right: (h) => [staff(h, WOOD, -0.08, 0.34), part(star(0.11), GOLD, [h[0], h[1] + 0.45, h[2]])],
  }),
  r: (c) => ({
    body: [
      part(lathe([[0, 0.09], [0.27, 0.1], [0.28, 0.17], [0.22, 0.25], [0.21, 0.66], [0.26, 0.72], [0.265, 0.82], [0, 0.82]]), c.body),
      ...Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2;
        return part(new RoundedBoxGeometry(0.13, 0.13, 0.09, 2, 0.02), c.body, [Math.sin(a) * 0.21, 0.87, Math.cos(a) * 0.21], [0, a, 0]);
      }),
      ...([[-0.13, 0.3, 0.165], [0.12, 0.7, 0.17], [0.15, 0.24, 0.155]] as V3[]).map((p) => part(new RoundedBoxGeometry(0.09, 0.035, 0.03, 1, 0.01), c.accent, p, [0, p[0] * 4.6, 0])),
    ],
    face: face(0.52, 0.215),
    shoulder: [0.44, 0.22],
    left: (h) => [
      part(new THREE.CylinderGeometry(0.13, 0.13, 0.045, 20), c.accent, [h[0], h[1], h[2] + 0.04], [Math.PI / 2, 0, 0], [1, 1, 1.15]),
      part(ball(0.035), GOLD, [h[0], h[1], h[2] + 0.075]),
    ],
  }),
  q: (c) => ({
    body: [
      part(lathe([[0, 0.09], [0.29, 0.1], [0.28, 0.15], [0.19, 0.3], [0.11, 0.46], [0, 0.48]]), c.accent),
      part(ball(0.21), c.body, [0, 0.65, 0]),
      part(new THREE.CylinderGeometry(0.17, 0.14, 0.08, 24), GOLD, [0, 0.85, 0]),
      ...Array.from({ length: 5 }, (_, i) => {
        const a = (i / 5) * Math.PI * 2;
        const at: V3 = [Math.sin(a) * 0.15, 0.95, Math.cos(a) * 0.15];
        return [part(cone(0.052, 0.15), GOLD, at), part(ball(0.03), GOLD, [at[0], 1.035, at[2]])];
      }).flat(),
      part(ball(0.036), c.accent, [0, 0.855, 0.165]),
    ],
    face: face(0.66, 0.205),
    shoulder: [0.4, 0.13],
    right: (h) => [staff(h, GOLD, -0.06, 0.32), part(ball(0.07), '#ff9ec8', [h[0], h[1] + 0.41, h[2]])],
  }),
  k: (c) => ({
    body: [
      part(lathe([[0, 0.09], [0.28, 0.1], [0.29, 0.17], [0.23, 0.34], [0.17, 0.48], [0, 0.52]]), c.body),
      part(new THREE.CylinderGeometry(0.19, 0.33, 0.44, 24, 1, true, Math.PI / 2, Math.PI), c.accent, [0, 0.31, -0.03]),
      part(ball(0.22), c.body, [0, 0.67, 0]),
      part(new THREE.CylinderGeometry(0.17, 0.145, 0.1, 24), GOLD, [0, 0.88, 0]),
      ...Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2;
        return part(cone(0.045, 0.09), GOLD, [Math.sin(a) * 0.145, 0.97, Math.cos(a) * 0.145]);
      }),
      part(tube(0.028, 0.13), GOLD, [0, 1.04, 0]),
      part(tube(0.028, 0.08), GOLD, [0, 1.06, 0], [0, 0, Math.PI / 2]),
      // Bart: Bausche unter dem Mund.
      ...([[0, 0.45, 0.19, 0.085], [-0.09, 0.49, 0.17, 0.065], [0.09, 0.49, 0.17, 0.065], [0, 0.38, 0.19, 0.055]] as const).map(([x, y, z, r]) => part(ball(r), WHITE, [x, y, z])),
    ],
    face: face(0.69, 0.215),
    shoulder: [0.44, 0.19],
    right: (h) => [staff(h, GOLD, -0.08, 0.34), part(ball(0.075), GOLD, [h[0], h[1] + 0.42, h[2]])],
  }),
};

// ---------------------------------------------------------------------------------------------------------
// Bewegungen

const times = (values: unknown[], duration: number) => values.map((_, i) => (i / (values.length - 1)) * duration);
const vec = (name: string, keys: V3[], duration: number) => new THREE.VectorKeyframeTrack(name, times(keys, duration), keys.flat());
const turn = (name: string, keys: V3[], duration: number) =>
  new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, times(keys, duration), keys.flatMap((k) => new THREE.Quaternion().setFromEuler(new THREE.Euler(...k)).toArray()));

/** Alle Clips einer Figur; `rest` sind die Ruhelagen der verschobenen Knoten. */
function clips(rest: { footL: V3; footR: V3 }): THREE.AnimationClip[] {
  const O: V3 = [0, 0, 0];
  const ONE: V3 = [1, 1, 1];
  const up = (y: number, z = 0): V3 => [0, y, z];
  const step = (base: V3, y: number, z = 0): V3 => [base[0], base[1] + y, base[2] + z];
  const clip = (name: string, duration: number, tracks: THREE.KeyframeTrack[]) => new THREE.AnimationClip(name, duration, tracks);
  const eyes = (keys: number[], duration: number) => vec('Eyes.scale', keys.map((y) => [1, y, 1] as V3), duration);
  const feet = (duration: number) => [vec('FootL.position', [rest.footL, rest.footL], duration), vec('FootR.position', [rest.footR, rest.footR], duration)];
  const still = (duration: number) => [vec('Rig.position', [O, O], duration), turn('Rig', [O, O], duration), vec('Rig.scale', [ONE, ONE], duration)];

  // Ruhe: atmen, pendeln, zweimal blinzeln, einmal winken.
  const idle = clip('Idle', 5.2, [
    vec('Rig.position', [O, O], 5.2),
    turn('Rig', [O, [0, 0, 0.035], O, [0, 0, -0.035], O], 5.2),
    vec('Rig.scale', [ONE, [1.035, 0.955, 1.035], ONE, [1.035, 0.955, 1.035], ONE], 5.2),
    turn('ArmL', [O, [0, 0, -0.12], O, [0, 0, -0.12], O], 5.2),
    turn('ArmR', [O, [0, 0, 0.1], O, O, O, O, O, [0, 0, 1.0], [0, 0, 0.5], [0, 0, 1.0], O], 5.2),
    eyes([1, 1, 1, 1, 1, 1, 1, 0.08, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.08, 1, 1], 5.2),
    ...feet(5.2),
  ]);
  const walk = clip('Walk', 0.44, [
    vec('Rig.position', [O, up(0.11), O, up(0.11), O], 0.44),
    turn('Rig', [[0.08, 0, 0.11], [0.08, 0, 0], [0.08, 0, -0.11], [0.08, 0, 0], [0.08, 0, 0.11]], 0.44),
    vec('Rig.scale', [[1.06, 0.93, 1.06], [0.96, 1.06, 0.96], [1.06, 0.93, 1.06], [0.96, 1.06, 0.96], [1.06, 0.93, 1.06]], 0.44),
    turn('ArmL', [[0.7, 0, 0], O, [-0.7, 0, 0], O, [0.7, 0, 0]], 0.44),
    turn('ArmR', [[-0.5, 0, 0], O, [0.5, 0, 0], O, [-0.5, 0, 0]], 0.44),
    eyes([1, 1], 0.44),
    vec('FootL.position', [rest.footL, step(rest.footL, 0.1, 0.07), rest.footL, step(rest.footL, 0, -0.04), rest.footL], 0.44),
    vec('FootR.position', [rest.footR, step(rest.footR, 0, -0.04), rest.footR, step(rest.footR, 0.1, 0.07), rest.footR], 0.44),
  ]);
  const jump = clip('Jump', 0.75, [
    vec('Rig.position', [O, O, O, O, O, O], 0.75),
    turn('Rig', [O, [0.2, 0, 0], [-0.25, 0, 0], [-0.1, 0, 0], [0.15, 0, 0], O], 0.75),
    vec('Rig.scale', [ONE, [1.2, 0.72, 1.2], [0.86, 1.22, 0.86], ONE, [1.22, 0.74, 1.22], ONE], 0.75),
    turn('ArmL', [O, O, [0, 0, -2.2], [0, 0, -2.2], O, O], 0.75),
    turn('ArmR', [O, O, [0, 0, 2.2], [0, 0, 2.2], O, O], 0.75),
    eyes([1, 1], 0.75),
    ...feet(0.75),
  ]);
  const attack = (name: string, swing: number) =>
    clip(name, 1, [
      vec('Rig.position', [O, up(0, -0.1), up(0.14, 0.02), up(0, 0.26), up(0, 0.18), up(0.05, 0.02), O], 1),
      turn('Rig', [O, [-0.22, -0.4, 0], [-0.1, -0.5, 0], [0.34, 0.25, 0], [0.2, 0.1, 0], [-0.05, 0, 0], O], 1),
      vec('Rig.scale', [ONE, [1.08, 0.9, 1.08], [0.92, 1.12, 0.92], [1.12, 0.88, 1.12], [1, 1, 1], ONE, ONE], 1),
      turn('ArmR', [O, [-1.2 * swing, 0, 0.8], [-2.4 * swing, 0, 0.6], [1.5, 0, 0.2], [1.2, 0, 0.2], [0.3, 0, 0], O], 1),
      turn('ArmL', [O, [0.6, 0, -0.4], [0.8, 0, -0.5], [-0.8, 0, -0.3], [-0.5, 0, 0], O, O], 1),
      eyes([1, 1.25, 1.25, 0.5, 0.5, 1, 1], 1),
      ...feet(1),
    ]);
  const hit = clip('HitReact', 0.4, [
    vec('Rig.position', [O, up(0.05, -0.16), up(0, -0.1), O], 0.4),
    turn('Rig', [O, [-0.5, 0, 0.12], [-0.3, 0, -0.1], O], 0.4),
    vec('Rig.scale', [ONE, [0.85, 1.16, 0.85], [1.1, 0.9, 1.1], ONE], 0.4),
    turn('ArmL', [O, [0, 0, -2], [0, 0, -1.6], O], 0.4),
    turn('ArmR', [O, [0, 0, 2], [0, 0, 1.6], O], 0.4),
    eyes([1, 1.6, 1.5, 1], 0.4),
    ...feet(0.4),
  ]);
  const death = clip('Death', 1.1, [
    vec('Rig.position', [O, up(0.22), up(0.3), up(0.12), O, up(0.05), O], 1.1),
    turn('Rig', [O, [0, 2.1, 0.2], [0, 4.2, -0.2], [0, Math.PI * 2, 0], [-0.35, 0, 0], [-0.2, 0, 0], [-0.28, 0, 0]], 1.1),
    vec('Rig.scale', [ONE, [0.9, 1.1, 0.9], ONE, [0.9, 1.1, 0.9], [1.35, 0.62, 1.35], [0.95, 1.05, 0.95], [1.08, 0.92, 1.08]], 1.1),
    turn('ArmL', [O, [0, 0, -2], [0, 0, -1], [0, 0, -2], [0, 0, -0.3], [0, 0, -0.5], [0, 0, -0.2]], 1.1),
    turn('ArmR', [O, [0, 0, 2], [0, 0, 1], [0, 0, 2], [0, 0, 0.3], [0, 0, 0.5], [0, 0, 0.2]], 1.1),
    eyes([1, 1.4, 1, 0.6, 0.1, 0.1, 0.1], 1.1),
    ...feet(1.1),
  ]);
  const yes = clip('Yes', 0.9, [
    vec('Rig.position', [O, up(0.18), O, up(0.12), O], 0.9),
    turn('Rig', [O, [0, 0.35, 0], O, [0, -0.35, 0], O], 0.9),
    vec('Rig.scale', [[1.1, 0.9, 1.1], [0.93, 1.08, 0.93], [1.1, 0.9, 1.1], [0.95, 1.05, 0.95], [1.1, 0.9, 1.1]], 0.9),
    turn('ArmL', [[0, 0, -1.6], [0, 0, -2.5], [0, 0, -1.6], [0, 0, -2.5], [0, 0, -1.6]], 0.9),
    turn('ArmR', [[0, 0, 1.6], [0, 0, 2.5], [0, 0, 1.6], [0, 0, 2.5], [0, 0, 1.6]], 0.9),
    eyes([1, 0.3, 1, 0.3, 1], 0.9),
    ...feet(0.9),
  ]);
  const no = clip('No', 1.4, [
    ...still(1.4).slice(0, 1),
    turn('Rig', [O, [0.25, 0.4, 0], [0.25, -0.4, 0], [0.25, 0.4, 0], [0.25, -0.4, 0], [0.25, 0, 0]], 1.4),
    vec('Rig.scale', [ONE, [1.05, 0.93, 1.05]], 1.4),
    turn('ArmL', [O, O], 1.4),
    turn('ArmR', [O, O], 1.4),
    eyes([1, 0.5], 1.4),
    ...feet(1.4),
  ]);
  return [idle, walk, jump, attack('Punch', 1), attack('Weapon', 1.15), hit, death, yes, no];
}

/** Baut eine Figur: Wurzel mit `Rig` (Körper, Augen, Arme, Füße), dazu alle Clips. Blick nach +z. */
export function buildStickerFigure(type: PieceType, white: boolean, colors: { body: string; accent: string }): { scene: THREE.Group; animations: THREE.AnimationClip[] } {
  const c = { body: colors.body, accent: colors.accent };
  const design = DESIGNS[type](c);
  const scene = new THREE.Group();
  scene.name = `sticker-${type}-${white ? 'w' : 'b'}`;
  const rig = new THREE.Group();
  rig.name = 'Rig';
  scene.add(rig);
  rig.add(node('Body', [...design.body, ...design.face.rest], [0, 0, 0], { ink: true, rim: true }));
  rig.add(node('Eyes', design.face.eyes, design.face.pivot, {}));
  const [sy, sx] = design.shoulder;
  for (const side of [-1, 1] as const) {
    const shoulder: V3 = [side * sx, sy, 0.02];
    const hand: V3 = [side * (sx + 0.15), sy - 0.07, 0.11];
    const from = new THREE.Vector3(...shoulder);
    const to = new THREE.Vector3(...hand);
    const length = from.distanceTo(to);
    const angle = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()));
    const prop = side > 0 ? design.right : design.left;
    const arm = [
      part(tube(0.036, length), c.body, from.clone().lerp(to, 0.5).toArray() as V3, [angle.x, angle.y, angle.z]),
      part(ball(0.058), c.body, hand),
      ...(prop?.(hand) ?? []),
    ];
    rig.add(node(side < 0 ? 'ArmL' : 'ArmR', arm, shoulder));
  }
  const footL: V3 = [-0.12, 0.085, 0.07];
  const footR: V3 = [0.12, 0.085, 0.07];
  for (const [name, at] of [['FootL', footL], ['FootR', footR]] as const) {
    rig.add(node(name, [part(ball(0.1), c.accent, at, [0, 0, 0], [1, 0.62, 1.35])], at));
  }
  return { scene, animations: clips({ footL, footR }) };
}
