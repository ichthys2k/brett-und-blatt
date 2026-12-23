import { beforeAll, describe, expect, it } from 'vitest';

import {
  acceptWire, DEFAULT_SETUP, FrameReader, FrameWriter, heirsOf, packView, RoundHost, sanitizeHeld, sanitizeOneShot, SERVER_FRAMES_PER_SECOND, SERVER_PER_SECOND, ServerMeter, SlowLane, slimLobby,
  unpackView, validLobby, validSetup, type LobbyState,
} from '../src/net';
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

/** So geht ein Rahmen auf die Reise (`encodeWorldWireMessage`), mit den längsten Nummern. */
const onWire = (f: string): string => JSON.stringify({ k: 'e', s: 4_294_967_295, p: { t: 'frame', round: 9999, n: 9_999_999, f } });
const bytes = (text: string): number => new TextEncoder().encode(text).length;

describe('Schneegestöber: 32 Plätze', () => {
  const people = Array.from({ length: 32 }, (_, i) => ({ id: `mitglied-${i}`, name: `Name ${i} mit Umlaut ä`, figure: 'f'.repeat(320) }));

  it('Aufstellung mit 32 Leuten passt ohne Spielfiguren in eine Nachricht, mit ihnen nicht', () => {
    const lobby: LobbyState = { phase: 'lobby', round: 3, seed: 'x', setup: { ...DEFAULT_SETUP, slots: 32 }, roster: people };
    expect(validSetup(lobby.setup)).toBe(true);
    expect(validSetup({ ...lobby.setup, slots: 33 })).toBe(false);
    expect(bytes(JSON.stringify(lobby))).toBeGreaterThan(8000);
    expect(bytes(JSON.stringify(slimLobby(lobby)))).toBeLessThan(5000);
    expect(validLobby(slimLobby(lobby))).toBe(true);
  });

  for (const map of ['graukarte-1km', 'uracher-kessel'] as const) {
    it(`Rahmen auf ${map}: immer unter 8000 Byte, im Mittel unter 1000`, () => {
      const host = RoundHost.create({ squadSize: 4, botLevel: 'mittel', slots: 32, map }, people, `rahmen-${map}`);
      const lanes = host.state.figures.map((f) => ({ id: f.by, writer: new FrameWriter(), reader: new FrameReader() }));
      let sum = 0;
      let count = 0;
      const all = host.state.map;
      for (let part = 0; part < 6; part += 1) {
        for (let tick = 0; tick < 100; tick += 1) {
          host.fastForward(0.05);
          if (tick % 2) continue;
          for (const l of lanes) {
            const { me, view } = host.frameFor(l.id);
            const text = l.writer.write(view, me);
            const size = bytes(onWire(text));
            expect(size).toBeLessThanOrEqual(8000);
            sum += size;
            count += 1;
            const got = l.reader.read(text, all)!;
            expect(got.me).toBe(me);
            expect(got.view.tick).toBe(view.tick);
            expect(got.view.others.map((o) => o.id).sort()).toEqual(view.others.map((o) => o.id).sort());
            expect(got.view.own.map((f) => [f.state, f.warmth, f.balls, f.bar])).toEqual(view.own.map((f) => [f.state, f.warmth, f.balls, f.bar]));
            expect(got.view.balls.length).toBe(Math.min(40, view.balls.length));
          }
        }
        host.fastForward(40);
      }
      expect(sum / count).toBeLessThan(1000);
    });
  }

  it('auch das dichteste Gedränge bleibt unter der Grenze', () => {
    const host = RoundHost.create({ squadSize: 4, botLevel: 'mittel', slots: 32, map: 'graukarte-1km' }, people, 'dicht');
    host.fastForward(BELL_SECONDS + LOBBY_SECONDS + FLIGHT_SECONDS);
    const s = host.state;
    for (const f of s.figures) {
      Object.assign(f, { state: 'up', glide: null, x: -400.123 + f.id * 0.77, z: -400.456 - f.id * 0.31, y: 0, yaw: -1.23456 });
      f.bar = f.bar.map(() => ({ type: 'umbrella', rarity: 4, count: 5 }));
    }
    s.items = Array.from({ length: 200 }, (_, i) => ({ id: 10_000 + i, type: 'snowshoes', rarity: 4, count: 6, x: -400 - i * 0.1, z: -400 - i * 0.1 }));
    s.balls = Array.from({ length: 80 }, (_, i) => ({ id: 20_000 + i, squad: 0, thrower: 0, kind: 'powder', splash: 0, x: -400 - i * 0.1, y: 12.34, z: -400.5, vx: -21.43, vy: -12.31, vz: -23.45, steps: 1 }));
    const { me, view } = host.frameFor('mitglied-0');
    expect(view.others.length).toBeGreaterThan(20);
    const text = packView(view, me);
    expect(bytes(onWire(text))).toBeLessThanOrEqual(8000);
    const got = unpackView(text)!;
    expect(got.view.others).toHaveLength(view.others.length);
    expect(got.view.items.length).toBeGreaterThanOrEqual(8);
  });

  it('verlorene Rahmen schaden nur bis zum nächsten ganzen; ohne Anfang liest niemand etwas', () => {
    const host = RoundHost.create({ ...DEFAULT_SETUP, slots: 32, map: 'graukarte-1km' }, people, 'verlust');
    host.fastForward(LOBBY_SECONDS + FLIGHT_SECONDS + 30);
    const writer = new FrameWriter();
    const reader = new FrameReader();
    const write = () => {
      const { me, view } = host.frameFor('mitglied-3');
      return writer.write(view, me);
    };
    write();
    host.fastForward(0.1);
    expect(reader.read(write())).toBeNull();
    let seen = 0;
    for (let i = 0; i < 25; i += 1) {
      host.fastForward(0.1);
      if (reader.read(write())) seen += 1;
    }
    expect(seen).toBeGreaterThan(4);
    const now = unpackView(packView(host.frameFor('mitglied-3').view, 3))!;
    host.fastForward(0);
    expect(reader.read(write())!.view.own).toEqual(now.view.own);
    // Wer die Figur wechselt (Nachrücken), bekommt sofort alles neu.
    const other = host.frameFor('mitglied-4');
    expect(reader.read(writer.write(other.view, other.me))!.view.own.map((f) => f.id)).toEqual([4]);
  });

  it('Übergabe der Leitung bei 32: Stand passt in 12 Teile, die nächste spielt mit allen weiter', () => {
    for (const map of ['graukarte-1km', 'uracher-kessel'] as const) {
      const host = RoundHost.create({ squadSize: 2, botLevel: 'mittel', slots: 32, map }, people, `erbe-${map}`);
      for (const seconds of [LOBBY_SECONDS + FLIGHT_SECONDS + 60, 240]) {
        host.fastForward(seconds);
        const parts = host.save();
        expect(parts.length).toBeLessThanOrEqual(12);
        const next = RoundHost.load(parts)!;
        expect(next.state.figures).toEqual(host.state.figures);
        expect(next.state.area).toEqual(host.state.area);
        next.setRoster(people.slice(1));
        expect(next.figureOf('mitglied-0')).toBe(-1);
        expect(next.figureOf('mitglied-31')).toBe(31);
        run(next, 5);
        expect(next.state.tick).toBeGreaterThan(host.state.tick);
      }
    }
  });

  it('Nachfolge: der Erste im Raum und die kleinste Kennung sind immer dabei', () => {
    expect(heirsOf(['m', 'z', 'a', 'b', 'c'])).toEqual(['m', 'a', 'z', 'b']);
    expect(heirsOf(['b'])).toEqual(['b']);
    expect(heirsOf([])).toEqual([]);
  });

  it('Weg über den Raum-Server: nie mehr als erlaubt, Bedrängte öfter, niemand geht leer aus', () => {
    const meter = new ServerMeter();
    let sent = 0;
    for (let ms = 0; ms < 1000; ms += 10) if (meter.take(ms)) sent += 1;
    expect(sent).toBe(SERVER_PER_SECOND);
    const lane = new SlowLane();
    const ids = Array.from({ length: 31 }, (_, i) => `g${i}`);
    const got = new Map<string, number>();
    const gap = 1000 / SERVER_FRAMES_PER_SECOND;
    for (let i = 0; i < SERVER_FRAMES_PER_SECOND * 60; i += 1) {
      const id = lane.next(ids, i * gap, (m) => (m === 'g0' ? 4 : m === 'g1' ? 0.25 : 1.5))!;
      got.set(id, (got.get(id) ?? 0) + 1);
    }
    expect(got.size).toBe(31);
    expect(got.get('g0')!).toBeGreaterThan(2 * got.get('g5')!);
    expect(got.get('g1')!).toBeLessThan(got.get('g5')!);
    expect(got.get('g1')!).toBeGreaterThan(1);
  });
});
