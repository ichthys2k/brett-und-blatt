import { describe, expect, it } from 'vitest';
import { WorldVoiceBus, nearbyVoices, voiceAudibility } from '../src/light/voiceBus';

describe('Nähe-Stimmen', () => {
  it('ist in der Nähe voll hörbar, dahinter leiser und weit weg still', () => {
    expect(voiceAudibility(0)).toBe(1);
    expect(voiceAudibility(4)).toBe(1);
    const mid = voiceAudibility(20);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    expect(voiceAudibility(40)).toBe(0);
    expect(voiceAudibility(Number.NaN)).toBe(0);
  });

  it('merkt sich Orte und Sprecher und räumt auf', () => {
    const bus = new WorldVoiceBus();
    bus.publishPosition('a', [1, 2, 3]);
    bus.setSpeaking(['a'], 'me');
    expect(bus.positions.get('a')).toEqual([1, 2, 3]);
    expect(bus.speaking.has('a')).toBe(true);
    bus.forget('a');
    expect(bus.positions.has('a')).toBe(false);
    bus.clear();
    expect(bus.speaking.size).toBe(0);
  });
});

describe('Nahbereich der Welt-Sprache (#1873)', () => {
  const at = (x: number): readonly [number, number, number] => [x, 0, 0];
  it('nur der Umkreis von 8 Blöcken ist zu hören, nach Abstand leiser', () => {
    const pos = new Map([['near', at(1)], ['mid', at(5)], ['far', at(9)], ['edge', at(8)]]);
    const out = nearbyVoices(['near', 'mid', 'far', 'edge', 'unknown'], at(0), pos);
    expect(out.get('near')).toBe(1);
    expect(out.get('mid')!).toBeGreaterThan(0);
    expect(out.get('mid')!).toBeLessThan(1);
    expect(out.get('far')).toBe(0);
    expect(out.get('edge')).toBe(0);
    expect(out.get('unknown')).toBe(0);
  });

  it('höchstens acht Stimmen, die nächsten; Stummgeschaltete zählen nicht mit', () => {
    const ids = Array.from({ length: 12 }, (_, i) => `m${String(i).padStart(2, '0')}`);
    const pos = new Map(ids.map((id, i) => [id, at(1 + i * 0.5)] as const));
    const out = nearbyVoices(ids, at(0), pos, { skip: new Set(['m00']) });
    expect(out.get('m00')).toBe(0);
    expect(ids.filter((id) => out.get(id)! > 0).length).toBe(8);
    expect(out.get('m08')!).toBeGreaterThan(0);
    expect(out.get('m09')).toBe(0);
  });

  it('ohne Hörer hören alle gleichmäßig, aber nur acht', () => {
    const ids = Array.from({ length: 10 }, (_, i) => `m${i}`);
    const out = nearbyVoices(ids, null, new Map());
    expect([...out.values()].filter((v) => v === 1).length).toBe(8);
  });
});
