import { beforeAll, describe, expect, it } from 'vitest';

import { acceptWire, DEFAULT_SETUP, packView, RoundHost, sanitizeHeld, sanitizeOneShot, unpackView } from '../src/net';
import { BELL_SECONDS, FLIGHT_SECONDS, LOBBY_SECONDS, TICK_HZ } from '../src/tuning';
import { loadUrach } from './hoehen';

const run = (host: RoundHost, seconds: number) => {
  for (let i = 0; i < seconds * TICK_HZ; i += 1) host.step();
};

const roster = [
  { id: 'a', name: 'Ada' },
  { id: 'b', name: 'Ben' },
];

beforeAll(loadUrach);

describe('Schneegestöber: Netz und Raumleitung', () => {
  it('Rahmen passt in eine Welt-Nachricht und kommt heil an', () => {
    const host = RoundHost.create({ ...DEFAULT_SETUP, squadSize: 4 }, roster, 'netz');
    let longest = 0;
    for (let second = 0; second < 240; second += 5) {
      host.fastForward(5);
      for (const f of host.state.figures) {
        const { view } = host.frameFor('a');
        const text = packView(view, f.id);
        longest = Math.max(longest, text.length);
        // Als Text in der Nachricht kommen Fluchtzeichen dazu; die Welt-Nachricht darf 8000 Byte nicht überschreiten.
        const wire = JSON.stringify({ k: 'e', s: 999999, p: { t: 'frame', round: 999, n: 999999, f: text } });
        expect(new TextEncoder().encode(wire).length).toBeLessThanOrEqual(8000);
      }
    }
    expect(longest).toBeLessThan(7800);
    const { me, view } = host.frameFor('a');
    const back = unpackView(packView(view, me))!;
    expect(back.me).toBe(me);
    expect(back.view.own.map((f) => f.id)).toEqual(view.own.map((f) => f.id));
    expect(back.view.others.length).toBe(view.others.length);
    expect(back.view.items.length).toBe(Math.min(48, view.items.length));
    expect(back.view.squad).toBe(view.squad);
  });

  it('Fremde Figuren und Vorräte stehen nicht im Rahmen', () => {
    const host = RoundHost.create(DEFAULT_SETUP, roster, 'geheim');
    run(host, LOBBY_SECONDS + 2);
    const { view } = host.frameFor('a');
    expect(view.own).toHaveLength(1);
    expect(packView(view, 0)).not.toContain('rng');
    for (const o of view.others) expect(Object.keys(o)).not.toContain('bar');
  });

  it('Eingaben der Mitglieder wirken nur auf die eigene Figur und werden geprüft', () => {
    const host = RoundHost.create(DEFAULT_SETUP, roster, 'eingaben');
    run(host, LOBBY_SECONDS + 1);
    host.input('b', {}, { jump: { x: 0, z: 0 } });
    host.step();
    expect(host.state.figures[1]!.state).not.toBe('ship');
    host.input('fremd', {}, { jump: { x: 0, z: 0 } });
    host.step();
    expect(host.state.figures[0]!.state).toBe('ship');
    expect(sanitizeHeld({ move: { x: Number.NaN, z: 1 }, look: Infinity, pack: 'ja' })).toEqual({});
    expect(sanitizeOneShot({ use: 9, ping: { x: 1, z: 1, kind: 'text' }, say: 1.5, throw: { yaw: 0 } })).toEqual({});
  });

  it('Weggehende übernimmt ein Bot, Neue übernehmen eine Bot-Figur', () => {
    const host = RoundHost.create(DEFAULT_SETUP, roster, 'wechsel');
    host.setRoster([roster[0]!]);
    expect(host.figureOf('b')).toBe(-1);
    host.setRoster([roster[0]!, { id: 'c', name: 'Cem' }]);
    expect(host.figureOf('c')).toBeGreaterThanOrEqual(0);
  });

  it('Übergabe an die nächste Raumleitung erhält Figuren, Funde und Sturm', () => {
    const host = RoundHost.create(DEFAULT_SETUP, roster, 'uebergabe');
    host.fastForward(LOBBY_SECONDS + FLIGHT_SECONDS + 90);
    const parts = host.save();
    expect(parts.every((p) => p.length <= 5000)).toBe(true);
    expect(parts.length).toBeLessThanOrEqual(12);
    const next = RoundHost.load(parts)!;
    expect(next.state.tick).toBe(host.state.tick);
    expect(next.state.storm).toEqual(host.state.storm);
    expect(next.state.figures).toEqual(host.state.figures);
    expect([...next.state.items].sort((a, b) => a.id - b.id)).toEqual([...host.state.items].sort((a, b) => a.id - b.id));
    next.step();
    expect(RoundHost.load(['kaputt'])).toBeNull();
  });

  it('Glöckchen und Sprungfeder wirken', () => {
    const host = RoundHost.create({ ...DEFAULT_SETUP, map: 'graukarte-1km' }, roster, 'gloeckchen');
    host.fastForward(LOBBY_SECONDS + FLIGHT_SECONDS + 20);
    const f = host.state.figures[0]!;
    Object.assign(f, { state: 'up', warmth: 3, glide: null, x: 0, z: 0, y: 0 });
    f.bar[0] = { type: 'bell', rarity: 1, count: 1 };
    f.bar[1] = { type: 'spring', rarity: 1, count: 1 };
    host.input('a', {}, { use: 0 });
    host.step();
    expect(host.state.bells).toHaveLength(1);
    expect(host.frameFor('a').view.bells.some((b) => b.own)).toBe(true);
    host.input('a', {}, { use: 1 });
    host.step();
    run(host, 0.5);
    expect(f.y).toBeGreaterThan(1);
    run(host, BELL_SECONDS);
    expect(f.y).toBe(0);
    expect(host.state.bells).toHaveLength(0);
  });

  it('Nachrichten: Rahmen und Aufstellung nimmt nur die Raumleitung an', () => {
    const lobby = { phase: 'lobby', round: 0, seed: 'x', setup: DEFAULT_SETUP, roster: [] };
    expect(acceptWire('h', { t: 'lobby', lobby }, 'h')).toBe(true);
    expect(acceptWire('g', { t: 'lobby', lobby }, 'h')).toBe(false);
    expect(acceptWire('g', { t: 'frame', round: 1, n: 1, f: '{}' }, 'h')).toBe(false);
    expect(acceptWire('g', { t: 'in', round: 1, h: {} }, 'h')).toBe(true);
    expect(acceptWire('g', { t: 'sonst' }, 'h')).toBe(false);
  });
});
