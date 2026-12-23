import {
  BoxGeometry,
  Color,
  DynamicDrawUsage,
  Euler,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Quaternion,
  RingGeometry,
  ShaderMaterial,
  Vector3,
} from 'three';
import { ITEM_REST_HEIGHT, bobOf, copiesOf, lookOf, type ItemEntry, type ItemLook, type ItemViewer, type WorldItemsView } from '../light/worldItems';

/*
 * Darstellung der Weltgegenstände (Item-System A2 #2039): Jeder Gegenstand ist ein kleines Modell aus Quadern (`ItemPart`),
 * Blöcke tragen die Kacheln des Block-Atlas. Alle Modelle teilen einen Zeichenaufruf, die Ringe der Stufen einen zweiten.
 * Bei sehr viel Beute zählen die nächsten Gegenstände zuerst (`ITEMS_MAX_BOXES`), damit das VR-Budget hält. Drehen und
 * Wippen gibt es nur hier (Uhr und Phase aus der Kennung), nie im Zustand. Nur three, kein React.
 */

/** Kachel im Atlas: linke untere Ecke und Maße in UV-Koordinaten. */
export type ItemTileRect = readonly [u: number, v: number, w: number, h: number];

/** Ein Quader eines Modells: Mitte und Maße in Blöcken, Farbe linear (mit Kachel: Tönung), Kacheln für Seiten und Oberseite. */
export interface ItemPart {
  pos: readonly [number, number, number];
  size: readonly [number, number, number];
  color: readonly [number, number, number];
  topColor?: readonly [number, number, number];
  side?: ItemTileRect;
  top?: ItemTileRect;
  /** Ausschnitt der Kachel in Blöcken (Standard: volle Kachel je Fläche). */
  cut?: readonly [number, number, number];
}

/** Höchstens so viele Quader und Ringe auf einmal (je 12 bzw. 24 Dreiecke, zusammen 8 400; mit den Werkzeugen in den Händen unter 10 000). */
export const ITEMS_MAX_BOXES = 500;
export const ITEMS_MAX_RINGS = 100;
/** Weiter entfernte Gegenstände zeichnen wir nicht. */
export const ITEMS_DRAW_DISTANCE = 48;
/** Ab hier liegt statt eines Stapelbilds nur noch eine Kopie. */
const COPIES_DISTANCE = 16;
const NEUTRAL_RING = '#e8eef5';
/** Der Ring liegt knapp über dem Boden, nicht auf der Mitte des Gegenstands. */
const ITEM_RING_DROP = ITEM_REST_HEIGHT - 0.03;
const NO_TILE: ItemTileRect = [0, 0, 0, 0];

const VERTEX = /* glsl */ `
attribute vec3 aColor;
attribute vec3 aTopColor;
attribute vec4 aSide;
attribute vec4 aTop;
attribute vec4 aCut;
varying vec2 vUv2;
varying vec4 vRect;
varying vec3 vColor;
varying float vFade;
varying vec3 vNormal2;
varying vec3 vWorldPos;
void main() {
  bool top = normal.y > 0.5;
  vec2 cut = abs(normal.x) > 0.5 ? aCut.zy : (abs(normal.y) > 0.5 ? aCut.xz : aCut.xy);
  vUv2 = uv * cut;
  vRect = top ? aTop : aSide;
  vColor = top ? aTopColor : aColor;
  vFade = aCut.w;
  mat4 m = modelMatrix * instanceMatrix;
  vNormal2 = mat3(m) * normal;
  vec4 world = m * vec4(position, 1.0);
  vWorldPos = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
uniform float uDaylight;
varying vec2 vUv2;
varying vec4 vRect;
varying vec3 vColor;
varying float vFade;
varying vec3 vNormal2;
varying vec3 vWorldPos;
void main() {
  vec3 base = vColor;
  if (vRect.z > 0.0) base *= texture2D(uMap, vRect.xy + clamp(vUv2, 0.006, 0.994) * vRect.zw).rgb;
  // Nicht (mehr) erlaubt: blasser. Beute bleibt auch nachts und in Höhlen gut zu sehen.
  base = mix(base, vec3(0.8), vFade);
  float shade = 0.72 + 0.34 * max(dot(normalize(vNormal2), normalize(vec3(0.45, 0.82, 0.35))), 0.0);
  vec3 lit = base * shade * max(uDaylight, 0.6);
  float fog = clamp((length(cameraPosition - vWorldPos) - uFogNear) / max(1.0, uFogFar - uFogNear), 0.0, 1.0);
  gl_FragColor = vec4(mix(lit, uFogColor, fog), 1.0);
  #include <colorspace_fragment>
}
`;

