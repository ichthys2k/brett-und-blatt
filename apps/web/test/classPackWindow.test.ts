import { describe, expect, it } from 'vitest';
import { dayEnd, dayInput, dayStart, lastDayInput, packWindowText, readWindowInput } from '../src/lib/classPackWindow';

describe('Zeitfenster der Klassenpakete in der Oberfläche (#1052)', () => {
  const now = new Date(2026, 11, 1, 10, 0).getTime(); // Di, 1.12.2026, 10 Uhr Ortszeit

  it('Tage in Ortszeit: Beginn, Ende ausschließlich, Rückweg', () => {
    expect(dayStart('2026-12-18')).toBe(new Date(2026, 11, 18).getTime());
    expect(dayEnd('2026-12-18')).toBe(new Date(2026, 11, 19).getTime());
    expect(dayEnd('2026-12-31')).toBe(new Date(2027, 0, 1).getTime());
    expect(lastDayInput(dayEnd('2026-12-18')!)).toBe('2026-12-18');
    expect(dayInput(now)).toBe('2026-12-01');
    expect(dayStart('2026-02-30')).toBeNull();
    expect(dayStart('morgen')).toBeNull();
    expect(dayStart('')).toBeNull();
  });

  it('Eingabe prüfen: leer heißt ohne Grenze, der letzte Tag zählt ganz', () => {
    expect(readWindowInput('', '', now)).toEqual({ from: null, until: null });
    expect(readWindowInput('', '2026-12-01', now)).toEqual({ from: null, until: new Date(2026, 11, 2).getTime() });
    expect(readWindowInput('2026-12-05', '2026-12-05', now)).toEqual({ from: new Date(2026, 11, 5).getTime(), until: new Date(2026, 11, 6).getTime() });
    expect(readWindowInput('', '2026-11-30', now)).toHaveProperty('error');
    expect(readWindowInput('2026-12-10', '2026-12-09', now)).toHaveProperty('error');
    expect(readWindowInput('kaputt', '', now)).toHaveProperty('error');
  });

  it('Texte für Leitung und Mitglieder', () => {
    const until = dayEnd('2026-12-18')!;
    expect(packWindowText({}, now, true)).toBeUndefined();
    expect(packWindowText({}, now, false)).toBeUndefined();
    expect(packWindowText({ until }, now, false)).toMatch(/^Sichtbar bis .*18\.12\./);
    expect(packWindowText({ until }, now, true)).toMatch(/^Sichtbar bis/);
    expect(packWindowText({ from: dayStart('2026-12-10')!, until }, now, true)).toMatch(/^Geplant – sichtbar ab .*10\.12\. bis .*18\.12\./);
    expect(packWindowText({ until: dayEnd('2026-11-30')! }, now, true)).toMatch(/^Abgelaufen.*30\.11\./);
  });
});
