import { describe, expect, it } from 'vitest';
import type { WorldItem } from '@brett-und-blatt/online';
import {
  ITEM_FLIGHT_MS,
  ITEM_MAGNET_RADIUS,
  ITEM_REST_HEIGHT,
  WorldItemsView,
  bobOf,
  copiesOf,
  lookOf,
  phaseOf,
  settleY,
  type ItemViewer,
} from '../src/light';

const floorAt0 = (_x: number, y: number) => y < 0;
const me: ItemViewer = { id: 'ich', group: null, publicWorld: true };

function item(over: Partial<WorldItem> = {}): WorldItem {
  return {
    id: 'a1',
    item: 'holz',
    count: 1,
    pos: [0.5, 0.5, 0.5],
    ownerId: 'ich',
    ownerGroup: null,
    src: 'mine',
    at: 1000,
    ownerUntil: 6000,
    partyUntil: 1000 + 270_000,
    expiresAt: 1000 + 300_000,
    ...over,
  };
}

const run = (view: WorldItemsView, now: number, player: [number, number, number] = [0.5, 0, 0.5]) =>
  view.update({ now, dt: 0.05, viewer: me, player, solid: floorAt0 });

describe('Stapelkopien', () => {
  it('1, 2-16, 17-32, 33-48, 49+', () => {
    expect([1, 2, 16, 17, 32, 33, 48, 49, 99].map(copiesOf)).toEqual([1, 2, 2, 3, 3, 4, 4, 5, 5]);
  });
});

describe('Stufen', () => {
  it('Erbeuter hell, Kreis neutral, Dritte erst spät, blass für Nicht-Berechtigte', () => {
    const it0 = item({ ownerId: 'x', ownerGroup: 'raum' });
    expect(lookOf(it0, me, 1100).right).toBe('locked');
    expect(lookOf(it0, me, 2000)).toMatchObject({ collectable: false, faded: true, ring: 'owner', mine: false });
    expect(lookOf(it0, { ...me, group: 'raum', publicWorld: false }, 7000)).toMatchObject({ right: 'circle', collectable: true, ring: 'circle', faded: false });
    expect(lookOf(it0, me, 1000 + 275_000)).toMatchObject({ right: 'third', collectable: true, ring: 'open' });
    expect(lookOf(item(), me, 2000)).toMatchObject({ right: 'owner', mine: true, ring: 'owner' });
  });
  it('blinkt nur in den letzten 2 s vor dem Verfall', () => {
    const i = item();
    expect([1000 + 200_000, 1000 + 298_000 - 1].every((t) => !lookOf(i, me, t).blinkHidden)).toBe(true);
    const phases = [0, 140, 280, 420].map((d) => lookOf(i, me, 1000 + 298_500 + d).blinkHidden);
    expect(phases).toContain(true);
    expect(phases).toContain(false);
  });
  it('Phase ist stabil je Kennung und liegt in [0,1)', () => {
    expect(phaseOf('a1')).toBe(phaseOf('a1'));
    expect(phaseOf('a1')).not.toBe(phaseOf('b2'));
    expect(bobOf('a1', 0).yaw).not.toBe(bobOf('a1', 1000).yaw);
  });
});

describe('Fall', () => {
  it('fällt bis zur nächsten festen Zelle, steigt aus Festem heraus', () => {
    expect(settleY(0.5, 10.2, 0.5, floorAt0)).toBe(0);
    expect(settleY(0.5, -1.5, 0.5, floorAt0)).toBe(0);
    expect(settleY(0.5, 5, 0.5, (_x, y) => y === 2 || y < 0)).toBe(3);
  });
  it('die Anzeige sinkt und ruht dann auf der Ruhehöhe', () => {
    const v = new WorldItemsView();
    v.receive({ now: 1000, appear: [item({ pos: [5.5, 6, 5.5], ownerId: 'x' })] }, 1000);
    for (let t = 0; t < 40; t += 1) run(v, 1000 + t * 50, [50, 0, 50]);
    expect(v.get('a1')!.y).toBeCloseTo(ITEM_REST_HEIGHT, 5);
  });
});

