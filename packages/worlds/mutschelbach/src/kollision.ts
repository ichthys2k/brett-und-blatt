import type { Blocker } from './spec';

/** Raster zur schnellen Nachbarsuche der Blocker (Zellen von 16 m). */
export class Kollision {
  private readonly cell = 16;
  private readonly grid = new Map<string, Blocker[]>();

  constructor(blocker: readonly Blocker[]) {
    for (const b of blocker) {
      for (let cx = Math.floor(b.x0 / this.cell); cx <= Math.floor(b.x1 / this.cell); cx += 1) {
        for (let cz = Math.floor(b.z0 / this.cell); cz <= Math.floor(b.z1 / this.cell); cz += 1) {
          const key = `${cx},${cz}`;
          const list = this.grid.get(key);
          if (list) list.push(b);
          else this.grid.set(key, [b]);
        }
      }
    }
  }

  private nearby(x: number, z: number, r: number): Blocker[] {
    const out = new Set<Blocker>();
    for (let cx = Math.floor((x - r) / this.cell); cx <= Math.floor((x + r) / this.cell); cx += 1) {
      for (let cz = Math.floor((z - r) / this.cell); cz <= Math.floor((z + r) / this.cell); cz += 1) {
        for (const b of this.grid.get(`${cx},${cz}`) ?? []) out.add(b);
      }
    }
    return [...out];
  }

  /** Überdeckt ein Kreis der Größe `radius` um `(x, z)` irgendeinen Blocker? */
  blocked(x: number, z: number, radius: number): boolean {
    return this.nearby(x, z, radius).some((b) => x > b.x0 - radius && x < b.x1 + radius && z > b.z0 - radius && z < b.z1 + radius);
  }

  /** Wie `blocked`, aber nur, wenn das Hindernis bis in die Höhe `y` reicht (Sehstrahl der Kamera über Stände und Zäune hinweg). */
  blockedAt(x: number, z: number, radius: number, y: number): boolean {
    return this.nearby(x, z, radius).some((b) => x > b.x0 - radius && x < b.x1 + radius && z > b.z0 - radius && z < b.z1 + radius && (b.y1 === undefined || y < b.y1 + radius));
  }

  /** Bewegt eine Figur um `(dx, dz)` und gleitet achsweise an Hindernissen entlang. */
  move(x: number, z: number, dx: number, dz: number, radius: number): [number, number] {
    let nx = x;
    let nz = z;
    if (!this.blocked(x + dx, z, radius)) nx = x + dx;
    if (!this.blocked(nx, z + dz, radius)) nz = z + dz;
    return [nx, nz];
  }
}
