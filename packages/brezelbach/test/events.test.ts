import { describe, expect, it } from 'vitest';
import { adventStart, doorsOpen, eventDay, eventFor, eventYear, seasonLength, snowLevel } from '../src';

const d = (y: number, m: number, day: number) => new Date(y, m - 1, day, 12);
const ymd = (date: Date) => `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;

describe('Weihnachts-Saison (#886)', () => {
  it('der 1. Advent ist der vierte Sonntag vor dem 25. Dezember', () => {
    expect(ymd(adventStart(2026))).toBe('2026-11-29');
    expect(ymd(adventStart(2025))).toBe('2025-11-30');
    expect(ymd(adventStart(2024))).toBe('2024-12-1');
    expect(ymd(adventStart(2023))).toBe('2023-12-3');
    expect(ymd(adventStart(2022))).toBe('2022-11-27');
    for (let year = 2020; year <= 2040; year += 1) {
      const start = adventStart(year);
      expect(start.getDay()).toBe(0);
      const christmas = new Date(year, 11, 25);
      const weeks = Math.round((christmas.getTime() - start.getTime()) / (7 * 24 * 3600 * 1000));
      expect([3, 4]).toContain(Math.floor((christmas.getTime() - start.getTime()) / (7 * 24 * 3600 * 1000)));
      expect(weeks).toBeGreaterThanOrEqual(3);
    }
  });

  it('läuft vom 1. Advent bis Dreikönig, sonst nicht', () => {
    expect(eventFor(d(2026, 11, 28))).toBeNull();
    expect(eventFor(d(2026, 11, 29))).toBe('weihnacht');
    expect(eventFor(d(2026, 12, 24))).toBe('weihnacht');
    expect(eventFor(d(2026, 12, 31))).toBe('weihnacht');
    expect(eventFor(d(2027, 1, 1))).toBe('weihnacht');
    expect(eventFor(d(2027, 1, 6))).toBe('weihnacht');
    expect(eventFor(d(2027, 1, 7))).toBeNull();
    expect(eventFor(d(2026, 7, 15))).toBeNull();
    // Mitternacht und spät am Abend gehören zum selben Tag
    expect(eventFor(new Date(2026, 10, 29, 0, 0, 1))).toBe('weihnacht');
    expect(eventFor(new Date(2027, 0, 6, 23, 59, 59))).toBe('weihnacht');
  });

  it('Saisonjahr, Tag der Saison und Länge', () => {
    expect(eventYear(d(2027, 1, 3))).toBe(2026);
    expect(eventYear(d(2026, 12, 3))).toBe(2026);
    expect(eventYear(d(2026, 5, 3))).toBeNull();
    expect(eventDay(d(2026, 11, 29))).toBe(1);
    expect(eventDay(d(2026, 12, 1))).toBe(3);
    expect(eventDay(d(2027, 1, 6))).toBe(39);
    expect(eventDay(d(2026, 10, 1))).toBeNull();
    expect(seasonLength(2026)).toBe(39);
    for (let year = 2020; year <= 2040; year += 1) expect(seasonLength(year)).toBeGreaterThanOrEqual(35);
    for (let year = 2020; year <= 2040; year += 1) expect(seasonLength(year)).toBeLessThanOrEqual(41);
  });

  it('Türchen: ab 1. Dezember, höchstens 24, danach alle offen bis zum Saisonende', () => {
    expect(doorsOpen(d(2026, 11, 29))).toBe(0);
    expect(doorsOpen(d(2026, 11, 30))).toBe(0);
    expect(doorsOpen(d(2026, 12, 1))).toBe(1);
    expect(doorsOpen(d(2026, 12, 13))).toBe(13);
    expect(doorsOpen(d(2026, 12, 24))).toBe(24);
    expect(doorsOpen(d(2026, 12, 28))).toBe(24);
    expect(doorsOpen(d(2027, 1, 2))).toBe(24);
    expect(doorsOpen(d(2027, 1, 7))).toBe(0);
    expect(doorsOpen(d(2026, 3, 1))).toBe(0);
  });
});

describe('Schneehöhe (W9, #894)', () => {
  it('wächst bis Weihnachten und wird nach Neujahr wieder weniger', () => {
    expect(snowLevel(d(2026, 7, 1))).toBe(0);
    expect(snowLevel(d(2026, 11, 29))).toBe(1);
    expect(snowLevel(d(2026, 12, 3))).toBe(1);
    expect(snowLevel(d(2026, 12, 8))).toBe(2);
    expect(snowLevel(d(2026, 12, 15))).toBe(3);
    expect(snowLevel(d(2026, 12, 20))).toBe(4);
    expect(snowLevel(d(2026, 12, 24))).toBe(4);
    expect(snowLevel(d(2027, 1, 1))).toBe(4);
    expect(snowLevel(d(2027, 1, 5))).toBe(2);
    expect(snowLevel(d(2027, 1, 6))).toBe(2);
    expect(snowLevel(d(2027, 1, 7))).toBe(0);
  });

  it('bleibt immer zwischen 0 und 4 und fällt nie vor Weihnachten', () => {
    let last = 0;
    for (let day = 29; day <= 24 + 30; day += 1) {
      const date = day <= 30 ? d(2026, 11, day) : new Date(2026, 11, day - 30, 12);
      const level = snowLevel(date);
      expect(level).toBeGreaterThanOrEqual(1);
      expect(level).toBeLessThanOrEqual(4);
      if (date <= d(2026, 12, 24)) {
        expect(level).toBeGreaterThanOrEqual(last);
        last = level;
      }
    }
  });
});
