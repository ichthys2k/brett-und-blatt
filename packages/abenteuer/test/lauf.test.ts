import { describe, expect, it } from 'vitest';
import { Rng } from '../../engine/src';
import {
  applyMove, botMove, cardDef, CARDS, cardText, createEncounter, createRun, currentSeats, describeRunMove, HEROES, KEEPSAKES, loadRun, MAP_ROWS, nodeById,
  OPPONENTS, playerView, RUN_RULES_VERSION, runApplyMove, runBotMove, runLegalMoves, runPlayerView, runResult, sampleHidden, sampleRunHidden, SNACKS,
  type RunEvent, type RunState,
} from '../src';

const bears = (count: number) => ({ players: Array.from({ length: count }, () => ({ hero: 'bear' as const })) });

/** Spielt den Lauf zu Ende und prüft dabei jeden Zug; `watch` sieht jeden Stand. */
function play(count: number, seed: string, watch?: (state: RunState, events: RunEvent[]) => void): RunState {
  let state = createRun(bears(count), seed);
  for (let steps = 0; !state.outcome; steps++) {
    if (steps > 6000) throw new Error('endet nicht');
    const seat = currentSeats(state)[0]!;
    const view = runPlayerView(state, seat);
    const move = runBotMove(view);
    expect(runLegalMoves(state, seat)).toContainEqual(move);
    const step = runApplyMove(state, seat, move);
    state = step.state;
    watch?.(state, step.events);
  }
  return state;
}

describe('Wegkarte', () => {
  it('hat zehn Reihen und den Wächter, ohne Sackgassen und ohne Kreuzungen', () => {
    for (let i = 0; i < 300; i++) {
      const { map } = createRun(bears(1), `karte-${i}`);
      expect(map).toHaveLength(MAP_ROWS + 1);
      expect(map.at(-1)!.map((n) => n.type)).toEqual(['guardian']);
      expect(map.flat().some((n) => n.type === 'merchant')).toBe(true);
      map.slice(0, -1).forEach((row, r) => {
        const next = map[r + 1]!;
        const edges = row.flatMap((node) => node.next.map((id) => [node.col, nodeById(map, id).col] as const));
        expect(row.every((n) => n.next.length > 0)).toBe(true);
        expect(next.every((n) => edges.some(([, to]) => to === n.col))).toBe(true);
        for (const [a, b] of edges) for (const [c, d] of edges) expect((a - c) * (b - d)).toBeGreaterThanOrEqual(0);
      });
    }
  });

  it('folgt der Mehrheit und lost bei Gleichstand', () => {
    let state = createRun(bears(3), 'wahl');
    const [first, second] = state.map[0]!;
    for (const [seat, node] of [first!, second!, second!].entries()) state = runApplyMove(state, seat, { type: 'vote', node: node.id }).state;
    expect(state.position).toBe(second!.id);
    const chosen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      let tie = createRun(bears(2), `gleich-${i}`);
      tie = runApplyMove(tie, 0, { type: 'vote', node: tie.map[0]![0]!.id }).state;
      expect(runLegalMoves(tie, 0)).toEqual([]);
      tie = runApplyMove(tie, 1, { type: 'vote', node: tie.map[0]![1]!.id }).state;
      chosen.add(tie.position!.split('-')[1]!);
    }
    expect([...chosen].sort()).toEqual(['0', '1']);
  });
});

