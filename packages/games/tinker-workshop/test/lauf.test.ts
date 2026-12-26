/** Abspielen und Engpass (Etappe C3). */
import { resolveOptions } from '@brett-und-blatt/engine';
import { createSite, siteImage, TICKS_PER_MINUTE, WARE, type BuildingKey, type Site } from '@brett-und-blatt/fabrik';
import { builder, Oracle, testSite } from '@brett-und-blatt/fabrik/testing';
import { describe, expect, it } from 'vitest';
import {
  advancePlayback, bottleneckText, createPlayback, createRunSite, currentCounts, findBottleneck, gameModule, PUZZLES, simulate, wareDots,
  type Goal, type TinkerState,
} from '../src';
import { HEIGHT, puzzleOf, WIDTH } from '../src/puzzles';

const solved = (puzzle: (typeof PUZZLES)[number], index: number): TinkerState => {
  const state = puzzle.solutions[index]!.reduce(
    (s: TinkerState, move) => gameModule.applyMove(s, 0, move).state,
    gameModule.setup(1, resolveOptions(gameModule, { puzzle: puzzle.id }), 'lauf'),
  );
  return { ...state, run: simulate(state) };
};

/** Dasselbe Rechengebiet, gerechnet von der schlichten Vergleichsrechnung des Kerns. */
function oracleFor(state: TinkerState): Oracle {
  const site = createRunSite(state);
  const spec = {
    id: 1, key: 'tinker-workshop', name: 'o', width: WIDTH, height: HEIGHT, maxMachines: 80, maxBelts: 160, stockLimit: 500, charged: false,
    blocked: PUZZLES.find((p) => p.id === state.puzzle)!.blocked,
  };
  return new Oracle(spec, siteImage(site));
}

describe('Abspielen', () => {
  for (const puzzle of ['first-belt', 'first-mutschel', 'split-and-cross', 'two-into-one'].map(puzzleOf)) {
    it(`${puzzle.id}: Anzeige und Rechnung stimmen in jedem Takt überein`, () => {
      const state = solved(puzzle, 1);
      const play = createPlayback(state);
      const oracle = oracleFor(state);
      for (let tick = 1; tick <= play.end; tick++) {
        advancePlayback(play, tick);
        oracle.step();
        const image = siteImage(play.site);
        const expected = oracle.read();
        // Erst der schnelle Vergleich, die ausführliche Meldung nur bei Abweichung.
        if (JSON.stringify(image) !== JSON.stringify(expected)) expect(image, `Takt ${tick}`).toEqual(expected);
        const onBelts = image.strands.reduce((sum, row) => sum + (row.length - 2) / 2, 0);
        const dots = wareDots(play.site, tick);
        const inside = dots.every((d) => d.x >= 0.5 && d.x <= WIDTH - 0.5 && d.y >= 0.5 && d.y <= HEIGHT - 0.5);
        if (dots.length !== onBelts || !inside) throw new Error(`Takt ${tick}: ${dots.length} Waren gezeichnet, ${onBelts} gerechnet`);
      }
      expect(play.minutes).toEqual(state.run!.minutes);
      expect(currentCounts(play)).toEqual(state.run!.minutes.at(-1));
    }, 120_000);
  }

  it('große Sprünge („sofort“) ergeben dasselbe wie einzelne Takte', () => {
    const state = solved(puzzleOf('first-mutschel'), 2);
    const jump = createPlayback(state);
    const steps = createPlayback(state);
    advancePlayback(jump, jump.end);
    for (let tick = 0; tick <= steps.end + 7; tick += 7) advancePlayback(steps, tick);
    expect(siteImage(steps.site)).toEqual(siteImage(jump.site));
    expect(jump.minutes).toEqual(state.run!.minutes);
    expect(steps.minutes).toEqual(state.run!.minutes);
  });
});

// ---------------------------------------------------------------- Engpass

type Build = (b: ReturnType<typeof builder>) => void;
interface Case {
  name: string;
  build: Build;
  /** Ziele als Nummer des Gebäudes in Baureihenfolge. */
  goals: readonly [target: number, ware: keyof typeof WARE, perMinute: number][];
  expected: { kind: string; key: BuildingKey; ware: keyof typeof WARE };
  text: string;
}

