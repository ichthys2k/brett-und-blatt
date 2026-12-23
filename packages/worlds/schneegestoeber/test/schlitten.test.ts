import { beforeAll, describe, expect, it } from 'vitest';

import {
  DT, SLEDS, TICK_HZ, createBots, botInputs, createRound, driveStep, headingOf, hitFigure, ridePlan, sledPace, stepRound, viewFor,
  type Figure, type FigureInput, type Inputs, type MapSpec, type RoundState, type Sled, type SledKind, type SquadSize,
} from '../src';
import { mapById } from '../src/karten';
import { stage } from '../src/lagen';
import { heightAt, treesNear } from '../src/map';
import { DEFAULT_SETUP, FrameReader, FrameWriter, RoundHost, sanitizeOneShot, type Ack, type Held } from '../src/net';
import { Predictor } from '../src/predict';
import * as T from '../src/tuning';
import { ClientStore } from '../src/ui/store';
import { loadUrach } from './hoehen';

beforeAll(loadUrach);

const FLAT: MapSpec = { id: 'pruefwiese', size: 1000, places: [{ id: 'mitte', name: 'Mitte', class: 'hot', x: 0, z: 0, r: 40 }], obstacles: [], campfires: [{ x: 0, z: 300 }] };
const WALLED: MapSpec = { ...FLAT, id: 'pruefwand', obstacles: [{ x: 0, z: -30, w: 20, d: 1, h: 3 }] };

const RIDE: FigureInput = { ride: true };
const NORTH: FigureInput = { move: { x: 0, z: -1 } };
const run = (s: RoundState, seconds: number, inputs: Inputs = {}): void => {
  for (let i = 0; i < Math.round(seconds * TICK_HZ); i += 1) stepRound(s, inputs);
};
const put = (f: Figure, x: number, z: number): void => void Object.assign(f, { state: 'up', x, y: 0, z, glide: null });

/** Ebene Übungskarte: Figur 0 und 1 im selben Squad am Schlitten bei (0, 0), Blick nach Norden; Fremde weit weg. */
function field(kind: SledKind = 'hoerner', map = FLAT, squadSize: SquadSize = 2) {
  const s = createRound({ seed: 'schlitten', squadSize, slots: 4, map });
  s.phase = 'play';
  s.items = [];
  s.drops = [];
  const sled: Sled = { id: 0, kind, x: 0, y: 0, z: 0, yaw: 0, v: 0, riders: [] };
  s.sleds = [sled];
  s.figures.forEach((f, i) => put(f, i < 2 ? 1 - 2 * i : 200 + 20 * i, i < 2 ? 0.5 : 200));
  return { s, sled, a: s.figures[0]!, b: s.figures[1]!, foe: s.figures[2]! };
}

