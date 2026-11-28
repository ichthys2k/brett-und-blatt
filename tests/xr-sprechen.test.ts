/** VR-Taverne T6 (#913): Tische, Tischgespräch, Abschwächung mit dem Abstand, Kopfnicken. */
import { describe, expect, it } from 'vitest';
import { AT_TABLE, MURMUR, VOICE_DISTANCE, audibility, distanceGain, tableOf, talkNod } from '../apps/xr/src/voice-room';
import { GAME_TABLE, SIDE_TABLES, chairPosition } from '../apps/xr/src/world';

const at = (p: readonly number[]) => ({ x: p[0]!, z: p[2]! });

describe('Sprechen im Raum (T6)', () => {
  it('Stühle gehören zu ihrem Tisch, die Raummitte vorn zu keinem', () => {
    expect(tableOf(GAME_TABLE.center[0], GAME_TABLE.center[2] + 0.8)).toBe(0);
    SIDE_TABLES.forEach((t, i) => {
      for (const a of t.chairs) {
        const c = chairPosition(t, a);
        expect(tableOf(c[0], c[2])).toBe(i + 1);
      }
    });
    expect(tableOf(0, 3.5)).toBeNull();
    expect(AT_TABLE).toBeGreaterThan(GAME_TABLE.radius + 0.38);
  });

  it('ohne Tischgespräch zählt nur der Abstand', () => {
    expect(audibility(at(GAME_TABLE.center), at(SIDE_TABLES[0]!.center), false)).toBe(1);
  });

  it('mit Tischgespräch: gleicher Tisch klar, andere Tische Murmeln, Stehende nah beieinander klar', () => {
    const me = at(chairPosition(GAME_TABLE, 0));
    expect(audibility(me, at(chairPosition(GAME_TABLE, Math.PI)), true)).toBe(1);
    expect(audibility(me, at(chairPosition(SIDE_TABLES[1]!, 0)), true)).toBe(MURMUR);
    expect(audibility({ x: 0, z: 3.3 }, { x: 1, z: 3.3 }, true)).toBe(1);
    expect(audibility({ x: -3, z: 3.5 }, { x: 1, z: 3.5 }, true)).toBe(MURMUR);
  });

  it('Abstand: am Tisch kaum leiser, quer durch den Raum deutlich', () => {
    expect(distanceGain(0.5)).toBe(1);
    expect(distanceGain(1.3)).toBeGreaterThan(0.65);
    expect(distanceGain(6)).toBeLessThan(0.15);
    expect(VOICE_DISTANCE.rolloff).toBeGreaterThan(1);
  });

  it('Kopfnicken nur beim Sprechen, klein', () => {
    expect(talkNod(0, 1.3)).toBe(0);
    for (let t = 0; t < 3; t += 0.07) expect(Math.abs(talkNod(1, t))).toBeLessThan(0.1);
  });
});
