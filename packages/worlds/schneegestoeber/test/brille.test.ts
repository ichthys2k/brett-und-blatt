import { HUD_VIOLENCE_WORDS, bindingsFor } from '@brett-und-blatt/hud/light';
import { rotateY, type Vec3 } from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';

import { SWING_FULL, SWING_MIN, Stand, ThrowHand, carriedShade, swingOf, throwFromRay, throwFromSwing, type HandEvent, type HandSample } from '../src/brille';
import { SNOW_HUD } from '../src/hud';
import * as T from '../src/tuning';

/** Hand bewegt sich `seconds` lang gleichmäßig mit `v`, 72 Bilder je Sekunde. */
const swing = (v: Vec3, seconds = 0.2, from = 0): HandSample[] =>
  Array.from({ length: Math.round(seconds * 72) + 1 }, (_, i) => ({ t: from + i / 72, pos: [(v[0] * i) / 72, 1.4 + (v[1] * i) / 72, (v[2] * i) / 72] }));

describe('Brille: Schwung der Hand wird zum Wurf', () => {
  it('Richtung und Tempo kommen aus der Bewegung', () => {
    const v = swingOf(swing([1, 2, -4]), 0.2);
    expect(v[0]).toBeCloseTo(1);
    expect(v[1]).toBeCloseTo(2);
    expect(v[2]).toBeCloseTo(-4);
  });

  it('wer nach dem Schwung einen Hauch zu spät loslässt, wirft trotzdem; lange danach nicht mehr', () => {
    const list = swing([0, 0, -5]);
    const end = list[list.length - 1]!;
    for (let i = 1; i <= 40; i += 1) list.push({ t: end.t + i / 72, pos: end.pos });
    expect(Math.hypot(...swingOf(list.slice(0, 15 + 6), end.t + 6 / 72))).toBeGreaterThan(4);
    expect(Math.hypot(...swingOf(list, end.t + 40 / 72))).toBeLessThan(0.1);
  });

  it('ein einzelner Messfehler oder eine Lücke zählt nicht als Schwung', () => {
    expect(Math.hypot(...swingOf([{ t: 0, pos: [0, 1, 0] }, { t: 0.5, pos: [3, 1, 0] }], 0.5))).toBe(0);
    expect(Math.hypot(...swingOf([{ t: 0, pos: [0, 1, 0] }], 0))).toBe(0);
    expect(Math.hypot(...swingOf([], 0))).toBe(0);
  });

  it('nach vorn, rechts, hinten und links in Grad der Regeln', () => {
    expect(throwFromSwing([0, 0, -5], 0)!.yaw).toBeCloseTo(0);
    expect(throwFromSwing([5, 0, 0], 0)!.yaw).toBeCloseTo(Math.PI / 2);
    expect(Math.abs(throwFromSwing([0, 0, 5], 0)!.yaw)).toBeCloseTo(Math.PI);
    expect(throwFromSwing([-5, 0, 0], 0)!.yaw).toBeCloseTo(-Math.PI / 2);
  });

  it('dreht mit dem Raum: nach links gedreht zeigt derselbe Schwung nach links', () => {
    for (const rig of [0.7, -2, 3]) {
      const t = throwFromSwing([0, 0, -5], rig)!;
      const [x, z] = rotateY(0, -1, rig);
      expect(Math.sin(t.yaw)).toBeCloseTo(x);
      expect(-Math.cos(t.yaw)).toBeCloseTo(z);
    }
    expect(throwFromSwing([0, 0, -5], 0.7)!.yaw).toBeCloseTo(-0.7);
  });

  it('Kraft wächst mit dem Tempo und bleibt im erlaubten Bereich', () => {
    expect(throwFromSwing([0, 0, -(SWING_MIN - 0.1)], 0)).toBeNull();
    const at = (s: number) => throwFromSwing([0, 0, -s], 0)!.power;
    expect(at(SWING_MIN)).toBeGreaterThan(0);
    expect(at(3)).toBeLessThan(at(5));
    expect(at(SWING_FULL)).toBe(1);
    expect(at(30)).toBe(1);
    expect(throwFromSwing([0, NaN, -4], 0)).toBeNull();
  });

  it('Steigung bleibt in den Grenzen der Regeln (−1 bis 1,2)', () => {
    expect(throwFromSwing([0, -4, -3], 0)!.pitch).toBeCloseTo(-0.927);
    expect(throwFromSwing([0, 3, -3], 0)!.pitch).toBeCloseTo(Math.PI / 4);
    expect(throwFromSwing([0, 5, 0], 0)!.pitch).toBe(1.2);
  });

  it('der Strahl wirft mit voller Kraft auf den angezeigten Punkt, auch von einer Hand neben dem Körper', () => {
    const feet: Vec3 = [100, 20, -50];
    const t = throwFromRay([100.3, 20 + T.HAND_HEIGHT, -50.2], [0, 0, -2], feet)!;
    expect(t.power).toBe(1);
    expect(t.yaw).toBeCloseTo(Math.atan2(0.3, 14.2));
    expect(t.pitch).toBeCloseTo(0.07);
    expect(throwFromRay([0, 0, 0], [0, 0, 0], feet)).toBeNull();
    expect(throwFromRay([0, 1.5, 0], [0, -1, 0], [0, 0, 0])!.pitch).toBe(-1);
  });
});

