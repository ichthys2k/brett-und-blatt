import { describe, expect, it } from 'vitest';
import { Rng } from '../../engine/src';
import {
  applyMove, botMove, CARDS, cardText, createEncounter, describeMove, HEROES, intentText, legalMoves, playerView, rewardOffer, result,
  type EncounterConfig, type EncounterState, type Move,
} from '../src';

const bears = (count: number): EncounterConfig => ({ players: Array.from({ length: count }, () => ({ hero: 'bear' as const })) });

/** Ein Platz nach dem anderen; die Reihenfolge ist im Koop frei. */
function nextSeat(state: EncounterState): number {
  return state.players.findIndex((p) => !p.out && !p.ready);
}

function runBot(config: EncounterConfig, seed: string) {
  let { state } = createEncounter(config, seed);
  for (let steps = 0; !state.outcome; steps++) {
    if (steps > 4000) throw new Error('endet nicht');
    const seat = nextSeat(state);
    const move = botMove(playerView(state, seat));
    expect(legalMoves(state, seat)).toContainEqual(move);
    state = applyMove(state, seat, move).state;
  }
  return state;
}

/** Spielstand mit fester Hand, um einzelne Regeln zu prüfen. */
function withHand(count: number, ...hand: string[]): EncounterState {
  const { state } = createEncounter(bears(count), 'regeln');
  state.players[0]!.hand = hand.map((card, i) => ({ uid: 100 + i, card }));
  return state;
}

const allReady = (state: EncounterState) => {
  let next = state;
  for (let seat = 0; seat < state.players.length; seat++) {
    const p = next.players[seat]!;
    if (!next.outcome && !p.out && !p.ready) next = applyMove(next, seat, { type: 'ready' }).state;
  }
  return next;
};

