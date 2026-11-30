import { describe, expect, it } from 'vitest';
import { dayEnd, dayInput, dayStart, fromInputs, packWindowText, readWindowInput, untilInputs } from '../src/lib/classPackWindow';

describe('Zeitfenster der Klassenpakete in der Oberfläche (#1052)', () => {
  const now = new Date(2026, 11, 1, 10, 0).getTime(); // Di, 1.12.2026, 10 Uhr Ortszeit
  const at = (d: number, h = 0, m = 0) => new Date(2026, 11, d, h, m).getTime();
  const input = (fromDay = '', fromTime = '', untilDay = '', untilTime = '') => ({ fromDay, fromTime, untilDay, untilTime });

  it('Tage in Ortszeit: Beginn, Ende ausschließlich', () => {
    expect(dayStart('2026-12-18')).toBe(at(18));
    expect(dayEnd('2026-12-18')).toBe(at(19));
    expect(dayEnd('2026-12-31')).toBe(new Date(2027, 0, 1).getTime());
    expect(dayInput(now)).toBe('2026-12-01');
    expect(dayStart('2026-02-30')).toBeNull();
    expect(dayStart('morgen')).toBeNull();
    expect(dayStart('')).toBeNull();
  });

  it('ohne Uhrzeit: ab 0 Uhr, der letzte Tag zählt ganz', () => {
    expect(readWindowInput(input(), now)).toEqual({ from: null, until: null });
    expect(readWindowInput(input('', '', '2026-12-01'), now)).toEqual({ from: null, until: at(2) });
    expect(readWindowInput(input('2026-12-05', '', '2026-12-05'), now)).toEqual({ from: at(5), until: at(6) });
  });

  it('mit Uhrzeit: genau dieser Zeitpunkt', () => {
    expect(readWindowInput(input('2026-12-03', '13:30', '2026-12-10', '8:00'), now)).toEqual({ from: at(3, 13, 30), until: at(10, 8) });
    // am selben Tag: Beginn mit Uhrzeit, Ende ganzer Tag
    expect(readWindowInput(input('2026-12-05', '14:00', '2026-12-05'), now)).toEqual({ from: at(5, 14), until: at(6) });
  });

  it('Fehler werden erkannt', () => {
    expect(readWindowInput(input('', '', '2026-11-30'), now)).toHaveProperty('error');
    expect(readWindowInput(input('', '', '2026-12-01', '9:00'), now)).toHaveProperty('error'); // heute 9 Uhr ist vorbei
    expect(readWindowInput(input('2026-12-10', '', '2026-12-09'), now)).toHaveProperty('error');
    expect(readWindowInput(input('2026-12-10', '12:00', '2026-12-10', '11:00'), now)).toHaveProperty('error');
    expect(readWindowInput(input('kaputt'), now)).toHaveProperty('error');
    expect(readWindowInput(input('', '8:00'), now)).toHaveProperty('error');
    expect(readWindowInput(input('2026-12-10', '25:00'), now)).toHaveProperty('error');
  });

  it('Rückweg in die Eingabe', () => {
    expect(fromInputs(undefined)).toEqual({ day: '', time: '' });
    expect(fromInputs(at(3))).toEqual({ day: '2026-12-03', time: '' });
    expect(fromInputs(at(3, 7, 45))).toEqual({ day: '2026-12-03', time: '07:45' });
    expect(untilInputs(at(19))).toEqual({ day: '2026-12-18', time: '' });
    expect(untilInputs(at(18, 8))).toEqual({ day: '2026-12-18', time: '08:00' });
  });

  it('Texte für Leitung und Mitglieder', () => {
    expect(packWindowText({}, now, true)).toBeUndefined();
    expect(packWindowText({}, now, false)).toBeUndefined();
    expect(packWindowText({ until: at(19) }, now, false)).toMatch(/^Sichtbar bis .*18\.12\.$/);
    expect(packWindowText({ until: at(18, 8) }, now, false)).toMatch(/^Sichtbar bis .*18\.12\., 8:00 Uhr$/);
    expect(packWindowText({ from: at(10), until: at(19) }, now, true)).toMatch(/^Geplant – sichtbar ab .*10\.12\. bis .*18\.12\.$/);
    expect(packWindowText({ from: at(10, 13, 5), until: at(19) }, now, true)).toMatch(/ab .*10\.12\., 13:05 Uhr bis/);
    expect(packWindowText({ until: at(1) }, now, true)).toMatch(/^Abgelaufen.*30\.11\./);
  });
});
