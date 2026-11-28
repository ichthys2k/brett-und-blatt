/** Kampftisch (S8, #971): Lage von Sockeln, Helden und Mana. */
import type { ArenaZone, HeroZone, TableSpec } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { ARENA_Z, HERO_Z, SLOT_STEP, arenaSlot, heroSpot } from '../src/arena';

const spec = (me: number): TableSpec => ({ zones: [], objects: [], actions: [], seating: { count: 2, me } });
const mine: ArenaZone = { kind: 'arena', id: 'sockel-0', seat: 0, slots: 7 };
const theirs: ArenaZone = { kind: 'arena', id: 'sockel-1', seat: 1, slots: 7 };

describe('Kampftisch-Lage', () => {
  it('eigene Sockel vorn, mittig und gleichmäßig', () => {
    const xs = Array.from({ length: 7 }, (_, i) => arenaSlot(mine, i, spec(0)));
    expect(xs[3]![0]).toBeCloseTo(0);
    expect(xs[1]![0] - xs[0]![0]).toBeCloseTo(SLOT_STEP);
    for (const p of xs) expect(p[2]).toBeCloseTo(ARENA_Z);
  });

  it('Gegner gegenüber; aus seiner Sicht ist es umgekehrt', () => {
    expect(arenaSlot(theirs, 3, spec(0))[2]).toBeCloseTo(-ARENA_Z);
    expect(arenaSlot(theirs, 3, spec(1))[2]).toBeCloseTo(ARENA_Z);
    const hero: HeroZone = { kind: 'hero', id: 'held-1', seat: 1, emoji: '🐉', health: 30, maxHealth: 30 };
    expect(heroSpot(hero, spec(0))[2]).toBeCloseTo(-HERO_Z);
  });
});
