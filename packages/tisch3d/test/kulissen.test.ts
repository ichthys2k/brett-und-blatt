/** Kulissen-System (#1498): Tischart, Grundfläche, Zuordnung und Auswahl. */
import type { TableSpec, Zone } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import {
  BACKDROPS,
  BACKDROP_ASSIGNMENT,
  TABLE_KINDS,
  backdropFor,
  backdropsForKind,
  boardPieces,
  detectBursts,
  squareFootprint,
  tableFootprint,
  tableKindOf,
  type BackdropAssignment,
} from '../src/kulissen';

const spec = (zones: Zone[], objects: TableSpec['objects'] = []): TableSpec => ({ zones, objects, actions: [] }) as unknown as TableSpec;
const grid = (plate: number, at?: [number, number]): Zone => ({ kind: 'grid', id: `g${at?.join() ?? ''}`, cols: 8, rows: 8, cell: plate / 8, plate: [plate, plate], ...(at ? { at } : {}) }) as Zone;
const piece = { shape: 'disc' as const, color: 'dark' as const };

describe('Tischart', () => {
  it('erkennt Bretter, Sterne, Gestelle, Würfel, Legebänke, Felder je Platz, Karten, Kampftisch und „ohne“', () => {
    expect(tableKindOf(spec([grid(0.45)]))).toBe('brett');
    expect(tableKindOf(spec([{ kind: 'points', id: 'p', points: [[0, 0]], lines: [], plate: [0.56, 0.56], shape: 'hex' } as Zone]))).toBe('stern');
    expect(tableKindOf(spec([{ kind: 'rack', id: 'r', cols: 7, rows: 6, cell: 0.05 } as Zone]))).toBe('gestell');
    expect(tableKindOf(spec([grid(0.4), { kind: 'cup', id: 'c', at: [0.3, 0.1] } as Zone]))).toBe('wuerfel');
    expect(tableKindOf(spec([grid(0.45), { kind: 'bench', id: 'b' } as unknown as Zone]))).toBe('lege');
    expect(tableKindOf(spec([grid(0.25, [-0.14, 0]), grid(0.25, [0.14, 0])]))).toBe('plaetze');
    expect(tableKindOf(spec([{ kind: 'hand', id: 'h' } as unknown as Zone]))).toBe('karten');
    expect(tableKindOf(spec([{ kind: 'arena', id: 'a' } as unknown as Zone, { kind: 'hand', id: 'h' } as unknown as Zone]))).toBe('kampf');
    expect(tableKindOf(spec([{ kind: 'sign', id: 's', at: [0, -0.3], lines: ['?'] } as unknown as Zone]))).toBe('ohne');
  });
});

describe('Grundfläche', () => {
  it('umfasst Bretter und Dinge daneben', () => {
    const dame = tableFootprint(spec([grid(0.45)]));
    expect(dame).toEqual(squareFootprint(0.45));
    const go = tableFootprint(spec([grid(0.47), { kind: 'supply', id: 's', owner: 0, at: [0.31, 0.16], style: 'bowl', piece } as Zone]));
    expect(go.halfWidth).toBeCloseTo(0.235, 5);
    expect(go.radius).toBeCloseTo(Math.hypot(0.31, 0.16) + 0.055, 5);
    const rund = tableFootprint(spec([{ kind: 'points', id: 'p', points: [], lines: [], plate: [0.62, 0.62], shape: 'round' } as Zone]));
    expect(rund).toMatchObject({ shape: 'round', radius: 0.31 });
  });
  it('ohne Brett: Kreis von 0,25 m', () => {
    expect(tableFootprint(spec([]))).toMatchObject({ radius: 0.25, shape: 'round' });
  });
});

