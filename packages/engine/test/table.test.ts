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

describe('Ungeordnete Hand (S4c, #967)', () => {
  const hand = new Set(['hand']);
  const none = new Set<string>();
  // Präsident im Kleinen: Karte 1 allein, Paar 1+3, Drilling 0+1+3 – jeweils mit „Ausspielen“; Karte 2 allein ohne.
  const play: TableAction[] = [
    { kind: 'play-card', path: [s('hand', 1), s('ausspielen', 0)], move: 0 },
    { kind: 'play-card', path: [s('hand', 1), s('hand', 3), s('ausspielen', 0)], move: 1 },
    { kind: 'play-card', path: [s('hand', 0), s('hand', 1), s('hand', 3), s('ausspielen', 0)], move: 2 },
    { kind: 'play-card', path: [s('hand', 2)], move: 3 },
  ];

  it('Reihenfolge der Karten zählt nicht, der Weg bleibt aufsteigend', () => {
    const first = select(play, [], s('hand', 3), none, hand);
    expect(first).toEqual({ kind: 'more', path: [s('hand', 3)] });
    const both = select(play, [s('hand', 3)], s('hand', 1), none, hand);
    expect(both).toEqual({ kind: 'more', path: [s('hand', 1), s('hand', 3)] });
    expect(select(play, [s('hand', 1), s('hand', 3)], s('ausspielen', 0), none, hand)).toEqual({ kind: 'move', action: play[1] });
  });

  it('gewählte Karte nochmals antippen nimmt sie heraus', () => {
    expect(select(play, [s('hand', 1), s('hand', 3)], s('hand', 1), none, hand)).toEqual({ kind: 'more', path: [s('hand', 3)] });
    expect(select(play, [s('hand', 3)], s('hand', 3), none, hand)).toEqual({ kind: 'reset' });
  });

  it('Leuchten: übrige Karten der passenden Mengen, bei vollständiger Menge der Abschluss', () => {
    const lit = highlighted(play, [s('hand', 3)], none, hand);
    expect(lit).toEqual(expect.arrayContaining([s('hand', 1), s('hand', 0)]));
    expect(lit).toHaveLength(2);
    expect(highlighted(play, [s('hand', 1)], none, hand)).toEqual(expect.arrayContaining([s('ausspielen', 0), s('hand', 3), s('hand', 0)]));
  });

  it('nicht passende Karte beginnt neu; Einzelkarte ohne Abschluss spielt sofort', () => {
    expect(select(play, [s('hand', 1)], s('hand', 2), none, hand)).toEqual({ kind: 'move', action: play[3] });
  });

  it('ohne ungeordnete Zone gilt weiter die Reihenfolge', () => {
    expect(select(play, [], s('hand', 3), none)).toEqual({ kind: 'reset' });
  });

  it('Vertrag: Menge als Anfang einer anderen wird erkannt', () => {
    const spec = (a: TableAction[]): TableSpec => ({
      zones: [
        { kind: 'hand', id: 'hand', owner: 0 },
        { kind: 'buttons', id: 'ausspielen', buttons: [{ label: 'Ausspielen' }] },
      ],
      objects: [0, 1, 2, 3].map((i) => ({ kind: 'card', id: `k${i}`, spot: s('hand', i), face: null })),
      actions: a,
      unordered: ['hand'],
    });
    expect(() => checkTable(spec(play), [{}, {}, {}, {}])).not.toThrow();
    // Karte 3 allein ohne Abschluss, aber auch im Paar 1+3: nach Antippen von 3 wäre der Zug schon fest.
    expect(() => checkTable(spec([{ kind: 'play-card', path: [s('hand', 3)], move: 0 }, { kind: 'play-card', path: [s('hand', 1), s('hand', 3)], move: 1 }]), [{}, {}])).toThrow(/als Menge Anfang/);
  });
});

describe('Freie Wahl (S5b, #968)', () => {
  const spec = (a: TableAction[]): TableSpec => ({
    zones: [{ kind: 'points', id: 'karte', points: [[0, 0], [0.1, 0]], lines: [], plate: [0, 0] }],
    objects: [],
    actions: a,
  });
  const claim = { type: 'claim', symbol: 3 };
  it('mehrere Handlungen teilen sich einen Zug, wenn sie je einen Wert tragen', () => {
    const actions: TableAction[] = [0, 1].map((k) => ({ kind: 'point', path: [s('karte', k)], move: 0, set: { field: 'symbol', value: k + 5 } }));
    expect(() => checkTable(spec(actions), [claim])).not.toThrow();
  });
  it('ohne `set` bleibt es bei einer Handlung je Zug', () => {
    const actions: TableAction[] = [0, 1].map((k) => ({ kind: 'point', path: [s('karte', k)], move: 0 }));
    expect(() => checkTable(spec(actions), [claim])).toThrow(/mehrere Handlungen/);
  });
  it('das Feld muss im Zug vorkommen und der Wert eine ganze Zahl sein', () => {
    expect(() => checkTable(spec([{ kind: 'point', path: [s('karte', 0)], move: 0, set: { field: 'nummer', value: 1 } }]), [claim])).toThrow(/kein Feld/);
    expect(() => checkTable(spec([{ kind: 'point', path: [s('karte', 0)], move: 0, set: { field: 'symbol', value: 1.5 } }]), [claim])).toThrow(/ganze Zahl/);
  });
});

describe('drop (Audit Runde 4, ANK-6)', () => {
  it('Loslassen über einem unbeteiligten Einzelschritt-Ziel führt dessen Zug nicht aus', () => {
    const actions = [
      { kind: 'play-card', path: [{ zone: 'hand', at: 0 }, { zone: 'wahl', at: 0 }], move: 0 },
      { kind: 'take', path: [{ zone: 'stapel', at: 0 }], move: 1 },
    ] as never;
    expect(drop(actions, { zone: 'hand', at: 0 }, { zone: 'stapel', at: 0 })).toBeNull();
    expect(drop(actions, { zone: 'hand', at: 0 }, { zone: 'wahl', at: 0 })).toMatchObject({ kind: 'move' });
  });
});
