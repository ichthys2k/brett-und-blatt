import { describe, expect, test } from 'vitest';
import { balance, buyCocoa, cocoaCost, createBrezelbach, click } from '../src';

/** Kakao beim Wirt des Märchenstammtischs (#1069, F3): kostet Brezeln, mindestens 50. */
describe('Kakao beim Wirt', () => {
  test('ohne genug Mutscheln gibt es keinen Kakao', () => {
    const state = createBrezelbach();
    expect(cocoaCost(state)).toBe(50);
    expect(buyCocoa(state, 'gerät')).toBeNull();
  });

  test('mit genug Mutscheln wird bezahlt', () => {
    let state = createBrezelbach();
    for (let i = 0; i < 60; i++) state = click(state, 'gerät', 1_000 + i);
    const before = balance(state);
    expect(before).toBeGreaterThanOrEqual(50);
    const paid = buyCocoa(state, 'gerät');
    expect(paid).not.toBeNull();
    expect(balance(paid!)).toBe(before - 50);
  });
});
