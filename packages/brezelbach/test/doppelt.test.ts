import { describe, expect, it } from 'vitest';
import { BUILDINGS, balance, buy, click, createBrezelbach, mergeBrezelbach, sanitizeBrezelbach, tick } from '../src';

const T0 = 1_800_000_000_000;

function start() {
  let a = tick(createBrezelbach(), 'A', T0).state;
  for (let i = 0; i < 400; i++) a = click(a, 'A', T0 + i);
  a = buy(tick(a, 'A', T0 + 1000).state, 'A', BUILDINGS[0]!.id, 1);
  return mergeBrezelbach(a, createBrezelbach());
}

function run(devices: string[], seconds: number, sync: number) {
  let states = devices.map(() => start());
  for (let s = 1; s <= seconds; s++) {
    states = states.map((st, i) => tick(st, devices[i]!, T0 + 1000 + s * 1000).state);
    if (sync > 0 && s % sync === 0) {
      const all = states.reduce((x, y) => mergeBrezelbach(x, y));
      states = states.map(() => all);
    }
  }
  return states.reduce((x, y) => mergeBrezelbach(x, y));
}

describe('doppelte Produktion bei gleichzeitigen Geräten (#1354)', () => {
  it('zwei Geräte ohne Abgleich ergeben nach dem Zusammenführen den Ertrag eines Geräts', () => {
    const one = balance(run(['A'], 300, 0));
    const two = balance(run(['A', 'B'], 300, 0));
    expect(two).toBeCloseTo(one, 6);
  });
  it('drei Geräte mit gelegentlichem Abgleich ebenso', () => {
    const one = balance(run(['A'], 300, 0));
    expect(balance(run(['A', 'B', 'C'], 300, 37))).toBeCloseTo(one, 6);
  });
  it('Zusammenführen ist kommutativ und wiederholbar', () => {
    const a = run(['A'], 120, 0);
    const b = tick(a, 'B', T0 + 61_000).state;
    const ab = mergeBrezelbach(a, b);
    expect(balance(mergeBrezelbach(b, a))).toBeCloseTo(balance(ab), 9);
    expect(balance(mergeBrezelbach(ab, ab))).toBeCloseTo(balance(ab), 9);
  });
  it('die Zeitspannen überstehen das Speichern', () => {
    const merged = run(['A', 'B'], 60, 0);
    const again = sanitizeBrezelbach(JSON.parse(JSON.stringify(merged)));
    expect(balance(again)).toBeCloseTo(balance(merged), 9);
  });
});
