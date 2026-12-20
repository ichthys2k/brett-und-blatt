import { describe, expect, it } from 'vitest';
import { BAKERY_NAME_MAX, bakeryJoke, bakeryNameOf, cleanBakeryName, createBrezelbach, earnedAchievements, everNamedBakery, mergeBrezelbach, renameBakery, rise, sanitizeBrezelbach, type BrezelbachState } from '../src';

const NOW = new Date(2026, 10, 28, 12).getTime();

const base = (): BrezelbachState => {
  const s = createBrezelbach();
  s.devices.a = { earned: 1e12, spent: 0, clicks: 0, bought: {}, lastTick: NOW, days: {} };
  return s;
};

describe('Die Backstube benennen (#942)', () => {
  it('Eingabe bereinigen: Leerraum, Länge, Links, Zurücksetzen', () => {
    expect(cleanBakeryName('  Mutschelstube   Sonnenschein ')).toBe('Mutschelstube Sonnenschein');
    expect(cleanBakeryName('Zeile\neins\tzwei')).toBe('Zeile eins zwei');
    expect(cleanBakeryName('   ')).toBe('');
    expect(cleanBakeryName('')).toBe('');
    expect(cleanBakeryName('x'.repeat(100))).toBe('x'.repeat(BAKERY_NAME_MAX));
    expect([...cleanBakeryName('🥨'.repeat(40))!]).toHaveLength(BAKERY_NAME_MAX);
    expect(cleanBakeryName('Schau auf https://beispiel.de')).toBeNull();
    expect(cleanBakeryName('www.beispiel.de')).toBeNull();
  });

  it('benennen, ändern und zurücksetzen', () => {
    let s = base();
    expect(bakeryNameOf(s)).toBe('');
    expect(everNamedBakery(s)).toBe(false);
    s = renameBakery(s, 'a', 'Sonnenschein', NOW);
    expect(bakeryNameOf(s)).toBe('Sonnenschein');
    expect(everNamedBakery(s)).toBe(true);
    s = renameBakery(s, 'a', 'Mondschein', NOW);
    expect(bakeryNameOf(s)).toBe('Mondschein');
    s = renameBakery(s, 'a', '', NOW + 10);
    expect(bakeryNameOf(s)).toBe('');
    expect(everNamedBakery(s)).toBe(true);
    expect(renameBakery(s, 'a', null, NOW + 20)).toBe(s);
    expect(earnedAchievements(s)).toContain('wie-heisst-du');
  });

  it('Abgleich: die jüngste Änderung gewinnt, kommutativ; auch ein Zurücksetzen gilt', () => {
    const start = base();
    const two: BrezelbachState = { ...start, devices: { ...start.devices, b: { ...start.devices.a! } } };
    const a = renameBakery(two, 'a', 'Alt', NOW);
    const b = renameBakery(two, 'b', 'Neu', NOW + 5000);
    expect(bakeryNameOf(mergeBrezelbach(a, b))).toBe('Neu');
    expect(bakeryNameOf(mergeBrezelbach(b, a))).toBe('Neu');
    const reset = renameBakery(mergeBrezelbach(a, b), 'a', '', NOW + 9000);
    expect(bakeryNameOf(mergeBrezelbach(reset, b))).toBe('');
    expect(everNamedBakery(mergeBrezelbach(reset, b))).toBe(true);
  });

  it('bleibt beim Aufstieg; Bereinigung nimmt Unsinn nicht an', () => {
    const s = renameBakery(base(), 'a', 'Sonnenschein', NOW);
    expect(bakeryNameOf(rise(s, 'a', NOW))).toBe('Sonnenschein');
    const clean = sanitizeBrezelbach(JSON.parse(JSON.stringify(s)));
    expect(bakeryNameOf(clean)).toBe('Sonnenschein');
    const dirty = sanitizeBrezelbach({ version: 1, devices: { a: { bakery: { name: 'Bad https://x.de', at: 5 }, namedEver: 'ja' } }, credited: [] });
    expect(dirty.devices.a!.bakery).toBeUndefined();
    expect(dirty.devices.a!.namedEver).toBeUndefined();
    const long = sanitizeBrezelbach({ version: 1, devices: { a: { bakery: { name: 'y'.repeat(99), at: 5 } } }, credited: [] });
    expect([...bakeryNameOf(long)]).toHaveLength(BAKERY_NAME_MAX);
  });

  it('der Ausrufer scherzt über „Mutschelland“ und den König', () => {
    expect(bakeryJoke('Mutschelland')).toContain('Dorf');
    expect(bakeryJoke('König Nobel')).toContain('König');
    expect(bakeryJoke('Sonnenschein')).toBeNull();
  });
});