const CASES: readonly Case[] = [
  {
    name: 'Ziel ohne Bahn',
    build: ({ place }) => { place('field', 0, 0); place('target', 8, 0, WARE.grain); },
    goals: [[2, 'grain', 30]],
    expected: { kind: 'no-belt', key: 'target', ware: 'grain' },
    text: 'Das Ziel für Korn ist leer: Hier kommt keine Bahn an.',
  },
  {
    name: 'Ofen ohne Holz',
    build: ({ place, belt }) => {
      place('field', 0, 0); place('mill', 4, 0); place('well', 4, 4); place('kneading-room', 8, 0); place('oven', 12, 0); place('target', 16, 0, WARE.mutschel);
      belt([[2, 0], [3, 0]]); belt([[6, 0], [7, 0]]); belt([[6, 4], [8, 4], [8, 2]]); belt([[10, 0], [11, 0]]); belt([[14, 0], [15, 0]]);
    },
    goals: [[6, 'mutschel', 6]],
    expected: { kind: 'missing', key: 'oven', ware: 'wood' },
    text: 'Für Holz führt keine Bahn zum Backofen.',
  },
  {
    name: 'Mühle ohne Acker: Bahn kommt an, liefert aber nie',
    build: ({ place, belt }) => { place('mill', 4, 0); place('target', 8, 0, WARE.flour); belt([[6, 0], [7, 0]]); },
    goals: [[2, 'flour', 15]],
    expected: { kind: 'no-belt', key: 'mill', ware: 'grain' },
    text: 'Die Mühle ist leer: Hier kommt keine Bahn an.',
  },
  {
    name: 'nur eine Mühle für die Knetstube',
    build: ({ place, belt }) => {
      place('field', 0, 0); place('field', 0, 4); place('mill', 4, 0); place('well', 4, 6); place('kneading-room', 8, 0); place('target', 12, 0, WARE.dough);
      belt([[2, 0], [3, 0]]); belt([[2, 4], [3, 4], [3, 1]], 0); belt([[6, 0], [7, 0]]); belt([[6, 6], [8, 6], [8, 2]]); belt([[10, 0], [11, 0]]);
    },
    goals: [[6, 'dough', 15]],
    expected: { kind: 'busy', key: 'mill', ware: 'flour' },
    text: 'Die Mühle arbeitet ohne Pause. Eine zweite würde helfen.',
  },
  {
    name: 'ein Acker für zwei Mühlen',
    build: ({ place, belt }) => {
      place('field', 0, 0); place('splitter', 4, 0); place('mill', 8, 0); place('mill', 8, 4); place('target', 12, 0, WARE.flour); place('target', 12, 4, WARE.flour);
      belt([[2, 0], [3, 0]]); belt([[5, 0], [7, 0]]); belt([[4, 1], [4, 4], [7, 4]]); belt([[10, 0], [11, 0]]); belt([[10, 4], [11, 4]]);
    },
    goals: [[5, 'flour', 15], [6, 'flour', 15]],
    expected: { kind: 'busy', key: 'field', ware: 'grain' },
    text: 'Der Acker arbeitet ohne Pause. Ein zweiter würde helfen.',
  },
  {
    name: 'ein Backofen reicht nicht',
    build: ({ place, belt }) => {
      place('field', 0, 0); place('mill', 4, 0); place('well', 4, 4); place('kneading-room', 8, 0); place('oven', 12, 0); place('target', 16, 0, WARE.mutschel);
      place('field', 0, 8); place('mill', 4, 8); place('woodlot', 12, 4);
      belt([[2, 0], [3, 0]]); belt([[6, 0], [7, 0]]); belt([[6, 4], [7, 4], [7, 1]], 0); belt([[10, 0], [11, 0]]); belt([[14, 0], [15, 0]]);
      belt([[2, 8], [3, 8]]); belt([[6, 8], [9, 8], [9, 2]]); belt([[12, 3], [12, 2]], 3);
    },
    goals: [[6, 'mutschel', 15]],
    expected: { kind: 'busy', key: 'oven', ware: 'mutschel' },
    text: 'Der Backofen arbeitet ohne Pause. Ein zweiter würde helfen.',
  },
  {
    name: 'zweite Zutat fehlt an der Knetstube',
    build: ({ place, belt }) => {
      place('field', 0, 0); place('mill', 4, 0); place('kneading-room', 8, 0); place('target', 12, 0, WARE.dough);
      belt([[2, 0], [3, 0]]); belt([[6, 0], [7, 0]]); belt([[10, 0], [11, 0]]);
    },
    goals: [[4, 'dough', 12]],
    expected: { kind: 'missing', key: 'kneading-room', ware: 'water' },
    text: 'Für Wasser führt keine Bahn zur Knetstube.',
  },
  {
    name: 'falsche Ware am Ziel',
    build: ({ place, belt }) => { place('woodlot', 0, 0); place('target', 6, 0, WARE.grain); belt([[2, 0], [5, 0]]); },
    goals: [[2, 'grain', 30]],
    expected: { kind: 'clogged', key: 'target', ware: 'wood' },
    text: 'Vor dem Ziel liegt Holz und verstopft die Bahn.',
  },
  {
    name: 'Wasser auf der Bahn zur Mühle',
    build: ({ place, belt }) => { place('well', 0, 0); place('mill', 6, 0); place('target', 10, 0, WARE.flour); belt([[2, 0], [5, 0]]); belt([[8, 0], [9, 0]]); },
    goals: [[3, 'flour', 15]],
    expected: { kind: 'clogged', key: 'mill', ware: 'water' },
    text: 'Vor der Mühle liegt Wasser und verstopft die Bahn.',
  },
  {
    name: 'zu wenig Holz für zwölf Bretter und zwölf Holz',
    build: ({ place, belt }) => {
      place('woodlot', 0, 0); place('splitter', 4, 0); place('sawmill', 8, 0); place('target', 12, 0, WARE.board); place('target', 8, 4, WARE.wood);
      belt([[2, 0], [3, 0]]); belt([[5, 0], [7, 0]]); belt([[10, 0], [11, 0]]); belt([[4, 1], [4, 4], [7, 4]]);
    },
    goals: [[4, 'board', 30], [5, 'wood', 12]],
    expected: { kind: 'busy', key: 'woodlot', ware: 'wood' },
    text: 'Der Holzplatz arbeitet ohne Pause. Ein zweiter würde helfen.',
  },
];

