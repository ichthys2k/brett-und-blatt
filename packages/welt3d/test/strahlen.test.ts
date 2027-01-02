import { describe, expect, it } from 'vitest';
import { strahlenStufe } from '../src/leuchten/strahlen';

describe('strahlenStufe', () => {
  it('ist ohne Angabe leicht und lässt sich über die Adresse wählen', () => {
    expect(strahlenStufe('#/welt/mutschelbach')).toBe(1);
    expect(strahlenStufe('#/welt/mutschelbach?strahlen=0')).toBe(0);
    expect(strahlenStufe('#/welt/mutschelbach?ziel=x&strahlen=3')).toBe(3);
  });
});
