import { encodeLearnOption, optionsForLog, resolveOptions, Rng, settleSystemMoves, type ChoiceItem, type Options } from '@brett-und-blatt/engine';
import { gameContractChecks, sampleLearnOptions } from '@brett-und-blatt/engine/testing';
import { describe, expect, it, test } from 'vitest';
import {
  CAMP_EVERY,
  FLOOR,
  gameModule,
  itemStage,
  LAKE_CREST,
  LAKE_PUMP_TICKS,
  learningReport,
  mathQuestion,
  MAX_PAUSES,
  PAUSE_TICKS,
  towerFloors,
  towerHeight,
  WATER_START,
  type TowerMove,
  type TowerState,
} from '../src';

/** Frisch aufgebaut: Der Countdown läuft noch, nur die Spielleitung ist am Zug. */
const fresh = (options: Options = {}, seats = 2, seed = 'turm') => gameModule.setup(seats, resolveOptions(gameModule, options), seed);
/** Nach dem Startschuss der Spielleitung. */
const start = (options: Options = {}, seats = 2, seed = 'turm') => gameModule.applyMove(fresh(options, seats, seed), 'system', { type: 'tick' }).state;
const move = (s: TowerState, seat: number | 'system', m: TowerMove) => gameModule.applyMove(s, seat, m);

/** Wählt die Stufe und beantwortet die Frage richtig oder falsch. */
function answer(s: TowerState, seat: number, stage: 1 | 2 | 3, ok: boolean) {
  let state = move(s, seat, { type: 'pick', stage }).state;
  const q = state.climbers[seat]!.question!;
  const index = ok ? q.answer! : q.choices.findIndex((_, i) => i !== q.answer);
  return move(state, seat, { type: 'answer', index });
}

describe('Fragen', () => {
  it('eingebaute Aufgaben haben je Stufe 2, 3 oder 4 verschiedene Antworten und genau eine richtige', () => {
    const rng = Rng.fromSeed('mathe', 'probe');
    for (const topic of ['plus20', 'plus100', 'times', 'mix'] as const) {
      for (const stage of [1, 2, 3] as const) {
        for (let i = 0; i < 40; i++) {
          const q = mathQuestion(topic, stage, rng, `q${i}`);
          expect(q.choices).toHaveLength(stage + 1);
          expect(new Set(q.choices).size).toBe(q.choices.length);
          const [a, op, b] = q.prompt.split(' ');
          const value = op === '+' ? Number(a) + Number(b) : op === '−' ? Number(a) - Number(b) : op === '·' ? Number(a) * Number(b) : Number(a) / Number(b);
          expect(q.choices[q.answer!]).toBe(String(value));
          expect(Number.isInteger(value) && value >= 0).toBe(true);
        }
      }
    }
  });

  it('liest die Schwierigkeit aus „Schwierigkeit“ oder „Stufe“', () => {
    expect(itemStage({ difficulty: 3 })).toBe(3);
    expect(itemStage({ level: 1 })).toBe(1);
    expect(itemStage({ level: 3 })).toBe(2);
    expect(itemStage({ level: 5 })).toBe(3);
    expect(itemStage({})).toBeNull();
  });

  it('eigener Stoff: Fragen passen zur Stufe, Antworten nach Stufe, Karteikasten mit typischem Fehler', () => {
    const items: ChoiceItem[] = Array.from({ length: 12 }, (_, i) => ({
      id: `k${i}`,
      kind: 'choice',
      question: `Frage ${i}`,
      correct: `R${i}`,
      wrong: [`F${i}a`, `F${i}b`, `F${i}c`],
      traps: ['nenner-addiert', '-', '-'],
      difficulty: (i % 3) + 1,
    }));
    const s = start({ lern: encodeLearnOption({ name: 'Brüche', kind: 'choice', items }) }, 1);
    expect(s.own).toBeDefined();
    for (const stage of [1, 2, 3] as const) {
      const picked = move(s, 0, { type: 'pick', stage }).state;
      const q = picked.climbers[0]!.question!;
      expect(q.choices.length).toBeLessThanOrEqual(stage + 1);
      expect(q.choices.length).toBeGreaterThanOrEqual(2);
      expect(q.row).toBeDefined();
      // Fragen der passenden Schwierigkeit: k0, k3, … haben Schwierigkeit 1, k1, k4, … 2, k2, k5, … 3.
      expect(Number(q.row!.slice(1)) % 3).toBe(stage - 1);
    }
    // Falsch mit der ersten Falschantwort (Fehlerregel „nenner-addiert“) landet als typischer Fehler im Karteikasten.
    let picked = move(s, 0, { type: 'pick', stage: 3 }).state;
    const q = picked.climbers[0]!.question!;
    const n = Number(q.row!.slice(1));
    picked = move(picked, 0, { type: 'answer', index: q.choices.indexOf(`F${n}a`) }).state;
    expect(learningReport(picked, 0)).toEqual([{ row: q.row, sure: false, trap: 'nenner-addiert' }]);
    expect(gameModule.playerView(picked, 1).learned).toEqual([]);
  });
});

