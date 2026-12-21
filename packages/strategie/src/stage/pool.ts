import { DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, type BufferGeometry, type Material } from 'three';

/*
 * Wachsender Vorrat instanzierter Zeichnungen: je Bild `begin`, beliebig oft `next`, dann `end`. Ein Vorrat ist genau
 * ein Zeichenaufruf (und keiner, wenn er leer ist). Es werden nur die benutzten Einträge hochgeladen.
 */
export class InstancePool {
  readonly mesh: Mesh<InstancedBufferGeometry>;
  readonly data: Record<string, Float32Array> = {};
  count = 0;
  private capacity = 0;
  private readonly names: string[];

  constructor(
    base: BufferGeometry,
    material: Material,
    private readonly layout: Readonly<Record<string, number>>,
    start = 16,
    private readonly max = 1024,
  ) {
    const geo = new InstancedBufferGeometry();
    for (const [name, attr] of Object.entries(base.attributes)) geo.setAttribute(name, attr);
    geo.setIndex(base.getIndex());
    this.names = Object.keys(layout);
    this.mesh = new Mesh(geo, material);
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.grow(start);
  }

  private grow(capacity: number): void {
    const geo = this.mesh.geometry;
    if (this.capacity > 0) geo.dispose();
    for (const name of this.names) {
      const size = this.layout[name]!;
      const next = new Float32Array(capacity * size);
      const old = this.data[name];
      if (old) next.set(old);
      this.data[name] = next;
      const attr = new InstancedBufferAttribute(next, size);
      attr.setUsage(DynamicDrawUsage);
      geo.setAttribute(name, attr);
    }
    this.capacity = capacity;
  }

  begin(): void {
    this.count = 0;
  }

  /** Nummer des nächsten Eintrags; −1, wenn die Obergrenze erreicht ist. */
  next(): number {
    if (this.count >= this.capacity) {
      if (this.capacity >= this.max) return -1;
      this.grow(Math.min(this.max, this.capacity * 2));
    }
    this.count += 1;
    return this.count - 1;
  }

  put4(name: string, i: number, a: number, b: number, c: number, d: number): void {
    const arr = this.data[name]!;
    const o = i * 4;
    arr[o] = a;
    arr[o + 1] = b;
    arr[o + 2] = c;
    arr[o + 3] = d;
  }

  end(): void {
    const geo = this.mesh.geometry;
    this.mesh.visible = this.count > 0;
    geo.instanceCount = this.count;
    if (this.count === 0) return;
    for (const name of this.names) {
      const attr = geo.getAttribute(name) as InstancedBufferAttribute;
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, this.count * attr.itemSize);
      attr.needsUpdate = true;
    }
  }

  dispose(): void {
    this.mesh.geometry.dispose();
  }
}