describe('Zuordnung und Auswahl', () => {
  it('jede eingetragene Kulisse existiert und kann die Tischart bzw. die Art des Spiels', () => {
    for (const [kind, id] of Object.entries(BACKDROP_ASSIGNMENT.tischarten)) {
      expect(TABLE_KINDS).toContain(kind);
      expect(BACKDROPS[id!], `${kind} → ${id}`).toBeDefined();
      expect(BACKDROPS[id!]!.kinds).toContain(kind);
    }
    for (const [game, entry] of Object.entries(BACKDROP_ASSIGNMENT.spiele)) expect(BACKDROPS[entry.kulisse], `${game} → ${entry.kulisse}`).toBeDefined();
  });

  it('jede Kulisse hat Kennung, Namen, Tischarten und Budget; jede Tischart mindestens eine Kulisse', () => {
    for (const [id, b] of Object.entries(BACKDROPS)) {
      expect(b.id).toBe(id);
      expect(b.name.length).toBeGreaterThan(0);
      expect(b.kinds.length).toBeGreaterThan(0);
      expect(b.budget.pointLights).toBeGreaterThanOrEqual(0);
    }
    for (const kind of TABLE_KINDS) expect(backdropsForKind(kind).length).toBeGreaterThan(0);
  });

  const test: BackdropAssignment = { tischarten: { brett: 'marktplatz' }, spiele: { dame: { kulisse: 'marktplatz', optionen: { ablagen: true } }, reversi: { kulisse: 'schlicht' } } };
  const klein = squareFootprint(0.45);

  it('Reihenfolge: eigene Wahl → Spiel → Tischart → Schlicht', () => {
    expect(backdropFor({ gameId: 'go', kind: 'brett', footprint: klein }, test)).toMatchObject({ backdrop: { id: 'marktplatz' }, source: 'tischart', options: {} });
    expect(backdropFor({ gameId: 'dame', kind: 'brett', footprint: klein }, test)).toMatchObject({ backdrop: { id: 'marktplatz' }, source: 'spiel', options: { ablagen: true } });
    expect(backdropFor({ gameId: 'reversi', kind: 'brett', footprint: klein }, test)).toMatchObject({ backdrop: { id: 'schlicht' }, source: 'spiel' });
    expect(backdropFor({ gameId: 'reversi', kind: 'brett', footprint: klein, choice: 'marktplatz' }, test)).toMatchObject({ backdrop: { id: 'marktplatz' }, source: 'wahl' });
    expect(backdropFor({ gameId: 'uno', kind: 'karten', footprint: klein }, test)).toMatchObject({ backdrop: { id: 'schlicht' }, source: 'rueckfall' });
  });

  it('ändert eine Tischart-Zeile die Kulisse aller Spiele dieser Art', () => {
    const anders: BackdropAssignment = { ...test, tischarten: { brett: 'schlicht' } };
    expect(backdropFor({ gameId: 'go', kind: 'brett', footprint: klein }, anders).backdrop.id).toBe('schlicht');
    expect(backdropFor({ gameId: 'dame', kind: 'brett', footprint: klein }, anders).backdrop.id).toBe('marktplatz');
  });

  it('übergeht unpassende Kulissen: falsche Tischart, unbekannte Wahl, zu groß für VR', () => {
    expect(backdropFor({ gameId: 'x', kind: 'karten', footprint: klein, choice: 'marktplatz' }, test).backdrop.id).toBe('schlicht');
    expect(backdropFor({ gameId: 'go', kind: 'brett', footprint: klein, choice: 'gibtsnicht' }, test).source).toBe('tischart');
    const gross = { halfWidth: 0.3, halfDepth: 0.3, radius: 0.45, shape: 'rect' as const };
    expect(backdropFor({ gameId: 'go', kind: 'brett', footprint: gross, vr: true }, test).backdrop.id).toBe('schlicht');
    expect(backdropFor({ gameId: 'go', kind: 'brett', footprint: klein, vr: true }, test).backdrop.id).toBe('marktplatz');
  });
});

describe('Spiel-Reaktionen auf jedem Brett', () => {
  const g = grid(0.4);
  const at = (o: { id: string; at: number; crowned?: boolean }) => ({ id: o.id, ...piece, ...(o.crowned ? { crowned: true } : {}), spot: { zone: g.id, at: o.at } });
  it('Funken bei neuer Krone, Staub an frei gewordenen Feldern', () => {
    const before = boardPieces(spec([g], [at({ id: 'a', at: 0 }), at({ id: 'b', at: 9 }), at({ id: 'c', at: 20 })] as TableSpec['objects']));
    const after = boardPieces(spec([g], [at({ id: 'a2', at: 18, crowned: true }), at({ id: 'c', at: 20 })] as TableSpec['objects']));
    const bursts = detectBursts(before, after);
    expect(bursts.filter((b) => b.kind === 'crown')).toHaveLength(1);
    expect(bursts.filter((b) => b.kind === 'capture')).toHaveLength(2);
  });
  it('kein Staub, wenn nur gezogen wird', () => {
    const before = boardPieces(spec([g], [at({ id: 'a', at: 0 })] as TableSpec['objects']));
    const after = boardPieces(spec([g], [at({ id: 'a', at: 1 })] as TableSpec['objects']));
    expect(detectBursts(before, after)).toEqual([]);
  });
});
