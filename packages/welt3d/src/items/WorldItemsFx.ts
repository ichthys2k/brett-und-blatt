import {
  BoxGeometry,
  Color,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Object3D,
  RingGeometry,
} from 'three';
import { bobOf, copiesOf, lookOf, type ItemViewer, type WorldItemsView } from '../light/worldItems';

/*
 * Darstellung der Weltgegenstände (Item-System A2 #2039): je Gegenstandsart ein `InstancedMesh` (kleiner Würfel in der
 * Farbe der Art, Stapel als 1 bis 5 Kopien), dazu ein gemeinsamer Ring-`InstancedMesh` für die Stufe. Drehen und Wippen
 * nur hier (Uhr und Phase aus der Kennung), nie im Zustand. Wenige Zeichenaufrufe: ein Aufruf je Art im Blickfeld plus
 * einer für die Ringe, damit das VR-Budget (`PERF_BUDGET`) hält. Nur three, kein React.
 */

const BASE_CAPACITY = 64;
const CUBE = 0.3;
/** Weiter entfernte Gegenstände zeichnen wir nicht. */
export const ITEMS_DRAW_DISTANCE = 48;
const FADE_MIX = 0.6;
const NEUTRAL_RING = '#e8eef5';

interface Pool {
  mesh: InstancedMesh;
  color: InstancedBufferAttribute;
  capacity: number;
}

export interface WorldItemsFxOptions {
  /** Grundfarbe einer Art (`#rrggbb`). */
  colorOf: (item: string) => string;
  /** Farbe des Erbeuters für den Ring (`#rrggbb`), `null` = neutral. */
  ownerColorOf: (ownerId: string) => string | null;
  /** Bei reduzierter Bewegung kein Drehen und Wippen. */
  calm?: boolean;
}

