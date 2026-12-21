import { describe, expect, it } from 'vitest';
import { GOLF_LEVELS, GOLF_MAX_STROKES, createBall, playShot } from '../src/console/minigolf/golfCourse';
import {
  addGolfEvent,
  decodeGolfEvent,
  deriveGolfMatch,
  encodeGolfEvent,
  golfTeamTotal,
  isGolfEvent,
  type GolfLogEvent,
} from '../src/console/minigolf/golfMatch';
import { parseRoute, paths } from '../src/lib/router';

const IDS = ['a', 'b', 'c'];
const ALL = new Set(IDS);

function rest(t: number, by: string, hole: number, strokes: number, sunk: boolean): GolfLogEvent {
  return { e: 'rest', t, by, hole, x: 1, z: 1, strokes, sunk, clock: 100 * t };
}
function shot(t: number, by: string, hole: number): GolfLogEvent {
  return { e: 'shot', t, by, hole, angle: 0.5, power: 0.5, clock: 100 * t };
}

describe('Minigolf zu mehreren: Protokoll', () => {
  it('prüft Ereignisse aus dem Netz', () => {
    expect(isGolfEvent({ e: 'start' })).toBe(true);
    expect(isGolfEvent({ e: 'shot', t: 0, by: 'a', hole: 0, angle: 1, power: 0.5, clock: 0 })).toBe(true);
    expect(isGolfEvent({ e: 'shot', t: 0, by: 'a', hole: 0, angle: 1, power: 7, clock: 0 })).toBe(false);
    expect(isGolfEvent({ e: 'shot', t: -1, by: 'a', hole: 0, angle: 1, power: 1, clock: 0 })).toBe(false);
    expect(isGolfEvent({ e: 'rest', t: 0, by: 'a', hole: 0, x: NaN, z: 0, strokes: 1, sunk: false, clock: 0 })).toBe(false);
    expect(isGolfEvent({ e: 'rest', t: 0, by: 'a', hole: 0, x: 1, z: 0, strokes: 99, sunk: false, clock: 0 })).toBe(false);
    expect(isGolfEvent({ e: 'log', log: [{ e: 'log', log: [] }] })).toBe(false);
    expect(isGolfEvent({ e: 'boom' })).toBe(false);
    expect(isGolfEvent(null)).toBe(false);
  });

  it('kodiert und liest Nutzlasten, fremde Arten fallen weg', () => {
    const ev = { e: 'next', hole: 2 } as const;
    expect(decodeGolfEvent(encodeGolfEvent(ev))).toEqual(ev);
    expect(decodeGolfEvent('{"k":"e","p":{}}')).toBeNull();
    expect(decodeGolfEvent('kaputt')).toBeNull();
  });

  it('nimmt je Schlüssel nur die erste Meldung', () => {
    const log: GolfLogEvent[] = [];
    expect(addGolfEvent(log, { e: 'start' })).toBe(true);
    expect(addGolfEvent(log, { e: 'start' })).toBe(false);
    expect(addGolfEvent(log, rest(0, 'a', 0, 1, false))).toBe(true);
    expect(addGolfEvent(log, { ...rest(0, 'a', 0, 5, true) })).toBe(false);
    expect(log).toHaveLength(2);
    expect(addGolfEvent(log, { e: 'log', log: [shot(0, 'a', 0), { e: 'start' }] })).toBe(true);
    expect(log).toHaveLength(3);
  });
});

