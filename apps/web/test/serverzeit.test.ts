import { DEFAULT_CHARACTER_CONFIG, type WorldPlatformSpec } from '@brett-und-blatt/physik3d/character';
import { movementLimitsFor, phaseAt, platformPositionAt, rotatingBarAngle, squareWave } from '@brett-und-blatt/physik3d/time';
import { DEFAULT_WORLD_MOVEMENT_LIMITS } from '@brett-und-blatt/online';
import { ServerClock } from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';

/* Hindernisse als Funktion der Serverzeit (#1764, M5): zwei Geräte mit verschiedener Eigenzeit sehen dasselbe. */

const PLATFORM = { id: 'p', size: [3, 0.4, 3], start: [0, 1, 0], end: [8, 1, 0], speed: 2, pauseSec: 0.5, phase: 0.25 } satisfies WorldPlatformSpec;

/** Nachgebautes Gerät: eigene Uhr (Versatz zur Serverzeit), Laufzeiten mit Jitter, optional asymmetrisch. */
function syncDevice(clientOffsetMs: number, rttMs: (i: number) => [number, number]) {
  const clock = new ServerClock();
  let serverNow = 5_000_000;
  for (let i = 0; i < 20; i += 1) {
    const [up, down] = rttMs(i);
    const clientSend = serverNow + up - up + clientOffsetMs; // Eigenzeit beim Senden
    const serverAtReply = serverNow + up; // Serverzeit beim Antworten
    const clientRecv = serverNow + up + down + clientOffsetMs;
    clock.addSample(clientSend, serverAtReply, clientRecv);
    serverNow += 1000;
  }
  return { clock, serverNowAtEnd: serverNow, clientOffsetMs };
}

describe('phaseAt und Taktgeber', () => {
  it('liefert Phase 0..1, auch bei negativen Zeiten und Versatz', () => {
    expect(phaseAt(0, 4000)).toBe(0);
    expect(phaseAt(1000, 4000)).toBeCloseTo(0.25, 9);
    expect(phaseAt(-1000, 4000)).toBeCloseTo(0.75, 9);
    expect(phaseAt(1000, 4000, 1000)).toBeCloseTo(0.5, 9);
    expect(phaseAt(4000, 4000)).toBe(0);
    expect(phaseAt(1, 0)).toBe(0);
    expect(phaseAt(Number.NaN, 4000)).toBe(0);
  });

  it('Drehbalken und Rechtecktakt folgen der Phase', () => {
    expect(rotatingBarAngle(1000, 4000)).toBeCloseTo(Math.PI / 2, 9);
    expect(squareWave(500, 2000)).toBe(true);
    expect(squareWave(1500, 2000)).toBe(false);
  });

  it('Plattform: gleiche Serverzeit ergibt gleiche Lage, Takt wiederholt sich', () => {
    const a = platformPositionAt(PLATFORM, 1_700_000_123_456);
    const b = platformPositionAt(PLATFORM, 1_700_000_123_456);
    expect(a).toEqual(b);
    const cycleMs = 2 * (8 / 2 + 0.5) * 1000;
    const c = platformPositionAt(PLATFORM, 1_700_000_123_456 + cycleMs);
    expect(c[0]).toBeCloseTo(a[0], 3);
  });
});

describe('ServerClock', () => {
  it('schätzt den Versatz aus Ping/Pong bis auf wenige Millisekunden', () => {
    const d = syncDevice(123_456, (i) => [20 + (i % 3) * 5, 20 + (i % 4) * 4]);
    expect(d.clock.synced).toBe(true);
    // Eigenzeit = Serverzeit + 123456, also ist der gesuchte Versatz -123456.
    expect(d.clock.offsetMs).toBeGreaterThan(-123_456 - 12);
    expect(d.clock.offsetMs).toBeLessThan(-123_456 + 12);
  });

  it('verwirft Ausreißer (Paketstau) und zu lange Laufzeiten', () => {
    const clock = new ServerClock();
    for (let i = 0; i < 8; i += 1) clock.addSample(1000 + i * 1000, 5000 + i * 1000 + 25, 1050 + i * 1000);
    const before = clock.offsetMs;
    expect(clock.addSample(20_000, 24_025, 20_050 + 400)).toBe(false); // Hinweg 400 ms zu lang: stark schief
    expect(clock.addSample(30_000, 0, 33_000)).toBe(false); // 3 s Laufzeit
    expect(Math.abs(clock.offsetMs - before)).toBeLessThan(1);
  });

  it('übernimmt eine echte Uhrverstellung erst nach mehreren gleichen Proben', () => {
    const clock = new ServerClock();
    for (let i = 0; i < 8; i += 1) clock.addSample(1000 * i, 1000 * i + 25, 1000 * i + 50);
    const start = clock.offsetMs;
    let accepted = 0;
    for (let i = 0; i < 12; i += 1) if (clock.addSample(10_000 + 1000 * i, 10_000 + 1000 * i + 25 + 200, 10_000 + 1000 * i + 50)) accepted += 1;
    expect(accepted).toBeGreaterThan(0);
    expect(clock.offsetMs).toBeGreaterThan(start + 100);
  });

  it('zwei Geräte mit verschiedener Eigenzeit berechnen dieselbe Plattformposition', () => {
    const a = syncDevice(-3_000_000, (i) => [15 + (i % 5) * 3, 18 + (i % 2) * 6]);
    const b = syncDevice(987_654_321, (i) => [30 + (i % 4) * 7, 12 + (i % 3) * 9]);
    // Derselbe wirkliche Augenblick (Serverzeit T) liest auf jedem Gerät eine andere Eigenzeit.
    const T = 9_000_000;
    const posA = platformPositionAt(PLATFORM, a.clock.serverTimeMs(T + a.clientOffsetMs));
    const posB = platformPositionAt(PLATFORM, b.clock.serverTimeMs(T + b.clientOffsetMs));
    const truth = platformPositionAt(PLATFORM, T);
    // Plattformtempo 2 m/s: 25 ms Fehler = 5 cm.
    for (const p of [posA, posB]) {
      expect(Math.abs(p[0] - truth[0])).toBeLessThan(0.08);
      expect(p[1]).toBeCloseTo(truth[1], 6);
    }
    expect(Math.abs(posA[0] - posB[0])).toBeLessThan(0.12);
  });
});

describe('Tempo-Grenzen aus der Konfiguration', () => {
  it('die Standardwerte der Online-Pakete liegen nicht unter denen der Physik', () => {
    const lim = movementLimitsFor(DEFAULT_CHARACTER_CONFIG, { conveyorSpeed: 1.5, bounceSpeed: 14, platformSpeed: 0 });
    expect(DEFAULT_WORLD_MOVEMENT_LIMITS.maxHorizontalSpeed).toBeGreaterThanOrEqual(lim.maxHorizontalSpeed);
    expect(DEFAULT_WORLD_MOVEMENT_LIMITS.maxUpSpeed).toBeGreaterThanOrEqual(lim.maxUpSpeed);
    expect(DEFAULT_WORLD_MOVEMENT_LIMITS.maxDownSpeed).toBeGreaterThanOrEqual(lim.maxDownSpeed);
  });
});