describe('Schlitten: Fahrregeln', () => {
  it('bergab schneller als eben, bergauf bis zum Stillstand, Weg vor Tiefschnee, Wald bremst', () => {
    const flat = sledPace(0, false, 0, 1);
    expect(sledPace(-0.15, false, 0, 1)).toBeGreaterThan(flat * 1.5);
    expect(sledPace(-0.15, true, 0, 1)).toBeGreaterThan(2 * T.WALK_SPEED);
    expect(sledPace(0, true, 0, 1)).toBeGreaterThan(flat);
    expect(sledPace(0.1, false, 0, 1)).toBeLessThan(flat);
    expect(sledPace(T.SLED_CLIMB, true, 0, 1)).toBe(0);
    expect(sledPace(-0.1, false, 1, 1)).toBeLessThan(sledPace(-0.1, false, 0, 1));
    expect(sledPace(-1, true, 0, 1)).toBeLessThanOrEqual(T.SLED_TOP);
  });

  it('auf einer echten Abfahrt ist er mindestens doppelt so schnell wie zu Fuß', () => {
    const host = RoundHost.create({ ...DEFAULT_SETUP, squadSize: 1 }, [{ id: 'a', name: 'Ada' }], 'abfahrt');
    while (host.state.phase !== 'flight') host.step();
    stage(host.state, 0, 'fahrt');
    const sled = host.state.sleds.find((q) => q.riders.includes(0))!;
    let top = 0;
    for (let i = 0; i < 6 * TICK_HZ; i += 1) {
      host.input('a', { move: headingOf(sled.yaw) });
      host.step();
      top = Math.max(top, sled.v);
      expect(sled.y).toBeCloseTo(heightAt(host.state.map, sled.x, sled.z), 5);
    }
    expect(top).toBeGreaterThan(2 * T.WALK_SPEED);
    expect(top).toBeLessThanOrEqual(T.SLED_TOP);
  });

  it('dreht im Stand, bremst nach hinten und rollt ohne Lenker aus', () => {
    const sled: Sled = { id: 0, kind: 'rodel', x: 0, y: 0, z: 0, yaw: 0, v: 0, riders: [0] };
    const world = { map: FLAT, walls: [] };
    for (let i = 0; i < TICK_HZ * 2; i += 1) driveStep(world, sled, { x: 1, z: 0 }, true);
    expect(sled.yaw).toBeCloseTo(Math.PI / 2, 1);
    expect(sled.v).toBeGreaterThan(1);
    sled.v = 8;
    for (let i = 0; i < TICK_HZ * 0.5; i += 1) driveStep(world, sled, { x: -1, z: 0 }, true);
    expect(sled.v).toBeLessThan(5);
    sled.v = 8;
    for (let i = 0; i < TICK_HZ * 6; i += 1) driveStep(world, sled, undefined, false);
    expect(sled.v).toBe(0);
  });

  it('kaputte Eingaben bewegen nichts', () => {
    const sled: Sled = { id: 0, kind: 'rodel', x: 0, y: 0, z: 0, yaw: 0, v: 0, riders: [0] };
    driveStep({ map: FLAT, walls: [] }, sled, { x: Number.NaN, z: 1 }, true);
    expect([sled.x, sled.z, sled.v]).toEqual([0, 0, 0]);
  });

  it('ridePlan: ein langer ebener Weg spart Zeit, ein kurzer nicht', () => {
    expect(ridePlan(FLAT, { x: 0, z: 0 }, [{ x: 0, z: -300 }]).gain).toBeGreaterThan(ridePlan(FLAT, { x: 0, z: 0 }, [{ x: 0, z: -10 }]).gain);
  });
});

describe('Schlitten: Auf- und Absteigen', () => {
  it('steigt auf, fährt, steigt ab; der Schlitten bleibt liegen', () => {
    const { s, sled, a } = field('rodel');
    run(s, DT, { 0: RIDE });
    expect(a.sled).toBe(0);
    expect(sled.riders).toEqual([0]);
    run(s, 3, { 0: NORTH });
    expect(sled.z).toBeLessThan(-8);
    expect(a.z).toBeCloseTo(sled.z, 5);
    run(s, DT, { 0: RIDE });
    expect(a.sled).toBe(-1);
    run(s, 5);
    const rest = sled.z;
    run(s, 2);
    expect(sled.v).toBe(0);
    expect(sled.z).toBe(rest);
    expect(s.sleds).toHaveLength(1);
  });

  it('nur in Reichweite, nur Freunde, nur so viele wie Plätze', () => {
    const { s, sled, a, b, foe } = field('hoerner');
    a.x = 6;
    run(s, DT, { 0: RIDE });
    expect(a.sled).toBe(-1);
    a.x = 1;
    foe.x = 0;
    foe.z = 1.5;
    run(s, DT, { 0: RIDE });
    run(s, DT, { 2: RIDE });
    expect(foe.sled).toBe(-1);
    run(s, DT, { 1: RIDE });
    expect(sled.riders).toEqual([0, 1]);
    const one = field('rodel');
    run(one.s, DT, { 0: RIDE });
    run(one.s, DT, { 1: RIDE });
    expect(one.b.sled).toBe(-1);
    expect(b.sled).toBe(0);
  });

  it('zu zweit: der Mitfahrer wirft, der Lenker nicht; steigt der Lenker ab, lenkt der andere', () => {
    const { s, sled, a, b } = field();
    run(s, DT, { 0: RIDE });
    run(s, DT, { 1: RIDE });
    const thrown: FigureInput = { throw: { yaw: Math.PI / 2, pitch: 0.3, power: 1 } };
    run(s, DT, { 0: thrown });
    expect(s.balls).toHaveLength(0);
    run(s, DT, { 1: thrown });
    expect(s.balls).toHaveLength(1);
    // Der Mitfahrer lenkt nicht.
    run(s, 1, { 1: NORTH });
    expect(sled.v).toBe(0);
    run(s, DT, { 0: RIDE });
    expect([a.sled, sled.riders]).toEqual([-1, [1]]);
    put(a, 50, 50);
    run(s, 2, { 1: NORTH });
    expect(b.z).toBeLessThan(-3);
  });

  it('eingeschneit fällt man ab, und der Schlitten rollt aus', () => {
    const { s, sled, a } = field('rodel');
    run(s, DT, { 0: RIDE });
    run(s, 3, { 0: NORTH });
    while (a.state === 'up') hitFigure(s, a);
    expect(a.state).toBe('snowed');
    expect(a.sled).toBe(-1);
    expect(sled.riders).toEqual([]);
    const at = sled.z;
    run(s, 4);
    expect(sled.z).toBeLessThan(at);
    expect(sled.v).toBe(0);
  });
});

