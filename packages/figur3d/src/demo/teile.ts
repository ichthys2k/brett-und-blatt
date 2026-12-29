/*
 * Baukasten der Stil-Demos: Formen werden je Gelenk gesammelt und am Ende zu einem Netz mit Vertexfarben verschmolzen
 * (ein Zeichenaufruf je Gelenk, dazu einer für die Kontur), damit die Demos auch auf schwachen Geräten laufen.
 */
import {
  BackSide, BoxGeometry, BufferAttribute, BufferGeometry, CapsuleGeometry, Color, ConeGeometry, CylinderGeometry, DataTexture, DoubleSide,
  Euler, Group, Matrix4, Mesh, MeshLambertMaterial, MeshToonMaterial, NearestFilter, Quaternion, RedFormat, ShaderMaterial, SphereGeometry,
  TorusGeometry, Vector3, type Material,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { DemoStyle } from './stile';

export const INK = '#1d1524';

export interface Put {
  at?: readonly [number, number, number];
  rot?: readonly [number, number, number];
  scale?: readonly [number, number, number];
  /** Ohne Kontur (flache Zierde). */
  bare?: boolean;
}

export class Kit {
  private readonly pieces = new Map<Group, { inked: BufferGeometry[]; bare: BufferGeometry[] }>();
  private readonly materials: Material[] = [];
  private readonly geometries: BufferGeometry[] = [];
  private gradient: DataTexture | null = null;

  constructor(readonly style: DemoStyle) {}

  private detail(n: number): number {
    return this.style.facet ? Math.max(5, Math.round(n / 3.2)) : n;
  }

  ball(): BufferGeometry {
    return new SphereGeometry(1, this.detail(22), this.detail(16));
  }

  /** Kugel bzw. Ei mit den Halbmessern `r`. */
  egg(joint: Group, color: string, r: readonly [number, number, number], put: Put = {}): void {
    this.add(joint, color, this.ball().scale(r[0], r[1], r[2]), put);
  }

  /** Kapsel von oben nach unten, Mitte in `at`. */
  capsule(joint: Group, color: string, radius: number, length: number, put: Put = {}): void {
    this.add(joint, color, new CapsuleGeometry(radius, Math.max(0.01, length), this.detail(8), this.detail(14)), put);
  }

  /** Kegelstumpf (Rumpf, Rock, Hut). */
  tube(joint: Group, color: string, top: number, bottom: number, height: number, put: Put = {}): void {
    this.add(joint, color, new CylinderGeometry(top, bottom, height, this.detail(22)), put);
  }

  cone(joint: Group, color: string, radius: number, height: number, put: Put = {}): void {
    this.add(joint, color, new ConeGeometry(radius, height, this.detail(18)), put);
  }

  box(joint: Group, color: string, size: readonly [number, number, number], put: Put = {}): void {
    this.add(joint, color, new BoxGeometry(size[0], size[1], size[2]), put);
  }

  ring(joint: Group, color: string, radius: number, tube: number, put: Put = {}): void {
    this.add(joint, color, new TorusGeometry(radius, tube, this.detail(8), this.detail(24)), put);
  }

  add(joint: Group, color: string, geometry: BufferGeometry, put: Put = {}): void {
    const m = new Matrix4().compose(
      new Vector3(...(put.at ?? [0, 0, 0])),
      new Quaternion().setFromEuler(new Euler(...(put.rot ?? [0, 0, 0]))),
      new Vector3(...(put.scale ?? [1, 1, 1])),
    );
    geometry.applyMatrix4(m);
    geometry.deleteAttribute('uv');
    const c = new Color(color);
    const count = geometry.getAttribute('position').count;
    const data = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) data.set([c.r, c.g, c.b], i * 3);
    geometry.setAttribute('color', new BufferAttribute(data, 3));
    let entry = this.pieces.get(joint);
    if (!entry) this.pieces.set(joint, (entry = { inked: [], bare: [] }));
    (put.bare ? entry.bare : entry.inked).push(geometry);
  }

  private hull(width: number, color: string, back = 0): ShaderMaterial {
    const material = new ShaderMaterial({
      side: BackSide,
      uniforms: { c: { value: new Color(color) }, w: { value: width }, b: { value: back } },
      vertexShader: 'uniform float w; uniform float b; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); vec3 n = normalize(normalMatrix*normal); float s = length(modelViewMatrix[0].xyz); mv.xyz += n*w*s; gl_Position = projectionMatrix*mv; vec4 q = projectionMatrix*vec4(mv.xy, mv.z-b*s, 1.); gl_Position.z = q.z/q.w*gl_Position.w; }',
      fragmentShader: 'uniform vec3 c; void main(){ gl_FragColor = vec4(c,1.); \n#include <colorspace_fragment>\n }',
    });
    this.materials.push(material);
    return material;
  }

  /** Verschmilzt je Gelenk und hängt die Netze ein. */
  build(): void {
    const { toon, ink, rim, facet } = this.style;
    let surface: Material;
    if (toon) {
      this.gradient = new DataTexture(new Uint8Array(toon), toon.length, 1, RedFormat);
      this.gradient.minFilter = this.gradient.magFilter = NearestFilter;
      this.gradient.needsUpdate = true;
      const material = new MeshToonMaterial({ vertexColors: true, gradientMap: this.gradient, side: DoubleSide });
      // Flache Flächen für den kantigen Stil (MeshToonMaterial kennt `flatShading` nicht in den Typen).
      (material as MeshToonMaterial & { flatShading: boolean }).flatShading = facet;
      surface = material;
    } else surface = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
    this.materials.push(surface);
    const inkMaterial = ink > 0 ? this.hull(ink, INK) : null;
    const rimMaterial = rim > 0 ? this.hull(rim, '#ffffff', 1.2) : null;
    for (const [joint, { inked, bare }] of this.pieces) {
      for (const [list, outlined] of [[inked, true], [bare, false]] as const) {
        if (!list.length) continue;
        const merged = mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)));
        for (const g of list) g.dispose();
        if (!merged) continue;
        this.geometries.push(merged);
        const mesh = new Mesh(merged, surface);
        mesh.name = `${joint.name}.netz`;
        joint.add(mesh);
        if (!outlined) continue;
        for (const hull of [inkMaterial, rimMaterial]) {
          if (!hull) continue;
          const line = new Mesh(merged, hull);
          line.name = `${joint.name}.umriss`;
          joint.add(line);
        }
      }
    }
    this.pieces.clear();
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    this.gradient?.dispose();
  }
}

export function joint(parent: Group, name: string, x = 0, y = 0, z = 0): Group {
  const g = new Group();
  g.name = name;
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
