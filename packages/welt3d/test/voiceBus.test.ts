import { describe, expect, it } from 'vitest';
import { WorldVoiceBus, voiceAudibility } from '../src/light/voiceBus';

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