describe('Lauf', () => {
  it('ist bei gleichem Startwert gleich und übersteht JSON an jeder Stelle', () => {
    for (const count of [1, 3]) {
      const end = play(count, 'fest');
      expect(play(count, 'fest')).toEqual(end);
      let state = createRun(bears(count), 'fest');
      while (!state.outcome) {
        const seat = currentSeats(state)[0]!;
        const loaded = loadRun(JSON.stringify(state));
        expect(loaded).toEqual({ ok: true, state });
        state = runApplyMove(loaded.ok ? loaded.state : state, seat, runBotMove(runPlayerView(state, seat))).state;
      }
      expect(state).toEqual(end);
    }
  });

  it('lehnt fremde Regelstände und Unbrauchbares ab', () => {
    const state = createRun(bears(1), 'alt');
    expect(loadRun({ ...state, version: RUN_RULES_VERSION + 1 })).toEqual({ ok: false, reason: 'version' });
    for (const data of ['{', 'null', '{}', { ...state, players: [] }, { ...state, players: [{ ...state.players[0]!, deck: ['fort'] }] }]) {
      expect(loadRun(data)).toEqual({ ok: false, reason: 'broken' });
    }
  });

  it('lehnt gespeicherte Läufe ab, mit denen man nicht weiterspielen könnte', () => {
    const state = createRun(bears(2), 'kaputt');
    const player = (change: object) => ({ ...state, players: state.players.map((p) => ({ ...p, ...change })) });
    for (const data of [
      player({ courage: 0 }),
      player({ courage: state.players[0]!.maxCourage + 1 }),
      player({ coins: -1 }),
      player({ maxCourage: 'viel' }),
      { ...state, position: '99-0' },
      { ...state, phase: { kind: 'over' } },
      { ...state, phase: { kind: 'unbekannt' } },
    ]) {
      expect(loadRun(data)).toEqual({ ok: false, reason: 'broken' });
    }
  });

  it('verrät weder Zufall noch Ziehfolge, und aus der Sicht entsteht dieselbe Sicht', () => {
    let checked = 0;
    play(2, 'sicht', (state) => {
      for (const seat of [0, 1]) {
        const view = runPlayerView(state, seat);
        expect(JSON.stringify(view)).not.toContain('"rng"');
        expect(runPlayerView(sampleRunHidden(view, Rng.fromSeed('probe')), seat)).toEqual(view);
        if (state.phase.kind !== 'encounter') continue;
        const other = structuredClone(state);
        const encounter = state.phase.encounter;
        for (const p of (other.phase as typeof state.phase).encounter.players) p.draw.reverse();
        expect(runPlayerView(other, seat)).toEqual(view);
        expect(playerView(sampleHidden(playerView(encounter, seat), Rng.fromSeed('probe')), seat)).toEqual(playerView(encounter, seat));
        checked++;
      }
    });
    expect(checked).toBeGreaterThan(20);
  });

  it('beschreibt jeden erlaubten Zug eindeutig', () => {
    for (let i = 0; i < 12; i++) {
      play((i % 4) + 1, `texte-${i}`, (state) => {
        for (const seat of currentSeats(state)) {
          const view = runPlayerView(state, seat);
          const texts = runLegalMoves(state, seat).map((m) => describeRunMove(view, seat, m));
          expect(new Set(texts).size).toBe(texts.length);
        }
      });
    }
  });

  it('weist unerlaubte Züge ab', () => {
    const state = createRun(bears(1), 'nein');
    expect(() => runApplyMove(state, 0, { type: 'vote', node: '5-0' })).toThrow();
    expect(() => runApplyMove(state, 0, { type: 'rest' })).toThrow();
    expect(() => runApplyMove(state, 1, { type: 'vote', node: '0-0' })).toThrow();
  });

  it('führt nach dem ersten Wächter in den zweiten Akt, alte Läufe enden dort', () => {
    const atDragon = (acts: number | undefined) => {
      let state = createRun(bears(1), 'akt');
      Object.assign(state, { acts, act: acts === undefined ? undefined : 1, version: acts === undefined ? 1 : RUN_RULES_VERSION });
      state.map[0]![0]!.type = 'guardian';
      state = runApplyMove(state, 0, { type: 'vote', node: state.map[0]![0]!.id }).state;
      if (state.phase.kind !== 'encounter') throw new Error('keine Begegnung');
      const { encounter } = state.phase;
      for (const foe of encounter.foes) Object.assign(foe, { grummel: 1, calm: 0 });
      encounter.players[0]!.courage = 5;
      for (let i = 0; state.phase.kind === 'encounter' && i < 50; i++) state = runApplyMove(state, 0, runBotMove(runPlayerView(state, 0))).state;
      return state;
    };
    const next = atDragon(2);
    expect(next).toMatchObject({ act: 2, position: null, outcome: null });
    expect(next.phase.kind).toBe('reward');
    expect(next.players[0]!.courage).toBe(next.players[0]!.maxCourage);
    expect(next.players[0]!.keepsakes).toHaveLength(1);
    expect(loadRun(JSON.stringify(next))).toMatchObject({ ok: true });
    const old = atDragon(undefined);
    expect(old.outcome).toBe('won');
    expect(loadRun(JSON.stringify(old))).toMatchObject({ ok: true });
  });

  it('gibt im Wochenweg allen dieselben Wegkarten, auch in späteren Akten', () => {
    const run = (seed: string, week?: string) => createRun({ players: [{ hero: 'bear' }], week }, seed);
    expect(run('a', '2026-w52')).toEqual(run('b', '2026-w52'));
    expect(run('a', '2026-w53').map).not.toEqual(run('a', '2026-w52').map);
    expect(run('a')).not.toHaveProperty('week');
    const nextMap = (seed: string) => {
      let state = run(seed, '2026-w52');
      state.map[0]![0]!.type = 'guardian';
      // Verschiedener Spielverlauf: der Zufallsstand weicht vor dem Aktwechsel ab.
      state.rng = createRun(bears(1), seed).rng;
      state = runApplyMove(state, 0, { type: 'vote', node: state.map[0]![0]!.id }).state;
      if (state.phase.kind !== 'encounter') throw new Error('keine Begegnung');
      for (const foe of state.phase.encounter.foes) Object.assign(foe, { grummel: 1, calm: 0 });
      for (let i = 0; state.phase.kind === 'encounter' && i < 50; i++) state = runApplyMove(state, 0, runBotMove(runPlayerView(state, 0))).state;
      expect(state).toMatchObject({ act: 2, week: '2026-w52' });
      expect(runPlayerView(state, 0).week).toBe('2026-w52');
      return state.map;
    };
    expect(nextMap('c')).toEqual(nextMap('d'));
  });

  it('trägt Mut mit und endet erst, wenn alle leer sind', () => {
    let state = createRun(bears(2), 'mut');
    state.players[0]!.courage = 7;
    for (const seat of [0, 1]) state = runApplyMove(state, seat, { type: 'vote', node: state.map[0]![0]!.id }).state;
    expect(state.phase.kind).toBe('encounter');
    if (state.phase.kind !== 'encounter') return;
    expect(state.phase.encounter.players[0]!.courage).toBe(7);
    for (const p of state.phase.encounter.players) Object.assign(p, { courage: 1 });
    for (const foe of state.phase.encounter.foes) Object.assign(foe, { id: 'mushroom', intent: { move: 'damp-mood', target: null } });
    for (const seat of [0, 1]) state = runApplyMove(state, seat, { type: 'ready' }).state;
    expect(runResult(state)).toEqual({ outcome: 'lost', row: 0 });
    expect(currentSeats(state)).toEqual([]);
  });
});