export class WorldItemsFx {
  readonly group = new Group();
  private readonly cube = new BoxGeometry(CUBE, CUBE, CUBE);
  private readonly material = new MeshBasicMaterial({ color: '#ffffff' });
  private readonly pools = new Map<string, Pool>();
  private ring: Pool;
  private readonly ringMaterial = new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false });
  private readonly dummy = new Object3D();
  private readonly tmp = new Color();
  private readonly m = new Matrix4();
  /** Zuletzt gezeichnete Zahl der Gegenstände und Instanzen (für Prüfungen). */
  stats = { items: 0, instances: 0, calls: 0 };

  constructor(private readonly options: WorldItemsFxOptions) {
    this.ring = this.makePool(new RingGeometry(0.26, 0.34, 20).rotateX(-Math.PI / 2), this.ringMaterial);
    this.ring.mesh.renderOrder = 3;
    this.group.add(this.ring.mesh);
  }

  private makePool(geometry: BoxGeometry | RingGeometry, material: MeshBasicMaterial, capacity = BASE_CAPACITY, old?: Pool): Pool {
    const mesh = new InstancedMesh(geometry, material, capacity);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    const color = new InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    color.setUsage(DynamicDrawUsage);
    mesh.instanceColor = color;
    if (old) {
      this.group.remove(old.mesh);
      old.mesh.dispose();
      this.group.add(mesh);
    }
    return { mesh, color, capacity };
  }

  private poolFor(item: string, need: number): Pool {
    let pool = this.pools.get(item);
    if (!pool) {
      pool = this.makePool(this.cube, this.material);
      this.pools.set(item, pool);
      this.group.add(pool.mesh);
    }
    if (need > pool.capacity) {
      pool = this.makePool(this.cube, this.material, Math.max(need, pool.capacity * 2), pool);
      this.pools.set(item, pool);
    }
    return pool;
  }

  private ringPool(need: number): Pool {
    if (need > this.ring.capacity) {
      this.ring = this.makePool(this.ring.mesh.geometry as RingGeometry, this.ringMaterial, Math.max(need, this.ring.capacity * 2), this.ring);
      this.ring.mesh.renderOrder = 3;
    }
    return this.ring;
  }

  /** Ein Bild zeichnen: `now` Uhr des Clients in ms, `player` Fuß des Spielers. */
  update(view: WorldItemsView, viewer: ItemViewer, now: number, player: readonly [number, number, number]): void {
    const serverNow = view.serverNow(now);
    const byKind = new Map<string, { entry: ReturnType<WorldItemsView['list']>[number]; look: ReturnType<typeof lookOf>; pos: [number, number, number] }[]>();
    let ringCount = 0;
    for (const entry of view.list()) {
      const pos = view.displayPos(entry, now, player);
      if (Math.hypot(pos[0] - player[0], pos[2] - player[2]) > ITEMS_DRAW_DISTANCE) continue;
      const look = lookOf(entry.data, viewer, serverNow);
      if (look.blinkHidden) continue;
      let list = byKind.get(entry.data.item);
      if (!list) byKind.set(entry.data.item, (list = []));
      list.push({ entry, look, pos });
      if (look.ring !== 'open' && !entry.flight) ringCount += 1;
    }
    for (const pool of this.pools.values()) pool.mesh.count = 0;
    const ring = this.ringPool(ringCount);
    ring.mesh.count = 0;
    let items = 0;
    let instances = 0;
    for (const [kind, list] of byKind) {
      let need = 0;
      for (const l of list) need += copiesOf(l.entry.data.count);
      const pool = this.poolFor(kind, need);
      const base = new Color(this.options.colorOf(kind));
      let n = 0;
      for (const { entry, look, pos } of list) {
        items += 1;
        const copies = copiesOf(entry.data.count);
        const flying = entry.flight !== null;
        const { yaw, lift } = this.options.calm ? { yaw: 0, lift: 0.05 } : bobOf(entry.data.id, now);
        const shrink = flying ? Math.max(0.25, 1 - Math.max(0, (now - entry.flight!.at) / 320) * 0.7) : 1;
        this.tmp.copy(base);
        if (look.faded) this.tmp.lerp(this.tmpWhite, FADE_MIX);
        else if (look.mine && look.ring === 'owner') this.tmp.multiplyScalar(1.1);
        for (let c = 0; c < copies; c += 1) {
          const a = (c / copies) * Math.PI * 2 + 0.8;
          const spread = copies === 1 ? 0 : 0.12;
          this.dummy.position.set(pos[0] + Math.cos(a) * spread, pos[1] + lift + c * 0.015, pos[2] + Math.sin(a) * spread);
          this.dummy.rotation.set(0, yaw + c * 0.9, 0);
          this.dummy.scale.setScalar(shrink);
          this.dummy.updateMatrix();
          pool.mesh.setMatrixAt(n, this.dummy.matrix);
          pool.color.setXYZ(n, this.tmp.r, this.tmp.g, this.tmp.b);
          n += 1;
        }
        if (look.ring !== 'open' && !flying) {
          const col = look.ring === 'owner' ? this.options.ownerColorOf(entry.data.ownerId) ?? NEUTRAL_RING : NEUTRAL_RING;
          this.tmp.set(col);
          if (look.faded) this.tmp.lerp(this.tmpWhite, 0.5);
          const r = ring.mesh.count;
          this.m.makeTranslation(pos[0], entry.rest + 0.03, pos[2]);
          ring.mesh.setMatrixAt(r, this.m);
          ring.color.setXYZ(r, this.tmp.r, this.tmp.g, this.tmp.b);
          ring.mesh.count = r + 1;
        }
      }
      pool.mesh.count = n;
      pool.mesh.instanceMatrix.needsUpdate = true;
      pool.color.needsUpdate = true;
      instances += n;
    }
    ring.mesh.instanceMatrix.needsUpdate = true;
    ring.color.needsUpdate = true;
    let calls = ring.mesh.count > 0 ? 1 : 0;
    for (const pool of this.pools.values()) {
      pool.mesh.visible = pool.mesh.count > 0;
      if (pool.mesh.visible) calls += 1;
    }
    ring.mesh.visible = ring.mesh.count > 0;
    this.stats = { items, instances: instances + ring.mesh.count, calls };
  }

  private readonly tmpWhite = new Color('#ffffff');

  dispose(): void {
    for (const pool of this.pools.values()) pool.mesh.dispose();
    this.ring.mesh.dispose();
    this.cube.dispose();
    this.material.dispose();
    this.ringMaterial.dispose();
    this.ring.mesh.geometry.dispose();
  }
}