describe('Hochwasser', () => {
  it('richtig setzt Steine nach Stufe, falsch bröckelt einer, nie unter ein fertiges Stockwerk', () => {
    let s = start({}, 2);
    expect(s.flood!.perFloor).toBe(4);
    s = answer(s, 0, 3, true).state;
    expect(s.flood!.stones).toBe(3);
    s = answer(s, 1, 1, true).state;
    expect(s.flood!.stones).toBe(4);
    expect(towerFloors(s.flood!)).toBe(1);
    const r = answer(s, 1, 2, false);
    // Platz 1 ist nach dem Fehler bis zum nächsten Takt gesperrt.
    expect(r.state.flood!.stones).toBe(4);
    expect(gameModule.legalMoves(r.state, 1)).toEqual([]);
    expect(r.events.some((e) => e.type === 'crumble')).toBe(false);
    const after = answer(r.state, 0, 1, true).state;
    const crumbled = answer(after, 0, 1, false);
    expect(crumbled.state.flood!.stones).toBe(4);
    expect(crumbled.events.some((e) => e.type === 'crumble')).toBe(true);
  });

  it('das Wasser steigt immer schneller und beendet die Runde an der Turmspitze', () => {
    let s = start({}, 1);
    const rises: number[] = [];
    for (let i = 0; i < 400 && !gameModule.result(s); i++) {
      const before = s.flood!.water;
      s = move(s, 'system', { type: 'tick' }).state;
      rises.push(s.flood!.water - before);
    }
    expect(rises[0]).toBeGreaterThan(0);
    expect(rises.at(-1)!).toBeGreaterThan(rises[0]!);
    expect(s.over).toBe('flooded');
    expect(s.flood!.water).toBeGreaterThanOrEqual(towerHeight(s.flood!));
    expect(gameModule.result(s)).toEqual({ kind: 'win', winners: [0], reason: '0 Stockwerke' });
    expect(WATER_START).toBeLessThan(0);
  });

  it('die Spielleitung hält das Wasser an (höchstens dreimal) und hebt es an', () => {
    let s = start({ host: 'leads' }, 3);
    expect(gameModule.legalMoves(s, 0).map((m) => m.type)).toEqual(['pause', 'surge']);
    s = move(s, 0, { type: 'pause' }).state;
    const water = s.flood!.water;
    for (let i = 0; i < PAUSE_TICKS; i++) s = move(s, 'system', { type: 'tick' }).state;
    expect(s.flood!.water).toBe(water);
    s = move(s, 'system', { type: 'tick' }).state;
    expect(s.flood!.water).toBeGreaterThan(water);
    for (let i = 1; i < MAX_PAUSES; i++) {
      s = move(s, 0, { type: 'pause' }).state;
      for (let t = 0; t < PAUSE_TICKS; t++) s = move(s, 'system', { type: 'tick' }).state;
    }
    expect(gameModule.legalMoves(s, 0).map((m) => m.type)).toEqual(['surge']);
    const before = s.flood!.water;
    s = move(s, 0, { type: 'surge' }).state;
    expect(s.flood!.water).toBe(before + FLOOR / 2);
    // Wer nur leitet, bekommt keine Fragen.
    expect(() => move(s, 0, { type: 'pick', stage: 1 })).toThrow();
  });

  it('mit Ziel gewinnen alle, sobald es geschafft ist, sonst ist die Runde verloren', () => {
    let s = start({ goal: '15' }, 1);
    for (let i = 0; i < 10; i++) s = answer(s, 0, 3, true).state;
    expect(towerFloors(s.flood!)).toBe(15);
    expect(gameModule.result(s)).toMatchObject({ kind: 'win', winners: [0] });
    const lost = settleSystemMoves(gameModule, start({ goal: '15' }, 1));
    expect(gameModule.result(lost)).toMatchObject({ kind: 'loss' });
  });
});

describe('Wettklettern', () => {
  it('richtig klettert nach Stufe, Lager alle fünf Stockwerke, falsch stürzt zum Lager', () => {
    let s = start({ mode: 'climb' }, 2);
    s = answer(s, 0, 3, true).state;
    s = answer(s, 0, 3, true).state;
    expect(s.climbers[0]!.height).toBe(6);
    expect(s.climbers[0]!.camp).toBe(CAMP_EVERY);
    s = answer(s, 0, 1, true).state;
    const fell = answer(s, 0, 2, false);
    expect(fell.state.climbers[0]!.height).toBe(5);
    expect(fell.state.climbers[0]!.falls).toBe(1);
    expect(fell.events).toContainEqual({ type: 'fall', seat: 0, from: 7, to: 5 });
  });

  it('endet am Gipfel oder nach der Zeit; es gewinnt, wer am höchsten ist', () => {
    let s = start({ mode: 'climb', summit: '30' }, 2);
    for (let i = 0; i < 10; i++) s = answer(s, 1, 3, true).state;
    expect(s.over).toBe('summit');
    expect(gameModule.result(s)).toEqual({ kind: 'win', winners: [1] });
    let t = start({ mode: 'climb', time: '3' }, 2);
    t = answer(t, 0, 1, true).state;
    t = settleSystemMoves(gameModule, t);
    expect(t.over).toBe('time');
    expect(t.ticks).toBe(90);
    expect(gameModule.result(t)).toEqual({ kind: 'win', winners: [0] });
  });
});

