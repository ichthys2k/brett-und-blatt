import { describe, expect, it } from 'vitest';
import {
  EMPTY_WAYPOINTS,
  FULL_SCALE_MAX,
  FULL_SCALE_MIN,
  WAYPOINT_MAX,
  WAYPOINT_WORLDS_MAX,
  activateWaypoint,
  addWaypoint,
  fullHit,
  fullPan,
  fullToScreen,
  fullToWorld,
  fullVisibleRegions,
  fullZoomAt,
  parseFullFilter,
  parseWaypointBook,
  removeWaypoint,
  updateWaypoint,
  waypointLabel,
  withWaypointWorld,
  type WaypointSet,
} from '../src/light';

const filled = (n: number): WaypointSet => {
  let set = EMPTY_WAYPOINTS;
  for (let i = 0; i < n; i += 1) set = addWaypoint(set, i, 0 - i, `w${i}`)?.set ?? set;
  return set;
};

describe('Wegpunkte', () => {
  it('legt an, benennt aus der Liste, zählt gleiche Namen durch und löscht', () => {
    let set = filled(2);
    expect(set.active).toBe('w1');
    expect(set.points[0]!.color).not.toBe(set.points[1]!.color);
    expect(set.points.map((p) => waypointLabel(set.points, p))).toEqual(['Merker 1', 'Merker 2']);
    set = updateWaypoint(set, 'w0', { name: 'mine', symbol: 'berg', color: 'blau' });
    expect(waypointLabel(set.points, set.points[0]!)).toBe('Mine');
    expect(activateWaypoint(set, 'gibtsnicht').active).toBeNull();
    expect(removeWaypoint(set, 'w1')).toEqual({ points: [set.points[0]], active: null });
  });

  it('begrenzt die Liste und die Zahl der Welten', () => {
    const full = filled(WAYPOINT_MAX + 3);
    expect(full.points).toHaveLength(WAYPOINT_MAX);
    expect(addWaypoint(full, 0, 0, 'zu-viel')).toBeNull();
    let book: Record<string, WaypointSet> = {};
    for (let i = 0; i < WAYPOINT_WORLDS_MAX + 2; i += 1) book = withWaypointWorld(book, `welt-${i}`, filled(1));
    expect(Object.keys(book)).toHaveLength(WAYPOINT_WORLDS_MAX);
    expect(book['welt-0']).toBeUndefined();
    expect(withWaypointWorld(book, 'welt-5', EMPTY_WAYPOINTS)['welt-5']).toBeUndefined();
  });

  it('nimmt aus dem Speicher nur bekannte Namen, Zeichen und Farben (kein Freitext)', () => {
    const good = filled(1).points[0]!;
    const raw = JSON.stringify({ a: { points: [good, { ...good, id: 'x', name: 'frei erfunden' }, { ...good, id: 'y', color: '#000' }, { ...good, id: 'z', x: 'nein' }], active: 'x' } });
    expect(parseWaypointBook(raw).a).toEqual({ points: [good], active: null });
    expect(parseWaypointBook('kaputt')).toEqual({});
    expect(parseFullFilter('["tiere","quatsch"]')).toEqual(['tiere']);
    expect(parseFullFilter(null)).toEqual([]);
  });
});

describe('Ausschnitt der großen Karte', () => {
  const view = { x: 10, z: -20, scale: 2 };

  it('rechnet hin und zurück und verschiebt mit dem Finger', () => {
    const at = fullToScreen(view, 800, 600, 30, -10);
    expect(at).toEqual({ x: 440, y: 320 });
    expect(fullToWorld(view, 800, 600, at.x, at.y)).toEqual({ x: 30, z: -10 });
    expect(fullPan(view, 100, -40)).toEqual({ x: -40, z: 0, scale: 2 });
  });

  it('zoomt um den Zeiger und bleibt in den Grenzen', () => {
    const next = fullZoomAt(view, 800, 600, 700, 100, 2);
    const before = fullToWorld(view, 800, 600, 700, 100);
    const after = fullToWorld(next, 800, 600, 700, 100);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.z).toBeCloseTo(before.z);
    expect(fullZoomAt(view, 800, 600, 0, 0, 1000).scale).toBe(FULL_SCALE_MAX);
    expect(fullZoomAt(view, 800, 600, 0, 0, 0.001).scale).toBe(FULL_SCALE_MIN);
  });

  it('nennt nur sichtbare Regionen, die nächsten zuerst, auch im Negativen', () => {
    const regions = fullVisibleRegions({ x: 0, z: 0, scale: 4 }, 800, 600);
    expect(regions).toHaveLength(4);
    expect(regions).toContainEqual([-1, -1]);
    expect(fullVisibleRegions({ x: 640, z: 128, scale: 4 }, 800, 400)).toEqual([[2, 0]]);
  });

  it('trifft Zeichen in Bildschirmpunkten, nicht in Blöcken', () => {
    const marks = [{ x: 0, z: 0 }, { x: 8, z: 0 }];
    expect(fullHit(marks, { x: 0, z: 0, scale: 4 }, 7, 0, 22)).toBe(marks[1]);
    expect(fullHit(marks, { x: 0, z: 0, scale: 20 }, 4, 0, 22)).toBeNull();
  });
});
