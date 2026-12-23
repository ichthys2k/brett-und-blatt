import { ACTS, CARDS, runBotMove, type RunMove, type RunState, type RunView } from '@brett-und-blatt/abenteuer';
import { Rng, type GameModule } from '@brett-und-blatt/engine';
import { gameContractChecks } from '@brett-und-blatt/engine/testing';
import { describe, expect, it, test } from 'vitest';
import { gameModule } from '../src';
import { CARD_PICTURES, cardPicture, dragonPicture, landBackdrop, landOf, LANDS, lordPicture } from '../src/ui/art';
import { bookOf, mergeBooks, sanitizeBook } from '../src/ui/bookStore';
import { mergeRunSlots, sanitizeRunSlot } from '../src/ui/runStore';

/** Diese Prüfungen gelten dem Lauf zum Drachenei; den Turm der Eule prüft `packages/abenteuer`. */
const game = gameModule as unknown as GameModule<RunState, RunMove, RunView>;

/** Ein neuer Lauf nach der Heldenwahl: alle gehen als Bär. */
function started(seats: number, seed: string): RunState {
  let state = game.setup(seats, {}, seed);
  for (let seat = 0; seat < seats; seat++) state = game.applyMove(state, seat, { type: 'hero', hero: 'bear' }).state;
  return state;
}

/** Alle wählen dasselbe erste Feld: Die erste Reihe ist immer eine Begegnung. */
function firstFight(seats: number, seed: string): RunState {
  let state = started(seats, seed);
  const node = state.map[0]![0]!.id;
  for (let seat = 0; seat < seats; seat++) state = game.applyMove(state, seat, { type: 'vote', node }).state;
  return state;
}

function finish(state: RunState): RunState {
  for (let step = 0; !game.result(state); step++) {
    const seat = game.currentPlayers(state)[0] as number;
    state = game.applyMove(state, seat, runBotMove(game.playerView(state, seat))).state;
    expect(step).toBeLessThan(6000);
  }
  return state;
}

describe('Heldenwahl', () => {
  it('lässt alle gleichzeitig wählen und beginnt erst dann den Weg', () => {
    let state = game.setup(2, {}, 'wahl');
    expect(state.phase.kind).toBe('heroes');
    expect(game.currentPlayers(state)).toEqual([0, 1]);
    state = game.applyMove(state, 1, { type: 'hero', hero: 'beaver' }).state;
    expect(game.currentPlayers(state)).toEqual([0]);
    state = game.applyMove(state, 0, { type: 'hero', hero: 'hare' }).state;
    expect(state.phase.kind).toBe('map');
    expect(state.players.map((p) => [p.hero, p.courage, p.deck.length])).toEqual([['hare', 32, 10], ['beaver', 40, 10]]);
  });
});

describe('Koop', () => {
  it('lässt in der Begegnung alle gleichzeitig ziehen und wartet, bis alle fertig sind', () => {
    let state = firstFight(3, 'koop');
    expect(state.phase.kind).toBe('encounter');
    expect(game.currentPlayers(state)).toEqual([0, 1, 2]);
    state = game.applyMove(state, 1, { type: 'ready' }).state;
    expect(game.currentPlayers(state)).toEqual([0, 2]);
  });

  it('gewinnt oder verliert den Lauf gemeinsam', () => {
    const end = game.result(finish(game.setup(2, {}, 'ende')))!;
    if (end.kind === 'win') expect(end.winners).toEqual([0, 1]);
    else expect(end.kind).toBe('loss');
  });

  it('füllt Verdecktes mit denselben Karten auf, nur in anderer Reihenfolge', () => {
    const state = firstFight(2, 'sicht');
    const sample = game.sampleHidden!(game.playerView(state, 0), 0, Rng.fromSeed('x'));
    if (state.phase.kind !== 'encounter' || sample.phase.kind !== 'encounter') throw new Error('keine Begegnung');
    for (const seat of [0, 1]) {
      const cards = (list: { uid: number; card: string }[]) => list.map((c) => `${c.uid}:${c.card}`).sort();
      expect(cards(sample.phase.encounter.players[seat]!.draw)).toEqual(cards(state.phase.encounter.players[seat]!.draw));
    }
  });

  it('hat für jede Station einen Zug bei Zeitablauf', () => {
    for (const seats of [1, 3]) {
      let state = game.setup(seats, {}, `uhr-${seats}`);
      for (let step = 0; !game.result(state) && step < 3000; step++) {
        const seat = game.currentPlayers(state)[0] as number;
        const move = game.timeoutMove!(state, seat);
        expect(game.legalMoves(state, seat)).toContainEqual(move);
        // Weiter mit dem Bot, damit der Lauf viele Stationen sieht.
        state = game.applyMove(state, seat, runBotMove(game.playerView(state, seat))).state;
      }
    }
  });
});

