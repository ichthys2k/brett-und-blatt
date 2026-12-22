import type { ClockReading } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { countdownSeconds, turnEventFor, warnAtMs } from '../src/lib/turnAlert';

const clock = (leftMs: number, limit: number, more: Partial<ClockReading> = {}): ClockReading => ({ kind: 'perMove', running: true, leftMs, bankLeftMs: null, fraction: leftMs / limit, usingBank: false, expired: false, ...more });

describe('Zughinweis (#2212)', () => {
  it('warnt auch bei Zügen von zehn Sekunden und weniger', () => {
    expect(warnAtMs(clock(60_000, 60_000))).toBe(10_000);
    expect(warnAtMs(clock(10_000, 10_000))).toBe(4_000);
    expect(warnAtMs(clock(5_000, 5_000))).toBe(2_000);
    expect(countdownSeconds(clock(9_000, 10_000))).toBeNull();
    expect(countdownSeconds(clock(3_200, 10_000))).toBe(4);
  });

  it('zählt die Zeitbank mit und die Extrazeit von Anfang an herunter', () => {
    expect(countdownSeconds(clock(2_000, 30_000, { bankLeftMs: 60_000 }))).toBeNull();
    expect(countdownSeconds(clock(0, 30_000, { bankLeftMs: 7_500, usingBank: true, fraction: 0.1 }))).toBe(8);
    expect(countdownSeconds(clock(10_000, 10_000, { extra: true }))).toBe(10);
  });

  it('schweigt ohne laufende Uhr', () => {
    expect(countdownSeconds(null)).toBeNull();
    expect(countdownSeconds(clock(1_000, 10_000, { running: false }))).toBeNull();
  });

  it('meldet nur, was den eigenen Platz betrifft', () => {
    expect(turnEventFor([{ type: 'extraTime', seat: 1 }], [0])).toBeNull();
    expect(turnEventFor([{ type: 'extraTime', seat: 0 }], [0])).toEqual({ kind: 'extra' });
    expect(turnEventFor([{ type: 'play', seat: 0 }, { type: 'timeoutMove', seat: 0, label: 'Kreuz auf Mitte' }], [0])).toEqual({ kind: 'timeout', label: 'Kreuz auf Mitte' });
  });
});