const SHARED = ['uMap', 'uFogColor', 'uFogNear', 'uFogFar', 'uDaylight'] as const;

export interface WorldItemsFxOptions {
  /** Modell einer Art; Mitte des Modells im Ursprung. */
  modelOf: (item: string) => readonly ItemPart[];
  /** Farbe des Erbeuters für den Ring (`#rrggbb`), `null` = neutral. */
  ownerColorOf: (ownerId: string) => string | null;
  /** Bei reduzierter Bewegung kein Drehen und Wippen. */
  calm?: boolean;
}

const dynamic = (size: number, count: number): InstancedBufferAttribute => {
  const a = new InstancedBufferAttribute(new Float32Array(count * size), size);
  a.setUsage(DynamicDrawUsage);
  return a;
};

export class WorldItemsFx {
  readonly group = new Group();
  private readonly boxes: InstancedMesh<BoxGeometry, ShaderMaterial>;
  private readonly rings: InstancedMesh<RingGeometry, MeshBasicMaterial>;
  private readonly attrs = {
    aColor: dynamic(3, ITEMS_MAX_BOXES),
    aTopColor: dynamic(3, ITEMS_MAX_BOXES),
    aSide: dynamic(4, ITEMS_MAX_BOXES),
    aTop: dynamic(4, ITEMS_MAX_BOXES),
    aCut: dynamic(4, ITEMS_MAX_BOXES),
  };
  private linked: ShaderMaterial | null = null;
  private readonly base = new Matrix4();
  private readonly part = new Matrix4();
  private readonly pos = new Vector3();
  private readonly scale = new Vector3();
  private readonly turn = new Quaternion();
  private readonly still = new Quaternion();
  private readonly euler = new Euler();
  private readonly tmp = new Color();
  private readonly white = new Color('#ffffff');
  /** Zuletzt gezeichnete Zahl der Gegenstände, Quader, Ringe und Aufrufe (für Prüfungen). */
  stats = { items: 0, boxes: 0, rings: 0, calls: 0 };

