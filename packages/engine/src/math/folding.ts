/*
 * Netze falten: Ein Netz sind Rechtecke auf einem Raster (y nach unten). Zwei Flächen hängen zusammen, wenn sie eine
 * ganze Kante teilen; berühren sie sich nur teilweise, ist dort geschnitten. Gefaltet wird jede Fläche um 90 Grad
 * gegen ihre Nachbarin, danach wird geprüft, ob daraus ein Quader (oder eine offene Schachtel) entsteht.
 * Rein und ohne DOM, damit die Faltwerkstatt jede Lösung prüfen kann.
 */

export interface NetRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** An welcher Kante der Elternfläche eine Fläche hängt. */
export type HingeSide = 'right' | 'left' | 'bottom' | 'top';

export interface FoldHinge {
  parent: number;
  side: HingeSide;
}

export interface FoldResult {
  /** Baum ab Fläche 0; `null` für die Wurzel und für nicht erreichbare Flächen. */
  hinges: (FoldHinge | null)[];
  connected: boolean;
  /** Flächen liegen in vier Stück um einen Punkt (oder ähnlich): Das lässt sich nicht falten, ohne zu schneiden. */
  cycle: boolean;
  /** Flächen, die nach dem Falten auf derselben Seite liegen wie eine andere. */
  doubled: number[];
  /** Seite je Fläche (0 bis 5, gegenüber liegen 0/1, 2/3, 4/5); `null`, wenn sie auf keiner Seite liegt. */
  sides: (number | null)[];
  /** Raumachse (0 bis 2), in die die Breite bzw. Höhe jeder Fläche nach dem Falten zeigt. */
  axes: ([number, number] | null)[];
  /** Alle Flächen bedecken je eine eigene Seite eines gemeinsamen Quaders. */
  consistent: boolean;
  /** Sechs Flächen, geschlossener Körper. */
  closed: boolean;
  /** Fünf Flächen, oben oder an einer Seite offen. */
  openBox: boolean;
}

type Vec = [number, number, number];
const add = (a: Vec, b: Vec, k = 1): Vec => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Überlappen sich zwei Rechtecke mit ihrem Inneren? */
export const rectsOverlap = (a: NetRect, b: NetRect): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** An welcher Kante von `a` die Fläche `b` mit ganzer Kante anliegt, sonst `null`. */
export function hingeSide(a: NetRect, b: NetRect): HingeSide | null {
  if (a.y === b.y && a.h === b.h) {
    if (b.x === a.x + a.w) return 'right';
    if (b.x + b.w === a.x) return 'left';
  }
  if (a.x === b.x && a.w === b.w) {
    if (b.y === a.y + a.h) return 'bottom';
    if (b.y + b.h === a.y) return 'top';
  }
  return null;
}

export function foldNet(faces: readonly NetRect[]): FoldResult {
  const n = faces.length;
  const hinges: (FoldHinge | null)[] = faces.map(() => null);
  const frames: ({ o: Vec; u: Vec; v: Vec } | null)[] = faces.map(() => null);
  if (n > 0) frames[0] = { o: [faces[0]!.x, faces[0]!.y, 0], u: [1, 0, 0], v: [0, 1, 0] };
  const queue = n > 0 ? [0] : [];
  let edges = 0;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (hingeSide(faces[i]!, faces[j]!)) edges++;
  while (queue.length) {
    const p = queue.shift()!;
    const { o, u, v } = frames[p]!;
    const up = cross(u, v);
    for (let c = 0; c < n; c++) {
      if (frames[c]) continue;
      const side = hingeSide(faces[p]!, faces[c]!);
      if (!side) continue;
      const P = faces[p]!;
      const C = faces[c]!;
      hinges[c] = { parent: p, side };
      if (side === 'right') frames[c] = { o: add(o, u, P.w), u: up, v };
      else if (side === 'left') frames[c] = { o: add(o, up, C.w), u: add([0, 0, 0], up, -1), v };
      else if (side === 'bottom') frames[c] = { o: add(o, v, P.h), u, v: up };
      else frames[c] = { o: add(o, up, C.h), u, v: add([0, 0, 0], up, -1) };
      queue.push(c);
    }
  }
  const connected = n > 0 && frames.every((f) => f !== null);
  const cycle = connected && edges > n - 1;

  const corners = frames.map((f, i) => {
    if (!f) return null;
    const { w, h } = faces[i]!;
    return [f.o, add(f.o, f.u, w), add(f.o, f.v, h), add(add(f.o, f.u, w), f.v, h)];
  });
  const all = corners.flatMap((c) => c ?? []);
  const min = [0, 1, 2].map((k) => Math.min(...all.map((p) => p[k]!)));
  const max = [0, 1, 2].map((k) => Math.max(...all.map((p) => p[k]!)));
  const sides = corners.map((c) => {
    if (!c) return null;
    for (let k = 0; k < 3; k++) {
      const at: number = c[0]![k]!;
      if (!c.every((p) => p[k] === at)) continue;
      const covers = [0, 1, 2].every((j) => j === k || (Math.min(...c.map((p) => p[j]!)) === min[j] && Math.max(...c.map((p) => p[j]!)) === max[j]));
      if (!covers || min[k] === max[k]) return null;
      return at === min[k] ? k * 2 : at === max[k] ? k * 2 + 1 : null;
    }
    return null;
  });
  const doubled = sides.flatMap((s, i) => (s !== null && sides.some((t, j) => j !== i && t === s) ? [i] : []));
  const consistent = connected && !cycle && doubled.length === 0 && sides.every((s) => s !== null);
  const axis = (d: Vec) => d.findIndex((x) => x !== 0);
  const axes = frames.map((f): [number, number] | null => (f ? [axis(f.u), axis(f.v)] : null));
  return { hinges, connected, cycle, doubled, sides, axes, consistent, closed: consistent && n === 6, openBox: consistent && n === 5 };
}

