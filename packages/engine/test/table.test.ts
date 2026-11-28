/** Auswahl über Wege im Tisch-Baukasten (S1, #964). */
import { describe, expect, it } from 'vitest';
import { checkTable } from '../src/testing/table';
import { drop, highlighted, select, type Spot, type TableAction, type TableSpec } from '../src';

const s = (zone: string, at: number): Spot => ({ zone, at });
const supplies = new Set(['vorrat']);
// Mühle im Kleinen: setzen aus dem Vorrat (0 → 1, 0 → 2 mit Schlagen von 5 oder 6), ziehen 3 → 4.
const actions: TableAction[] = [
  { kind: 'move', path: [s('vorrat', 0), s('brett', 1)], move: 0 },
  { kind: 'move', path: [s('vorrat', 0), s('brett', 2), s('brett', 5)], move: 1 },
  { kind: 'move', path: [s('vorrat', 0), s('brett', 2), s('brett', 6)], move: 2 },
  { kind: 'move', path: [s('brett', 3), s('brett', 4)], move: 3 },
];

describe('Auswahl über Wege', () => {
  it('Ziel ohne Herkunft nimmt aus dem Vorrat', () => {
    expect(select(actions, [], s('brett', 1), supplies)).toEqual({ kind: 'move', action: actions[0] });
    expect(select(actions, [], s('brett', 2), supplies)).toEqual({ kind: 'more', path: [s('vorrat', 0), s('brett', 2)] });
  });

  it('Schritt für Schritt bis zum Zug; falsche Stelle beginnt neu', () => {
    const r = select(actions, [], s('brett', 3), supplies);
    expect(r).toEqual({ kind: 'more', path: [s('brett', 3)] });
    expect(select(actions, [s('brett', 3)], s('brett', 4), supplies)).toEqual({ kind: 'move', action: actions[3] });
    expect(select(actions, [s('brett', 3)], s('brett', 1), supplies)).toEqual({ kind: 'move', action: actions[0] });
    expect(select(actions, [], s('brett', 9), supplies)).toEqual({ kind: 'reset' });
  });

  it('Leuchten: ohne Auswahl Herkünfte und Ziele aus dem Vorrat, sonst die nächsten Stellen', () => {
    expect(highlighted(actions, [], supplies)).toEqual([s('brett', 3), s('brett', 1), s('brett', 2)]);
    expect(highlighted(actions, [s('vorrat', 0), s('brett', 2)], supplies)).toEqual([s('brett', 5), s('brett', 6)]);
  });

  it('Greifen und Ablegen', () => {
    expect(drop(actions, s('brett', 3), s('brett', 4))).toEqual({ kind: 'move', action: actions[3] });
    expect(drop(actions, s('vorrat', 0), s('brett', 2))).toEqual({ kind: 'more', path: [s('vorrat', 0), s('brett', 2)] });
    expect(drop(actions, s('brett', 3), s('brett', 7))).toBeNull();
  });

  it('Vertrag erkennt doppelte und mehrdeutige Wege', () => {
    const spec = (a: TableAction[]): TableSpec => ({ zones: [{ kind: 'grid', id: 'brett', cols: 3, rows: 3, cell: 0.1, plate: [0.3, 0.3] }], objects: [], actions: a });
    expect(() => checkTable(spec([{ kind: 'tap', path: [s('brett', 1)], move: 0 }]), [{}])).not.toThrow();
    expect(() => checkTable(spec([{ kind: 'tap', path: [s('brett', 1)], move: 0 }, { kind: 'move', path: [s('brett', 1), s('brett', 2)], move: 1 }]), [{}, {}])).toThrow(/Anfang/);
    expect(() => checkTable(spec([{ kind: 'tap', path: [s('brett', 1)], move: 0 }]), [{}, {}])).toThrow(/nicht auf dem Tisch/);
    expect(() => checkTable(spec([{ kind: 'tap', path: [s('brett', 12)], move: 0 }]), [{}])).toThrow(/außerhalb/);
  });
});
