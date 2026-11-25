import { BoxGeometry, BufferGeometry, CylinderGeometry, DodecahedronGeometry, Float32BufferAttribute, IcosahedronGeometry, OctahedronGeometry, Quaternion, SphereGeometry, TetrahedronGeometry, Vector3 } from 'three';

/*
 * Formen der Würfel (#811): Körper, Beschriftung und für jeden Wert die Richtung, die nach dem Wurf oben liegt.
 * Ohne Browser nutzbar (nur three-Mathematik), damit die Tests jede Seite prüfen können.
 *
 * Gegenüberliegende Seiten ergeben wie bei echten Würfeln zusammen n + 1. Der W4 zeigt den Wert an der oberen Ecke,
 * alle anderen auf der oberen Seite. Prozentwürfel (W100) sind zwei W10: Zehner `00`–`90` und Einer `0`–`9`.
 */

export type LabelStyle = 'number' | 'pips';

export interface LabelSpot {
  text: string;
  style: LabelStyle;
  /** Mitte der Beschriftung auf der Oberfläche (Würfelkoordinaten). */
  position: Vector3;
  /** Nach außen. */
  normal: Vector3;
  /** Oberkante der Schrift (senkrecht zu `normal`). */
  up: Vector3;
  /** Kantenlänge der Beschriftungsfläche. */
  size: number;
  /** Wird bei jedem Wurf auf den geworfenen Wert gesetzt (Kugel für ungewöhnliche Seitenzahlen). */
  dynamic?: boolean;
}

export interface FaceTarget {
  /** Diese Richtung zeigt nach dem Wurf nach oben (+Y). */
  dir: Vector3;
  /** Diese Richtung zeigt nach dem Wurf vom Betrachter weg (−Z), damit die Zahl aufrecht steht. */
  up: Vector3;
}

export type DieFaces = 'standard' | 'percent-tens' | 'percent-ones';

export interface DieShape {
  sides: number;
  faces: DieFaces;
  geometry: BufferGeometry;
  labels: LabelSpot[];
  /** Mögliche Lagen je Wert (1 … sides). */
  targets: Record<number, FaceTarget[]>;
  /** Radius der umschließenden Kugel. */
  radius: number;
}

export { SHAPED_SIDES } from './light';

const EPS = 1e-4;

interface RawFace {
  normal: Vector3;
  center: Vector3;
  vertices: Vector3[];
}

/** Fasst die Dreiecke einer nicht indizierten Geometrie zu ebenen Seiten zusammen. */
export function groupFaces(geometry: BufferGeometry): RawFace[] {
  const pos = geometry.getAttribute('position');
  const faces: RawFace[] = [];
  for (let i = 0; i < pos.count; i += 3) {
    const a = new Vector3().fromBufferAttribute(pos, i);
    const b = new Vector3().fromBufferAttribute(pos, i + 1);
    const c = new Vector3().fromBufferAttribute(pos, i + 2);
    const n = new Vector3().subVectors(b, a).cross(new Vector3().subVectors(c, a)).normalize();
    let face = faces.find((f) => f.normal.distanceTo(n) < 1e-3);
    if (!face) {
      face = { normal: n, center: new Vector3(), vertices: [] };
      faces.push(face);
    }
    for (const v of [a, b, c]) if (!face.vertices.some((w) => w.distanceTo(v) < EPS)) face.vertices.push(v);
  }
  for (const f of faces) {
    f.center.set(0, 0, 0);
    for (const v of f.vertices) f.center.add(v);
    f.center.divideScalar(f.vertices.length);
  }
  return faces;
}

const projectOnPlane = (v: Vector3, n: Vector3) => v.clone().sub(n.clone().multiplyScalar(v.dot(n))).normalize();

