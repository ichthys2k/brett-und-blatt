import type { WorldStaticColliderSpec } from '@brett-und-blatt/physik3d/character';
import { brueckenColliders } from './bruecke';
import type { Welt } from './welt';
import { WELT_R } from './spec';

/*
 * Boden und feste Körper von Mutschelbach für die Rapier-Physik der Welten (Springen, Ducken, Klettern, Kantengriff).
 * Der Boden ist ein einziges Höhenfeld aus dem Relief (alle 4 m ein Messpunkt), jeder feste Block aus `Bau` und jeder Baum
 * ein Quader mit seiner Höhe. Reine Daten ohne three und Rapier; die Physik baut daraus ihre Collider.
 */

/** Abstand der Messpunkte des Bodens in Metern. */
export const BODEN_SCHRITT = 4;
/** Fehlt einem Block die Höhe (reiner Blocker), ragt er so weit über den Boden. */
const STANDARD_HOEHE = 3;

/** Höhenfeld des Bodens über die ganze begehbare Welt (Rand eine Zelle größer als `WELT_R`). */
export function bodenHoehenfeld(welt: Pick<Welt, 'relief'>, radius = WELT_R): WorldStaticColliderSpec {
  const n = Math.ceil((radius * 2) / BODEN_SCHRITT) + 2;
  const x0 = -(n * BODEN_SCHRITT) / 2;
  const heights = new Float32Array((n + 1) * (n + 1));
  for (let iz = 0; iz <= n; iz += 1) {
    for (let ix = 0; ix <= n; ix += 1) heights[ix + iz * (n + 1)] = welt.relief.y(x0 + ix * BODEN_SCHRITT, x0 + iz * BODEN_SCHRITT);
  }
  return { kind: 'heightfield', id: 'boden', nx: n, nz: n, step: BODEN_SCHRITT, x0, z0: x0, heights };
}

/** Quader für jeden festen Block; sie reichen vom Boden (oder ihrer Unterkante) bis zur Oberkante. */
export function blockColliders(welt: Pick<Welt, 'relief' | 'blocker'>): WorldStaticColliderSpec[] {
  const out: WorldStaticColliderSpec[] = [];
  welt.blocker.forEach((b, i) => {
    const cx = (b.x0 + b.x1) / 2;
    const cz = (b.z0 + b.z1) / 2;
    const grund = welt.relief.y(cx, cz);
    // Von der Unterkante bis zur Oberkante; tief genug, dass man nicht unter einem Haus auf Hängen durchschlüpft.
    const unten = Math.min(b.y0 ?? grund, grund) - 0.5;
    const oben = Math.max(b.y1 ?? grund + STANDARD_HOEHE, unten + 0.5);
    out.push({
      kind: 'cuboid',
      id: `block-${i}`,
      position: [cx, (unten + oben) / 2, cz],
      half: [Math.max(0.05, (b.x1 - b.x0) / 2), (oben - unten) / 2, Math.max(0.05, (b.z1 - b.z0) / 2)],
    });
  });
  return out;
}

/** Abstand der unsichtbaren Randwände von der Mitte (innere Fläche knapp außerhalb der begehbaren Grenze `WELT_R - 20`). */
export const RAND = WELT_R - 19.5;

/** Vier unsichtbare Wände um die Welt, damit niemand über den Rand des Bodens hinaus schwimmt. */
export function randColliders(): WorldStaticColliderSpec[] {
  const wand = (id: string, x: number, z: number, hx: number, hz: number): WorldStaticColliderSpec => ({
    kind: 'cuboid',
    id,
    position: [x, 190, z],
    half: [hx, 210, hz],
    wall: { noJump: true, noLedge: true },
  });
  const m = RAND + 2;
  return [wand('rand-o', m, 0, 2, m), wand('rand-w', -m, 0, 2, m), wand('rand-s', 0, m, m, 2), wand('rand-n', 0, -m, m, 2)];
}

/** Alle statischen Collider der Welt: erst der Boden, dann die Blöcke, die Brücke und zuletzt der Rand. */
export function weltColliders(welt: Pick<Welt, 'relief' | 'blocker'>): WorldStaticColliderSpec[] {
  return [bodenHoehenfeld(welt), ...blockColliders(welt), ...(welt.relief.ohneBruecke ? [] : brueckenColliders()), ...randColliders()];
}
