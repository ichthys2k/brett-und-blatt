/**
 * Das Wegenetz des Flüsterwalds: Dorf unten, Schloss mit Schlüsselfeld in der Mitte, Wege mit
 * Abzweigungen und Schleifen, 13 Baumfelder. Feste Daten – das Netz wird beim Laden einmal
 * aus Kreuzungen und Wegen erzeugt. Koordinaten im Brett 1000 × 1400 (Hochformat).
 */

export interface WoodNode {
  id: number;
  x: number;
  y: number;
  /** Kreuzung oder besonderer Ort ('village', 'castle', 'junction'), sonst ein Wegfeld. */
  kind: 'village' | 'castle' | 'junction' | 'path';
  /** Nummer des Baums, der neben diesem Feld steht, sonst null. */
  tree: number | null;
}

export const BOARD_WIDTH = 1000;
export const BOARD_HEIGHT = 1400;

/** Kreuzungen und Orte (Reihenfolge = Feldnummer). */
const JUNCTIONS: { key: string; x: number; y: number; kind: WoodNode['kind'] }[] = [
  { key: 'V', x: 500, y: 1320, kind: 'village' },
  { key: 'A', x: 220, y: 1170, kind: 'junction' },
  { key: 'B', x: 780, y: 1170, kind: 'junction' },
  { key: 'C', x: 500, y: 1040, kind: 'junction' },
  { key: 'D', x: 105, y: 860, kind: 'junction' },
  { key: 'E', x: 895, y: 860, kind: 'junction' },
  { key: 'F', x: 330, y: 770, kind: 'junction' },
  { key: 'G', x: 670, y: 770, kind: 'junction' },
  { key: 'K', x: 500, y: 705, kind: 'castle' },
  { key: 'H', x: 150, y: 420, kind: 'junction' },
  { key: 'I', x: 850, y: 420, kind: 'junction' },
  { key: 'J', x: 500, y: 150, kind: 'junction' },
];

/**
 * Wege zwischen zwei Kreuzungen mit der Zahl der Felder dazwischen. `bend` biegt den Weg
 * (Versatz der Mitte quer zur Richtung, in Brettpunkten), `trees` sind die Stellen auf dem
 * Weg (0 = erstes Feld nach `from`), an denen ein Baum steht. Auf welcher Seite des Wegs er
 * steht, wird beim Aufbau so gewählt, dass er möglichst viel Platz hat.
 */
const PATHS: { from: string; to: string; fields: number; bend: number; trees?: number[] }[] = [
  { from: 'V', to: 'A', fields: 3, bend: -30, trees: [1] },
  { from: 'V', to: 'B', fields: 3, bend: 30, trees: [1] },
  { from: 'V', to: 'C', fields: 3, bend: 0, trees: [1] },
  { from: 'A', to: 'C', fields: 3, bend: 25 },
  { from: 'B', to: 'C', fields: 3, bend: -25 },
  { from: 'A', to: 'D', fields: 4, bend: -40, trees: [2] },
  { from: 'B', to: 'E', fields: 4, bend: 40, trees: [2] },
  { from: 'C', to: 'F', fields: 3, bend: -20, trees: [1] },
  { from: 'C', to: 'G', fields: 3, bend: 20, trees: [1] },
  { from: 'D', to: 'F', fields: 3, bend: -30, trees: [1] },
  { from: 'E', to: 'G', fields: 3, bend: 30, trees: [1] },
  { from: 'F', to: 'K', fields: 2, bend: -10 },
  { from: 'G', to: 'K', fields: 2, bend: 10 },
  { from: 'D', to: 'H', fields: 5, bend: 50, trees: [2] },
  { from: 'E', to: 'I', fields: 5, bend: -50, trees: [2] },
  { from: 'F', to: 'H', fields: 4, bend: -40 },
  { from: 'G', to: 'I', fields: 4, bend: 40 },
  { from: 'H', to: 'J', fields: 4, bend: -70, trees: [1] },
  { from: 'I', to: 'J', fields: 4, bend: 70, trees: [1] },
];

/** Wo ein Baum neben seinem Feld steht (für die Zeichnung). */
export interface TreeSpot {
  field: number;
  x: number;
  y: number;
}

/** Ein Weg zwischen zwei Kreuzungen als Feldfolge (für die Zeichnung). */
export interface WoodPath {
  fields: number[];
}