describe('Sichten', () => {
  it('die eigene Frage ohne Lösung, fremde Fragen gar nicht', () => {
    let s = start({}, 3);
    s = move(s, 0, { type: 'pick', stage: 2 }).state;
    s = move(s, 1, { type: 'pick', stage: 2 }).state;
    const view = gameModule.playerView(s, 0);
    expect(view.climbers[0]!.question?.answer).toBeNull();
    expect(view.climbers[0]!.question?.choices).toHaveLength(3);
    expect(view.climbers[1]!.question).toBeNull();
    expect(view.seedKey).toBe('');
    expect(gameModule.playerView(s, 'spectator').climbers.every((c) => c.question === null)).toBe(true);
  });
});

describe('Vertrag für Spielmodule', () => {
  for (const check of gameContractChecks(gameModule, { seatCounts: [1, 4], randomGames: 16, maxMoves: 6_000, extraOptionSets: [sampleLearnOptions('choice', 12)] })) {
    test(check.name, check.run, 120_000);
  }
});

describe('Stausee', () => {
  const tick = (s: TowerState, n = 1) => {
    for (let i = 0; i < n && !s.over; i++) s = move(s, 'system', { type: 'tick' }).state;
    return s;
  };

  it('beginnt trocken: Erst wird gepumpt, dann steigt das Wasser', () => {
    let s = start({ mode: 'lake' }, 2);
    s = tick(s, LAKE_PUMP_TICKS);
    expect(s.lake!.water).toBeLessThan(0);
    expect(tick(s).lake!.water).toBeGreaterThan(s.lake!.water);
  });

  it('wen das Wasser erreicht, der ist raus und darf nicht mehr antworten; ohne Gerettete verlieren alle', () => {
    let s = start({ mode: 'lake' }, 2);
    s = answer(s, 1, 3, true).state;
    for (let i = 0; i < 500 && s.climbers[0]!.out === undefined; i++) s = tick(s);
    expect(s.climbers[1]!.out).toBeUndefined();
    expect(gameModule.legalMoves(s, 0).some((m) => m.type === 'pick')).toBe(false);
    s = tick(s, 500);
    expect(s.over).toBe('lake');
    expect(gameModule.result(s)).toMatchObject({ kind: 'loss' });
  });

  it('wer die Dammkrone erreicht, ist gerettet und gewinnt; falsche Antworten kosten keine Höhe', () => {
    let s = start({ mode: 'lake' }, 1);
    s = answer(s, 0, 2, true).state;
    s = answer(s, 0, 2, false).state;
    expect(s.climbers[0]!.height).toBe(1);
    for (let i = 0; i < 40 && !s.over; i++) {
      s = tick(s, s.climbers[0]!.blockedUntil > s.ticks ? s.climbers[0]!.blockedUntil - s.ticks : 0);
      s = answer(s, 0, 3, true).state;
    }
    expect(s.climbers[0]!.height).toBe(LAKE_CREST);
    expect(gameModule.result(s)).toMatchObject({ kind: 'win', winners: [0] });
  });

  it('nennt 32 Plätze', () => {
    expect(gameModule.info.players.max).toBe(32);
    expect(start({ mode: 'lake' }, 32).climbers).toHaveLength(32);
  });
});

describe('Startschuss', () => {
  it('nimmt während des Countdowns weder Stufenwahl noch Antwort an', () => {
    const s = fresh();
    expect(gameModule.currentPlayers(s)).toEqual(['system']);
    expect(gameModule.legalMoves(s, 0)).toEqual([]);
    expect(() => move(s, 0, { type: 'pick', stage: 1 })).toThrow();
    const open = move(s, 'system', { type: 'tick' }).state;
    expect(open.ticks).toBe(1);
    expect(gameModule.currentPlayers(open)).toEqual([0, 1, 'system']);
    expect(move(open, 0, { type: 'pick', stage: 1 }).state.climbers[0]!.question).not.toBeNull();
  });

  it('Optionen ohne das neue Feld in einer begonnenen Partie: gleich spielbar wie bisher', () => {
    const { startGate: _gate, ...saved } = resolveOptions(gameModule, {});
    const s = gameModule.setup(2, optionsForLog(gameModule, saved, 1), 'turm');
    expect(s.startGate).toBeUndefined();
    expect(gameModule.currentPlayers(s)).toEqual([0, 1, 'system']);
    expect(move(s, 0, { type: 'pick', stage: 1 }).state.climbers[0]!.question).not.toBeNull();
    expect(optionsForLog(gameModule, saved, 0).startGate).toBe('on');
  });
});
