import { afterEach, describe, expect, it } from 'vitest';
import { announceReward, heldPretzels, onRewardQueue, queuedRewards, quietRewards, releaseAllPretzels, releasePretzels, takeReward } from '../src/lib/rewardFx';

afterEach(() => releaseAllPretzels());

describe('Belohnungs-Effekt (Speicher)', () => {
  it('hält die Mutscheln einer Karte zurück, bis sie freigegeben werden', () => {
    announceReward({ kind: 'bake', pretzels: 1200, title: 'Mutscheln verdient!' });
    expect(heldPretzels()).toBe(1200);
    expect(queuedRewards()).toBe(1);
    releasePretzels(500);
    expect(heldPretzels()).toBe(700);
    releasePretzels(10_000);
    expect(heldPretzels()).toBe(0);
  });

  it('Karten kommen der Reihe nach, mehrere Karten summieren sich', () => {
    announceReward({ kind: 'bake', pretzels: 100, title: 'a' });
    announceReward({ kind: 'quest', pretzels: 50, title: 'b', quest: 'Spiele drei Partien.' });
    expect(heldPretzels()).toBe(150);
    expect(takeReward()?.title).toBe('a');
    expect(takeReward()?.kind).toBe('quest');
    expect(takeReward()).toBeUndefined();
  });

  it('Karten ohne Mutscheln oder mit kaputter Zahl fallen weg und halten nichts zurück', () => {
    announceReward({ kind: 'bake', pretzels: 0, title: 'x' });
    announceReward({ kind: 'bake', pretzels: Number.NaN, title: 'y' });
    announceReward({ kind: 'bake', pretzels: -5, title: 'z' });
    expect(queuedRewards()).toBe(0);
    expect(heldPretzels()).toBe(0);
  });

  it('Lob von zu Hause kommt ohne Mutscheln, mit Boten und Stempel (#1577, #1578)', () => {
    announceReward({ kind: 'praise', pretzels: 0, title: 'Lob von zu Hause!', detail: 'Danke!', stamp: '👑', messenger: '🦒' });
    expect(queuedRewards()).toBe(1);
    expect(heldPretzels()).toBe(0);
    expect(takeReward()).toMatchObject({ kind: 'praise', messenger: '🦒', stamp: '👑' });
  });

  it('meldet neue Karten und gibt im Notfall alles frei', () => {
    let calls = 0;
    const off = onRewardQueue(() => (calls += 1));
    announceReward({ kind: 'bake', pretzels: 10, title: 'a' });
    expect(calls).toBe(1);
    off();
    announceReward({ kind: 'bake', pretzels: 10, title: 'b' });
    expect(calls).toBe(1);
    releaseAllPretzels();
    expect(heldPretzels()).toBe(0);
    expect(queuedRewards()).toBe(0);
  });

  it('in 3D erscheint keine Mutschel-Karte; der Zähler hält nichts zurück, ein Lob wartet', () => {
    announceReward({ kind: 'bake', pretzels: 100, title: 'vorher' });
    const end = quietRewards();
    announceReward({ kind: 'quest', pretzels: 50, title: 'während' });
    announceReward({ kind: 'praise', pretzels: 0, title: 'Lob' });
    expect(heldPretzels()).toBe(0);
    expect(takeReward()).toBeUndefined();
    end();
    end();
    expect(takeReward()?.title).toBe('Lob');
    expect(takeReward()).toBeUndefined();
  });
});
