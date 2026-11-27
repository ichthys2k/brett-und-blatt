import { describe, expect, it } from 'vitest';
import { installTestDate, parseTestDate, testDateOffset } from '../src/lib/testDate';

const storage = () => {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
};

describe('Testdatum (?datum=)', () => {
  it('liest nur gültige Tage', () => {
    expect(parseTestDate('?datum=2026-12-24')).toBe('2026-12-24');
    expect(parseTestDate('#/brezelbach?x=1&datum=2027-01-06')).toBe('2027-01-06');
    expect(parseTestDate('?datum=aus')).toBe('aus');
    expect(parseTestDate('?datum=2026-02-30')).toBeUndefined();
    expect(parseTestDate('?datum=morgen')).toBeUndefined();
    expect(parseTestDate('?nichts=1')).toBeUndefined();
  });

  it('verschiebt auf den Tag und behält die Uhrzeit', () => {
    const real = new Date(2026, 10, 27, 14, 30, 5, 100);
    const target = new Date(real.getTime() + testDateOffset('2026-12-24', real));
    expect([target.getFullYear(), target.getMonth(), target.getDate()]).toEqual([2026, 11, 24]);
    expect([target.getHours(), target.getMinutes(), target.getSeconds()]).toEqual([14, 30, 5]);
  });

  it('ohne Zusatz bleibt alles, wie es ist', () => {
    const env = { Date, location: { search: '', hash: '' }, sessionStorage: storage() };
    expect(installTestDate(env)).toBeNull();
    expect(env.Date).toBe(Date);
  });

  it('mit Zusatz zeigt new Date() und Date.now() den Testtag, Argumente bleiben wirksam', () => {
    const env = { Date, location: { search: '?datum=2026-12-24', hash: '' }, sessionStorage: storage() };
    expect(installTestDate(env)).toBe('2026-12-24');
    const NewDate = env.Date;
    const now = new NewDate();
    expect([now.getMonth(), now.getDate()]).toEqual([11, 24]);
    expect(new NewDate(NewDate.now()).getDate()).toBe(24);
    expect(new NewDate(2020, 0, 5).getFullYear()).toBe(2020);
    expect(new NewDate('2021-03-04T10:00:00Z').getUTCFullYear()).toBe(2021);
    expect(now instanceof Date).toBe(true);
  });

  it('merkt sich das Datum für die Sitzung und hebt es mit ?datum=aus auf', () => {
    const store = storage();
    installTestDate({ Date, location: { search: '?datum=2027-01-06', hash: '' }, sessionStorage: store });
    const second = { Date, location: { search: '', hash: '#/brezelbach' }, sessionStorage: store };
    expect(installTestDate(second)).toBe('2027-01-06');
    const third = { Date, location: { search: '?datum=aus', hash: '' }, sessionStorage: store };
    expect(installTestDate(third)).toBeNull();
    expect(store.getItem('bub.datum')).toBeNull();
  });
});
