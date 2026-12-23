import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { DEFAULT_SETUP, RoundHost } from '../src/net';
import { heightAt } from '../src/map';
import { LOOPS, loopLevels, stormMargin } from '../src/ui/ambience';
import { ClientStore } from '../src/ui/store';
import type { Figure } from '../src/types';
import type { SquadView } from '../src/view';
import { loadUrach } from './hoehen';

beforeAll(loadUrach);

const roster = [
  { id: 'a', name: 'Ada' },
  { id: 'b', name: 'Ben' },
];
let base: SquadView;
beforeEach(() => {
  const host = RoundHost.create({ ...DEFAULT_SETUP, squadSize: 2 }, roster, 'klang');
  for (let i = 0; i < 30; i += 1) host.step();
  base = { ...host.frameFor('a').view, phase: 'play', balls: [], others: [], items: [], sleds: [] };
});

/** Sicht mit geänderter eigener Figur (0) und Mitglied (1). */
const view = (me: Partial<Figure>, mate: Partial<Figure> = {}, more: Partial<SquadView> = {}): SquadView => ({
  ...base,
  own: base.own.map((f) => ({ ...f, state: 'up', x: base.area.x, z: base.area.z, y: 0, ...(f.id === 0 ? me : mate) })),
  ...more,
});
const sled = (v: number) => ({ id: 7, kind: 'rodel' as const, x: base.area.x, y: 0, z: base.area.z, yaw: 0, v, riders: [0] });

/** Klänge, die eine Folge von Sichten auslöst. */
function heard(...views: SquadView[]): string[] {
  const store = new ClientStore();
  const names: string[] = [];
  store.hooks.sound = (name) => void names.push(name);
  for (const v of views) store.apply(v, 0);
  return names;
}

describe('Schneegestöber: Klänge der Ereignisse', () => {
  it('spielt Einschneien, Auftauen und Landen', () => {
    expect(heard(view({}), view({ state: 'snowed' }), view({}))).toEqual(['sg-einschneien', 'sg-auftauen']);
    expect(heard(view({ state: 'gliding' }), view({}))).toEqual(['sg-landen']);
    // Landet nur das Mitglied, bleibt es still.
    expect(heard(view({}, { state: 'gliding' }), view({}))).toEqual([]);
  });

  it('spielt das Warmreiben einmal zu Beginn, nicht in jedem Rahmen', () => {
    const thaw = (t: number) => view({}, { state: 'snowed', thaw: { by: 0, t } });
    expect(heard(view({}, { state: 'snowed' }), thaw(0.1), thaw(0.2), thaw(0.3), view({}))).toEqual(['sg-warmreiben', 'sg-auftauen']);
  });

  it('spielt einen Treffer mit Wärmeverlust nur einmal und beim Fangen gar nicht', () => {
    const ball = { id: 900, kind: 'snow' as const, x: base.area.x, y: 1, z: base.area.z, vx: 0, vy: 0, vz: 0, own: false };
    const before = view({ warmth: 3 }, { x: base.area.x + 20 }, { balls: [ball] });
    expect(heard(before, view({ warmth: 2 }, { x: base.area.x + 20 }))).toEqual(['sg-treffer']);
    const balls = before.own[0]!.balls;
    expect(heard(before, view({ warmth: 3, balls: balls + 1, catchCooldown: 1 }, { x: base.area.x + 20 }))).toEqual(['stein-setzen']);
  });

  it('bremst den Schlitten hörbar beim Anhalten oder Abspringen, beides nur einmal', () => {
    const on = (v: number) => view({ sled: 7 }, {}, { sleds: [sled(v)] });
    expect(heard(on(0), on(6), on(1), on(0.1), on(0), view({}))).toEqual(['sg-schlitten-stopp', 'schritt-schnee']);
    expect(heard(on(0), on(6), view({}))).toEqual(['sg-schlitten-stopp']);
  });
});

describe('Schneegestöber: Dauerklänge', () => {
  it('lässt die Kufen nur beim Fahren gleiten, schneller ist lauter', () => {
    const at = (v: number) => loopLevels(view({ sled: 7 }, {}, { sleds: [sled(v)] }), 0)['sg-schlitten-fahrt'];
    expect(at(0)).toBe(0);
    expect(at(4)).toBeGreaterThan(0);
    expect(at(12)).toBeGreaterThan(at(4));
    expect(loopLevels(view({}, { sled: 7 }, { sleds: [sled(12)] }), 0)['sg-schlitten-fahrt']).toBe(0);
  });

  it('rauscht im Sturm laut, am Rand leiser und innen nicht', () => {
    const storm = { ...base.storm, x: base.area.x, z: base.area.z, r: 200 };
    const at = (d: number) => loopLevels(view({ x: base.area.x + d }, {}, { storm }), 0)['sg-sturm'];
    expect(stormMargin({ area: base.area, storm }, { x: base.area.x + 150, z: base.area.z })).toBeCloseTo(50);
    expect(at(0)).toBe(0);
    expect(at(180)).toBeGreaterThan(0);
    expect(at(230)).toBeGreaterThan(at(199));
  });

  it('knistert am Lagerfeuer und schweigt ab 25 m, auch hoch darüber', () => {
    const fire = base.map.campfires[0]!;
    const y = heightAt(base.map, fire.x, fire.z);
    const at = (d: number, up = 0) => loopLevels(view({ x: fire.x + d, z: fire.z, y: y + up }), 0)['sg-lagerfeuer'];
    expect(at(1)).toBeGreaterThan(at(12));
    expect(at(12)).toBeGreaterThan(0);
    expect(at(25)).toBe(0);
    expect(at(0, 40)).toBe(0);
  });

  it('verstummt an Bord, als Eule und nach der Runde', () => {
    const storm = { ...base.storm, r: 0 };
    for (const v of [view({ state: 'ship' }, {}, { storm }), view({ state: 'out' }, {}, { storm }), view({}, {}, { storm, phase: 'over' })]) expect(Object.values(loopLevels(v, 0))).toEqual([0, 0, 0]);
    expect(loopLevels(view({}, {}, { storm }), 0)['sg-sturm']).toBeGreaterThan(0);
  });

  it('führt die Lautstärken je Bild nach und schaltet alle ab', () => {
    const store = new ClientStore();
    const last = new Map<string, number>();
    store.hooks.loop = (name, volume) => void last.set(name, volume);
    store.apply(view({ sled: 7 }, {}, { sleds: [sled(8)] }), 0);
    store.step(0.2);
    expect(last.get('sg-schlitten-fahrt')).toBeGreaterThan(0);
    store.silence();
    expect([...last.values()]).toEqual(LOOPS.map(() => 0));
  });
});
