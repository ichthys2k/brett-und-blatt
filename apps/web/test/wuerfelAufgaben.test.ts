import { cellsToRects, Rng } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { cornerPoint, CORNERS, frames, letterTask, matchTask, netPoints, pipTask, placeTask, possibleViews, tipTask, PATTERNS, edgeTask, lineTask, diagonalEnds, EDGE_NAMES } from '../src/lib/wuerfelAufgaben';
import { CUBE_NET_LIST } from '../src/lib/faltAufgaben';

// Kreuz mit der Vorderfläche in der Mitte: links, rechts, oben, unten und darunter hinten.
const CROSS = cellsToRects([
  [1, 1],
  [0, 1],
  [2, 1],
  [1, 0],
  [1, 2],
  [1, 3],
]);

describe('Würfel-Aufgaben', () => {
  it('klappt die Flächen nach hinten, die bedruckte Seite außen', () => {
    expect(frames(CROSS).map((f) => f.n)).toEqual([
      [0, 0, 1],
      [-1, 0, 0],
      [1, 0, 0],
      [0, 1, 0],
      [0, -1, 0],
      [0, 0, -1],
    ]);
  });

  it('sieht rechts die Fläche, die im Kreuz rechts liegt', () => {
    const views = possibleViews(CROSS, PATTERNS);
    expect(views).toHaveLength(24);
    // Vorne Fläche 0, oben Fläche 3, rechts Fläche 2.
    expect(views).toContainEqual({ front: PATTERNS[0], top: PATTERNS[3], right: PATTERNS[2] });
    expect(views).not.toContainEqual({ front: PATTERNS[0], top: PATTERNS[3], right: PATTERNS[1] });
  });

  it('beschriftet in jedem Netz gleiche Raumecken gleich', () => {
    for (const cells of CUBE_NET_LIST) {
      const faces = cellsToRects(cells);
      const f = frames(faces);
      expect(new Set(faces.flatMap((_, i) => CORNERS.map((at) => cornerPoint(f[i]!, at).join()))).size).toBe(8);
      expect(new Set(netPoints(faces).map((p) => p.letter)).size).toBe(8);
    }
  });

  it('gibt jeder Körperkante im Netz ihren Buchstaben', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const task = edgeTask(Rng.fromSeed(String(seed)), 'schwer');
      expect(new Set(task.sides.map((s) => s.edge))).toEqual(new Set(EDGE_NAMES));
      expect(task.given.map((i) => task.sides[i]!.edge)).toEqual(['a', 'e']);
      expect([...task.size].sort()).toEqual([2, 3, 4]);
      // Gleiche Kante, gleiche Länge: a–c laufen quer, e–h senkrecht.
      for (const s of task.sides) {
        const flat = task.faces.find((f) => (s.y === f.y || s.y === f.y + f.h) && s.x === f.x + f.w / 2);
        const upright = task.faces.find((f) => (s.x === f.x || s.x === f.x + f.w) && s.y === f.y + f.h / 2);
        const length = flat ? flat.w : upright!.h;
        const [w, h, d] = task.size;
        const expected = 'aick'.includes(s.edge) ? w : 'efgh'.includes(s.edge) ? h : d;
        expect(length).toBe(expected);
      }
    }
  });

  it('malt Diagonalen nur auf Flächen, die untere Fläche liegt unten', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const task = lineTask(Rng.fromSeed(String(seed)), seed % 2 ? 'leicht' : 'schwer');
      const f = frames(task.faces);
      expect(f[task.bottom]!.n).toEqual([0, -1, 0]);
      for (const [i, slant] of Object.entries(task.lines)) {
        const [p, q] = diagonalEnds(f[Number(i)]!, slant);
        expect(p.filter((v, k) => v !== q[k])).toHaveLength(2);
      }
      expect(Object.keys(task.lines)).toHaveLength(seed % 2 ? 2 : 4);
    }
  });

  it('stellt lösbare Aufgaben', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const rng = Rng.fromSeed(String(seed));
      const level = seed % 2 ? 'leicht' : 'schwer';
      const match = matchTask(rng, level);
      expect(match.fits).toContain(true);
      expect(match.fits).toContain(false);
      const pips = pipTask(rng, level);
      expect([...pips.pips].sort()).toEqual([1, 2, 3, 4, 5, 6]);
      expect(new Set(pips.hidden.map((i) => Math.min(pips.pips[i]!, 7 - pips.pips[i]!))).size).toBe(pips.hidden.length);
      const places = placeTask(rng);
      expect([...places.places].sort()).toEqual(['h', 'l', 'o', 'r', 'u', 'v']);
      expect(places.places[0]).toBe('u');
      const letters = letterTask(rng, level);
      expect(letters.given.map((i) => letters.points[i]!.letter)).toEqual(['A', 'B', 'E']);
      const tip = tipTask(rng);
      expect(tip.wanted).toHaveLength(3);
      expect(tip.wanted).toContain(tip.given);
    }
  });
});
