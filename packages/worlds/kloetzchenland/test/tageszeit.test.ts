import { describe, expect, it } from 'vitest';
import { DAY_LENGTH_MS, dayNightEnabled, dayPartName, dayPhase, skyAt } from '../src/tageszeit';

describe('Tageszeit (#1689)', () => {
  it('läuft im Kreis und ist für alle mit derselben Uhr gleich', () => {
    expect(dayPhase(0)).toBe(0);
    expect(dayPhase(DAY_LENGTH_MS / 2)).toBeCloseTo(0.5);
    expect(dayPhase(DAY_LENGTH_MS * 7 + 1000)).toBeCloseTo(dayPhase(1000));
    expect(dayPhase(-1000)).toBeGreaterThan(0.99);
    expect(dayPhase(12345, 500)).toBe(dayPhase(12845));
  });

  it('Mittag ist hell, Mitternacht dunkel aber lesbar', () => {
    const noon = skyAt(0.5);
    const night = skyAt(0);
    expect(noon.daylight).toBe(1);
    expect(noon.night).toBe(false);
    expect(night.night).toBe(true);
    expect(night.daylight).toBeGreaterThanOrEqual(0.28);
    expect(night.sun).toBe(0);
    expect(noon.sky).toBe('#cde9fb');
  });

  it('wechselt stetig, auch über Mitternacht', () => {
    let prev = skyAt(0);
    for (let i = 1; i <= 1000; i += 1) {
      const s = skyAt(i / 1000);
      expect(Math.abs(s.daylight - prev.daylight)).toBeLessThan(0.05);
      expect(s.sky).toMatch(/^#[0-9a-f]{6}$/);
      prev = s;
    }
    expect(skyAt(1).sky).toBe(skyAt(0).sky);
    expect(skyAt(1.5).sky).toBe(skyAt(0.5).sky);
  });

  it('benennt die Tageszeiten', () => {
    expect([0, 0.3, 0.5, 0.7, 0.9].map(dayPartName)).toEqual(['Nacht', 'Morgen', 'Tag', 'Abend', 'Nacht']);
  });

  it('Schalter ist standardmäßig aus', () => {
    expect(dayNightEnabled({ search: '', hash: '' })).toBe(false);
    expect(dayNightEnabled({ search: '?tag=1', hash: '' })).toBe(true);
    expect(dayNightEnabled({ search: '', hash: '#/x?tag=1' })).toBe(true);
    expect(dayNightEnabled({ search: '', hash: '' }, '1')).toBe(true);
    expect(dayNightEnabled({ search: '?tag=0', hash: '' }, '1')).toBe(false);
  });
});
