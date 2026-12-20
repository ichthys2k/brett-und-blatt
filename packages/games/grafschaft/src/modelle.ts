/**
 * Zuordnung der Grafschaft-Plättchen zu Teilen des Kenney Hexagon Kits (#1851), nur für den 3D-Modus.
 * Reine Funktionen: aus Plättchen und Nachbarn entsteht eine Liste `TileModelPart[]` (Grund plus Aufsatz),
 * die `tisch.ts` an das Plättchen hängt. Die Spiellogik kennt nichts davon.
 *
 * Lage im Kit: Plättchen 1 breit (Kante zu Kante, x), Ecken zeigen nach ±z. Richtung `d` (wie `HEX_DIRECTIONS`)
 * liegt bei `rotY = 60·d`: 0 = +x, 1 = schräg nach hinten rechts, 2 = hinten links, 3 = −x, 4 = vorn links, 5 = vorn rechts.
 * Die Weg- und Flussteile haben im Grundzustand Anschlüsse an den unten gelisteten Richtungen
 * (aus den Dreiecken der GLB-Dateien gemessen).
 */
import type { TileModelPart } from '@brett-und-blatt/engine';
import { HEX_DIRECTIONS, hexKey, type PlacedTile } from './rules';

export const HEX_KIT = 'hexagon-kit';

type Rot = NonNullable<TileModelPart['rotY']>;

/** Anschlüsse der Weg- und Flussteile im Grundzustand (Richtungsnummern 0–5). */
export const LINE_PIECES: readonly { suffix: string; dirs: readonly number[] }[] = [
  { suffix: 'end', dirs: [3] },
  { suffix: 'straight', dirs: [0, 3] },
  { suffix: 'corner', dirs: [1, 3] },
  { suffix: 'corner-sharp', dirs: [2, 3] },
  { suffix: 'intersectionA', dirs: [1, 2, 3] },
  { suffix: 'intersectionB', dirs: [0, 1, 3] },
  { suffix: 'intersectionC', dirs: [0, 3, 5] },
  { suffix: 'intersectionF', dirs: [1, 3, 5] },
  { suffix: 'intersectionD', dirs: [0, 1, 3, 5] },
  { suffix: 'intersectionE', dirs: [0, 2, 3, 5] },
  { suffix: 'intersectionH', dirs: [0, 1, 2, 3] },
  { suffix: 'intersectionG', dirs: [0, 1, 2, 3, 5] },
  { suffix: 'crossing', dirs: [0, 1, 2, 3, 4, 5] },
];

/** `neighbours[d]` ist wahr, wenn in Richtung `d` ein Plättchen mit Fluss bzw. Weg liegt. */
export type Neighbours = readonly boolean[];

function linePieceFor(prefix: 'river' | 'path', neighbours: Neighbours): { model: string; rotY: Rot } {
  const wanted = new Set<number>();
  neighbours.forEach((on, d) => on && wanted.add(d));
  if (wanted.size === 0) return { model: `${prefix}-start`, rotY: 0 };
  let best: { model: string; rotY: Rot; score: number } | null = null;
  for (const piece of LINE_PIECES) {
    for (let k = 0; k < 6; k += 1) {
      const dirs = piece.dirs.map((d) => (d + k) % 6);
      const hit = dirs.filter((d) => wanted.has(d)).length;
      const extra = dirs.length - hit;
      const missing = wanted.size - hit;
      // Passt genau: höchste Wertung; sonst möglichst viele Anschlüsse treffen, überzählige kosten mehr als fehlende.
      const score = hit * 3 - extra * 2 - missing;
      if (!best || score > best.score) best = { model: `${prefix}-${piece.suffix}`, rotY: (k * 60) as Rot, score };
    }
  }
  return { model: best!.model, rotY: best!.rotY };
}

/** Flussteil samt Drehung für die Nachbarn mit Fluss (ohne Nachbarn: Quelle `river-start`). */
export function riverPieceFor(neighbours: Neighbours): { model: string; rotY: Rot } {
  return linePieceFor('river', neighbours);
}

/** Wegteil samt Drehung für die Nachbarn mit Weg (ohne Nachbarn: `path-start`). */
export function roadPieceFor(neighbours: Neighbours): { model: string; rotY: Rot } {
  return linePieceFor('path', neighbours);
}

/** Kleine, feste Streuung aus den Koordinaten (kein Zufall im Spielstand: gleiche Lage, gleiches Bild). */
export function scatter(q: number, r: number): number {
  return (Math.imul(q + 17, 73856093) ^ Math.imul(r + 31, 19349663)) >>> 0;
}

