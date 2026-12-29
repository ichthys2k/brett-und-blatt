import { describe, expect, it } from 'vitest';
import { stammLaenge, stammReihe } from '../src/auftraege';

describe('Stämme in der Welt', () => {
  it('sind so lang, wie ihr Bruch sagt', () => {
    expect(stammLaenge(4)).toBeCloseTo(2 * stammLaenge(2));
    expect(stammLaenge(6)).toBeCloseTo(6 * stammLaenge(1));
  });

  it('liegen Ende an Ende und füllen bei passender Summe genau die gesuchte Länge', () => {
    const reihe = stammReihe([4, 3, 1], 8);
    let ende = -stammLaenge(8) / 2;
    for (const s of reihe) {
      expect(s.x - s.laenge / 2).toBeCloseTo(ende);
      ende = s.x + s.laenge / 2;
    }
    expect(ende).toBeCloseTo(stammLaenge(8) / 2);
  });
});
