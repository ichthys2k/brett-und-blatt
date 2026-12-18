import { describe, expect, it } from 'vitest';
import {
  CHARACTER_PROFILES,
  DEFAULT_CHARACTER_CONFIG,
  FIXED_STEP,
  MAX_STEPS_PER_FRAME,
  advanceFixedSteps,
  characterConfigFor,
  parseCharacterProfile,
} from '../src/characterLight';
import { jumpScript, measureJump, replayInputs, type ReplayInput } from '../src/replayLight';

/**
 * Messlatten des Profils `precise` auf ebenem Boden (#1759 M0). Die Werte sind gemessen, nicht errechnet;
 * die Toleranz fängt Rundung und kleine Feinabstimmung ab. Ändert sich das Spielgefühl absichtlich,
 * werden diese Zahlen bewusst angepasst (und im Bewegungslabor nachgeprüft).
 */
export const MESSLATTEN_PRECISE = {
  /** Volle Sprunghöhe bei gehaltener Taste (m). */
  sprungHoehe: { wert: 1.76, toleranz: 0.08 },
  /** Kurzer Tipp (Taste sofort losgelassen): Mindesthöhe und Obergrenze (m). */
  tippHoehe: { min: 0.3, max: 0.6 },
  /** Sprungweite beim Gehen (m, Strecke bis zur Landung). */
  weiteGehen: { wert: 3.2, toleranz: 0.3 },
  /** Sprungweite beim Rennen (m). */
  weiteRennen: { wert: 5.0, toleranz: 0.4 },
} as const;

describe('Bewegungskern: fester Schritt', () => {
  it('advanceFixedSteps liefert bei 60 Hz genau einen Schritt je Bild', () => {
    let acc = 0;
    let total = 0;
    for (let i = 0; i < 60; i += 1) {
      const r = advanceFixedSteps(acc, FIXED_STEP);
      acc = r.accumulator;
      total += r.steps;
    }
    expect(total).toBe(60);
  });

  it('advanceFixedSteps: 30-Hz-Bilder ergeben zwei Schritte, 144-Hz-Bilder ergeben im Mittel 60 Schritte je Sekunde', () => {
    expect(advanceFixedSteps(0, 1 / 30).steps).toBe(2);
    let acc = 0;
    let total = 0;
    for (let i = 0; i < 144; i += 1) {
      const r = advanceFixedSteps(acc, 1 / 144);
      acc = r.accumulator;
      total += r.steps;
    }
    expect(total).toBeGreaterThanOrEqual(59);
    expect(total).toBeLessThanOrEqual(60);
  });

  it('advanceFixedSteps: höchstens 5 Schritte, der Rest wird verworfen', () => {
    const r = advanceFixedSteps(0, 0.25);
    expect(r.steps).toBe(MAX_STEPS_PER_FRAME);
    expect(r.accumulator).toBe(0);
    const bad = advanceFixedSteps(Number.NaN, Number.NaN);
    expect(bad).toEqual({ accumulator: 0, steps: 0 });
  });
});

describe('Bewegungskern: Profile', () => {
  it('precise ist das Standardprofil und gleich DEFAULT_CHARACTER_CONFIG', () => {
    expect(CHARACTER_PROFILES.precise).toEqual(DEFAULT_CHARACTER_CONFIG);
    expect(characterConfigFor(undefined)).toEqual(DEFAULT_CHARACTER_CONFIG);
    expect(parseCharacterProfile('quatsch')).toBe('precise');
    expect(parseCharacterProfile('soft')).toBe('soft');
  });

  it('soft hat weniger Luftkontrolle und mehr Trägheit als precise', () => {
    const p = CHARACTER_PROFILES.precise;
    const s = CHARACTER_PROFILES.soft;
    expect(s.airAccel).toBeLessThan(p.airAccel);
    expect(s.groundDecel).toBeLessThan(p.groundDecel);
    expect(s.groundAccel).toBeLessThan(p.groundAccel);
  });

  it('soft rutscht nach dem Loslassen weiter als precise', () => {
    const run = (profile: 'precise' | 'soft') => {
      const inputs: ReplayInput[] = [];
      for (let i = 0; i < 40; i += 1) inputs.push({ moveX: 1, moveZ: 0, jumpHeld: false, jumpPressed: false });
      for (let i = 0; i < 40; i += 1) inputs.push({ moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false });
      const at = replayInputs(inputs.slice(0, 40), { profile }).final.pos[0];
      return replayInputs(inputs, { profile }).final.pos[0] - at;
    };
    expect(run('soft')).toBeGreaterThan(run('precise') + 0.2);
  });
});

describe('Bewegungskern: Replay', () => {
  const folge = (): ReplayInput[] => [
    ...jumpScript({ idle: 5, hold: 20, total: 80, moveX: 1, moveZ: 0.4, sprint: true }),
    ...jumpScript({ idle: 3, hold: 4, total: 60, moveX: -0.5, moveZ: 1 }),
  ];

  it('dieselbe Eingabefolge ergibt zweimal exakt denselben Zustand (Wiederholbarkeit)', () => {
    const a = replayInputs(folge(), { profile: 'precise' });
    const b = replayInputs(folge(), { profile: 'precise' });
    expect(b.final).toEqual(a.final);
    expect(b.trail).toEqual(a.trail);
    const c = replayInputs(folge(), { profile: 'soft' });
    expect(replayInputs(folge(), { profile: 'soft' }).final).toEqual(c.final);
    expect(c.final).not.toEqual(a.final);
  });

  it('Messlatte Sprunghöhe (precise): voller Sprung und kurzer Tipp', () => {
    const m = MESSLATTEN_PRECISE.sprungHoehe;
    const voll = measureJump({});
    expect(Math.abs(voll.height - m.wert)).toBeLessThanOrEqual(m.toleranz);
    const tipp = measureJump({ holdSteps: 1 });
    expect(tipp.height).toBeGreaterThan(MESSLATTEN_PRECISE.tippHoehe.min);
    expect(tipp.height).toBeLessThan(MESSLATTEN_PRECISE.tippHoehe.max);
  });

  it('Messlatte Sprungweite (precise): Gehen und Rennen', () => {
    const gehen = measureJump({ moveZ: 1 });
    expect(Math.abs(gehen.distance - MESSLATTEN_PRECISE.weiteGehen.wert)).toBeLessThanOrEqual(MESSLATTEN_PRECISE.weiteGehen.toleranz);
    const rennen = measureJump({ moveZ: 1, sprint: true });
    expect(Math.abs(rennen.distance - MESSLATTEN_PRECISE.weiteRennen.wert)).toBeLessThanOrEqual(MESSLATTEN_PRECISE.weiteRennen.toleranz);
  });
});