describe('Magnet, Aufheben, Buchen', () => {
  it('zieht nur Berechtigte im Radius an; nach dem Flug geht genau eine Anfrage hinaus', () => {
    const v = new WorldItemsView(() => 0.5);
    v.receive({ now: 1000, appear: [item({ id: 'near', pos: [1.5, 0.5, 0.5] }), item({ id: 'far', pos: [20, 0.5, 0.5] }), item({ id: 'fremd', ownerId: 'x', pos: [0.5, 0.5, 1.5] })] }, 1000);
    run(v, 2000);
    expect(v.get('near')!.flight).not.toBeNull();
    expect(v.get('far')!.flight).toBeNull();
    expect(v.get('fremd')!.flight).toBeNull();
    expect(run(v, 2000 + ITEM_FLIGHT_MS - 10)).toHaveLength(0);
    const reqs = run(v, 2000 + ITEM_FLIGHT_MS + 5);
    expect(reqs).toHaveLength(1);
    expect(reqs[0]!.id).toBe('near');
    expect(run(v, 2000 + ITEM_FLIGHT_MS + 400)).toHaveLength(0);
    expect(ITEM_MAGNET_RADIUS).toBe(3);
  });
  it('eigene Würfe: 2 s Sperre und erst wieder aufnehmen, wenn der Werfer den Radius verlassen hat', () => {
    const v = new WorldItemsView(() => 0.5);
    v.selfId = 'ich';
    v.receive({ now: 1000, appear: [item({ id: 'wurf', src: 'drop', pos: [1.5, 0.5, 0.5] }), item({ id: 'fund', src: 'mine', pos: [1.5, 0.5, 1.5] })] }, 1000);
    run(v, 2000);
    expect(v.get('fund')!.flight).not.toBeNull(); // andere Beute fliegt sofort
    run(v, 2900);
    expect(v.get('wurf')!.flight).toBeNull(); // Sperre
    run(v, 3100);
    expect(v.get('wurf')!.flight).toBeNull(); // nach der Sperre, aber noch im Radius: bleibt liegen
    run(v, 3200, [40, 0, 0.5]);
    run(v, 3300);
    expect(v.get('wurf')!.flight).not.toBeNull(); // verlassen und zurück: wieder aufnehmen
  });

  it('bucht erst bei ok, nie bei repeat, nie bei unbekannter op', () => {
    const v = new WorldItemsView();
    v.receive({ now: 1000, appear: [item()] }, 1000);
    run(v, 2000);
    const [req] = run(v, 2000 + ITEM_FLIGHT_MS + 5);
    expect(v.receive({ now: 3000, result: { op: 'fremdeop', ok: true, id: 'a1', item: 'holz', count: 1 } }, 3000).booked).toEqual([]);
    const r = v.receive({ now: 3000, result: { op: req!.op, ok: true, id: 'a1', item: 'holz', count: 1 } }, 3000);
    expect(r.booked).toEqual([{ id: 'a1', item: 'holz', count: 1 }]);
    expect(v.get('a1')).toBeUndefined();
    expect(v.receive({ now: 3100, result: { op: req!.op, ok: true, id: 'a1', item: 'holz', count: 1, repeat: true } }, 3100).booked).toEqual([]);
  });
  it('locked versucht es kurz darauf noch einmal, notYours pausiert länger', () => {
    const v = new WorldItemsView();
    v.receive({ now: 1000, appear: [item()] }, 1000);
    run(v, 2000);
    const [req] = run(v, 2000 + ITEM_FLIGHT_MS + 5);
    const t = 2400;
    v.receive({ now: t, result: { op: req!.op, ok: false, id: 'a1', why: 'locked' } }, t);
    expect(v.get('a1')!.flight).toBeNull();
    run(v, t + 100);
    expect(v.get('a1')!.flight).toBeNull();
    run(v, t + 700);
    expect(v.get('a1')!.flight).not.toBeNull();
  });
  it('full ersetzt die Liste, gone entfernt, Serveruhr wird abgeglichen', () => {
    const v = new WorldItemsView();
    v.receive({ now: 50_000, full: true, appear: [item({ id: 'a' }), item({ id: 'b' })] }, 1000);
    expect(v.size).toBe(2);
    expect(v.serverNow(2000)).toBe(51_000);
    v.receive({ now: 50_500, gone: [{ id: 'a', why: 'picked' }] }, 1500);
    expect(v.list().map((e) => e.data.id)).toEqual(['b']);
    v.receive({ now: 51_000, full: true, appear: [item({ id: 'c' })] }, 2000);
    expect(v.list().map((e) => e.data.id)).toEqual(['c']);
  });
});

describe('Darstellung (InstancedMesh)', () => {
  it('wenige Zeichenaufrufe: ein Aufruf je Art plus einer für die Ringe; Stapel als Kopien', async () => {
    const { WorldItemsFx } = await import('../src/items/WorldItemsFx');
    const view = new WorldItemsView();
    const items: WorldItem[] = [];
    for (let i = 0; i < 120; i += 1) items.push(item({ id: `i${i}`, item: i % 3 === 0 ? 'holz' : i % 3 === 1 ? 'stein' : 'erde', count: i === 0 ? 60 : 1, pos: [(i % 10) * 0.9, 0.5, Math.floor(i / 10) * 0.9], ownerId: i % 2 ? 'x' : 'ich', ownerGroup: null }));
    view.receive({ now: 1000, appear: items }, 1000);
    const fx = new WorldItemsFx({ colorOf: () => '#8a6a48', ownerColorOf: () => '#e2574c' });
    view.update({ now: 1100, dt: 0.1, viewer: me, player: [20, 0, 20], solid: floorAt0 });
    fx.update(view, me, 1100, [5, 0, 5]);
    expect(fx.stats.items).toBe(120);
    // 119 einzelne + ein Stapel von 60 (5 Kopien) = 124 Würfel, dazu 120 Ringe
    expect(fx.stats.instances).toBe(124 + 120);
    expect(fx.stats.calls).toBeLessThanOrEqual(4);
    fx.dispose();
  });
});
