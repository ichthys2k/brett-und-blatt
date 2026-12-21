import { FLAG_REMEMBERED, unpackActors, unpackGrid, type RosterEntry } from '@brett-und-blatt/strategie/light';
import { describe, expect, it } from 'vitest';
import { ACTOR_KINDS, BUILDING_KINDS, UNIT_KINDS, landGame, type LandState } from '../src/rules';
import { makeBuilding, makeUnit } from '../src/sim';
import { refreshVision, runtimeOf, seen } from '../src/state';
import { canPlace, snapBuilding } from '../src/view';

const me = (id: string, team: 1 | 2): RosterEntry => ({ id, name: id, team, pick: '' });
const both = [me('a', 1), me('b', 2)];
const run = (s: LandState, seconds: number): void => {
  for (let i = 0; i < seconds * 20 && !s.over; i += 1) landGame.tick(s, 1 / 20);
};
const size = (v: unknown): number => JSON.stringify(v).length;

/** Volle Karte: je Team 60 Bauern und 26 Gebäude, alles sichtbar, mit Ketten. */
function crowded(): LandState {
  const s = landGame.create({ minutes: 12, bots: 'schwer', land: 'wiese' }, both, 'voll');
  const { land, map } = runtimeOf(s);
  s.vision.forEach((v) => v.fill(1));
  for (const team of [1, 2] as const) {
    let n = 1;
    for (let z = -29; z < 30 && n < 26; z += 1) for (let x = -29; x < 30 && n < 26; x += 1) {
      if (team === 1 ? x > 0 : x < 0) continue;
      const kind = 1 + (n % 5);
      const [bx, bz] = snapBuilding(BUILDING_KINDS[kind]!, x, z);
      if (!canPlace(land, BUILDING_KINDS[kind]!, bx, bz, map.blocked, null, team)) continue;
      const b = makeBuilding(s, team, kind, bx, bz, 1);
      if (kind === 3) b.jobs = Array.from({ length: 5 }, () => ({ k: 2, left: 9.5, on: false }));
      if (kind === 3) b.rally = { x: -12.3, z: 14.7, t: 0 };
      n += 1;
    }
    expect(n).toBe(26);
    for (let k = 0; k < 54; k += 1) makeUnit(s, team, k % 6 === 5 ? 3 : k % 6, (team === 1 ? -1 : 1) * (4 + (k % 9)), -14 + Math.floor(k / 9) * 3);
    const u = s.units.filter((o) => o.team === team).map((o) => o.id);
    for (let k = 0; k < 6; k += 1) landGame.command(s, team === 1 ? 'a' : 'b', { c: 'advance', u, x: -20 + k * 7, z: 11.3, q: k > 0 });
  }
  return s;
}

describe('Rahmen', () => {
  it('zeigen nur, was das Team sieht', () => {
    const s = landGame.create({ minutes: 6, bots: 'mittel', land: 'strand' }, [], 'nebel');
    let hidden = 0;
    let remembered = 0;
    for (let k = 0; k < 30; k += 1) {
      run(s, 8);
      s.people = [{ id: 'a', team: 1 }, { id: 'b', team: 2 }];
      for (const [id, team] of [['a', 1], ['b', 2]] as const) {
        const f = landGame.frame(s, id, k);
        expect(landGame.validFrame(JSON.parse(JSON.stringify(f)))).toBe(true);
        expect(f.team).toBe(team);
        const rows = unpackActors(f.a)!;
        const ids = new Set(rows.map((r) => r.id));
        expect(ids.size).toBe(rows.length);
        for (const u of s.units) {
          const visible = u.team === team || seen(s, team, u.x, u.z);
          expect(ids.has(u.id)).toBe(visible);
          if (!visible) hidden += 1;
        }
        for (const r of rows) if (r.kind >= UNIT_KINDS.length && r.kind < ACTOR_KINDS.length - 2 && r.flags & FLAG_REMEMBERED) remembered += 1;
        // Farbe unter dem Nebel „unbekannt“ bleibt verborgen.
        const part = new Uint8Array(1024);
        expect(unpackGrid(f.g.d, part)).toBe(true);
        part.forEach((v, i) => {
          if (v && !s.vision[team - 1]![f.g.i * 1024 + i]) throw new Error('Boden im Unbekannten verraten');
        });
      }
      s.people = [];
      if (s.over) break;
    }
    expect(hidden).toBeGreaterThan(100);
    expect(remembered).toBeGreaterThan(3);
  });

  it('bleiben auch auf voller Karte unter 7000 Zeichen, der Stand ebenso', () => {
    const s = crowded();
    refreshVision(s);
    s.vision.forEach((v) => v.fill(2));
    for (let k = 0; k < 40; k += 1) landGame.tick(s, 1 / 20);
    s.vision.forEach((v) => v.fill(2));
    for (const id of ['a', 'b']) for (const n of [0, 1, 3, 12]) {
      const f = landGame.frame(s, id, n);
      expect(size(f)).toBeLessThan(7000);
      expect(landGame.validFrame(f)).toBe(true);
    }
    expect(size(landGame.save(s))).toBeLessThan(7000);
  });

  it('kaputte Rahmen fallen durch', () => {
    const f = landGame.frame(landGame.create(landGame.defaultOptions, both, 'x'), 'a', 1);
    for (const bad of [null, 5, {}, { ...f, team: 3 }, { ...f, v: [1] }, { ...f, g: { i: 9, d: '' } }, { ...f, u: [['x']] }, { ...f, over: { winner: 7, why: 'flaeche' } }]) expect(landGame.validFrame(bad)).toBe(false);
  });
});

