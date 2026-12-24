import { describe, expect, it } from 'vitest';
import { FIXED_STEP, advanceFixedSteps, blendStep } from '../src/characterLight';

/** Läuft mit 9,5 m/s bei der gegebenen Bildrate und gibt den Weg je Bild im gezeigten Fußpunkt zurück. */
function wege(hz: number): number[] {
  const speed = 9.5;
  let acc = 0;
  let from: [number, number, number] = [0, 0, 0];
  let to: [number, number, number] = [0, 0, 0];
  let last = 0;
  const out: number[] = [];
  for (let i = 0; i < 240; i += 1) {
    const advance = advanceFixedSteps(acc, 1 / hz);
    acc = advance.accumulator;
    for (let n = 0; n < advance.steps; n += 1) {
      from = to;
      to = [to[0] + speed * FIXED_STEP, 0, 0];
    }
    const x = blendStep(from, to, acc)[0];
    if (i > 2) out.push(x - last);
    last = x;
  }
  return out;
}

describe('Lage fürs Bild', () => {
  it.each([50, 60, 75, 90, 120, 144, 165])('läuft bei %i Hz gleichmäßig', (hz) => {
    for (const weg of wege(hz)) expect(weg).toBeCloseTo(9.5 / hz, 6);
  });

  it('gleitet nicht über einen Teleport', () => {
    expect(blendStep([0, 0, 0], [20, 0, 0], FIXED_STEP / 2)).toEqual([20, 0, 0]);
  });
});
