import { describe, expect, it } from 'vitest';
import { heuteZeilen } from '../src/lib/dorfMarkt';
import { countdownText, spielabendAt, spielabendDateText } from '../src/lib/spielabend';

const at = (iso: string) => Date.parse(iso);
const next = (iso: string) => new Date(spielabendAt(at(iso)).start).toISOString();

describe('Spielabend', () => {
  it('beginnt sonntags um 16 Uhr deutscher Zeit, im Winter wie im Sommer', () => {
    expect(next('2026-12-24T12:00:00Z')).toBe('2026-12-27T15:00:00.000Z');
    expect(next('2027-07-05T12:00:00Z')).toBe('2027-07-11T14:00:00.000Z');
  });

  it('stimmt an den Tagen der Zeitumstellung', () => {
    expect(next('2027-03-27T19:00:00Z')).toBe('2027-03-28T14:00:00.000Z');
    expect(next('2027-10-30T18:00:00Z')).toBe('2027-10-31T15:00:00.000Z');
  });

  it('läuft von 16 bis 17 Uhr, danach zählt der nächste Sonntag', () => {
    expect(spielabendAt(at('2026-12-27T14:59:59Z')).running).toBe(false);
    expect(spielabendAt(at('2026-12-27T15:00:00Z')).running).toBe(true);
    expect(spielabendAt(at('2026-12-27T15:59:59Z')).running).toBe(true);
    expect(next('2026-12-27T16:00:00Z')).toBe('2027-01-03T15:00:00.000Z');
  });

  it('zeigt Tag und Zeit in der Ortszeit des Geräts', () => {
    const abend = spielabendAt(at('2026-12-24T12:00:00Z'));
    expect(spielabendDateText(abend, 'Europe/Berlin')).toBe('Sonntag, 27. Dezember · 16:00–17:00 Uhr');
    expect(spielabendDateText(abend, 'Asia/Tokyo')).toBe('Montag, 28. Dezember · 00:00–01:00 Uhr');
  });

  it('zählt ruhig auf Minuten herunter', () => {
    const abend = spielabendAt(at('2026-12-24T12:00:00Z'));
    const before = (minutes: number) => countdownText(abend, abend.start - minutes * 60_000);
    expect(before(2 * 1440 + 3 * 60 + 7)).toBe('in 2 Tagen und 3 Stunden');
    expect(before(1440)).toBe('in 1 Tag');
    expect(before(61)).toBe('in 1 Stunde und 1 Minute');
    expect(before(0.5)).toBe('in 1 Minute');
    expect(before(0)).toBe('läuft gerade');
  });

  it('steht beim Ausrufer an erster Stelle', () => {
    const zeilen = heuteZeilen({ herald: null, neu: [], tische: [], portale: [], spielabend: 'Sonntag' });
    expect(zeilen).toEqual([{ id: 'spielabend', label: 'Spielabend', text: 'Sonntag' }]);
  });
});
