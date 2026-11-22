/**
 * Die Leitern: je Stufe eine Liste von Anforderungen. Die Familienleiter ist die eigene
 * Standardfassung, „Klassische Zehn“ entspricht der Phasenliste des Originals (Entscheidung
 * Cornelius 22.11.2026, docs/spiele/zehn-stufen.md).
 */
import type { Rng } from '@brett-und-blatt/engine';
import type { GroupKind, Requirement } from './melds';

export type LadderId = 'family' | 'classic' | 'short' | 'colorful' | 'random';

const r = (kind: GroupKind, size: number): Requirement => ({ kind, size });
const set = (n: number) => r('set', n);
const run = (n: number) => r('run', n);
const color = (n: number) => r('color', n);
const colorRun = (n: number) => r('colorRun', n);
const even = (n: number) => r('even', n);
const odd = (n: number) => r('odd', n);

export const LADDERS: Record<Exclude<LadderId, 'random'>, Requirement[][]> = {
  family: [
    [run(5)],
    [set(3), set(2), set(2)],
    [even(5), set(2)],
    [run(6), set(2)],
    [color(6), set(2)],
    [set(4), set(3)],
    [colorRun(4), set(3)],
    [run(8)],
    [colorRun(5), set(2)],
    [set(5), run(4)],
  ],
  classic: [
    [set(3), set(3)],
    [set(3), run(4)],
    [set(4), run(4)],
    [run(7)],
    [run(8)],
    [run(9)],
    [set(4), set(4)],
    [color(7)],
    [set(5), set(2)],
    [set(5), set(3)],
  ],
  short: [[run(5)], [set(3), set(2), set(2)], [color(6)], [set(4), run(4)], [set(5), set(3)]],
  colorful: [
    [even(5)],
    [odd(5), set(2)],
    [color(6)],
    [colorRun(4), set(2)],
    [even(4), odd(4)],
    [color(7)],
    [colorRun(5), set(3)],
    [even(8)],
    [colorRun(6), set(2)],
    [color(9)],
  ],
};

export const LADDER_CHOICES: { value: LadderId; label: string }[] = [
  { value: 'family', label: 'Familienleiter' },
  { value: 'classic', label: 'Klassische Zehn' },
  { value: 'short', label: 'Kurze Leiter (5 Stufen)' },
  { value: 'colorful', label: 'Bunte Leiter' },
  { value: 'random', label: 'Zufallsleiter' },
];

/** Grobe Schwierigkeit einer Stufe zum Sortieren der Zufallsleiter (mehr = schwerer). */
export function difficulty(stage: readonly Requirement[]): number {
  const weight: Record<GroupKind, (n: number) => number> = {
    set: (n) => [0, 0, 1, 3, 6, 10, 15][n] ?? 20,
    run: (n) => n * 0.9,
    color: (n) => n * 0.8,
    colorRun: (n) => n * 1.8,
    even: (n) => n * 0.6,
    odd: (n) => n * 0.6,
  };
  return stage.reduce((s, req) => s + weight[req.kind](req.size), 0);
}

/** Zehn verschiedene Stufen aus allen Leitern, nach Schwierigkeit geordnet. */
export function randomLadder(rng: Rng): Requirement[][] {
  const catalog = new Map<string, Requirement[]>();
  for (const ladder of Object.values(LADDERS)) {
    for (const stage of ladder) catalog.set(stage.map((q) => `${q.kind}${q.size}`).join('+'), stage);
  }
  const picked = rng.shuffle([...catalog.values()]).slice(0, 10);
  return picked.map((stage) => stage.map((q) => ({ ...q }))).sort((a, b) => difficulty(a) - difficulty(b));
}
