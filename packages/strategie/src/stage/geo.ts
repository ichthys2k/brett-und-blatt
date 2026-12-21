import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Euler,
  ExtrudeGeometry,
  LatheGeometry,
  Matrix3,
  Matrix4,
  Quaternion,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three';

/*
 * Baukasten für Figuren, Gebäude und kleine Dinge: Grundkörper sammeln, einfärben, zu EINEM Netz verschmelzen.
 * Je Ecke: `color` (linear), `aMask` (1 = Teamfarbe mal `color`), `aMove` (Bewegungsart, siehe `MOVE`) und `aPivot`
 * (Drehpunkt dazu). Die Bewegung selbst rechnet der Vertex-Shader in `material.ts`.
 */

/** Bewegungsarten einzelner Teile. */
export const MOVE = {
  none: 0,
  footL: 1,
  footR: 2,
  /** Hand mit Werkzeug: schwingt beim Arbeiten. */
  tool: 3,
  /** Freie Hand: pendelt beim Gehen, hebt sich beim Arbeiten. */
  hand: 4,
  /** Rad: dreht sich um die Querachse. */
  wheel: 5,
  /** Tuch: weht, stärker mit dem Abstand vom Drehpunkt in x. */
  cloth: 6,
  /** Windflügel: drehen sich um die z-Achse. */
  sails: 7,
  /** Weiches Anhängsel (Bommel, Schalende): wippt. */
  soft: 8,
  /** Wasserstrahl: pulsiert. */
  jet: 9,
  /** Atmet ruhig. */
  breathe: 10,
  /** Flamme: flackert. */
  flame: 11,
} as const;
export type MoveId = (typeof MOVE)[keyof typeof MOVE];

export type Vec3 = readonly [number, number, number];

export interface Place {
  at?: Vec3;
  rot?: Vec3;
  scale?: Vec3 | number;
}

/** Farbe eines Teils: Hexfarbe oder Teamfarbe (Zahl = Helligkeit, 1 = voll, über 1 heller zu Weiß hin). */
export type Paint = string | { team: number };
export const TEAM: Paint = { team: 1 };
export const TEAM_DARK: Paint = { team: 0.66 };
export const TEAM_LIGHT: Paint = { team: 1.35 };

const tmpColor = new Color();

export class GeoBuilder {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private mask: number[] = [];
  private move: number[] = [];
  private pivot: number[] = [];
  private idx: number[] = [];
  private moveId: MoveId = MOVE.none;
  private movePivot: Vec3 = [0, 0, 0];
  private frame = new Matrix4();

  /** `detail` unter 1 macht alle Rundungen gröber (kleine Figuren brauchen weniger Dreiecke). */
  constructor(private readonly detail = 1) {}

  private seg(n: number, min = 3): number {
    return Math.max(min, Math.round(n * this.detail));
  }

  /** Teile in `draw` bekommen diese Bewegung mit Drehpunkt (im Raum der Figur). */
  moving(id: MoveId, pivot: Vec3, draw: () => void): this {
    const oldId = this.moveId;
    const oldPivot = this.movePivot;
    this.moveId = id;
    const p = new Vector3(...pivot).applyMatrix4(this.frame);
    this.movePivot = [p.x, p.y, p.z];
    draw();
    this.moveId = oldId;
    this.movePivot = oldPivot;
    return this;
  }

  /** Teile in `draw` stehen in einem verschobenen, gedrehten oder skalierten Raum. */
  group(place: Place, draw: () => void): this {
    const old = this.frame;
    this.frame = old.clone().multiply(matrixOf(place));
    draw();
    this.frame = old;
    return this;
  }

  add(geo: BufferGeometry, paint: Paint, place: Place = {}): this {
    const m = this.frame.clone().multiply(matrixOf(place));
    const n = new Matrix3().getNormalMatrix(m);
    const p = geo.getAttribute('position');
    const q = geo.getAttribute('normal');
    const base = this.pos.length / 3;
    const v = new Vector3();
    let mask = 0;
    if (typeof paint === 'string') tmpColor.set(paint);
    else {
      mask = paint.team > 1 ? 2 - paint.team : 1;
      const f = Math.min(1, paint.team);
      tmpColor.setRGB(f, f, f);
    }
    for (let i = 0; i < p.count; i += 1) {
      v.fromBufferAttribute(p, i).applyMatrix4(m);
      this.pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(q, i).applyMatrix3(n).normalize();
      this.nor.push(v.x, v.y, v.z);
      this.col.push(tmpColor.r, tmpColor.g, tmpColor.b);
      this.mask.push(mask);
      this.move.push(this.moveId);
      this.pivot.push(...this.movePivot);
    }
    const flip = m.determinant() < 0;
    const index = geo.getIndex();
    const count = index ? index.count : p.count;
    for (let i = 0; i < count; i += 3) {
      const a = (index ? index.getX(i) : i) + base;
      const b = (index ? index.getX(i + 1) : i + 1) + base;
      const c = (index ? index.getX(i + 2) : i + 2) + base;
      // Entartete Dreiecke (Pole der Drehkörper) fallen weg.
      if (samePoint(this.pos, a, b) || samePoint(this.pos, b, c) || samePoint(this.pos, a, c)) continue;
      if (flip) this.idx.push(a, c, b);
      else this.idx.push(a, b, c);
    }
    geo.dispose();
    return this;
  }

  ball(r: number, paint: Paint, place?: Place, seg = 10, rings = 7): this {
    return this.add(new SphereGeometry(r, this.seg(seg, 4), this.seg(rings, 2)), paint, place);
  }

