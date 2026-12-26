import { Color } from 'three';
import { describe, expect, it } from 'vitest';
import { nachtlicht } from '../src/atmosphaere/nachtlicht';

describe('Nachtlicht', () => {
  it('lässt Tag und Abend unberührt', () => {
    const farben = [new Color('#ffffff'), new Color('#d8ccf4'), new Color('#a8836a')] as const;
    const vorher = farben.map((c) => c.getHex());
    expect(nachtlicht(0, ...farben)).toBe(1);
    expect(farben.map((c) => c.getHex())).toEqual(vorher);
  });

  it('macht die Nacht heller, weniger blau und von unten warm', () => {
    const farben = [new Color('#9db4ff'), new Color('#8fa0e0'), new Color('#3a4468')] as const;
    expect(nachtlicht(1, ...farben)).toBeGreaterThan(1.5);
    const [, oben, unten] = farben;
    expect(oben.b / oben.r).toBeLessThan(new Color('#8fa0e0').b / new Color('#8fa0e0').r);
    expect(unten.r).toBeGreaterThan(unten.b);
  });
});