describe('Schlitten: Rempler und Rücksicht', () => {
  it('schnell gegen die Wand: beide ab und kurz benommen, ohne Wärmeverlust', () => {
    const { s, sled, a, b } = field('hoerner', WALLED);
    run(s, DT, { 0: RIDE });
    run(s, DT, { 1: RIDE });
    sled.v = 12;
    const warm = [a.warmth, b.warmth];
    for (let i = 0; i < 80 && a.sled >= 0; i += 1) {
      sled.v = Math.max(sled.v, 9);
      stepRound(s, { 0: NORTH });
    }
    expect([a.sled, b.sled]).toEqual([-1, -1]);
    expect(a.dazeT).toBeGreaterThan(0);
    expect([a.warmth, b.warmth]).toEqual(warm);
    const at = { x: a.x, z: a.z };
    run(s, T.DAZE_SECONDS / 2, { 0: { move: { x: 1, z: 0 }, ...RIDE } });
    expect({ x: a.x, z: a.z }).toEqual(at);
    expect(a.sled).toBe(-1);
    run(s, T.DAZE_SECONDS, { 0: { move: { x: 1, z: 0 } } });
    expect(a.x).toBeGreaterThan(at.x);
  });

  it('Bäume: mitten auf den Stamm ist ein Rempler, wer ihn nur streift, gleitet vorbei', () => {
    const host = RoundHost.create({ ...DEFAULT_SETUP, squadSize: 1 }, [{ id: 'a', name: 'Ada' }], 'baum');
    while (host.state.phase !== 'flight') host.step();
    const s = host.state;
    stage(s, 0, 'rempler');
    const sled = s.sleds.find((q) => q.riders.includes(0))!;
    const from = { ...sled, riders: [0] };
    for (let i = 0; i < 40 && s.figures[0]!.dazeT === 0; i += 1) host.step();
    expect(s.figures[0]!.dazeT).toBeGreaterThan(0);
    expect(s.figures[0]!.warmth).toBe(T.MAX_WARMTH);
    const h = headingOf(from.yaw);
    // Der Stamm liegt 7 m voraus; seitlich so weit daneben, dass nur noch eine Kufe streift.
    const tree = [...treesNear(s.map, from.x + h.x * 7, from.z + h.z * 7, 3)][0]!;
    const off = tree.r + 0.25;
    const beside: Sled = { ...from, x: from.x - h.z * off, z: from.z + h.x * off };
    let bump = 0;
    for (let i = 0; i < 40; i += 1) bump = Math.max(bump, driveStep(s, beside, undefined, true));
    expect(bump).toBe(0);
    expect(Math.hypot(beside.x - from.x, beside.z - from.z)).toBeGreaterThan(8);
  });

  it('langsam gegen die Wand: bleibt nur stehen', () => {
    const { s, sled, a } = field('rodel', { ...WALLED, obstacles: [{ x: 0, z: -4, w: 20, d: 1, h: 3 }] });
    run(s, DT, { 0: RIDE });
    run(s, 4, { 0: NORTH });
    expect(a.sled).toBe(0);
    expect(a.dazeT).toBe(0);
    expect(sled.z).toBeGreaterThan(-3.5);
  });

  it('fährt niemanden um: Fremde behalten Wärme und Zustand, der Schlitten hält vorher', () => {
    const { s, sled, foe } = field('rodel');
    put(foe, 0, -20);
    run(s, DT, { 0: RIDE });
    sled.v = 13;
    for (let i = 0; i < 100; i += 1) {
      stepRound(s, { 0: NORTH });
      expect(Math.hypot(foe.x - sled.x, foe.z - sled.z)).toBeGreaterThan(1);
    }
    expect([foe.state, foe.warmth, foe.dazeT]).toEqual(['up', T.MAX_WARMTH, 0]);
  });

  it('ein Treffer kostet auf dem Schlitten genauso viel wie zu Fuß', () => {
    const lost = (ride: boolean): number => {
      const { s, a, foe } = field('rodel');
      if (ride) run(s, DT, { 0: RIDE });
      put(foe, 7, a.z);
      for (let i = 0; i < 40; i += 1) stepRound(s, i === 0 ? { 2: { throw: { yaw: -Math.PI / 2, pitch: 0.05, power: 1 } } } : {});
      return T.MAX_WARMTH - a.warmth;
    };
    expect(lost(true)).toBe(lost(false));
    expect(lost(true)).toBe(1);
  });
});