describe('Gespeicherter Lauf', () => {
  const saved = () => JSON.stringify(firstFight(1, 'merken'));

  it('setzt über die Option `resume` genau dort fort', () => {
    const state = game.setup(1, { resume: saved() }, 'anderer-startwert');
    expect(JSON.stringify(state)).toBe(saved());
  });

  it('beginnt neu bei Unbrauchbarem, beendeten Läufen oder anderer Spielerzahl', () => {
    const fresh = game.setup(1, {}, 'neu');
    const over = { ...firstFight(1, 'merken'), outcome: 'lost' };
    for (const resume of ['{}', '{"version":99}', JSON.stringify(over)]) expect(game.setup(1, { resume }, 'neu')).toEqual(fresh);
    expect(game.setup(2, { resume: saved() }, 'neu').players).toHaveLength(2);
    expect(game.setup(2, { resume: saved() }, 'neu').position).toBeNull();
  });

  it('führt zwei Geräte zusammen: Der jüngere Stand gewinnt, auch ein beendeter', () => {
    const run = firstFight(1, 'merken');
    const old = sanitizeRunSlot({ at: 1, run });
    expect(old.run).toEqual(run);
    expect(mergeRunSlots(old, sanitizeRunSlot({ at: 2, run: null })).run).toBeNull();
    expect(mergeRunSlots(sanitizeRunSlot({ at: 2, run }), sanitizeRunSlot({ at: 1, run: null })).run).toEqual(run);
    expect(sanitizeRunSlot('Unfug')).toEqual({ at: 0, run: null });
    // Ein Stand einer anderen Regelfassung bleibt beim Abgleich liegen.
    expect(sanitizeRunSlot({ at: 3, run: { version: 99 } }).run).toEqual({ version: 99 });
  });
});

describe('Turm der Eule', () => {
  it('beginnt mit der Klassenwahl und lässt jede getippte Antwort zu', () => {
    let state = gameModule.setup(1, { path: 'tower' }, 'turm');
    state = gameModule.applyMove(state, 0, { type: 'grade', grade: 5 }).state;
    const calc = gameModule.legalMoves(state, 0).find((m) => m.type === 'calc' || m.type === 'feather')!;
    expect(gameModule.isLegal!(state, 0, { ...calc, answer: '12345' } as typeof calc)).toBe(true);
    expect(() => gameModule.applyMove(state, 0, { ...calc, answer: '12345' } as typeof calc)).not.toThrow();
  });
});

describe('Vertrag für Spielmodule', () => {
  for (const check of gameContractChecks(gameModule)) test(check.name, check.run);
});

describe('Sammelbuch', () => {
  it('merkt sich Gegenüber, Karten und Siege und führt Stände zusammen', () => {
    const fight = firstFight(1, 'buch');
    const met = bookOf(game.playerView(fight, 0), [0]);
    expect(met.met.length).toBeGreaterThan(0);
    expect(met.cheered).toEqual([]);
    expect(met.cards.length).toBeGreaterThan(0);
    const end = finish(fight);
    const after = bookOf(game.playerView(end, 0), [0]);
    expect(after.wins).toHaveLength(end.outcome === 'won' ? 1 : 0);
    expect(mergeBooks(met, met)).toEqual(met);
    expect(mergeBooks(met, after)).toEqual(mergeBooks(after, met));
    expect(sanitizeBook({ met: ['fort', 'crow', 'crow'], wins: ['niemand:x'] })).toMatchObject({ met: ['crow'], wins: [] });
  });
});

describe('Bilder aus dem Drachenspiel', () => {
  it('gibt jeder Karte und jeder verbesserten Fassung ein vorhandenes Bild', () => {
    for (const id of Object.keys(CARDS)) {
      expect(cardPicture(id), id).toBeTruthy();
      expect(cardPicture(`${id}+`), `${id}+`).toBe(cardPicture(id));
    }
    expect(Object.keys(CARD_PICTURES).filter((id) => !CARDS[id])).toEqual([]);
  });

  it('hat für jeden Akt Tisch, Herrn und Jungdrachen', () => {
    for (let act = 1; act <= ACTS; act++) {
      const land = landOf(act);
      expect(land).toBe(LANDS[act - 1]);
      expect(lordPicture(land)).toBeTruthy();
      expect(dragonPicture(land)).toBeTruthy();
      expect(landBackdrop(land)).toBeTruthy();
    }
  });
});