describe('Regeln', () => {
  it('beginnt mit 40 Mut, 3 Tatendrang, 5 Handkarten und sichtbaren Ankündigungen', () => {
    const { state } = createEncounter(bears(2), 'a');
    for (const p of state.players) expect([p.courage, p.energy, p.hand.length, p.draw.length]).toEqual([40, 3, 5, 5]);
    expect(state.foes).toHaveLength(3);
    for (const foe of state.foes) expect(intentText(foe)).toMatch(/\(/);
  });

  it('nimmt Grummel, gerührt verstärkt, und der Ausgangsstand bleibt unverändert', () => {
    const state = withHand(1, 'deep-hum', 'paw-nudge');
    const before = JSON.stringify(state);
    const first = applyMove(state, 0, { type: 'play', uid: 100, target: 0 }).state;
    expect(first.foes[0]!.grummel).toBe(state.foes[0]!.grummel - 8);
    const second = applyMove(first, 0, { type: 'play', uid: 101, target: 0 }).state;
    expect(second.foes[0]!.grummel).toBe(first.foes[0]!.grummel - 9);
    expect(JSON.stringify(state)).toBe(before);
  });

  it('spart ungenutzten Tatendrang als Honig bis 3', () => {
    let state = createEncounter(bears(1), 'honig').state;
    state = allReady(state);
    expect(state.players[0]!.honey).toBe(3);
    state = allReady(state);
    expect(state.players[0]!.honey).toBe(3);
  });

  it('lässt Gelassenheit bis zur nächsten Runde halten und hilft der Gruppe', () => {
    const state = withHand(2, 'broad-back');
    const next = applyMove(state, 0, { type: 'play', uid: 100, target: 1 }).state;
    expect(next.players[1]!.calm).toBe(6);
    expect(allReady(next).players[1]!.calm).toBe(0);
  });

  it('setzt Ausgeschiedene aus und holt sie bei Erfolg zurück', () => {
    const state = withHand(2, 'somersault');
    state.players[1]!.courage = 1;
    for (const foe of state.foes) foe.intent = { move: foe.id === 'mushroom' ? 'damp-mood' : 'caw-caw', target: foe.id === 'mushroom' ? null : 1 };
    let next = allReady(state);
    expect(next.players[1]!.out).toBe(true);
    expect(next.outcome).toBeNull();
    expect(legalMoves(next, 1)).toEqual([]);
    for (const foe of next.foes) Object.assign(foe, { grummel: 1, calm: 0 });
    next.players[0]!.hand = [{ uid: 100, card: 'somersault' }];
    next = applyMove(next, 0, { type: 'play', uid: 100 }).state;
    expect(result(next)?.outcome).toBe('won');
    expect(next.players[1]).toMatchObject({ out: false, courage: 8 });
  });

  it('ist erst verloren, wenn alle leer sind', () => {
    const state = createEncounter(bears(2), 'leer').state;
    for (const p of state.players) p.courage = 1;
    for (const foe of state.foes) foe.intent = { move: foe.id === 'mushroom' ? 'damp-mood' : 'caw-caw', target: foe.id === 'mushroom' ? null : 0 };
    expect(allReady(state).outcome).toBe('lost');
  });

  it('weist unerlaubte Züge ab', () => {
    const state = withHand(1, 'paw-nudge', 'big-helping');
    const bad: Move[] = [{ type: 'play', uid: 999 }, { type: 'play', uid: 100 }, { type: 'play', uid: 100, target: 9 }, { type: 'play', uid: 101, target: 0 }];
    for (const move of bad) expect(() => applyMove(state, 0, move)).toThrow();
    expect(() => applyMove(allReady(state), 3, { type: 'ready' })).toThrow();
  });

  it('wiederholt keinen Zug öfter als erlaubt', () => {
    let state = createEncounter(bears(1), 'muster').state;
    const seen: string[] = [];
    while (!state.outcome && seen.length < 8) {
      seen.push(state.foes[1]!.intent.move);
      state.players[0]!.courage = 40;
      state = allReady(state);
    }
    seen.forEach((id, i) => {
      if (id === 'long-nag' || id === 'ruffle' || id === 'interject') expect(seen[i + 1]).not.toBe(id);
    });
  });
});

describe('Spielstand und Sicht', () => {
  it('ist bei gleichem Startwert gleich und übersteht JSON', () => {
    const a = runBot(bears(3), 'fest');
    expect(runBot(bears(3), 'fest')).toEqual(a);
    let state = createEncounter(bears(2), 'json').state;
    for (let i = 0; i < 40 && !state.outcome; i++) {
      const seat = nextSeat(state);
      const move = botMove(playerView(state, seat));
      const copy = JSON.parse(JSON.stringify(state)) as EncounterState;
      expect(copy).toEqual(state);
      const next = applyMove(state, seat, move);
      expect(applyMove(copy, seat, move)).toEqual(next);
      state = next.state;
    }
  });

  it('verrät weder Zufallszustand noch Ziehfolge', () => {
    const state = createEncounter(bears(2), 'geheim').state;
    const other = structuredClone(state);
    for (const p of other.players) p.draw.reverse();
    other.rng = [1, 2, 3, 4];
    for (const seat of [0, 1]) {
      const view = playerView(state, seat);
      expect(playerView(other, seat)).toEqual(view);
      expect('rng' in view).toBe(false);
      expect('draw' in view.players[seat]!).toBe(false);
      expect(view.players[1 - seat]!.drawCards).toBeNull();
      expect(view.players[1 - seat]!.hand).toHaveLength(5);
    }
  });
});

describe('Texte und Belohnungen', () => {
  it('erzeugt für jede Karte einen Regeltext', () => {
    for (const card of Object.values(CARDS)) expect(cardText(card).length).toBeGreaterThan(5);
    expect(HEROES.bear.starterDeck).toHaveLength(10);
  });

  it('beschreibt Züge eindeutig, auch mit allen Karten', () => {
    const state = withHand(2, ...Object.keys(CARDS).slice(0, 10));
    for (const start of [0, 9]) {
      state.players[0]!.hand = Object.keys(CARDS).slice(start, start + 10).map((card, i) => ({ uid: 100 + i, card }));
      state.players[0]!.honey = 3;
      const texts = legalMoves(state, 0).map((m) => describeMove(state, 0, m));
      expect(new Set(texts).size).toBe(texts.length);
    }
  });

  it('bietet drei verschiedene neue Karten an', () => {
    const offer = rewardOffer('bear', Rng.fromSeed('beute'));
    expect(new Set(offer).size).toBe(3);
    expect(offer).toEqual(rewardOffer('bear', Rng.fromSeed('beute')));
    for (const id of offer) expect(HEROES.bear.starterDeck).not.toContain(id);
  });
});

describe('Bot', () => {
  const GAMES = 1000;
  for (const count of [1, 2, 3, 4]) {
    it(`gewinnt zu ${count} die meisten, aber nicht alle ersten Begegnungen`, { timeout: 60_000 }, () => {
      let won = 0;
      let rounds = 0;
      let out = 0;
      let left = 0;
      for (let i = 0; i < GAMES; i++) {
        const state = runBot(bears(count), `bot-${count}-${i}`);
        if (state.outcome === 'won') won++;
        rounds += state.round;
        out += state.players.filter((p) => p.courage <= 8).length;
        left += state.players.reduce((sum, p) => sum + p.courage, 0) / count;
      }
      console.log(`${count} Personen: ${((won / GAMES) * 100).toFixed(1)} % gewonnen, ${(rounds / GAMES).toFixed(1)} Runden, ${(out / GAMES).toFixed(2)} mit höchstens 8 Mut, im Mittel ${(left / GAMES).toFixed(1)} Mut übrig`);
      expect(won / GAMES).toBeGreaterThan(0.7);
      expect(won / GAMES).toBeLessThan(0.97);
    });
  }

  it('spielt auch mit allen Karten im Stapel nur erlaubte Züge', { timeout: 60_000 }, () => {
    const deck = Object.keys(CARDS);
    for (let i = 0; i < 400; i++) {
      const count = (i % 4) + 1;
      runBot({ players: Array.from({ length: count }, () => ({ hero: 'bear' as const, deck })) }, `alle-${i}`);
    }
  });
});