  /** Halbkugel, offen nach unten. */
  dome(r: number, paint: Paint, place?: Place, seg = 12, rings = 4): this {
    return this.add(new SphereGeometry(r, this.seg(seg, 5), rings, 0, Math.PI * 2, 0, Math.PI / 2), paint, place);
  }

  box(w: number, h: number, d: number, paint: Paint, place?: Place): this {
    return this.add(new BoxGeometry(w, h, d), paint, place);
  }

  tube(rTop: number, rBottom: number, h: number, paint: Paint, place?: Place, seg = 10, open = false): this {
    return this.add(new CylinderGeometry(rTop, rBottom, h, seg <= 4 ? seg : this.seg(seg, 5), 1, open), paint, place);
  }

  ring(r: number, thick: number, paint: Paint, place?: Place, seg = 12, tubeSeg = 5, arc = Math.PI * 2): this {
    return this.add(new TorusGeometry(r, thick, this.seg(tubeSeg), this.seg(seg), arc), paint, place);
  }

  /** Drehkörper aus Punkten [Radius, Höhe] von unten nach oben. */
  lathe(points: readonly (readonly [number, number])[], paint: Paint, place?: Place, seg = 12): this {
    return this.add(new LatheGeometry(points.map(([r, y]) => new Vector2(r, y)), seg <= 4 ? seg : this.seg(seg, 6)), paint, place);
  }

  /** Umriss in x/y mit Dicke in z (mittig). */
  slab(shape: Shape, depth: number, paint: Paint, place: Place = {}, bevel = 0, curve = 4): this {
    const geo = new ExtrudeGeometry(shape, {
      depth: Math.max(0.001, depth - bevel * 2),
      bevelEnabled: bevel > 0,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 1,
      curveSegments: curve,
    });
    geo.translate(0, 0, -Math.max(0.001, depth - bevel * 2) / 2);
    return this.add(geo, paint, place);
  }

  /** Flache Kuppe mit Wölbung nach +z (Augen, Bäckchen). */
  cap(r: number, paint: Paint, place: Place = {}, seg = 10, rings = 2): this {
    const geo = new SphereGeometry(r, seg, rings, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2);
    return this.add(geo, paint, place);
  }

  /** Großes, glänzendes Auge; `at` ist die Mitte, `rot` dreht die Blickrichtung (Standard +z). */
  eye(at: Vec3, r: number, rot: Vec3 = [0, 0, 0], look: Vec3 = [0, 0, 0]): this {
    return this.group({ at, rot }, () => {
      this.cap(r, '#ffffff', { scale: [0.88, 1.12, 0.45] }, 11, 2);
      this.cap(r * 0.68, '#1d2030', { at: [look[0] * r, look[1] * r, r * 0.26], scale: [0.9, 1.15, 0.42] }, 10, 2);
      this.cap(r * 0.24, '#ffffff', { at: [look[0] * r + r * 0.2, look[1] * r + r * 0.3, r * 0.47], scale: [1, 1, 0.5] }, 6, 1);
    });
  }

  get triangles(): number {
    return this.idx.length / 3;
  }

  build(): BufferGeometry {
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    geo.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3));
    geo.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3));
    geo.setAttribute('aMask', new BufferAttribute(new Float32Array(this.mask), 1));
    geo.setAttribute('aMove', new BufferAttribute(new Float32Array(this.move), 1));
    geo.setAttribute('aPivot', new BufferAttribute(new Float32Array(this.pivot), 3));
    geo.setIndex(this.idx);
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    return geo;
  }
}

function samePoint(pos: number[], a: number, b: number): boolean {
  return Math.abs(pos[a * 3]! - pos[b * 3]!) + Math.abs(pos[a * 3 + 1]! - pos[b * 3 + 1]!) + Math.abs(pos[a * 3 + 2]! - pos[b * 3 + 2]!) < 1e-6;
}

function matrixOf(p: Place): Matrix4 {
  const s = p.scale ?? 1;
  const r = p.rot ?? [0, 0, 0];
  return new Matrix4().compose(
    new Vector3(...(p.at ?? [0, 0, 0])),
    new Quaternion().setFromEuler(new Euler(r[0], r[1], r[2])),
    typeof s === 'number' ? new Vector3(s, s, s) : new Vector3(...s),
  );
}

// Umrisse

export function roundRect(w: number, h: number, r: number): Shape {
  const s = new Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/** Herz, etwa `size` hoch und breit, Mitte im Ursprung. */
export function heartShape(size: number): Shape {
  const k = size / 2;
  const s = new Shape();
  s.moveTo(0, -k);
  s.bezierCurveTo(-k * 1.5, -k * 0.05, -k * 1.05, k * 1.05, 0, k * 0.45);
  s.bezierCurveTo(k * 1.05, k * 1.05, k * 1.5, -k * 0.05, 0, -k);
  return s;
}

export function starShape(points: number, outer: number, inner: number): Shape {
  const s = new Shape();
  for (let i = 0; i < points * 2; i += 1) {
    const a = Math.PI / 2 + (i * Math.PI) / points;
    const r = i % 2 ? inner : outer;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  return s;
}

export function diamondShape(w: number, h: number): Shape {
  const s = new Shape();
  s.moveTo(0, -h / 2);
  s.lineTo(w / 2, 0);
  s.lineTo(0, h / 2);
  s.lineTo(-w / 2, 0);
  s.closePath();
  return s;
}

/** Vieleck aus Punkten. */
export function polyShape(points: readonly (readonly [number, number])[]): Shape {
  const s = new Shape();
  points.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  return s;
}