describe('Schlitten: Verteilung', () => {
  it('kommt allein aus dem Startwert, frei und nicht zu steil, genug für jedes zweite bis dritte Squad', () => {
    const map = mapById('uracher-kessel')!;
    for (const [slots, squadSize] of [[16, 1], [16, 4], [32, 2], [32, 4]] as const) {
      const make = (seed: string): Sled[] => createRound({ seed, squadSize, slots, map }).sleds;
      const a = make('gleich');
      expect(make('gleich')).toEqual(a);
      expect(make('anders')).not.toEqual(a);
      expect(a.length).toBe(Math.round(slots * T.SLEDS_PER_SLOT));
      expect(new Set(a.map((q) => q.id)).size).toBe(a.length);
      for (const q of a) expect(q.riders).toEqual([]);
    }
  });
});

describe('Schlitten: Netz', () => {
  const roster = [{ id: 'a', name: 'Ada' }, { id: 'b', name: 'Ben' }];
  const ready = (seed: string, lage: 'fahrt' | 'zuzweit' = 'zuzweit') => {
    const host = RoundHost.create({ ...DEFAULT_SETUP, squadSize: 2 }, roster, seed);
    while (host.state.phase !== 'play') host.step();
    stage(host.state, 1, lage);
    host.step();
    return host;
  };

  it('der Aufstieg kommt durch die Prüfung, anderes nicht', () => {
    expect(sanitizeOneShot({ ride: true })).toEqual({ ride: true });
    expect(sanitizeOneShot({ ride: 'ja' })).toEqual({});
  });

  it('Rahmen: Mitfahrende, Ort und Richtung kommen an, auch als Unterschied', () => {
    const host = ready('rahmen');
    const [writer, reader] = [new FrameWriter(), new FrameReader()];
    for (let i = 0; i < 30; i += 1) {
      host.input('b', { move: headingOf(host.state.sleds.find((q) => q.riders.includes(1))?.yaw ?? 0) });
      host.step();
      const { view } = host.frameFor('b');
      const back = reader.read(writer.write(view, 1), host.state.map)!.view;
      expect(back.sleds.map((q) => [q.id, q.kind, q.riders])).toEqual([...view.sleds].sort((p, q) => p.id - q.id).map((q) => [q.id, q.kind, q.riders]));
      const mine = back.sleds.find((q) => q.riders.includes(1))!;
      const real = host.state.sleds.find((q) => q.id === mine.id)!;
      expect(Math.hypot(mine.x - real.x, mine.z - real.z)).toBeLessThan(0.02);
      expect(Math.abs(mine.v - real.v)).toBeLessThan(0.02);
    }
  });

  it('die Sicht zeigt nur Schlitten in der Nähe und verrät keine ungesehenen Mitfahrer', () => {
    const host = ready('sicht');
    const s = host.state;
    const view = viewFor(s, s.figures[1]!.squad);
    const known = new Set([...view.own, ...view.others].map((f) => f.id));
    for (const q of view.sleds) for (const r of q.riders) expect(r === -1 || known.has(r)).toBe(true);
    expect(view.sleds.length).toBeLessThan(s.sleds.length);
  });

  it('die Übergabe nimmt Schlitten und Fahrende mit und rechnet gleich weiter', () => {
    const host = ready('uebergabe');
    const next = RoundHost.load(host.save())!;
    expect(next.state.sleds).toEqual(host.state.sleds);
    const go: Held = { move: headingOf(host.state.sleds.find((q) => q.riders.includes(1))!.yaw) };
    for (const h of [host, next]) for (let i = 0; i < 20; i += 1) {
      h.input('b', go);
      stepRound(h.state, { 1: go });
    }
    expect(next.state.sleds).toEqual(host.state.sleds);
  });

  it('Vorhersage: der Lenker läuft der Leitung nicht davon und springt nicht, der Mitfahrer rechnet nicht voraus', () => {
    const host = ready('vorhersage', 'fahrt');
    const map = host.state.map;
    const p = new Predictor();
    const [writer, reader] = [new FrameWriter(), new FrameReader()];
    const [up, down]: [{ at: number; held: Held; n: number }[], { at: number; f: string; a: Ack | undefined }[]] = [[], []];
    const sled = host.state.sleds.find((q) => q.riders.includes(1))!;
    const start = sled.yaw;
    let n = 0;
    let last: { x: number; z: number } | null = null;
    let worst = 0;
    let seen = 0;
    for (let i = 0; i < 100; i += 1) {
      const now = i * DT;
      const held: Held = { move: headingOf(start + Math.sin(now) * 0.3) };
      if (i % 2 === 0) {
        n += 1;
        p.sent(n);
        up.push({ at: now + 0.1, held, n });
      }
      while (up[0] && up[0].at <= now) {
        const m = up.shift()!;
        host.input('b', m.held, undefined, m.n);
      }
      host.step();
      if (i % 2 === 0) down.push({ at: now + 0.1, f: writer.write(host.frameFor('b').view, 1), a: host.ackOf('b') });
      while (down[0] && down[0].at <= now) {
        const m = down.shift()!;
        const { view } = reader.read(m.f, map)!;
        p.correct({ map, walls: view.walls }, view.own.find((f) => f.id === 1)!, m.a, view.sleds);
      }
      p.advance({ map, walls: [] }, held, DT);
      const spot = p.spot();
      if (!spot || !p.ride()) {
        last = null;
        continue;
      }
      seen += 1;
      if (last) worst = Math.max(worst, Math.hypot(spot.x - last.x, spot.z - last.z));
      last = { x: spot.x, z: spot.z };
      expect(Math.hypot(spot.x - sled.x, spot.z - sled.z)).toBeLessThan(T.SLED_TOP * 0.35);
    }
    expect(seen).toBeGreaterThan(50);
    expect(worst).toBeLessThan(T.SLED_TOP * DT * 1.8);

    const two = ready('mitfahrer');
    const q = two.state.sleds.find((r) => r.riders.includes(1))!;
    q.riders = [...q.riders].reverse();
    const { view } = two.frameFor('b');
    const g = new Predictor();
    g.sent(1);
    g.correct({ map, walls: [] }, view.own.find((f) => f.id === 1)!, [1, 0], view.sleds);
    expect(g.ride()).toBeNull();
    expect(g.spot()).toBeNull();
  });
});