  constructor(private readonly options: WorldItemsFxOptions) {
    const geometry = new BoxGeometry(1, 1, 1);
    for (const [name, attr] of Object.entries(this.attrs)) geometry.setAttribute(name, attr);
    const material = new ShaderMaterial({
      uniforms: { uMap: { value: null }, uFogColor: { value: new Color('#cde9fb') }, uFogNear: { value: 36 }, uFogFar: { value: 96 }, uDaylight: { value: 1 } },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
    });
    this.boxes = new InstancedMesh(geometry, material, ITEMS_MAX_BOXES);
    this.rings = new InstancedMesh(new RingGeometry(0.26, 0.34, 12).rotateX(-Math.PI / 2), new MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false }), ITEMS_MAX_RINGS);
    this.rings.instanceColor = dynamic(3, ITEMS_MAX_RINGS);
    this.boxes.name = 'beute';
    this.rings.name = 'beute-ringe';
    this.rings.renderOrder = 3;
    for (const mesh of [this.boxes, this.rings]) {
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.visible = false;
      this.group.add(mesh);
    }
  }

  /** Kacheln, Nebel und Tageslicht der Blöcke mitbenutzen (dieselben Uniforms, ohne Kopie). */
  linkBlocks(blocks: ShaderMaterial): void {
    if (this.linked === blocks) return;
    this.linked = blocks;
    for (const key of SHARED) this.boxes.material.uniforms[key] = blocks.uniforms[key]!;
    this.boxes.material.uniformsNeedUpdate = true;
  }

  /** Ein Bild zeichnen: `now` Uhr des Clients in ms, `player` Fuß des Spielers. */
  update(view: WorldItemsView, viewer: ItemViewer, now: number, player: readonly [number, number, number]): void {
    const serverNow = view.serverNow(now);
    const shown: { entry: ItemEntry; look: ItemLook; pos: [number, number, number]; dist: number }[] = [];
    for (const entry of view.list()) {
      const pos = view.displayPos(entry, now, player);
      const dist = Math.hypot(pos[0] - player[0], pos[2] - player[2]);
      if (dist > ITEMS_DRAW_DISTANCE) continue;
      const look = lookOf(entry.data, viewer, serverNow);
      if (!look.blinkHidden) shown.push({ entry, look, pos, dist });
    }
    shown.sort((a, b) => a.dist - b.dist);
    let n = 0;
    let r = 0;
    let items = 0;
    for (const { entry, look, pos, dist } of shown) {
      const model = this.options.modelOf(entry.data.item);
      const copies = dist > COPIES_DISTANCE ? 1 : copiesOf(entry.data.count);
      if (n + copies * model.length > ITEMS_MAX_BOXES) break;
      items += 1;
      const flying = entry.flight !== null;
      const { yaw, lift } = this.options.calm ? { yaw: 0, lift: 0 } : bobOf(entry.data.id, now);
      const shrink = flying ? Math.max(0.25, 1 - Math.max(0, (now - entry.flight!.at) / 320) * 0.7) : 1;
      for (let c = 0; c < copies; c += 1) {
        const a = (c / copies) * Math.PI * 2 + 0.8;
        const spread = copies === 1 ? 0 : 0.12;
        this.turn.setFromEuler(this.euler.set(0, yaw + c * 0.9, 0));
        this.base.compose(this.pos.set(pos[0] + Math.cos(a) * spread, pos[1] + lift + c * 0.015, pos[2] + Math.sin(a) * spread), this.turn, this.scale.setScalar(shrink));
        for (const p of model) {
          this.part.compose(this.pos.set(...p.pos), this.still, this.scale.set(...p.size)).premultiply(this.base);
          this.boxes.setMatrixAt(n, this.part);
          const cut = p.cut ?? [1, 1, 1];
          this.attrs.aColor.setXYZ(n, ...p.color);
          this.attrs.aTopColor.setXYZ(n, ...(p.topColor ?? p.color));
          this.attrs.aSide.setXYZW(n, ...(p.side ?? NO_TILE));
          this.attrs.aTop.setXYZW(n, ...(p.top ?? p.side ?? NO_TILE));
          this.attrs.aCut.setXYZW(n, ...(cut as [number, number, number]), look.faded ? 0.55 : 0);
          n += 1;
        }
      }
      if (look.ring !== 'open' && !flying && r < ITEMS_MAX_RINGS) {
        this.tmp.set(look.ring === 'owner' ? (this.options.ownerColorOf(entry.data.ownerId) ?? NEUTRAL_RING) : NEUTRAL_RING);
        if (look.faded) this.tmp.lerp(this.white, 0.5);
        this.rings.setMatrixAt(r, this.base.makeTranslation(pos[0], entry.rest - ITEM_RING_DROP, pos[2]));
        this.rings.setColorAt(r, this.tmp);
        r += 1;
      }
    }
    this.boxes.count = n;
    this.boxes.visible = n > 0;
    this.rings.count = r;
    this.rings.visible = r > 0;
    if (n > 0) {
      this.boxes.instanceMatrix.needsUpdate = true;
      for (const attr of Object.values(this.attrs)) attr.needsUpdate = true;
    }
    if (r > 0) {
      this.rings.instanceMatrix.needsUpdate = true;
      this.rings.instanceColor!.needsUpdate = true;
    }
    this.stats = { items, boxes: n, rings: r, calls: (n > 0 ? 1 : 0) + (r > 0 ? 1 : 0) };
  }

  dispose(): void {
    for (const mesh of [this.boxes, this.rings]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
    }
  }
}
