import { describe, expect, it } from 'vitest';
import {
  ANIMAL_KINDS,
  CLEAR_MS,
  DEFAULT_CALM_SETTINGS,
  INITIAL_CALM,
  MAX_ANIMALS,
  animalKind,
  animalSpot,
  applyQuestEvent,
  calmProgress,
  emptyQuestState,
  levelFromRms,
  questContractChecks,
  rmsOf,
  sanitizeSettings,
  smoothLevel,
  stepCalm,
  type CalmSettings,
  type CalmState,
  type QuestDef,
} from '../src';

/* Stillarbeits-Tiere (#1771): Pegel glätten, Schwelle mit Toleranz, Tier-Takt. Alles reine Funktionen. */

const settings: CalmSettings = { target: 40, secondsPerAnimal: 10, spikeSeconds: 3 };

/** Läuft `seconds` Sekunden in 250-ms-Schritten mit gleichbleibender Messung; liefert Stand und Zahl der Tiere. */
function run(start: CalmState, seconds: number, measured: number | null, opts: { loudByHand?: boolean; s?: CalmSettings } = {}) {
  let state = start;
  let animals = 0;
  for (let i = 0; i < (seconds * 1000) / 250; i++) {
    const step = stepCalm(state, { dtMs: 250, measured, ...(opts.loudByHand !== undefined ? { loudByHand: opts.loudByHand } : {}) }, opts.s ?? settings);
    state = step.state;
    animals += step.arrived;
  }
  return { state, animals };
}

describe('Pegel', () => {
  it('rmsOf rechnet den Effektivwert, leer ist 0', () => {
    expect(rmsOf([])).toBe(0);
    expect(rmsOf([0.5, -0.5, 0.5, -0.5])).toBeCloseTo(0.5, 6);
    expect(rmsOf(new Float32Array([1, 1]))).toBe(1);
  });
  it('levelFromRms: still ist 0, voll ist 100, dazwischen wächst es', () => {
    expect(levelFromRms(0)).toBe(0);
    expect(levelFromRms(Number.NaN)).toBe(0);
    expect(levelFromRms(0.0001)).toBe(0);
    expect(levelFromRms(1)).toBe(100);
    expect(levelFromRms(0.01)).toBeLessThan(levelFromRms(0.1));
    expect(levelFromRms(0.01)).toBeCloseTo(40, 5);
  });
  it('smoothLevel nähert sich dem Messwert, springt aber nicht', () => {
    const a = smoothLevel(0, 100, 100);
    expect(a).toBeGreaterThan(0);
    expect(a).toBeLessThan(30);
    expect(smoothLevel(0, 100, 0)).toBe(0);
    let v = 0;
    for (let i = 0; i < 40; i++) v = smoothLevel(v, 100, 250);
    expect(v).toBeGreaterThan(99);
  });
});

describe('Einstellungen', () => {
  it('sanitizeSettings übernimmt gültige Werte, rundet und begrenzt', () => {
    expect(sanitizeSettings(undefined)).toEqual(DEFAULT_CALM_SETTINGS);
    expect(sanitizeSettings({ target: 55.4, secondsPerAnimal: 9999, spikeSeconds: -3 })).toEqual({ target: 55, secondsPerAnimal: 300, spikeSeconds: 1 });
    expect(sanitizeSettings({ target: 'laut', secondsPerAnimal: Number.NaN })).toEqual(DEFAULT_CALM_SETTINGS);
  });
});

