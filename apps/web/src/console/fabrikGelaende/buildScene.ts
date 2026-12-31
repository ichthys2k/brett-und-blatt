/*
 * Baustellen in 3D (#2577, Plan `docs/plaene/fabrik/traeger-anlieferung.md`, P5): je Baustelle ein Gerüst und Stapel, die mit dem
 * Gelieferten wachsen, dazu ein Stapel beim Baulager, solange dort etwas liegt, und die Erdhaufen der Geländeaufträge. Alles
 * Kisten in einem einzigen Zeichenaufruf.
 */
import { BUILDINGS, WARE, WARES, type WareKey } from '@brett-und-blatt/fabrik';
import { gebracht, lagerOrt } from '@brett-und-blatt/fabrik-gelaende/baustellen';
import type { Works } from '@brett-und-blatt/fabrik-gelaende/works';
import { CELL_M, materialOf } from '@brett-und-blatt/gelaende';
import { BoxGeometry, Color, InstancedMesh, Matrix4, MeshLambertMaterial } from 'three';
import { warenfarbe } from '../echazwerk/haeuser';

const MOST_BOXES = 1024;
const WOOD = '#a8774a';
/** Höhe des Gerüsts über dem höchsten Eckpunkt. */
const TALL = 1.8;

export class BuildScene {
  readonly root = new InstancedMesh(new BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new MeshLambertMaterial(), MOST_BOXES);
  private readonly matrix = new Matrix4();
  private readonly color = new Color();

  constructor(private readonly works: Works) {
    this.root.frustumCulled = false;
    this.root.count = 0;
    this.root.visible = false;
  }

  /** `y` ist die Unterkante. */
  private box(x: number, y: number, z: number, wide: number, tall: number, deep: number, color: string): void {
    const n = this.root.count;
    if (n >= MOST_BOXES) return;
    this.root.setMatrixAt(n, this.matrix.makeScale(wide, tall, deep).setPosition(x, y, z));
    this.root.setColorAt(n, this.color.set(color));
    this.root.count = n + 1;
  }

  update(): void {
    const { works } = this;
    const { fuhrwerk } = works;
    this.root.count = 0;
    if (fuhrwerk) for (const { site, area, baustellen } of works.hills) {
      for (const baustelle of baustellen) {
        const { width, height } = BUILDINGS[baustelle.type]!;
        const x = area.corner.x + (baustelle.at % area.side);
        const z = area.corner.z + Math.floor(baustelle.at / area.side);
        const [left, right, back, front] = [x + 0.12, x + width - 0.12, z + 0.12, z + height - 0.12];
        const posts = [[left, back], [right, back], [left, front], [right, front]].map(([a, b]) => ({ x: a!, z: b!, ground: works.heightAt(a!, b!) }));
        const top = Math.max(...posts.map((p) => p.ground)) + TALL;
        for (const p of posts) this.box(p.x, p.ground - 0.2, p.z, 0.16, top - p.ground + 0.2, 0.16, WOOD);
        for (const b of [back, front]) this.box((left + right) / 2, top, b, right - left + 0.16, 0.12, 0.12, WOOD);
        for (const a of [left, right]) this.box(a, top, (back + front) / 2, 0.12, 0.12, front - back, WOOD);
        const goods = gebracht(fuhrwerk, baustelle);
        goods.forEach(({ ware, da, braucht }, i) => {
          const step = width / goods.length;
          const size = Math.min(0.55, step * 0.7);
          const [a, c] = [x + step * (i + 0.5), z + height / 2];
          const ground = works.heightAt(a, c);
          // Höchstens acht Kisten je Ware, zwei nebeneinander.
          for (let n = 0; n < Math.ceil((da * 8) / braucht); n++) {
            this.box(a, ground + Math.floor(n / 2) * size * 0.75, c + (n % 2 ? 0.55 : -0.55) * size, size, size * 0.7, size, warenfarbe(ware));
          }
        });
      }
      const lager = lagerOrt(area);
      WARES.filter(({ id }) => site.stock[id]! > 0).slice(0, 9).forEach(({ id }, i) => {
        const [x, z] = [lager.i * CELL_M + ((i % 3) - 1) * 0.8, lager.j * CELL_M + (Math.floor(i / 3) - 1) * 0.8];
        const ground = works.heightAt(x, z);
        for (let n = 0; n < Math.min(4, Math.ceil(site.stock[id]! / 10)); n++) this.box(x, ground + n * 0.4, z, 0.6, 0.38, 0.6, warenfarbe(id));
      });
    }
    const { erdarbeit } = works;
    for (const [i, j, material, units] of erdarbeit?.haufen ?? []) {
      // Je Stoff ein eigener Haufen; er wächst mit der Menge, bis er 3 m breit ist.
      const [x, z] = [i * CELL_M + ((material % 3) - 1) * 1.2, j * CELL_M + ((material % 2) - 0.5) * 1.2];
      const wide = Math.min(3, 0.6 + Math.sqrt(units) / 25);
      const ground = erdarbeit!.heightAt(x, z);
      const color = warenfarbe(WARE[(materialOf(material).ware ?? 'soil') as WareKey]);
      for (let n = 0; n < 3; n++) this.box(x, ground + n * wide * 0.16 - 0.1, z, wide * (1 - n * 0.3), wide * 0.16 + 0.1, wide * (1 - n * 0.3), color);
    }
    this.root.visible = this.root.count > 0;
    this.root.instanceMatrix.needsUpdate = true;
    if (this.root.instanceColor) this.root.instanceColor.needsUpdate = true;
  }

  dispose(): void {
    this.root.geometry.dispose();
    this.root.material.dispose();
    this.root.dispose();
  }
}
