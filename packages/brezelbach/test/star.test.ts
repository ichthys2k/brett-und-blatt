import { describe, expect, it } from 'vitest';
import { CRIB_FIGURES, DAILY_CAP_SECONDS, STAR_PER_DAY, STAR_SECONDS, bookReward, canClaimStar, claimStar, createBrezelbach, cribOf, dayKey, mergeBrezelbach, sameBrezelbach, sanitizeBrezelbach, secondsOn, starDelay, starsOn, starsTotal } from '../src';

const now = new Date(2026, 11, 10, 12).getTime();

/** Holt n Sterne nacheinander ab. */
function claim(n: number) {
  let s = createBrezelbach();
  const rewards = [];
  for (let i = 0; i < n; i += 1) {
    const r = claimStar(s, 'a', now, starsTotal(s));
    s = r.state;
    rewards.push(r.reward);
  }
  return { s, rewards };
}

describe('Stern von Bethlehem (W6, #891)', () => {
  it('bringt Festmutscheln (10 Minuten, mindestens 5 je Minute) innerhalb der Tagesration', () => {
    const { s, rewards } = claim(1);
    expect(rewards[0]!.seconds).toBe(STAR_SECONDS);
    expect(rewards[0]!.pretzels).toBeGreaterThanOrEqual(50);
    expect(secondsOn(s, dayKey(now))).toBe(STAR_SECONDS);
    expect(starsOn(s, dayKey(now))).toBe(1);
  });

  it('höchstens sechs am Tag, dann nichts mehr', () => {
    const { s, rewards } = claim(STAR_PER_DAY + 2);
    expect(rewards.filter(Boolean)).toHaveLength(STAR_PER_DAY);
    expect(canClaimStar(s, now)).toBe(false);
    expect(starsTotal(s)).toBe(STAR_PER_DAY);
  });

  it('ist die Tagesration fast voll, gibt es nur den Rest; ganz voll gibt es keinen Stern', () => {
    let s = bookReward(createBrezelbach(), 'a', { sessionId: 'x', gameId: 'g', seconds: DAILY_CAP_SECONDS - 90, pretzels: 1, now });
    expect(claimStar(s, 'a', now, 0).reward!.seconds).toBe(90);
    s = bookReward(s, 'a', { sessionId: 'y', gameId: 'g', seconds: 90, pretzels: 1, now });
    expect(canClaimStar(s, now)).toBe(false);
    expect(claimStar(s, 'a', now, 0).reward).toBeNull();
  });

  it('jeder vierte Stern bringt die nächste Krippenfigur, nie dieselbe doppelt', () => {
    const { s, rewards } = claim(6);
    const figures = rewards.map((r) => r?.figure?.id ?? null);
    expect(figures).toEqual([null, null, null, CRIB_FIGURES[0]!.id, null, null]);
    expect(cribOf(s)).toBe(CRIB_FIGURES[0]!.bit);
  });

  it('Abgleich: Figuren vereinigt, Zähler Maximum', () => {
    const a = claim(4).s;
    const b = claim(2).s;
    const m = mergeBrezelbach(a, b);
    expect(cribOf(m)).toBe(CRIB_FIGURES[0]!.bit);
    expect(starsTotal(m)).toBe(4);
    expect(sameBrezelbach(m, mergeBrezelbach(b, a))).toBe(true);
    expect(sameBrezelbach(m, sanitizeBrezelbach(JSON.parse(JSON.stringify(m))))).toBe(true);
    expect(cribOf(sanitizeBrezelbach({ version: 1, devices: { a: { crib: 999999999 } }, credited: [] }))).toBeLessThan(2 ** 13);
  });

  it('Wartezeiten liegen in ihren Grenzen', () => {
    expect(starDelay(0, 'first')).toBe(5 * 60_000);
    expect(starDelay(1, 'first')).toBe(10 * 60_000);
    expect(starDelay(0.5, 'missed')).toBe(4.5 * 60_000);
    expect(starDelay(5, 'after')).toBe(15 * 60_000);
  });
});