describe('Minigolf zu mehreren: Reihenfolge und Stand', () => {
  it('beginnt erst nach dem Start', () => {
    const s = deriveGolfMatch(GOLF_LEVELS, [], IDS, ALL);
    expect(s.started).toBe(false);
    expect(s.turn).toBeNull();
  });

  it('lässt auf Bahn 0 die erste Person anfangen und wechselt reihum', () => {
    const log: GolfLogEvent[] = [{ e: 'start' }];
    expect(deriveGolfMatch(GOLF_LEVELS, log, IDS, ALL).turn).toBe('a');
    log.push(shot(0, 'a', 0));
    const mid = deriveGolfMatch(GOLF_LEVELS, log, IDS, ALL);
    expect(mid.pending?.by).toBe('a');
    expect(mid.turn).toBe('a');
    log.push(rest(0, 'a', 0, 1, false));
    expect(deriveGolfMatch(GOLF_LEVELS, log, IDS, ALL).turn).toBe('b');
    log.push(shot(1, 'b', 0), rest(1, 'b', 0, 1, true), shot(2, 'c', 0), rest(2, 'c', 0, 1, false));
    // b ist im Loch und fällt weg; nach c ist wieder a dran
    const s = deriveGolfMatch(GOLF_LEVELS, log, IDS, ALL);
    expect(s.turn).toBe('a');
    expect(s.players.find((p) => p.id === 'b')?.done).toBe(true);
  });

  it('wartet nicht auf Abwesende und zählt erledigte Bahnen', () => {
    const log: GolfLogEvent[] = [{ e: 'start' }, shot(0, 'a', 0), rest(0, 'a', 0, 2, true), shot(1, 'b', 0), rest(1, 'b', 0, 3, true)];
    // c ist weg: Bahn gilt als fertig
    const away = new Set(['a', 'b']);
    const s = deriveGolfMatch(GOLF_LEVELS, log, IDS, away);
    expect(s.holeDone).toBe(true);
    expect(s.turn).toBeNull();
    log.push({ e: 'next', hole: 0 });
    const next = deriveGolfMatch(GOLF_LEVELS, log, IDS, away);
    expect(next.hole).toBe(1);
    expect(next.scores.a).toEqual([2]);
    expect(next.scores.b).toEqual([3]);
    expect(next.scores.c).toEqual([0]);
    // Bahn 1 beginnt mit der zweiten Person
    expect(next.turn).toBe('b');
    expect(golfTeamTotal(next)).toBe(5);
  });

  it('endet nach der letzten Bahn', () => {
    const log: GolfLogEvent[] = [{ e: 'start' }];
    let t = 0;
    for (let h = 0; h < GOLF_LEVELS.length; h++) {
      for (const id of ['a']) {
        log.push(shot(t, id, h), rest(t, id, h, 1, true));
        t++;
      }
      log.push({ e: 'next', hole: h });
    }
    const s = deriveGolfMatch(GOLF_LEVELS, log, ['a'], new Set(['a']));
    expect(s.finished).toBe(true);
    expect(s.turn).toBeNull();
    expect(golfTeamTotal(s)).toBe(GOLF_LEVELS.length);
  });

  it('endet eine Bahn nach dem Schlaglimit', () => {
    const log: GolfLogEvent[] = [{ e: 'start' }, shot(0, 'a', 0), rest(0, 'a', 0, GOLF_MAX_STROKES, false)];
    const s = deriveGolfMatch(GOLF_LEVELS, log, ['a'], new Set(['a']));
    expect(s.holeDone).toBe(true);
  });

  it('ignoriert Schläge für eine andere Bahn oder von Fremden', () => {
    const log: GolfLogEvent[] = [{ e: 'start' }, shot(0, 'x', 0)];
    expect(deriveGolfMatch(GOLF_LEVELS, log, IDS, ALL).pending).toBeNull();
    const log2: GolfLogEvent[] = [{ e: 'start' }, shot(0, 'a', 3)];
    expect(deriveGolfMatch(GOLF_LEVELS, log2, IDS, ALL).pending).toBeNull();
  });

  it('rechnet einen Schlag auf allen Geräten gleich (feste Schritte)', () => {
    const level = GOLF_LEVELS[0]!;
    const a = createBall(level);
    const b = createBall(level);
    a.clock = b.clock = 777;
    playShot(level, a, 0.4, 0.6);
    playShot(level, b, 0.4, 0.6);
    expect(a).toEqual(b);
  });
});

describe('Minigolf zu mehreren: Adresse', () => {
  it('liest #/minigolf mit und ohne Raumcode', () => {
    expect(parseRoute('#/minigolf')).toEqual({ name: 'minigolf' });
    const code = '🐶🐱🐭🐹';
    expect(parseRoute(paths.minigolfRoom(code))).toEqual({ name: 'minigolf', code });
  });
});
