import type { TournamentView } from '@brett-und-blatt/online';
import { describe, expect, it } from 'vitest';
import { bracketTrees, hasBracket } from '../src/lib/tournamentBracket';

type M = TournamentView['matches'][number];
const slot = (player: string | null) => ({ player }) as M['slots'][number];
const match = (id: string, stage: number, a: string | null, b: string | null, outcome: M['outcome'] = null, extra: Partial<M> = {}): M => ({ id, stage, group: null, slots: [slot(a), slot(b)], status: outcome ? 'done' : 'pending', outcome, ...extra }) as M;
const view = (format: string, stages: unknown[], matches: M[]): TournamentView => ({ settings: { format }, stages, matches }) as unknown as TournamentView;
const name = (s: M['slots'][number]) => s.player ?? '';

describe('Turnierbaum zum Drucken (#595)', () => {
  const knockout = view(
    'knockout',
    [
      { kind: 'ko', round: 2 },
      { kind: 'ko', round: 1 },
    ],
    [
      match('k2-0', 0, 'A', 'B', { winner: 0, draw: false, walkover: false }),
      match('k2-1', 0, 'C', 'D', { winner: 1, draw: false, walkover: false, score: [1, 3] }),
      match('k1-0', 1, 'A', 'D'),
      match('k-3', 1, 'B', 'C', null, { thirdPlace: true }),
      match('c-x', 1, 'A', 'B', null, { placeFor: 5 }),
    ],
  );
  it('K.-o.: Spalten je Runde, Spiel um Platz 3 unter dem Finale, Platzierungsspiele fehlen', () => {
    const [tree] = bracketTrees(knockout, name);
    expect(tree!.columns.map((c) => c.boxes.map((b) => b.id))).toEqual([['k2-0', 'k2-1'], ['k1-0', 'k-3']]);
  });
  it('Sieger und Spielstand stehen an der richtigen Seite', () => {
    const [semi] = bracketTrees(knockout, name)[0]!.columns;
    expect(semi!.boxes[0]!.sides.map((s) => s.winner)).toEqual([true, false]);
    expect(semi!.boxes[1]!.sides.map((s) => [s.winner, s.score])).toEqual([[false, '1'], [true, '3']]);
  });
  it('Formen ohne Baum und leere Bäume', () => {
    expect(hasBracket(view('league', [], []))).toBe(false);
    expect(hasBracket(view('knockout', [{ kind: 'ko', round: 1 }], []))).toBe(false);
    expect(hasBracket(knockout)).toBe(true);
  });
  it('doppelter Baum: oberer, unterer und Finale; Freilos ohne Teilnehmer fällt weg', () => {
    const double = view('double', [], [match('w1-0', 0, 'A', 'B'), match('w1-1', 0, null, null, { winner: 0, draw: false, walkover: false, bye: true }), match('l1-0', 0, 'C', 'D'), match('gf', 1, null, null)]);
    expect(bracketTrees(double, name).map((tr) => [tr.columns.length, tr.columns[0]!.boxes.length])).toEqual([[1, 1], [1, 1], [1, 1]]);
  });
});