describe('Schlitten: Bild und Bots', () => {
  it('der Gast sieht Fahrende auf ihrem Schlitten', () => {
    const host = RoundHost.create({ ...DEFAULT_SETUP, squadSize: 2 }, [{ id: 'a', name: 'Ada' }], 'bild');
    while (host.state.phase !== 'flight') host.step();
    stage(host.state, 0, 'zuzweit');
    const store = new ClientStore();
    store.apply(host.frameFor('a').view, 0);
    expect([...store.actors.values()].filter((o) => o.ride)).toHaveLength(2);
  });

  it('Bots steigen auf, kommen voran und wieder herunter', () => {
    const map = mapById('uracher-kessel')!;
    let rides = 0;
    let far = 0;
    for (const seed of ['lauf-4-0', 'lauf-4-1', 'lauf-4-2']) {
      const s = createRound({ seed, squadSize: 4, slots: 16, map, botLevel: 'mittel' });
      const bots = createBots(s);
      const from = new Map<number, { x: number; z: number }>();
      for (let i = 0; i < 9 * 60 * TICK_HZ && s.phase !== 'over'; i += 1) {
        stepRound(s, botInputs(s, bots));
        for (const f of s.figures) {
          const at = from.get(f.id);
          if (f.sled >= 0 && !at) from.set(f.id, { x: f.x, z: f.z });
          else if (f.sled < 0 && at) {
            from.delete(f.id);
            rides += 1;
            far = Math.max(far, Math.hypot(f.x - at.x, f.z - at.z));
          }
        }
        for (const q of s.sleds) if (q.riders.length > SLEDS[q.kind].seats) throw new Error('zu viele auf dem Schlitten');
      }
    }
    expect(rides).toBeGreaterThan(0);
    expect(far).toBeGreaterThan(100);
  }, 60_000);
});