describe('Takt der Tiere', () => {
  it('in der Stille kommt je Zeitspanne ein Tier', () => {
    const { animals, state } = run(INITIAL_CALM, 35, 5);
    expect(animals).toBe(3);
    expect(state.cloudy).toBe(false);
    expect(calmProgress(state, settings)).toBeCloseTo(0.5, 1);
  });
  it('eine kurze Spitze unter der Toleranz zieht keine Wolken auf und hält die Uhr nicht an', () => {
    let r = run(INITIAL_CALM, 4, 5);
    r = run(r.state, 1.5, 95);
    expect(r.state.cloudy).toBe(false);
    r = run(r.state, 5, 5);
    expect(r.state.cloudy).toBe(false);
    expect(r.animals).toBeGreaterThanOrEqual(0);
    // Gesamtzeit 10,5 s ohne Wolken: ein Tier ist da (4 + 1,5 + 5 Sekunden Ruhezeit).
    const total = run(INITIAL_CALM, 4, 5).animals + run(run(INITIAL_CALM, 4, 5).state, 1.5, 95).animals + r.animals;
    expect(total).toBe(1);
  });
  it('anhaltender Lärm zieht Wolken auf und hält das Warten an, nichts geht verloren', () => {
    const quiet = run(INITIAL_CALM, 6, 5);
    const loud = run(quiet.state, 10, 95);
    expect(loud.state.cloudy).toBe(true);
    expect(loud.animals).toBe(0);
    // Die Ruhezeit blieb stehen, sie sank nicht.
    expect(loud.state.calmMs).toBeGreaterThanOrEqual(quiet.state.calmMs);
    const after = run(loud.state, 3, 5);
    expect(after.state.cloudy).toBe(false);
    const more = run(after.state, 10, 5);
    expect(more.animals).toBeGreaterThanOrEqual(1);
  });
  it('die Wolken klaren erst nach CLEAR_MS Ruhe auf', () => {
    const loud = run(INITIAL_CALM, 8, 95);
    expect(loud.state.cloudy).toBe(true);
    const shortQuiet = stepCalm(loud.state, { dtMs: 250, measured: 0 }, settings);
    // Der geglättete Pegel muss erst unter das Ziel sinken; danach läuft die Ruhezeit der Wolken.
    expect(shortQuiet.state.cloudy).toBe(true);
    const clear = run(loud.state, 8, 0);
    expect(clear.state.cloudy).toBe(false);
    expect(CLEAR_MS).toBeGreaterThan(0);
  });
  it('Lärm kostet nie Tiere oder Zeit: calmMs sinkt nie außer durch ein Tier', () => {
    let state = INITIAL_CALM;
    let last = 0;
    for (let i = 0; i < 400; i++) {
      const measured = Math.floor(i / 20) % 2 === 0 ? 95 : 5;
      const step = stepCalm(state, { dtMs: 250, measured }, settings);
      if (step.arrived === 0) expect(step.state.calmMs).toBeGreaterThanOrEqual(last);
      last = step.state.calmMs;
      state = step.state;
    }
  });
  it('Handmodus: laut zieht Wolken auf, leise lässt sie weiterziehen', () => {
    const loud = run(INITIAL_CALM, 6, null, { loudByHand: true });
    expect(loud.state.cloudy).toBe(true);
    expect(loud.animals).toBe(0);
    const quiet = run(loud.state, 12, null, { loudByHand: false });
    expect(quiet.state.cloudy).toBe(false);
    expect(quiet.animals).toBeGreaterThanOrEqual(1);
  });
  it('ein höheres Ziel verträgt mehr Lärm, ein niedrigeres weniger', () => {
    const loose = run(INITIAL_CALM, 20, 60, { s: { ...settings, target: 80 } });
    const strict = run(INITIAL_CALM, 20, 60, { s: { ...settings, target: 20 } });
    expect(loose.state.cloudy).toBe(false);
    expect(loose.animals).toBe(2);
    expect(strict.state.cloudy).toBe(true);
  });
  it('bei voller Wiese zählt nichts weiter, aber nichts bricht', () => {
    const full = run(INITIAL_CALM, 60, 5, { s: settings });
    expect(full.animals).toBe(6);
    const step = stepCalm(INITIAL_CALM, { dtMs: 5000, measured: 0 }, { ...settings, secondsPerAnimal: 10 }, true);
    expect(step.arrived).toBe(0);
  });
  it('ein sehr großer Zeitsprung (Tab im Hintergrund) bringt höchstens wenige Tiere', () => {
    const step = stepCalm(INITIAL_CALM, { dtMs: 3_600_000, measured: 0 }, settings);
    expect(step.arrived).toBeLessThanOrEqual(1);
  });
  it('MAX_ANIMALS ist eine feste Grenze', () => {
    expect(MAX_ANIMALS).toBe(48);
  });
});

describe('Tiere auf der Wiese', () => {
  it('Arten wiederholen sich in fester Reihenfolge', () => {
    expect(animalKind(0)).toBe(ANIMAL_KINDS[0]);
    expect(animalKind(ANIMAL_KINDS.length)).toBe(ANIMAL_KINDS[0]);
    expect(animalKind(-1)).toBe(ANIMAL_KINDS[ANIMAL_KINDS.length - 1]);
  });
  it('Plätze liegen im Bild und sind stabil', () => {
    for (let i = 0; i < MAX_ANIMALS; i++) {
      const spot = animalSpot(i);
      expect(spot).toEqual(animalSpot(i));
      expect(spot.x).toBeGreaterThanOrEqual(0);
      expect(spot.x).toBeLessThanOrEqual(100);
      expect(spot.y).toBeGreaterThanOrEqual(50);
      expect(spot.y).toBeLessThanOrEqual(95);
    }
  });
});

describe('Ereignis animalCame', () => {
  const T = 1_800_000_000_000;
  const quest: QuestDef = {
    id: 'stille:wiese',
    title: 'Die Stillarbeits-Wiese',
    text: 'Ruhe lockt Tiere an.',
    source: 'builtin',
    goals: [{ id: 'tiere', text: 'Bring 3 Tiere auf die Wiese', match: { kind: 'animalCame', meadow: 'wiese' }, target: 3 }],
  };
  it('zählt nur Tiere der richtigen Wiese und besteht die Vertragsprüfung', () => {
    for (const check of questContractChecks([quest])) check.run();
    let state = emptyQuestState();
    state = applyQuestEvent(state, [quest], { kind: 'animalCame', at: T, meadow: 'andere' }).state;
    expect(state.progress['stille:wiese']?.tiere?.n ?? 0).toBe(0);
    state = applyQuestEvent(state, [quest], { kind: 'animalCame', at: T, meadow: 'wiese' }).state;
    state = applyQuestEvent(state, [quest], { kind: 'animalCame', at: T + 1, meadow: 'wiese' }).state;
    const last = applyQuestEvent(state, [quest], { kind: 'animalCame', at: T + 2, meadow: 'wiese' });
    expect(last.completed).toEqual(['stille:wiese']);
  });
});

describe('Fluchtwellen bei anhaltendem Lärm', () => {
  it('lassen in drei Wellen alle Tiere gehen und enden beim Aufklaren', () => {
    let state = INITIAL_CALM;
    let animals = 9;
    const gone: number[] = [];
    for (let i = 0; i < 4 * 200 && animals > 0; i++) {
      const step = stepCalm(state, { dtMs: 250, measured: 95 }, { ...DEFAULT_CALM_SETTINGS, spikeSeconds: 1 }, false, animals);
      state = step.state;
      if (step.fled > 0) {
        animals -= step.fled;
        gone.push(step.fled);
      }
    }
    expect(gone).toEqual([3, 3, 3]);
    expect(state.wave).toBe(3);
    for (let i = 0; i < 20; i++) state = stepCalm(state, { dtMs: 250, measured: 0 }, DEFAULT_CALM_SETTINGS).state;
    expect(state.wave).toBe(0);
    expect(state.cloudy).toBe(false);
  });
});
