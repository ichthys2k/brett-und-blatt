/**
 * Feste Körper abschnittsweise laden (#2250): Die Welt liefert je quadratischem Abschnitt ihre Collider, die Simulation
 * hält nur die rund um die Figur. Reine Logik ohne three und Rapier.
 */
import type { WorldStaticColliderSpec } from './characterLight';

export interface WorldColliderSections {
  /** Kantenlänge eines Abschnitts in Metern; Abschnitt `(ix, iz)` reicht von `ix * size` bis `(ix + 1) * size`. */
  size: number;
  /** Abschnitte bis zu diesem Abstand (m, je Achse) werden geladen, die fernen davon höchstens einer je Schritt. */
  radius: number;
  /** Abschnitte bis zu diesem Abstand werden sofort geladen; so groß, dass man ihn nicht in einem Schritt durchquert. */
  near: number;
  /** Erst jenseits dieses Abstands wird wieder entladen (größer als `radius`, damit es an Grenzen nicht flattert). */
  keep: number;
  /**
   * Collider eines Abschnitts. Jeder braucht eine eindeutige `id`; ein Körper, der über eine Grenze ragt, steht mit
   * derselben `id` in jedem berührten Abschnitt und wird nur einmal angelegt.
   */
  at(ix: number, iz: number): readonly WorldStaticColliderSpec[];
  /**
   * Boden, der sich ändern kann (Graben, Aufschütten): Steigt `revision` eines geladenen Abschnitts, tauscht die Simulation genau die
   * Körper, deren Beschreibung ein anderes Objekt ist. Die `id`s gehören zu einem Abschnitt und kommen in `at` nicht vor.
   */
  live?: {
    revision(ix: number, iz: number): number;
    at(ix: number, iz: number): readonly WorldStaticColliderSpec[];
  };
}

/** Höhe eines Höhenfelds bei `(x, z)`, geteilt wie in Rapier (von (i + 1, j) nach (i, j + 1)); `null` außerhalb. */
export function heightfieldY(c: WorldStaticColliderSpec, x: number, z: number): number | null {
  if (c.kind !== 'heightfield') return null;
  const [gx, gz] = [(x - c.x0) / c.step, (z - c.z0) / c.step];
  if (!(gx >= 0 && gz >= 0 && gx <= c.nx && gz <= c.nz)) return null;
  const i = Math.min(c.nx - 1, Math.floor(gx));
  const j = Math.min(c.nz - 1, Math.floor(gz));
  const [u, v] = [gx - i, gz - j];
  const h = (a: number, b: number) => c.heights[a + b * (c.nx + 1)]!;
  const [b, d] = [h(i + 1, j), h(i, j + 1)];
  if (u + v <= 1) return h(i, j) + (b - h(i, j)) * u + (d - h(i, j)) * v;
  const e = h(i + 1, j + 1);
  return e + (d - e) * (1 - u) + (b - e) * (1 - v);
}

export interface SectionPlan {
  load: { key: string; ix: number; iz: number }[];
  unload: string[];
}

/**
 * Was bei der Figur an `(x, z)` zu laden und zu entladen ist. Mit `all` alles im Umkreis auf einmal (Start, Teleport),
 * sonst alles Nahe und dazu höchstens ein ferner Abschnitt.
 */
export function planSections(
  cfg: Pick<WorldColliderSections, 'size' | 'radius' | 'near' | 'keep'>,
  x: number,
  z: number,
  loaded: ReadonlyMap<string, unknown>,
  all = false,
): SectionPlan {
  const plan: SectionPlan = { load: [], unload: [] };
  if (!Number.isFinite(x) || !Number.isFinite(z)) return plan;
  const { size, radius, near } = cfg;
  const keep = Math.max(cfg.keep, radius);
  const distance = (ix: number, iz: number) => Math.max(ix * size - x, x - (ix + 1) * size, iz * size - z, z - (iz + 1) * size, 0);
  const far: { key: string; ix: number; iz: number; d: number }[] = [];
  for (let ix = Math.floor((x - radius) / size); ix <= Math.floor((x + radius) / size); ix += 1) {
    for (let iz = Math.floor((z - radius) / size); iz <= Math.floor((z + radius) / size); iz += 1) {
      const key = `${ix},${iz}`;
      if (loaded.has(key)) continue;
      const d = distance(ix, iz);
      if (all || d <= near) plan.load.push({ key, ix, iz });
      else far.push({ key, ix, iz, d });
    }
  }
  if (far.length > 0) {
    const { key, ix, iz } = far.reduce((a, b) => (b.d < a.d ? b : a));
    plan.load.push({ key, ix, iz });
  }
  for (const key of loaded.keys()) {
    const [ix, iz] = key.split(',').map(Number) as [number, number];
    if (distance(ix, iz) > keep) plan.unload.push(key);
  }
  return plan;
}
