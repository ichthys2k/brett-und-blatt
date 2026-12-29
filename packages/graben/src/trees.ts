/** Welchen Baum die Figur meint: den angetippten, sonst den nächsten in Blickrichtung oder an der Zielstelle. */
import { nearestPoint } from '@brett-und-blatt/gelaende';
import type { Spot } from './aim';
import type { WildTree } from './wild';

/** Ein fällbarer Baum, wie er gezeichnet wird. */
export interface TreeSpot extends Spot {
  /** Rasterpunkt seines Platzes. */
  i: number;
  j: number;
  /** Boden am Stamm und Mitte der Krone (Meter). */
  y: number;
  crown: number;
  /** Halbmesser der Krone. */
  r: number;
  /** Steht draußen in der Welt statt im Wäldchen; dann sind `i` und `j` nur der nächste Rasterpunkt. */
  wild?: WildTree;
}

/** So nah am Weg des Schlags muss der Stamm stehen (Meter). */
const TRUNK_M = 1.6;

type Vec = readonly [number, number, number];

/** Abstand vom Kameraort, in dem der Strahl Krone oder Stamm trifft; `null` = vorbei. */
function hit(tree: TreeSpot, origin: Vec, direction: Vec): number | null {
  const passes = (y: number, r: number): number | null => {
    const [x, h, z] = [tree.x - origin[0], y - origin[1], tree.z - origin[2]];
    const along = x * direction[0] + h * direction[1] + z * direction[2];
    return along > 0 && Math.hypot(x - direction[0] * along, h - direction[1] * along, z - direction[2] * along) <= r ? along : null;
  };
  return passes(tree.crown, tree.r) ?? passes((tree.y + tree.crown) / 2, Math.max(0.6, (tree.crown - tree.y) / 2));
}

/** Angetippt: der vorderste Baum unter dem Finger. `trees` sind nur die in Reichweite, ferne Kronen verdecken also nichts. */
export function tappedTree(trees: readonly TreeSpot[], origin: Vec, direction: Vec): TreeSpot | null {
  let best: { tree: TreeSpot; along: number } | null = null;
  for (const tree of trees) {
    const along = hit(tree, origin, direction);
    if (along !== null && (!best || along < best.along)) best = { tree, along };
  }
  return best?.tree ?? null;
}

/** Der Baum, der an der Zielstelle das Graben sperrt (`Forest.blocksDigging`): Wer dort gräbt, meint ihn. */
export function treeInWay(trees: readonly TreeSpot[], aim: Spot): TreeSpot | null {
  const { i, j } = nearestPoint(aim.x, aim.z);
  return trees.find((t) => Math.abs(t.i - i) <= 1 && Math.abs(t.j - j) <= 1) ?? null;
}

/** Der Baum, der auf dem Weg von den Füßen zur Zielstelle steht; bei mehreren der nächste an den Füßen. */
export function treeOnWay(trees: readonly TreeSpot[], feet: Spot, aim: Spot): TreeSpot | null {
  const [wx, wz] = [aim.x - feet.x, aim.z - feet.z];
  const length = wx * wx + wz * wz || 1;
  const away = (t: TreeSpot): number => Math.hypot(t.x - feet.x, t.z - feet.z);
  const onWay = trees.filter((t) => {
    const k = Math.max(0, Math.min(1, ((t.x - feet.x) * wx + (t.z - feet.z) * wz) / length));
    // Bei k = 0 steht er hinter der Figur.
    return k > 0 && Math.hypot(t.x - feet.x - wx * k, t.z - feet.z - wz * k) <= TRUNK_M;
  });
  return onWay.sort((a, b) => away(a) - away(b))[0] ?? null;
}