function prepare({ build }: Case): Site {
  const site = createSite(testSite(20, 12));
  build(builder(site));
  return site;
}

describe('Engpass', () => {
  it.each(CASES)('$name', (c) => {
    const site = prepare(c);
    const goals: Goal[] = c.goals.map(([target, ware, perMinute]) => ({ target, ware: WARE[ware], perMinute }));
    const found = findBottleneck(site, goals, 4 * TICKS_PER_MINUTE);
    expect(found).not.toBeNull();
    expect({ kind: found!.kind, key: site.buildings.get(found!.building)!.type.key, ware: found!.ware })
      .toEqual({ kind: c.expected.kind, key: c.expected.key, ware: WARE[c.expected.ware] });
    expect(bottleneckText(site, found!)).toBe(c.text);
  });

  it('nichts zu melden, wenn jedes Ziel genug bekommt', () => {
    const site = createSite(testSite(20, 12));
    const { place, belt } = builder(site);
    place('field', 0, 0); place('target', 6, 0, WARE.grain); belt([[2, 0], [5, 0]]);
    expect(findBottleneck(site, [{ target: 2, ware: WARE.grain, perMinute: 30 }], 4 * TICKS_PER_MINUTE)).toBeNull();
  });
});

describe('Marktwagen und Sortierweiche', () => {
  for (const id of ['two-wagons', 'three-through']) {
    it(`${id}: stimmt in jedem Takt mit der Vergleichsrechnung überein`, () => {
      const state = solved(puzzleOf(id), 1);
      const { goals } = puzzleOf(id);
      const play = createPlayback(state);
      const oracle = oracleFor(state);
      for (let tick = 1; tick <= play.end; tick++) {
        advancePlayback(play, tick);
        oracle.step();
        if (tick % TICKS_PER_MINUTE === 0) {
          for (const goal of goals) {
            if (goal.wagon && (tick / TICKS_PER_MINUTE) % goal.wagon.every === 0) oracle.takeFromStore(goal.target, goal.ware, goal.wagon.amount);
          }
        }
        const image = siteImage(play.site);
        const expected = oracle.read();
        if (JSON.stringify(image) !== JSON.stringify(expected)) expect(image, `Takt ${tick}`).toEqual(expected);
      }
      expect(play.minutes).toEqual(state.run!.minutes);
    }, 120_000);
  }
});