describe('Befehle', () => {
  it('Unsinn wird abgelehnt', () => {
    const bad: unknown[] = [
      null, 'go', {}, { c: 'x' }, { c: 'go', u: [], x: 0, z: 0 }, { c: 'go', u: [1], x: NaN, z: 0 }, { c: 'go', u: [1], x: 999, z: 0 }, { c: 'go', u: Array.from({ length: 81 }, (_, i) => i + 1), x: 0, z: 0 }, { c: 'go', u: [1], x: 0, z: 0, f: 'stern' }, { c: 'go', u: [1.5], x: 0, z: 0 },
      { c: 'use', u: [1] }, { c: 'build', u: [1], b: 'turm', x: 0, z: 0 }, { c: 'train', id: 101, k: 'drache' }, { c: 'train', id: 101, k: 'bauer', n: 99 }, { c: 'upgrade', id: 101, k: 'x' }, { c: 'cancel', id: 101, n: 9 }, { c: 'gather', u: [1], k: 'gold' }, { c: 'ability', u: [1], a: 'x', x: 0, z: 0 },
      { c: 'rally', id: 101, x: 0 }, { c: 'ping', k: 'x', x: 0, z: 0 }, { c: 'phrase', i: 99 }, { c: 'phrase', i: 'hallo' },
    ];
    for (const c of bad) expect(landGame.validCommand(c)).toBe(false);
  });

  it('fremde Figuren, Unbekannte und Zuschauer bewirken nichts', () => {
    const s = landGame.create(landGame.defaultOptions, both, 'recht');
    const foe = s.units.filter((u) => u.team === 2);
    const before = JSON.stringify(foe.map((u) => u.orders));
    landGame.command(s, 'a', { c: 'stop', u: foe.map((u) => u.id) });
    landGame.command(s, 'fremd', { c: 'stop', u: foe.map((u) => u.id) });
    expect(JSON.stringify(foe.map((u) => u.orders))).toBe(before);
  });

  it('Zeichen und Sätze gehen nur ans eigene Team und sind begrenzt', () => {
    const s = landGame.create(landGame.defaultOptions, [...both, me('c', 1)], 'reden');
    for (let k = 0; k < 9; k += 1) landGame.command(s, 'c', k % 2 ? { c: 'phrase', i: 2 } : { c: 'ping', k: 'hilfe', x: 3, z: 4 });
    const f = landGame.frame(s, 'a', 1);
    expect(f.p).toHaveLength(2);
    expect(f.h).toHaveLength(2);
    expect(f.p[0]!.slice(1)).toEqual([2, 30, 40, 2]);
    expect(f.h[0]!.slice(1)).toEqual([2, 2]);
    expect(landGame.frame(s, 'b', 1).p).toEqual([]);
    run(s, 7);
    expect(landGame.frame(s, 'a', 1).p).toEqual([]);
  });
});

describe('Übergabe', () => {
  it('der Stand übersteht Sichern und Laden', () => {
    const s = landGame.create({ minutes: 12, bots: 'schwer', land: 'herbst' }, [], 'stab');
    run(s, 260);
    const save = JSON.parse(JSON.stringify(landGame.save(s)));
    expect(size(save)).toBeLessThan(7000);
    const t = landGame.load(save, both)!;
    expect(t).not.toBeNull();
    expect(t.time).toBeCloseTo(s.time, 1);
    expect([...t.ground]).toEqual([...s.ground]);
    expect(t.area).toEqual(s.area);
    expect(t.units.map((u) => [u.id, u.team, u.kind, u.wet, u.load])).toEqual(s.units.map((u) => [u.id, u.team, u.kind, u.wet, u.load]));
    s.units.forEach((u, i) => expect(Math.hypot(u.x - t.units[i]!.x, u.z - t.units[i]!.z)).toBeLessThan(0.01));
    expect(t.buildings.map((b) => [b.id, b.team, b.kind, b.x, b.z, b.jobs.map((j) => j.k)])).toEqual(s.buildings.map((b) => [b.id, b.team, b.kind, b.x, b.z, b.jobs.map((j) => j.k)]));
    expect([...runtimeOf(t).map.blocked]).toEqual([...runtimeOf(s).map.blocked]);
    expect(t.people).toHaveLength(2);
    t.people = [];
    run(t, 60);
    expect(t.units.length).toBeGreaterThanOrEqual(s.units.length);
    // Noch einmal gesichert, kommt dasselbe heraus.
    const again = landGame.load(JSON.parse(JSON.stringify(landGame.save(t))), [])!;
    expect(again.units).toHaveLength(t.units.length);
  });

  it('kaputte Stände werden abgewiesen', () => {
    const save = landGame.save(landGame.create(landGame.defaultOptions, both, 'kaputt')) as Record<string, unknown>;
    expect(landGame.load(save, both)).not.toBeNull();
    for (const bad of [null, 7, {}, { ...save, v: 2 }, { ...save, u: 'xx' }, { ...save, g: '' }, { ...save, b: '' }, { ...save, c: [1] }, { ...save, o: [5, 'x', 'y'] }, { ...save, r: 'a' }]) expect(landGame.load(bad, both)).toBeNull();
  });

  it('gleicher Samen und gleiche Befehle ergeben denselben Stand', () => {
    const play = (): string => {
      const s = landGame.create({ minutes: 6, bots: 'schwer', land: 'strand' }, [me('a', 1)], 'gleich');
      run(s, 40);
      landGame.command(s, 'a', { c: 'advance', u: s.units.filter((u) => u.team === 1).map((u) => u.id), x: 0, z: 0 });
      run(s, 50);
      landGame.setRoster(s, []);
      run(s, 60);
      return JSON.stringify([s.units, s.buildings, [...s.ground], s.stock, s.rng, s.serial]);
    };
    expect(play()).toBe(play());
  });
});