/** Die gegenüberliegende Fläche in einem gefalteten Netz. */
export function oppositeFace(result: FoldResult, face: number): number | null {
  const s = result.sides[face];
  if (s === null || s === undefined) return null;
  const at = result.sides.indexOf(s ^ 1);
  return at < 0 ? null : at;
}

/** Ein Netz aus Einheitsquadraten. */
export const cellsToRects = (cells: readonly (readonly [number, number])[]): NetRect[] => cells.map(([x, y]) => ({ x, y, w: 1, h: 1 }));

/** Kennung eines Quadratnetzes, gleich für gedrehte, gespiegelte und verschobene Fassungen. */
export function canonicalNet(cells: readonly (readonly [number, number])[]): string {
  const variants: string[] = [];
  for (let s = 0; s < 8; s++) {
    const turned = cells.map(([x, y]) => {
      const [a, b] = s & 4 ? [y, x] : [x, y];
      return [s & 1 ? -a : a, s & 2 ? -b : b] as const;
    });
    const mx = Math.min(...turned.map((c) => c[0]));
    const my = Math.min(...turned.map((c) => c[1]));
    variants.push(
      turned
        .map(([x, y]) => `${x - mx},${y - my}`)
        .sort()
        .join(' '),
    );
  }
  return variants.sort()[0]!;
}

/**
 * Alle Plätze, an denen eine weitere Fläche an ganzer Kante anliegen kann. `dims` sind die beiden Kantenlängen der
 * neuen Fläche; sie passt an eine Kante, deren Länge eine davon ist.
 */
export function attachPositions(faces: readonly NetRect[], dims: readonly [number, number]): NetRect[] {
  const [p, q] = dims;
  const found = new Map<string, NetRect>();
  for (const f of faces) {
    const sizes: [number, number][] = [
      [p, q],
      [q, p],
    ];
    for (const [w, h] of sizes) {
      const spots: NetRect[] = [];
      if (h === f.h) spots.push({ x: f.x + f.w, y: f.y, w, h }, { x: f.x - w, y: f.y, w, h });
      if (w === f.w) spots.push({ x: f.x, y: f.y + f.h, w, h }, { x: f.x, y: f.y - h, w, h });
      for (const r of spots) if (!faces.some((g) => rectsOverlap(g, r))) found.set(`${r.x},${r.y},${r.w},${r.h}`, r);
    }
  }
  return [...found.values()];
}

/**
 * Netz eines Quaders mit den Kanten `dims`, in der Anordnung eines Würfelnetzes: Jede Fläche bekommt die Größe der
 * Quaderseite, auf der sie beim Würfel läge. `cells` kann auch ein Teil eines Netzes sein (offene Schachtel).
 */
export function cuboidNet(cells: readonly (readonly [number, number])[], dims: readonly [number, number, number]): NetRect[] {
  const cube = foldNet(cellsToRects(cells));
  const size = cube.axes.map((a) => ({ w: dims[a![0]]!, h: dims[a![1]]! }));
  const out: (NetRect | null)[] = cells.map(() => null);
  out[0] = { x: 0, y: 0, ...size[0]! };
  while (out.some((r) => !r)) {
    cube.hinges.forEach((hinge, i) => {
      if (!hinge || out[i]) return;
      const p = out[hinge.parent];
      if (!p) return;
      const { w, h } = size[i]!;
      const x = hinge.side === 'right' ? p.x + p.w : hinge.side === 'left' ? p.x - w : p.x;
      const y = hinge.side === 'bottom' ? p.y + p.h : hinge.side === 'top' ? p.y - h : p.y;
      out[i] = { x, y, w, h };
    });
  }
  return normalizeNet(out as NetRect[]);
}

/** Verschiebt ein Netz so, dass es links oben bei (`pad`, `pad`) beginnt. */
export function normalizeNet(faces: readonly NetRect[], pad = 0): NetRect[] {
  const mx = Math.min(...faces.map((f) => f.x));
  const my = Math.min(...faces.map((f) => f.y));
  return faces.map((f) => ({ ...f, x: f.x - mx + pad, y: f.y - my + pad }));
}
