/*
 * Baukasten der gezeichneten Stile: Formen werden je Gelenk gesammelt und am Ende zu EINEM Haut-Netz mit Vertexfarben
 * verschmolzen (jeder Eckpunkt hängt ganz an seinem Gelenk). Eine Figur kostet so nur Fläche, Kontur, Sticker-Rand
 * und Gesicht als Zeichenaufrufe.
 */
import {
  BackSide, BoxGeometry, BufferAttribute, BufferGeometry, CapsuleGeometry, Color, ConeGeometry, CylinderGeometry, DataTexture, DoubleSide,
  Euler, Group, Matrix3, Matrix4, MeshToonMaterial, NearestFilter, Quaternion, RedFormat, ShaderMaterial, Skeleton, SkinnedMesh, SphereGeometry,
  TorusGeometry, Uint16BufferAttribute, Vector3, type Bone, type Material,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { DrawnStyle } from './stile';

export const INK = '#1d1524';

/** So viel größer als in Ruhe darf eine Figur in ihrer Haltung werden (Sprung, ausgestreckte Arme, Liegen). */
const HALTUNG = 2;

export interface Put {
  at?: readonly [number, number, number];
  rot?: readonly [number, number, number];
  scale?: readonly [number, number, number];
  /** Ohne Kontur (flache Zierde). */
  bare?: boolean;
}

/**
 * Gemittelte Normale je Ort für die Kontur: Mit den Normalen der Fläche stünden an Kegelspitzen und Kanten
 * Strahlen bzw. Lücken im Sticker-Rand.
 */
export function smoothNormals(geometry: BufferGeometry): void {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const sums = new Map<string, Vector3>();
  const keys: string[] = [];
  for (let i = 0; i < position.count; i += 1) {
    const key = `${Math.round(position.getX(i) * 1e4)},${Math.round(position.getY(i) * 1e4)},${Math.round(position.getZ(i) * 1e4)}`;
    keys.push(key);
    let sum = sums.get(key);
    if (!sum) sums.set(key, (sum = new Vector3()));
    sum.x += normal.getX(i);
    sum.y += normal.getY(i);
    sum.z += normal.getZ(i);
  }
  const data = new Float32Array(position.count * 3);
  keys.forEach((key, i) => {
    const sum = sums.get(key)!.clone().normalize();
    data.set([sum.x, sum.y, sum.z], i * 3);
  });
  geometry.setAttribute('outline', new BufferAttribute(data, 3));
}

export class Kit {
  private readonly pieces = new Map<Group, { inked: BufferGeometry[]; bare: BufferGeometry[] }>();
  private readonly materials: Material[] = [];
  private readonly geometries: BufferGeometry[] = [];
  private gradient: DataTexture | null = null;
  private skeleton: Skeleton | null = null;

  /** `grob`: weniger Ecken je Teil, für Figuren am Rand auf schwachen Geräten (rund 40 % der Dreiecke). */
  constructor(readonly style: DrawnStyle, readonly grob = false) {}

  ball(): BufferGeometry {
    return new SphereGeometry(1, this.grob ? 14 : 22, this.grob ? 10 : 16);
  }

  /** Kugel bzw. Ei mit den Halbmessern `r`. */
  egg(joint: Group, color: string, r: readonly [number, number, number], put: Put = {}): void {
    this.add(joint, color, this.ball().scale(r[0], r[1], r[2]), put);
  }

  /** Kapsel von oben nach unten, Mitte in `at`. */
  capsule(joint: Group, color: string, radius: number, length: number, put: Put = {}): void {
    this.add(joint, color, new CapsuleGeometry(radius, Math.max(0.01, length), this.grob ? 4 : 8, this.grob ? 10 : 14), put);
  }

  /** Kegelstumpf (Rumpf, Rock, Hut). */
  tube(joint: Group, color: string, top: number, bottom: number, height: number, put: Put = {}): void {
    this.add(joint, color, new CylinderGeometry(top, bottom, height, this.grob ? 12 : 22), put);
  }

  cone(joint: Group, color: string, radius: number, height: number, put: Put = {}): void {
    this.add(joint, color, new ConeGeometry(radius, height, this.grob ? 10 : 18), put);
  }

  box(joint: Group, color: string, size: readonly [number, number, number], put: Put = {}): void {
    this.add(joint, color, new BoxGeometry(size[0], size[1], size[2]), put);
  }

  ring(joint: Group, color: string, radius: number, tube: number, put: Put = {}): void {
    this.add(joint, color, new TorusGeometry(radius, tube, this.grob ? 6 : 8, this.grob ? 14 : 24), put);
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
    smoothNormals(geometry);
    let entry = this.pieces.get(joint);
    if (!entry) this.pieces.set(joint, (entry = { inked: [], bare: [] }));
    (put.bare ? entry.bare : entry.inked).push(geometry);
  }

  /** Kontur bzw. Sticker-Rand: die Rückseite, entlang der Normalen aufgeblasen; macht die Gelenke des Haut-Netzes mit. */
  hull(width: number, color: string, back = 0): ShaderMaterial {
    const material = new ShaderMaterial({
      side: BackSide,
      uniforms: { c: { value: new Color(color) }, w: { value: width }, b: { value: back } },
      vertexShader: [
        'uniform float w; uniform float b;',
        'attribute vec3 outline;',
        '#include <common>',
        '#include <skinning_pars_vertex>',
        'void main(){',
        '#include <skinbase_vertex>',
        'vec3 objectNormal = outline;',
        '#include <skinnormal_vertex>',
        '#include <begin_vertex>',
        '#include <skinning_vertex>',
        'vec4 mv = modelViewMatrix*vec4(transformed,1.);',
        'float s = length(modelViewMatrix[0].xyz);',
        'mv.xyz += normalize(normalMatrix*objectNormal)*w*s;',
        'gl_Position = projectionMatrix*mv;',
        // Der Sticker-Rand liegt hinter der Figur und bleibt nur außen sichtbar.
        'vec4 q = projectionMatrix*vec4(mv.xy, mv.z-b*s, 1.);',
        'gl_Position.z = q.z/q.w*gl_Position.w;',
        '}',
      ].join('\n'),
      fragmentShader: 'uniform vec3 c; void main(){ gl_FragColor = vec4(c,1.); \n#include <colorspace_fragment>\n }',
    });
    this.materials.push(material);
    return material;
  }

  /** Neuer Toon-Stoff mit Vertexfarben (Haut-Netz und Gegenstände brauchen je einen eigenen). */
  surface(): MeshToonMaterial {
    if (!this.gradient) {
      const steps = this.style.toon;
      this.gradient = new DataTexture(new Uint8Array(steps), steps.length, 1, RedFormat);
      this.gradient.minFilter = this.gradient.magFilter = NearestFilter;
      this.gradient.needsUpdate = true;
    }
    const material = new MeshToonMaterial({ vertexColors: true, gradientMap: this.gradient, side: DoubleSide });
    this.materials.push(material);
    return material;
  }

  /**
   * Verschmilzt alles zu Haut-Netzen unter `holder`; die Gelenke sind die Knochen. `holder` hängt dabei nur an der
   * Wurzel der Figur.
   */
  build(holder: Group): void {
    if (!this.pieces.size) return;
    holder.updateWorldMatrix(true, true);
    const toHolder = holder.matrixWorld.clone().invert();
    const bones: Bone[] = [];
    const inverses: Matrix4[] = [];
    const all: BufferGeometry[] = [];
    const inked: BufferGeometry[] = [];
    for (const [node, lists] of this.pieces) {
      const bind = toHolder.clone().multiply(node.matrixWorld);
      // Jede Gruppe mit Weltmatrix taugt als Knochen.
      const index = bones.push(node as unknown as Bone) - 1;
      inverses.push(bind.clone().invert());
      for (const [list, outlined] of [[lists.inked, true], [lists.bare, false]] as const) {
        for (const source of list) {
          const g = source.index ? source.toNonIndexed() : source.clone();
          source.dispose();
          g.applyMatrix4(bind);
          (g.getAttribute('outline') as BufferAttribute).applyNormalMatrix(new Matrix3().getNormalMatrix(bind));
          const count = g.getAttribute('position').count;
          const skin = new Uint16Array(count * 4);
          const weight = new Float32Array(count * 4);
          for (let i = 0; i < count; i += 1) {
            skin[i * 4] = index;
            weight[i * 4] = 1;
          }
          g.setAttribute('skinIndex', new Uint16BufferAttribute(skin, 4));
          g.setAttribute('skinWeight', new BufferAttribute(weight, 4));
          all.push(g);
          if (outlined) inked.push(g);
        }
      }
    }
    this.pieces.clear();
    const skeleton = new Skeleton(bones, inverses);
    const add = (parts: BufferGeometry[], material: Material, name: string) => {
      const merged = mergeGeometries(parts);
      if (!merged) return;
      this.geometries.push(merged);
      const mesh = new SkinnedMesh(merged, material);
      mesh.name = name;
      holder.add(mesh);
      mesh.bind(skeleton, new Matrix4());
      // Was hinter der Kamera steht, wird nicht gezeichnet. Die Kugel ist großzügig, damit sie zu jeder Haltung passt.
      merged.computeBoundingSphere();
      mesh.boundingSphere = merged.boundingSphere!.clone();
      mesh.boundingSphere.radius *= HALTUNG;
    };
    add(all, this.surface(), 'figur.haut');
    add(inked, this.hull(this.style.ink, INK), 'figur.umriss');
    if (this.style.rim > 0) add(inked, this.hull(this.style.rim, '#ffffff', 1.2), 'figur.rand.umriss');
    for (const g of all) g.dispose();
    this.skeleton = skeleton;
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    this.gradient?.dispose();
    this.skeleton?.dispose();
  }
}

export function joint(parent: Group, name: string, x = 0, y = 0, z = 0): Group {
  const g = new Group();
  g.name = name;
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
