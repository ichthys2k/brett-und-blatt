/** Zuordnung der Plättchen zu Teilen des Kenney Hexagon Kits (#1851): Modelle, Drehung von Fluss und Weg. */
import { hasKenneyModel } from '@brett-und-blatt/kenney3d/light';
import { describe, expect, it } from 'vitest';
import { LINE_PIECES, riverPieceFor, roadPieceFor, tileModelParts, type Neighbours } from '../src/modelle';
import { buildStandardDeck, hexKey, type PlacedTile } from '../src/rules';

const maskOf = (dirs: number[]): Neighbours => [0, 1, 2, 3, 4, 5].map((d) => dirs.includes(d));
const tile = (over: Partial<PlacedTile> & Pick<PlacedTile, 'type'>, q = 1, r = 0): PlacedTile => ({ id: 5, q, r, owner: 0, ...over });

describe('Fluss und Weg: Teil und Drehung', () => {
  it('ohne Nachbarn: Quelle bzw. Wegbeginn', () => {
    expect(riverPieceFor(maskOf([]))).toEqual({ model: 'river-start', rotY: 0 });
    expect(roadPieceFor(maskOf([]))).toEqual({ model: 'path-start', rotY: 0 });
  });

  it('gerade, Ecke und Ende drehen in 60°-Schritten', () => {
    expect(riverPieceFor(maskOf([0, 3]))).toEqual({ model: 'river-straight', rotY: 0 });
    expect(riverPieceFor(maskOf([1, 4]))).toEqual({ model: 'river-straight', rotY: 60 });
    expect(riverPieceFor(maskOf([2, 5]))).toEqual({ model: 'river-straight', rotY: 120 });
    expect(roadPieceFor(maskOf([3]))).toEqual({ model: 'path-end', rotY: 0 });
    expect(roadPieceFor(maskOf([0]))).toEqual({ model: 'path-end', rotY: 180 });
    expect(roadPieceFor(maskOf([1, 3]))).toEqual({ model: 'path-corner', rotY: 0 });
    expect(roadPieceFor(maskOf([2, 3]))).toEqual({ model: 'path-corner-sharp', rotY: 0 });
    expect(roadPieceFor(maskOf([0, 1, 2, 3, 4, 5]))).toEqual({ model: 'path-crossing', rotY: 0 });
  });

  it('jede Nachbarschaft von 1 bis 6 Richtungen findet ein Teil mit genau diesen Anschlüssen', () => {
    const base = new Map(LINE_PIECES.map((p) => [p.suffix, p.dirs]));
    for (let bits = 1; bits < 64; bits += 1) {
      const dirs = [0, 1, 2, 3, 4, 5].filter((d) => bits & (1 << d));
      for (const [prefix, pick] of [['river', riverPieceFor], ['path', roadPieceFor]] as const) {
        const { model, rotY } = pick(maskOf(dirs));
        const k = rotY / 60;
        const got = base.get(model.slice(prefix.length + 1))!.map((d) => (d + k) % 6).sort();
        expect(got, `${prefix} ${dirs}`).toEqual(dirs);
      }
    }
  });
});

describe('Plättchen zu Modellen', () => {
  const board: Record<string, PlacedTile> = {};
  const put = (t: PlacedTile) => (board[hexKey(t.q, t.r)] = t);
  const modelsOf = (t: PlacedTile) => tileModelParts(t, board).map((p) => p.model);

  it('Grundarten', () => {
    expect(modelsOf(tile({ type: 'wald' }))).toEqual(['grass-forest']);
    expect(modelsOf(tile({ type: 'feld' }))).toEqual(['building-farm']);
    expect(modelsOf(tile({ type: 'feld', mill: true }))).toEqual(['building-mill']);
    expect(modelsOf(tile({ type: 'berg' }))).toEqual(['stone-mountain']);
    expect(modelsOf(tile({ type: 'dorf' }))).toEqual(['building-village']);
    expect(['water', 'water-rocks', 'water-island']).toContain(modelsOf(tile({ type: 'teich' }))[0]);
    expect(modelsOf(tile({ type: 'wald', id: 0 }))).toEqual(['building-castle']);
  });

  it('Wiese: Gras, selten mit Baum; stabil je Koordinate', () => {
    const all = Array.from({ length: 40 }, (_, i) => modelsOf(tile({ type: 'wiese' }, i, 3)));
    expect(all.every((m) => m[0] === 'grass')).toBe(true);
    expect(all.some((m) => m.length === 2 && m[1] === 'unit-tree')).toBe(true);
    expect(all.some((m) => m.length === 1)).toBe(true);
    expect(modelsOf(tile({ type: 'wiese' }, 4, 3))).toEqual(modelsOf(tile({ type: 'wiese' }, 4, 3)));
  });

  it('Teiche wechseln je Koordinate', () => {
    const seen = new Set(Array.from({ length: 60 }, (_, i) => modelsOf(tile({ type: 'teich' }, i, i * 2))[0]));
    expect(seen).toEqual(new Set(['water', 'water-rocks', 'water-island']));
  });

  it('Fluss zeigt zum Nachbarn mit Fluss, Weg zum Nachbarn mit Weg', () => {
    put({ id: 0, type: 'wald', river: true, road: true, q: 0, r: 0, owner: -1 });
    const river = tile({ type: 'wiese', river: true }, 1, 0); // Burg liegt in Richtung 3 (−x)
    put(river);
    expect(tileModelParts(river, board)[0]).toMatchObject({ model: 'river-end', rotY: 0 });
    const east = tile({ type: 'wiese', river: true }, 2, 0);
    put(east);
    expect(tileModelParts(river, board)[0]).toMatchObject({ model: 'river-straight', rotY: 0 });
    const road = tile({ type: 'wald', road: true }, -1, 1); // Burg in Richtung 1 (q+1, r−1)
    put(road);
    const parts = tileModelParts(road, board);
    expect(parts.map((p) => p.model).slice(0, 2)).toEqual(['grass', 'path-end']);
    expect(parts[1]!.rotY).toBe(240);
    expect(parts.some((p) => p.model === 'unit-tree')).toBe(true);
  });

  it('jedes verwendete Modell steht im Manifest (alle Plättchenarten und Nachbarschaften)', () => {
    const used = new Set<string>();
    for (const t of buildStandardDeck()) for (const p of tileModelParts({ ...t, q: 3, r: 2, owner: 0 }, {})) used.add(`${p.kit}/${p.model}`);
    for (const piece of LINE_PIECES) {
      used.add(`hexagon-kit/river-${piece.suffix}`);
      used.add(`hexagon-kit/path-${piece.suffix}`);
    }
    for (const m of ['river-start', 'path-start', 'building-castle', 'unit-tree', 'water-island', 'water-rocks', 'stone', 'dirt']) used.add(`hexagon-kit/${m}`);
    for (const key of used) {
      const [kit, model] = key.split('/') as [string, string];
      expect(hasKenneyModel({ kit, model }), key).toBe(true);
    }
  });
});
