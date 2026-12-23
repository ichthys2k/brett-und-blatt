import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { worldForRoom, type RoomEntry } from '../src/raumWelt';
import { KLOETZCHEN_STORAGE_KEY, deepStorageKey, isRoomOfWorld, loadStoredKloetzchenDoc, rememberRoomOfWorld, storedKloetzchenGen } from '../src/storage';

/* Eigene Welt und Raum (#2230): Die gespeicherte Welt eines Geräts überlebt jeden Besuch in einem Raum. */
const cold: RoomEntry = { carried: false, gen: 2, stored: 2, host: false, remembered: false, deep: false, flat: false };

describe('Welche Welt gilt im Raum', () => {
  it('ein leerer Raum aus der eigenen Welt heraus zeigt und speichert sie – jede Version', () => {
    for (const gen of [1, 2, 3] as const) expect(worldForRoom({ ...cold, carried: true, host: true, gen, stored: gen })).toEqual({ mine: true, save: true, show: 'keep' });
    // Auch eine frische, noch nie gespeicherte Welt geht mit.
    expect(worldForRoom({ ...cold, carried: true, host: true, gen: 3, stored: null })).toEqual({ mine: true, save: true, show: 'keep' });
  });

  it('nach dem Neuladen geht der eigene Raum mit der gespeicherten Welt weiter', () => {
    expect(worldForRoom({ ...cold, host: true, remembered: true, stored: 3, gen: 3, deep: true })).toEqual({ mine: true, save: true, show: 'stored' });
    expect(worldForRoom({ ...cold, host: true, remembered: true, stored: 1, flat: true })).toEqual({ mine: true, save: true, show: 'stored' });
  });

  it('ein fremder Raum überschreibt nie die gespeicherte Welt, auch nicht als spätere Leitung', () => {
    for (const carried of [true, false]) for (const host of [true, false]) for (const [deep, flat] of [[true, false], [false, true]] as const) for (const stored of [1, 2, 3] as const) {
      const w = worldForRoom({ carried, host, deep, flat, stored, gen: carried ? stored : 2, remembered: false });
      expect(w).toMatchObject({ mine: false, save: false });
    }
    expect(worldForRoom({ ...cold, host: true })).toMatchObject({ mine: false, save: false });
    // Ohne gespeicherte Welt bleibt es wie bisher: Die Leitung behält, was sie im Raum baut.
    expect(worldForRoom({ ...cold, stored: null })).toMatchObject({ save: true });
  });

  it('wer aus der eigenen Welt zu anderen kommt, beginnt mit der Startlandschaft statt mit den eigenen Bauten', () => {
    expect(worldForRoom({ ...cold, carried: true, gen: 3, stored: 3 }).show).toBe('fresh');
    expect(worldForRoom({ ...cold, carried: true, gen: 1, stored: 1, deep: true }).show).toBe('fresh');
  });

  it('Gelände: ein bebauter flacher Raum bleibt flach, ein tiefer tief – selbst mit Merkzettel', () => {
    expect(worldForRoom({ ...cold, host: true, carried: true, remembered: true, gen: 3, stored: 3, flat: true })).toEqual({ mine: false, save: false, show: 'fresh' });
    expect(worldForRoom({ ...cold, host: true, carried: true, remembered: true, gen: 2, stored: 2, deep: true })).toEqual({ mine: false, save: false, show: 'fresh' });
    expect(worldForRoom({ ...cold, gen: 3, flat: true }).show).toBe('fresh');
    expect(worldForRoom({ ...cold, gen: 2, flat: true }).show).toBe('keep');
  });
});

describe('Speicher des Geräts', () => {
  const store = new Map<string, string>();
  const profile = { storageKey: KLOETZCHEN_STORAGE_KEY };
  beforeEach(() => {
    store.clear();
    (globalThis as { window?: unknown }).window = {
      localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) },
    };
  });
  afterEach(() => {
    delete (globalThis as { window?: unknown }).window;
  });

  it('nennt die Version der gespeicherten Welt und ändert beim Laden nichts', () => {
    expect(storedKloetzchenGen()).toBeNull();
    const old = '{"v":1,"rev":3,"seed":"a","allowGuestsBuild":true,"deltas":[[0,2,0,5,3]]}';
    store.set(KLOETZCHEN_STORAGE_KEY, old);
    expect(storedKloetzchenGen()).toBe(1);
    expect(loadStoredKloetzchenDoc(undefined, 3).deltas).toHaveLength(1);
    expect([...store]).toEqual([[KLOETZCHEN_STORAGE_KEY, old]]);
    store.set(deepStorageKey(KLOETZCHEN_STORAGE_KEY), '{"v":1,"rev":1,"seed":"a","allowGuestsBuild":true,"gen":3,"deltas":[]}');
    expect(storedKloetzchenGen()).toBe(3);
  });

  it('merkt sich den Raum der eigenen Welt', () => {
    expect(isRoomOfWorld(profile, 'x')).toBe(false);
    rememberRoomOfWorld(profile, 'x');
    expect([isRoomOfWorld(profile, 'x'), isRoomOfWorld(profile, 'y')]).toEqual([true, false]);
    rememberRoomOfWorld(profile, null);
    expect(store.size).toBe(0);
  });
});
