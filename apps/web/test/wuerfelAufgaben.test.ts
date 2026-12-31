import { cellsToRects, Rng } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { cornerPoint, CORNERS, frames, letterTask, matchTask, netPoints, pipTask, placeTask, possibleViews, tipTask, PATTERNS } from '../src/lib/wuerfelAufgaben';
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
