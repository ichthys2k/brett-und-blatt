import { describe, expect, it } from 'vitest';
import { holeSpielWelt, RATHAUS_TUEREN } from '../src';

describe('Rathaus', () => {
  const welt = holeSpielWelt();

  it('hat vor beiden Türen freien Weg vom Markt bis in den Saal', () => {
    for (const z of RATHAUS_TUEREN) for (let x = -7; x >= -21; x -= 0.2) expect(welt.kollision.blocked(x, z, 0.4), `${x.toFixed(1)}, ${z}`).toBe(false);
  });

  it('lässt im Saal die Wege hinter dem Turm und vor dem Portal frei', () => {
    for (const x of [-20.8, -17.3]) for (let z = -5.6; z <= 5.6; z += 0.2) expect(welt.kollision.blocked(x, z, 0.4), `${x}, ${z.toFixed(1)}`).toBe(false);
  });
});