describe('Inhalte', () => {
  it('hat für jeden Helden genug Karten, jede mit einer anderen verbesserten Fassung', () => {
    for (const hero of Object.values(HEROES)) {
      const own = Object.values(CARDS).filter((c) => c.hero === hero.id);
      const starter = new Set(hero.starterDeck);
      expect(hero.starterDeck).toHaveLength(10);
      expect(hero.starterDeck.map((id) => CARDS[id]!.hero)).toEqual(hero.starterDeck.map(() => hero.id));
      const rewards = own.filter((c) => !starter.has(c.id));
      expect(rewards.filter((c) => !c.rarity).length).toBeGreaterThanOrEqual(12);
      expect(rewards.filter((c) => c.rarity).length).toBeGreaterThanOrEqual(5);
    }
    for (const id of Object.keys(CARDS)) {
      expect(cardDef(`${id}+`).name).toBe(`${CARDS[id]!.name}+`);
      expect([cardDef(`${id}+`).cost, cardText(cardDef(`${id}+`))]).not.toEqual([CARDS[id]!.cost, cardText(CARDS[id]!)]);
    }
  });

  it.each([
    ['bear', 'leftover'], ['fox', 'status'], ['hare', 'card'], ['beaver', 'stance'],
  ] as const)('füllt den Vorrat beim Helden %s durch „%s“', (hero, gain) => {
    expect(HEROES[hero].reserve.gain).toBe(gain);
    const card = { leftover: 'thick-fur', status: 'fox-riddle', card: 'hare-hop', stance: 'beaver-wall' }[gain];
    let { state } = createEncounter({ players: [{ hero, deck: Array<string>(10).fill(card) }], opponents: ['mushroom'] }, 'vorrat');
    const uid = state.players[0]!.hand[0]!.uid;
    const target = gain === 'status' || gain === 'card' ? 0 : undefined;
    state = applyMove(state, 0, { type: 'play', uid, ...(target === undefined ? {} : { target }) }).state;
    expect(state.players[0]!.honey).toBe(gain === 'leftover' ? 0 : 1);
    state = applyMove(state, 0, { type: 'ready' }).state;
    // Ungenutzter Tatendrang zählt nur beim Bären; Anlauf verfällt mit der Runde.
    expect(state.players[0]!.honey).toBe(gain === 'leftover' ? 2 : gain === 'card' ? 0 : 1);
  });

  it('hat rund zehn Andenken, sechs Vorräte und zweiundzwanzig Gegenüber mit Aussehen', () => {
    expect(Object.keys(KEEPSAKES).length).toBeGreaterThanOrEqual(10);
    expect(Object.keys(SNACKS)).toHaveLength(6);
    expect(Object.keys(OPPONENTS)).toHaveLength(22);
    for (const foe of Object.values(OPPONENTS)) {
      expect(foe.look.length).toBeGreaterThan(20);
      for (const id of foe.cycle ?? []) expect(foe.moves.map((m) => m.id)).toContain(id);
    }
  });

  it('spielt Begegnungen mit allen Karten, Andenken, Vorräten und Gegenübern ohne unerlaubte Züge', { timeout: 60_000 }, () => {
    const deck = Object.keys(CARDS).flatMap((id) => [id, `${id}+`]);
    const ids = Object.keys(OPPONENTS) as (keyof typeof OPPONENTS)[];
    for (let i = 0; i < 200; i++) {
      const count = (i % 4) + 1;
      let { state } = createEncounter(
        {
          players: Array.from({ length: count }, (_, seat) => ({ hero: (['bear', 'fox', 'hare', 'beaver'] as const)[(i + seat) % 4]!, deck, keepsakes: Object.keys(KEEPSAKES), snacks: Object.keys(SNACKS).slice(i % 4, (i % 4) + 3) })),
          opponents: [ids[i % ids.length]!, ids[(i + 3) % ids.length]!],
        },
        `voll-${i}`,
      );
      for (let steps = 0; !state.outcome; steps++) {
        expect(steps).toBeLessThan(4000);
        const seat = state.players.findIndex((p) => !p.out && !p.ready);
        state = applyMove(state, seat, botMove(playerView(state, seat))).state;
      }
    }
  });
});

describe('Balance des Laufs', () => {
  const RUNS = 200;
  for (const count of [1, 2, 3, 4]) {
    it(`gewinnt der Bot zu ${count} etwa jeden zweiten Lauf`, { timeout: 120_000 }, () => {
      let won = 0;
      for (let i = 0; i < RUNS; i++) if (play(count, `balance-${count}-${i}`).outcome === 'won') won++;
      console.log(`Lauf zu ${count}: ${((won / RUNS) * 100).toFixed(1)} % gewonnen`);
      expect(won / RUNS).toBeGreaterThan(0.38);
      expect(won / RUNS).toBeLessThan(0.65);
    });
  }
});
