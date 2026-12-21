/** Öffentliche Instanzen der Stadt (D2 #2161): Codes, Auffüllen, Trennung vom alten Dorf. */
import { describe, expect, it } from 'vitest';
import {
  DORF_CODES,
  MUTSCHELBACH_CAPACITY,
  MUTSCHELBACH_CODES,
  MUTSCHELBACH_COUNT,
  MUTSCHELBACH_PUBLIC,
  MAX_WORLD_MEMBERS,
  ROOM_EMOJIS,
  TAVERN_CODES,
  isDorfCode,
  isMutschelbachCode,
  isReservedRoomCode,
  isTavernCode,
  mutschelbachFill,
  mutschelbachInstances,
  mutschelbachLabel,
  mutschelbachNumber,
  parseRoomCode,
  pickMutschelbach,
  randomRoomCode,
} from '../src';

describe('Mutschelbach-Instanzen', () => {
  it('sieben eindeutige, gültige Codes, getrennt von Tavernen und altem Dorf', () => {
    expect(MUTSCHELBACH_CODES).toHaveLength(7);
    expect(MUTSCHELBACH_COUNT).toBe(7);
    expect(new Set(MUTSCHELBACH_CODES).size).toBe(MUTSCHELBACH_COUNT);
    for (const code of MUTSCHELBACH_CODES) {
      expect(parseRoomCode(code)).toBe(code);
      expect(isMutschelbachCode(code)).toBe(true);
      expect(isTavernCode(code)).toBe(false);
      expect(isDorfCode(code)).toBe(false);
      expect(DORF_CODES).not.toContain(code);
      expect(TAVERN_CODES).not.toContain(code);
    }
    expect(mutschelbachNumber(MUTSCHELBACH_CODES[0]!)).toBe(1);
    expect(mutschelbachNumber(MUTSCHELBACH_CODES[6]!)).toBe(7);
    expect(mutschelbachNumber(DORF_CODES[0]!)).toBeNull();
    expect(mutschelbachNumber('🦊🍎🚀🎈')).toBeNull();
  });

  it('zufällige Raumcodes können die reservierten Muster treffen, werden aber als reserviert erkannt', () => {
    for (const code of [...MUTSCHELBACH_CODES, ...DORF_CODES, ...TAVERN_CODES]) expect(isReservedRoomCode(code)).toBe(true);
    let seed = 7;
    const rnd = (n: number) => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed % n;
    };
    for (let i = 0; i < 200; i++) {
      const code = randomRoomCode(rnd);
      expect(Array.from(code).every((c) => (ROOM_EMOJIS as readonly string[]).includes(c))).toBe(true);
    }
    expect(isReservedRoomCode('🦊🍎🚀🎈')).toBe(false);
  });

  it('Instanzwahl: leer → 1, voll → 2, Lücken zuerst, alles voll → null', () => {
    expect(pickMutschelbach([])).toBe(1);
    expect(pickMutschelbach([MUTSCHELBACH_CAPACITY - 1])).toBe(1);
    expect(pickMutschelbach([MUTSCHELBACH_CAPACITY])).toBe(2);
    expect(pickMutschelbach([MUTSCHELBACH_CAPACITY, 0, MUTSCHELBACH_CAPACITY])).toBe(2);
    expect(pickMutschelbach([MUTSCHELBACH_CAPACITY, MUTSCHELBACH_CAPACITY, 7])).toBe(3);
    expect(pickMutschelbach(Array(MUTSCHELBACH_COUNT).fill(MUTSCHELBACH_CAPACITY))).toBeNull();
  });

  it('Füllstand als Text und Liste', () => {
    expect(mutschelbachLabel(2)).toBe('Mutschelbach 2');
    expect(mutschelbachFill({ number: 1, count: 12, capacity: MUTSCHELBACH_CAPACITY })).toBe('Mutschelbach 1 · 12/32');
    const all = mutschelbachInstances([12, 32]);
    expect(all).toHaveLength(MUTSCHELBACH_COUNT);
    expect(all[0]).toMatchObject({ number: 1, count: 12, code: MUTSCHELBACH_CODES[0] });
    expect(all[2]!.count).toBe(0);
  });

  it('32 Plätze unter der Welt-Obergrenze; der öffentliche Einstieg ist standardmäßig an', () => {
    expect(MUTSCHELBACH_CAPACITY).toBe(32);
    expect(MUTSCHELBACH_CAPACITY).toBeLessThanOrEqual(MAX_WORLD_MEMBERS);
    expect(MUTSCHELBACH_PUBLIC).toBe(true);
  });
});