function build() {
  const nodes: WoodNode[] = [];
  const index = new Map<string, number>();
  for (const j of JUNCTIONS) {
    index.set(j.key, nodes.length);
    nodes.push({ id: nodes.length, x: j.x, y: j.y, kind: j.kind, tree: null });
  }
  const adjacency: number[][] = nodes.map(() => []);
  const link = (a: number, b: number) => {
    adjacency[a]!.push(b);
    adjacency[b]!.push(a);
  };
  const treeSpots: TreeSpot[] = [];
  const pendingTrees: { field: number; x: number; y: number; nx: number; ny: number }[] = [];
  const paths: WoodPath[] = [];
  for (const path of PATHS) {
    const a = nodes[index.get(path.from)!]!;
    const b = nodes[index.get(path.to)!]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    const nx = -dy / length;
    const ny = dx / length;
    // Quadratische Kurve: Kontrollpunkt so, dass die Mitte um `bend` versetzt liegt.
    const cx = (a.x + b.x) / 2 + nx * path.bend * 2;
    const cy = (a.y + b.y) / 2 + ny * path.bend * 2;
    const point = (t: number) => ({
      x: (1 - t) ** 2 * a.x + 2 * (1 - t) * t * cx + t ** 2 * b.x,
      y: (1 - t) ** 2 * a.y + 2 * (1 - t) * t * cy + t ** 2 * b.y,
    });
    let previous = a.id;
    const fields = [a.id];
    for (let i = 0; i < path.fields; i++) {
      const t = (i + 1) / (path.fields + 1);
      const p = point(t);
      const id = nodes.length;
      nodes.push({ id, x: Math.round(p.x), y: Math.round(p.y), kind: 'path', tree: null });
      adjacency.push([]);
      link(previous, id);
      previous = id;
      fields.push(id);
      if (path.trees?.includes(i)) {
        // Richtung des Wegs an dieser Stelle, der Baum steht später quer dazu.
        const q = point(t + 0.01);
        const tl = Math.hypot(q.x - p.x, q.y - p.y);
        pendingTrees.push({ field: id, x: p.x, y: p.y, nx: -(q.y - p.y) / tl, ny: (q.x - p.x) / tl });
      }
    }
    link(previous, b.id);
    fields.push(b.id);
    paths.push({ fields });
  }
  // Jeder Baum bekommt die Stelle quer zum Weg, an der er am weitesten von Feldern, Schloss,
  // Dorf und schon gesetzten Bäumen entfernt ist.
  const castle = nodes[index.get('K')!]!;
  const village = nodes[index.get('V')!]!;
  for (const tree of pendingTrees) {
    let best = { x: 0, y: 0, room: -Infinity };
    for (const side of [1, -1]) {
      for (const distance of [74, 88]) {
        const x = tree.x + tree.nx * distance * side;
        const y = tree.y + tree.ny * distance * side;
        let room = Math.min(x - 40, BOARD_WIDTH - 40 - x, y - 40) * 1.5;
        for (const node of nodes) if (node.id !== tree.field) room = Math.min(room, Math.hypot(node.x - x, node.y - (y + 10)) - 20);
        for (const spot of treeSpots) room = Math.min(room, Math.hypot(spot.x - x, spot.y - y) * 0.6);
        // Schloss (Mauer über dem Tor) und Dorf freihalten.
        if (Math.abs(x - castle.x) < 190 && y > castle.y - 330 && y < castle.y + 10) room -= 200;
        if (Math.abs(x - village.x) < 190 && y > village.y - 60) room -= 200;
        room -= distance * 0.1;
        if (room > best.room) best = { x, y, room };
      }
    }
    treeSpots.push({ field: tree.field, x: Math.round(best.x), y: Math.round(best.y) });
  }
  // Bäume von oben nach unten, links nach rechts nummerieren – so findet man „Baum 1“ oben links.
  treeSpots.sort((p, q) => p.y - q.y || p.x - q.x);
  treeSpots.forEach((spot, i) => (nodes[spot.field]!.tree = i));
  return { nodes, adjacency, treeSpots, paths, village: index.get('V')!, castle: index.get('K')! };
}

const built = build();

export const NODES: readonly WoodNode[] = built.nodes;
export const ADJACENCY: readonly (readonly number[])[] = built.adjacency;
export const TREE_SPOTS: readonly TreeSpot[] = built.treeSpots;
export const PATHS_DRAWN: readonly WoodPath[] = built.paths;
/** Das Dorf: Start, Platz für alle, hier wird niemand geschlagen. */
export const VILLAGE = built.village;
/** Das Schlüsselfeld am Schlosstor: nur mit genauer Augenzahl, man kann nicht hindurchziehen. */
export const CASTLE = built.castle;
export const TREE_COUNT = TREE_SPOTS.length;
/** Feld, an dem Baum `tree` steht. */
export const TREE_FIELDS: readonly number[] = TREE_SPOTS.map((s) => s.field);

/**
 * Endfelder aller Wege mit genau `steps` Schritten ab `from`, die unterwegs nicht umkehren
 * (kein Schritt zurück auf das gerade verlassene Feld). Durch das Schlüsselfeld führt kein Weg
 * hindurch – es kann nur Endfeld sein.
 */
export function reachable(from: number, steps: number): number[] {
  const ends = new Set<number>();
  const walk = (at: number, came: number, left: number) => {
    if (left === 0) {
      ends.add(at);
      return;
    }
    if (at === CASTLE && came !== -1) return;
    for (const next of ADJACENCY[at]!) {
      if (next === came) continue;
      walk(next, at, left - 1);
    }
  };
  walk(from, -1, steps);
  ends.delete(from);
  return [...ends].sort((a, b) => a - b);
}

/** Kürzeste Entfernung zwischen zwei Feldern (ohne Richtungsregel), für Bots und Anzeigen. */
export const DISTANCES: readonly (readonly number[])[] = NODES.map((start) => {
  const dist = NODES.map(() => Infinity);
  dist[start.id] = 0;
  const queue = [start.id];
  while (queue.length > 0) {
    const at = queue.shift()!;
    if (at === CASTLE && at !== start.id) continue;
    for (const next of ADJACENCY[at]!) {
      if (dist[next] === Infinity) {
        dist[next] = dist[at]! + 1;
        queue.push(next);
      }
    }
  }
  return dist;
});