/** Verteilt 1 … n so, dass gegenüberliegende Seiten n + 1 ergeben (falls es Gegenseiten gibt). */
function pairValues(faces: RawFace[]): number[] {
  const n = faces.length;
  const values = new Array<number>(n).fill(0);
  let low = 1;
  // Feste Reihenfolge: nach Höhe, dann Winkel – so ist die Verteilung bei jedem Laden gleich.
  const order = faces.map((_, i) => i).sort((i, j) => faces[j]!.normal.y - faces[i]!.normal.y || Math.atan2(faces[i]!.normal.z, faces[i]!.normal.x) - Math.atan2(faces[j]!.normal.z, faces[j]!.normal.x));
  for (const i of order) {
    if (values[i]) continue;
    const opposite = faces.findIndex((f, j) => j !== i && !values[j] && f.normal.distanceTo(faces[i]!.normal.clone().negate()) < 1e-3);
    values[i] = low;
    if (opposite >= 0) values[opposite] = n + 1 - low;
    low++;
  }
  return values;
}

/** Größe der Beschriftung: Inkreis der Seite, etwas verkleinert. */
function labelSize(face: RawFace, scale: number): number {
  let r = Infinity;
  const vs = face.vertices;
  // Abstand der Mitte zur nächsten Kante (Seiten sind konvex; Ecken liegen der Reihe nach um die Mitte).
  const sorted = [...vs].sort((a, b) => angleAround(face, a) - angleAround(face, b));
  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i]!;
    const b = sorted[(i + 1) % sorted.length]!;
    const ab = new Vector3().subVectors(b, a);
    const t = Math.max(0, Math.min(1, new Vector3().subVectors(face.center, a).dot(ab) / ab.lengthSq()));
    r = Math.min(r, a.clone().add(ab.multiplyScalar(t)).distanceTo(face.center));
  }
  return 2 * r * scale;
}

function angleAround(face: RawFace, v: Vector3): number {
  const n = face.normal;
  const ref = projectOnPlane(new Vector3().subVectors(face.vertices[0]!, face.center), n);
  const side = new Vector3().crossVectors(n, ref);
  const d = new Vector3().subVectors(v, face.center);
  return Math.atan2(d.dot(side), d.dot(ref));
}

function radiusOf(geometry: BufferGeometry): number {
  geometry.computeBoundingSphere();
  return geometry.boundingSphere!.radius;
}

function labelText(value: number, sides: number, faces: DieFaces): string {
  if (faces === 'percent-tens') return value === 10 ? '00' : `${value}0`;
  if (faces === 'percent-ones') return String(value % 10);
  // 6 und 9 bekommen einen Punkt, damit man sie unterscheiden kann.
  if (sides >= 8 && (value === 6 || value === 9)) return `${value}.`;
  return String(value);
}

/** Seiten-Würfel: jede Seite trägt einen Wert, `up` zeigt zur Ecke bzw. Kante, an der die Zahl oben steht. */
function faceDie(geometry: BufferGeometry, sides: number, faces: DieFaces, opts: { scale: number; upOf: (f: RawFace) => Vector3; valueMap?: (v: number) => number; style?: LabelStyle }): DieShape {
  const raw = groupFaces(geometry);
  const values = pairValues(raw);
  const labels: LabelSpot[] = [];
  const targets: Record<number, FaceTarget[]> = {};
  raw.forEach((f, i) => {
    const value = opts.valueMap ? opts.valueMap(values[i]!) : values[i]!;
    const up = opts.upOf(f);
    labels.push({ text: opts.style === 'pips' ? String(value) : labelText(value, sides, faces), style: opts.style ?? 'number', position: f.center.clone(), normal: f.normal.clone(), up, size: labelSize(f, opts.scale) });
    (targets[value] ??= []).push({ dir: f.normal.clone(), up });
  });
  return { sides, faces, geometry, labels, targets, radius: radiusOf(geometry) };
}

const toVertex = (f: RawFace) => projectOnPlane(new Vector3().subVectors(f.vertices[0]!, f.center), f.normal);