describe('Brille: Wurfhand', () => {
  const run = (hand: ThrowHand, list: readonly HandSample[], press: { trigger?: boolean; grip?: boolean; busy?: boolean }): HandEvent[] =>
    list.map((s) => hand.step({ ...s, trigger: press.trigger ?? false, grip: press.grip ?? false, busy: press.busy ?? false })).filter(Boolean);
  const still = (from: number): HandSample[] => swing([0, 0, 0], 0.2, from);

  it('Griff oder Abzug nimmt den Ball, Loslassen im Schwung wirft ihn genau einmal', () => {
    for (const by of ['grip', 'trigger'] as const) {
      const hand = new ThrowHand();
      expect(run(hand, swing([0, 1, -5]), { [by]: true })).toEqual([{ kind: 'grab' }]);
      expect(hand.holding).toBe(by);
      const out = run(hand, [{ t: 0.21, pos: [0, 1.6, -1] }, { t: 0.23, pos: [0, 1.6, -1] }], {});
      expect(out).toHaveLength(1);
      expect(out[0]).toMatchObject({ kind: 'swing' });
      expect(hand.holding).toBeNull();
    }
  });

  it('ruhig losgelassen: Abzug wirft mit dem Strahl, Griff steckt den Ball zurück', () => {
    const a = new ThrowHand();
    run(a, still(0), { trigger: true });
    expect(run(a, still(0.3), {})).toEqual([{ kind: 'ray' }]);
    const b = new ThrowHand();
    run(b, still(0), { grip: true });
    expect(run(b, still(0.3), {})).toEqual([{ kind: 'back' }]);
  });

  it('auf einer Tafel gehört der Abzug der Tafel, auch wenn der Strahl danach weiterwandert', () => {
    const hand = new ThrowHand();
    expect(run(hand, still(0), { trigger: true, busy: true })).toEqual([]);
    expect(run(hand, still(0.3), { trigger: true })).toEqual([]);
    expect(run(hand, still(0.6), {})).toEqual([]);
  });

  it('nach dem Neuanfang zählt eine noch gedrückte Taste erst nach dem Loslassen', () => {
    const hand = new ThrowHand();
    hand.reset();
    expect(run(hand, still(0), { trigger: true })).toEqual([]);
    run(hand, still(0.3), {});
    expect(run(hand, still(0.6), { trigger: true })).toEqual([{ kind: 'grab' }]);
  });
});

describe('Brille: Stand unter dem Kopf', () => {
  it('am Boden sitzt der Kopf genau über der Figur', () => {
    const s = new Stand();
    expect(s.step([1, 2, 3], 'ground', 0.01)).toBe(true);
    expect(s.step([1.1, 2, 3], 'ground', 0.01)).toBe(false);
    expect(s.at).toEqual([1.1, 2, 3]);
  });

  it('vom Gleitflug auf den Boden gibt es keinen Ruck', () => {
    const s = new Stand();
    s.step([0, 10, 0], 'gliding', 0.01);
    s.step([0, 8, 0], 'ground', 0.01);
    expect(s.at![1]).toBeGreaterThan(9.9);
    let last = s.at![1];
    for (let i = 0; i < 300; i += 1) {
      s.step([0, 8, 0], 'ground', 0.01);
      expect(s.at![1]).toBeLessThanOrEqual(last);
      last = s.at![1];
    }
    expect(last).toBeCloseTo(8, 2);
  });

  it('weite Sprünge werden versetzt statt gefahren', () => {
    const s = new Stand();
    s.step([0, 0, 0], 'ground', 0.01);
    expect(s.step([200, 0, 0], 'ground', 0.01)).toBe(true);
    expect(s.at).toEqual([200, 0, 0]);
  });

  it('dunkelt nur ab, wenn man getragen wird', () => {
    expect(carriedShade('ship', 0)).toBe(0);
    expect(carriedShade('ground', 9)).toBe(0);
    expect(carriedShade('gliding', 0)).toBe(1);
    expect(carriedShade('sled', 3)).toBeCloseTo(0.5);
    expect(carriedShade('sled', 40)).toBe(1);
  });
});

describe('Brille: Tasten', () => {
  it('jede Taste der Controller tut in jedem Modus höchstens eins', () => {
    for (const mode of SNOW_HUD.modes) {
      const list = bindingsFor(SNOW_HUD, mode.id, 'xr-controller').map((b) => b.input);
      expect(new Set(list).size).toBe(list.length);
    }
    const at = (input: string) => bindingsFor(SNOW_HUD, 'boden', 'xr-controller').find((b) => b.input === input)?.action;
    expect(['xr:right-trigger', 'xr:right-grip', 'xr:left-trigger', 'xr:x', 'xr:a', 'xr:b', 'xr:y'].map(at)).toEqual(['use', 'use', 'benutzen', 'formen', 'jump', 'secondary', 'bag']);
  });

  it('Aktionen heißen auch auf den Tafeln freundlich', () => {
    const text = SNOW_HUD.actions.map((a) => `${a.label} ${a.verb}`).join(' ').toLowerCase();
    for (const w of HUD_VIOLENCE_WORDS) expect(text).not.toContain(w);
  });
});