const PLAIN = (model: string, extra: Partial<TileModelPart> = {}): TileModelPart => ({ kit: HEX_KIT, model, ...extra });

/** Höhe der Grundfläche der Teile, auf die Weg oder Baum gesetzt werden (Plättchenbreiten). */
const GROUND_TOP: Record<string, number> = { grass: 0.2, dirt: 0.1, stone: 0.2 };

/** Ein Baum seitlich versetzt in eine Richtung ohne Fluss oder Weg (bei vollem Kreuz: keiner). */
function treeBeside(neighbours: Neighbours, top: number, seed: number): TileModelPart[] {
  const free = [0, 1, 2, 3, 4, 5].filter((d) => !neighbours[d]);
  if (free.length === 0) return [];
  const d = free[seed % free.length]!;
  const a = (d * Math.PI) / 3;
  return [PLAIN('unit-tree', { offset: [round(0.3 * Math.cos(a)), top, round(-0.3 * Math.sin(a))] })];
}

const round = (v: number) => Math.round(v * 1000) / 1000;

/** Nachbar-Flags je Richtung aus dem Brett; `has` entscheidet, was als Anschluss zählt. */
export function neighbourFlags(board: Record<string, PlacedTile>, q: number, r: number, has: (t: PlacedTile) => boolean): boolean[] {
  return HEX_DIRECTIONS.map(([dq, dr]) => {
    const t = board[hexKey(q + dq, r + dr)];
    return t !== undefined && has(t);
  });
}

/**
 * Modellteile eines Plättchens. Fluss: das Flussteil bringt Gras mit und ersetzt den Grund. Weg: dünnes Wegteil auf einem
 * flachen Grund (Gras, Erde oder Stein). Teiche bleiben Wasser (Flüsse münden hinein), Dörfer und Berge mit Weg zeigen
 * den Weg nur auf den Nachbarn.
 */
export function tileModelParts(t: PlacedTile, board: Record<string, PlacedTile>): TileModelPart[] {
  const seed = scatter(t.q, t.r);
  // Startplättchen: die Burg Eichenhain, an die Flüsse und Wege der Nachbarn führen.
  if (t.id === 0) return [PLAIN('building-castle')];
  const riverN = neighbourFlags(board, t.q, t.r, (n) => !!n.river || n.type === 'teich');
  const roadN = neighbourFlags(board, t.q, t.r, (n) => !!n.road);

  switch (t.type) {
    case 'teich':
      return [PLAIN(['water', 'water', 'water-rocks', 'water-island'][seed % 4]!)];
    case 'dorf':
      return [PLAIN('building-village')];
    case 'feld':
      if (t.mill) return [PLAIN('building-mill')];
      if (t.road) return [PLAIN('dirt'), PLAIN(roadPieceFor(roadN).model, { rotY: roadPieceFor(roadN).rotY, offset: [0, GROUND_TOP.dirt!, 0] })];
      return [PLAIN('building-farm')];
    case 'berg':
      if (t.road) return [PLAIN('stone'), PLAIN(roadPieceFor(roadN).model, { rotY: roadPieceFor(roadN).rotY, offset: [0, GROUND_TOP.stone!, 0] })];
      return [PLAIN('stone-mountain')];
    case 'wald':
    case 'wiese': {
      const forest = t.type === 'wald';
      if (t.river) {
        const p = riverPieceFor(riverN);
        return [PLAIN(p.model, { rotY: p.rotY }), ...(forest || seed % 4 === 0 ? treeBeside(riverN, GROUND_TOP.grass!, seed) : [])];
      }
      if (t.road) {
        const p = roadPieceFor(roadN);
        return [
          PLAIN('grass'),
          PLAIN(p.model, { rotY: p.rotY, offset: [0, GROUND_TOP.grass!, 0] }),
          ...(forest || seed % 4 === 0 ? treeBeside(roadN, GROUND_TOP.grass!, seed) : []),
        ];
      }
      if (forest) return [PLAIN('grass-forest')];
      return seed % 5 === 0 ? [PLAIN('grass'), PLAIN('unit-tree', { offset: [round(((seed >> 3) % 5) * 0.1 - 0.2), GROUND_TOP.grass!, round(((seed >> 6) % 5) * 0.08 - 0.16)] })] : [PLAIN('grass')];
    }
  }
}
