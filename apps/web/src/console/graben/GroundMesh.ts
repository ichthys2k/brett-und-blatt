/** Zeichnet ein Höhenfeld in Kacheln zu 64 m und baut nur die neu, deren Fassung gestiegen ist, höchstens einige je Bild. */
import { CELL_M, MATERIALS, TILE_CELLS, TILE_M, tileKey, type HeightField } from '@brett-und-blatt/gelaende';
import { MATERIAL_COLORS } from '@brett-und-blatt/graben';
import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Group, Mesh, MeshLambertMaterial } from 'three';

const SIDE = TILE_CELLS + 1;
const PER_FRAME = 4;

const rgb = (hex: string): readonly [number, number, number] => new Color(hex).toArray() as [number, number, number];
const GRASS = rgb('#78a04c');
const TONES = new Map(MATERIALS.map((m) => [m.id, rgb(MATERIAL_COLORS[m.key]!)]));

/** Fester kleiner Farbwechsel je Punkt, damit Flächen nicht wie Plastik wirken. */
const speckle = (i: number, j: number): number => 0.92 + ((Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) & 15) / 100;

interface Tile {
  tx: number;
  tz: number;
  geometry: BufferGeometry;
  drawn: number;
}

export class GroundMesh {
  readonly root = new Group();
  private readonly material = new MeshLambertMaterial({ vertexColors: true });
  private readonly tiles: Tile[] = [];

  /** Zeichnet `out` Kacheln in jede Richtung um den Ursprung. */
  constructor(private field: HeightField, out: number) {
    const index: number[] = [];
    // Teilung von (i + 1, j) nach (i, j + 1), wie `heightAt` rechnet.
    for (let j = 0; j < TILE_CELLS; j++) for (let i = 0; i < TILE_CELLS; i++) {
      const a = j * SIDE + i;
      index.push(a, a + SIDE, a + 1, a + 1, a + SIDE, a + SIDE + 1);
    }
    const shared = new BufferAttribute(new Uint16Array(index), 1);
    for (let tz = -out; tz < out; tz++) for (let tx = -out; tx < out; tx++) {
      const geometry = new BufferGeometry();
      for (const name of ['position', 'normal', 'color']) geometry.setAttribute(name, new BufferAttribute(new Float32Array(SIDE * SIDE * 3), 3).setUsage(DynamicDrawUsage));
      geometry.setIndex(shared);
      const mesh = new Mesh(geometry, this.material);
      mesh.name = `boden-${tileKey(tx, tz)}`;
      mesh.position.set(tx * TILE_M, 0, tz * TILE_M);
      mesh.receiveShadow = true;
      this.root.add(mesh);
      this.tiles.push({ tx, tz, geometry, drawn: -1 });
    }
    this.update(this.tiles.length);
  }

  /** Anderer Stand, etwa nach „Neu anfangen“. */
  use(field: HeightField): void {
    this.field = field;
    for (const tile of this.tiles) tile.drawn = -1;
    this.update(this.tiles.length);
  }

  update(most = PER_FRAME): void {
    for (const tile of this.tiles) {
      if (most === 0) return;
      const version = this.field.revision(tile.tx, tile.tz);
      if (version === tile.drawn) continue;
      tile.drawn = version;
      this.write(tile);
      most--;
    }
  }

  private write({ tx, tz, geometry }: Tile): void {
    const position = geometry.getAttribute('position') as BufferAttribute;
    const normal = geometry.getAttribute('normal') as BufferAttribute;
    const color = geometry.getAttribute('color') as BufferAttribute;
    const { field } = this;
    for (let b = 0, n = 0; b < SIDE; b++) for (let a = 0; a < SIDE; a++, n++) {
      const i = tx * TILE_CELLS + a;
      const j = tz * TILE_CELLS + b;
      position.setXYZ(n, a * CELL_M, field.cm(i, j) / 100, b * CELL_M);
      const dx = (field.cm(i - 1, j) - field.cm(i + 1, j)) / 100;
      const dz = (field.cm(i, j - 1) - field.cm(i, j + 1)) / 100;
      const length = Math.hypot(dx, dz, 2 * CELL_M);
      normal.setXYZ(n, dx / length, (2 * CELL_M) / length, dz / length);
      const top = field.surface(i, j);
      const tone = top ? TONES.get(top.material)! : GRASS;
      const shade = speckle(i, j) * (top?.loose ? 1.06 : 1);
      color.setXYZ(n, tone[0] * shade, tone[1] * shade, tone[2] * shade);
    }
    position.needsUpdate = normal.needsUpdate = color.needsUpdate = true;
    geometry.computeBoundingSphere();
  }

  dispose(): void {
    for (const { geometry } of this.tiles) geometry.dispose();
    this.material.dispose();
  }
}