/** Fünfeckiges Trapezoeder (W10): zehn Drachenvierecke, zwei Spitzen. */
export function trapezohedronGeometry(radius = 1): BufferGeometry {
  const a = 0.105;
  const cos36 = Math.cos(Math.PI / 5);
  const h = (a * (1 + cos36)) / (1 - cos36);
  const top = new Vector3(0, h, 0);
  const bottom = new Vector3(0, -h, 0);
  const ring = (k: number, y: number) => new Vector3(Math.cos((k * Math.PI) / 5), y, Math.sin((k * Math.PI) / 5));
  const U = (i: number) => ring(2 * (i % 5), a);
  const L = (i: number) => ring(2 * (i % 5) + 1, -a);
  const tris: Vector3[][] = [];
  for (let i = 0; i < 5; i++) {
    tris.push([top, U(i), L(i)], [top, L(i), U(i + 1)]);
    tris.push([bottom, L(i), U(i + 1)], [bottom, U(i + 1), L(i + 1)]);
  }
  const scale = radius / h;
  const arr: number[] = [];
  const uv: number[] = [];
  for (const t of tris) {
    const [p, q, r] = t.map((v) => v.clone().multiplyScalar(scale)) as [Vector3, Vector3, Vector3];
    const n = new Vector3().subVectors(q, p).cross(new Vector3().subVectors(r, p));
    const c = new Vector3().add(p).add(q).add(r);
    const ordered = n.dot(c) >= 0 ? [p, q, r] : [p, r, q];
    for (const v of ordered) {
      arr.push(v.x, v.y, v.z);
      uv.push(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(arr, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

function d4(): DieShape {
  const geometry = new TetrahedronGeometry(1.15);
  geometry.computeVertexNormals();
  const raw = groupFaces(geometry);
  const corners: Vector3[] = [];
  for (const f of raw) for (const v of f.vertices) if (!corners.some((w) => w.distanceTo(v) < EPS)) corners.push(v);
  const labels: LabelSpot[] = [];
  const targets: Record<number, FaceTarget[]> = {};
  corners.forEach((corner, i) => {
    const value = i + 1;
    const dir = corner.clone().normalize();
    for (const f of raw) {
      if (!f.vertices.some((v) => v.distanceTo(corner) < EPS)) continue;
      // Die Zahl steht nahe der Ecke, ihre Oberkante zeigt zur Ecke.
      const up = projectOnPlane(new Vector3().subVectors(corner, f.center), f.normal);
      const position = f.center.clone().lerp(corner, 0.5);
      labels.push({ text: String(value), style: 'number', position, normal: f.normal.clone(), up, size: labelSize(f, 0.55) });
      // Beim W4 liegt die Ecke oben; `up` zielt auf eine Seite, damit eine Fläche zum Betrachter zeigt.
      const faceDir = projectOnPlane(f.center.clone(), dir).negate();
      (targets[value] ??= []).push({ dir, up: faceDir });
    }
  });
  return { sides: 4, faces: 'standard', geometry, labels, targets, radius: radiusOf(geometry) };
}

function d2(): DieShape {
  const geometry = new CylinderGeometry(0.85, 0.85, 0.16, 40, 1).toNonIndexed();
  geometry.computeVertexNormals();
  const up = new Vector3(0, 0, -1);
  const labels: LabelSpot[] = [
    { text: '1', style: 'number', position: new Vector3(0, 0.08, 0), normal: new Vector3(0, 1, 0), up, size: 1.1 },
    { text: '2', style: 'number', position: new Vector3(0, -0.08, 0), normal: new Vector3(0, -1, 0), up, size: 1.1 },
  ];
  return { sides: 2, faces: 'standard', geometry, labels, targets: { 1: [{ dir: new Vector3(0, 1, 0), up }], 2: [{ dir: new Vector3(0, -1, 0), up }] }, radius: radiusOf(geometry) };
}

function cubeUp(f: RawFace): Vector3 {
  const n = f.normal;
  return Math.abs(n.y) > 0.5 ? new Vector3(0, 0, -1) : new Vector3(0, 1, 0);
}

function sphere(sides: number): DieShape {
  const geometry = new SphereGeometry(0.8, 32, 20).toNonIndexed();
  geometry.computeVertexNormals();
  const up = new Vector3(0, 0, -1);
  const dir = new Vector3(0, 1, 0);
  const targets: Record<number, FaceTarget[]> = {};
  for (let v = 1; v <= sides; v++) targets[v] = [{ dir, up }];
  return { sides, faces: 'standard', geometry, labels: [{ text: '?', style: 'number', position: new Vector3(0, 0.8, 0), normal: dir, up, size: 0.95, dynamic: true }], targets, radius: 0.8 };
}

/** Baut den Körper für einen Würfel. Prozentwürfel sind W10 mit eigener Beschriftung. */
export function buildDieShape(sides: number, faces: DieFaces = 'standard'): DieShape {
  if (faces !== 'standard') return faceDie(trapezohedronGeometry(1), 10, faces, { scale: 0.8, upOf: (f) => projectOnPlane(new Vector3(0, Math.sign(f.normal.y), 0), f.normal) });
  switch (sides) {
    case 2:
      return d2();
    case 3:
      return faceDie(new BoxGeometry(1.2, 1.2, 1.2).toNonIndexed(), 3, faces, { scale: 0.85, upOf: cubeUp, valueMap: (v) => ((v - 1) % 3) + 1 });
    case 4:
      return d4();
    case 6:
      return faceDie(new BoxGeometry(1.2, 1.2, 1.2).toNonIndexed(), 6, faces, { scale: 0.9, upOf: cubeUp, style: 'pips' });
    case 8:
      return faceDie(new OctahedronGeometry(0.95), 8, faces, { scale: 0.95, upOf: toVertex });
    case 10:
      return faceDie(trapezohedronGeometry(1), 10, faces, { scale: 0.8, upOf: (f) => projectOnPlane(new Vector3(0, Math.sign(f.normal.y), 0), f.normal) });
    case 12:
      return faceDie(new DodecahedronGeometry(0.9), 12, faces, { scale: 0.85, upOf: toVertex });
    case 20:
      return faceDie(new IcosahedronGeometry(0.95), 20, faces, { scale: 0.95, upOf: toVertex });
    default:
      return sphere(sides);
  }
}

/**
 * Lage, in der `value` oben liegt und die Zahl aufrecht zum Betrachter steht; `yawJitter` dreht leicht um die
 * Hochachse (Bogenmaß), `pick` wählt bei mehreren Möglichkeiten (W3) eine aus.
 */
export function restingQuaternion(shape: DieShape, value: number, yawJitter = 0, pick = 0): Quaternion {
  const options = shape.targets[value];
  if (!options || options.length === 0) throw new Error(`W${shape.sides} hat keinen Wert ${value}`);
  const target = options[Math.abs(Math.floor(pick)) % options.length]!;
  const q1 = new Quaternion().setFromUnitVectors(target.dir.clone().normalize(), new Vector3(0, 1, 0));
  const up = target.up.clone().applyQuaternion(q1);
  up.y = 0;
  let yaw = 0;
  if (up.lengthSq() > 1e-6) {
    up.normalize();
    // Drehung um +Y, die `up` auf −Z bringt.
    yaw = Math.atan2(up.x, -up.z);
  }
  const q2 = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw + yawJitter);
  return q2.multiply(q1);
}

/** Höhe des Mittelpunkts über dem Tisch, wenn der Würfel in Lage `q` ruht. */
export function restHeight(shape: DieShape, q: Quaternion): number {
  const pos = shape.geometry.getAttribute('position');
  let minY = Infinity;
  const v = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyQuaternion(q);
    if (v.y < minY) minY = v.y;
  }
  return -minY;
}

export { percentDice } from './light';
