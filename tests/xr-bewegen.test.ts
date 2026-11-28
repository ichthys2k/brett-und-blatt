/** VR-Taverne T2 (#909): Bewegen mit Kollision, Drehen um den Kopf, Teleport, Sticks. */
import { describe, expect, it } from 'vitest';
import { BODY_RADIUS, SEAT_VIEW, SNAP_TURN, SnapTurner, WALK_SPEED, blocked, deadzone, obstacles, resolve, step, teleportArc, teleportOk, turnAbout } from '../apps/xr/src/locomotion';
import { FIREPLACE, GAME_TABLE, ROOM, beforeFireplace } from '../apps/xr/src/world';

describe('Bewegen in der Taverne (T2)', () => {
  it('der eigene Platz ist frei, die Mitte des Spieltischs nicht', () => {
    expect(blocked(SEAT_VIEW.x, SEAT_VIEW.z)).toBe(false);
    expect(blocked(GAME_TABLE.center[0], GAME_TABLE.center[2])).toBe(true);
    expect(blocked(ROOM.halfX, 0)).toBe(true);
  });

  it('geradeaus gehen: eine Sekunde nach vorn = Gehgeschwindigkeit nach −z', () => {
    const [x, z] = step(0.5, 3, 0, { forward: 1, side: 0 }, 1);
    expect(x).toBeCloseTo(0.5, 6);
    expect(z).toBeCloseTo(3 - WALK_SPEED, 6);
  });

  it('seitlich und gedreht: rechts ist +x, nach 90° Linksdrehung ist vorn −x', () => {
    expect(step(0, 3, 0, { forward: 0, side: 1 }, 0.5)[0]).toBeCloseTo(WALK_SPEED / 2, 6);
    expect(step(0, 3, Math.PI / 2, { forward: 1, side: 0 }, 0.5)[0]).toBeCloseTo(-WALK_SPEED / 2, 6);
  });

  it('schräg ist nicht schneller als geradeaus', () => {
    const [x, z] = step(0, 3, 0, { forward: 1, side: 1 }, 1);
    expect(Math.hypot(x, z - 3)).toBeCloseTo(WALK_SPEED, 6);
  });

  it('gegen die Wand: man bleibt im Raum und gleitet an ihr entlang', () => {
    let x = 0;
    let z = 3.0;
    for (let i = 0; i < 100; i += 1) [x, z] = step(x, z, Math.PI / 4, { forward: 1, side: 0 }, 0.05);
    expect(x).toBeGreaterThanOrEqual(-ROOM.halfX + BODY_RADIUS - 1e-9);
    expect(blocked(x, z)).toBe(false);
  });

  it('durch den Spieltisch kommt man nicht, man gleitet drumherum', () => {
    let x = 0.05;
    let z = 0.5;
    for (let i = 0; i < 60; i += 1) [x, z] = step(x, z, 0, { forward: 1, side: 0 }, 0.05);
    const d = Math.hypot(x - GAME_TABLE.center[0], z - GAME_TABLE.center[2]);
    expect(d).toBeGreaterThanOrEqual(GAME_TABLE.radius + BODY_RADIUS - 1e-6);
  });

  it('der Kamin (schräg gedreht) hält auf', () => {
    const front = beforeFireplace(0.6);
    let [x, z] = [front[0], front[2]];
    // Blick zum Kamin (er schaut entlang seiner Drehung in den Raum) und darauf zugehen
    for (let i = 0; i < 80; i += 1) [x, z] = step(x, z, FIREPLACE.yaw, { forward: 1, side: 0 }, 0.05);
    expect(blocked(x, z)).toBe(false);
    const inside = beforeFireplace(-FIREPLACE.depth / 2);
    expect(Math.hypot(x - inside[0], z - inside[2])).toBeGreaterThan(FIREPLACE.depth / 2);
  });

  it('jede freie Stelle bleibt frei, jede belegte wird herausgeschoben', () => {
    for (let x = -3.8; x <= 3.8; x += 0.4)
      for (let z = -3.8; z <= 3.8; z += 0.4) {
        const [rx, rz] = resolve(x, z);
        expect(blocked(rx, rz, BODY_RADIUS - 1e-3), `${x.toFixed(1)},${z.toFixed(1)}`).toBe(false);
        if (!blocked(x, z)) {
          expect(rx).toBeCloseTo(x, 9);
          expect(rz).toBeCloseTo(z, 9);
        }
      }
    expect(obstacles().length).toBeGreaterThan(10);
  });

  it('Stick: Totzone und gleichmäßiger Ausschlag', () => {
    expect(deadzone(0.1)).toBe(0);
    expect(deadzone(-1)).toBe(-1);
    expect(deadzone(0.59)).toBeCloseTo(0.5, 2);
  });

  it('Drehen in Schritten: ein Schritt je Ausschlag, rechts dreht nach rechts', () => {
    const t = new SnapTurner();
    expect(t.feed(0.7)).toBeCloseTo(-SNAP_TURN);
    expect(t.feed(0.9)).toBe(0);
    expect(t.feed(0.1)).toBe(0);
    expect(t.feed(-0.8)).toBeCloseTo(SNAP_TURN);
  });

  it('Drehen um den Kopf: der Kopf bleibt stehen', () => {
    const origin = { x: 1, z: 2, yaw: 0.3 };
    const local = { x: 0.2, z: -0.1 }; // Kopf im Raum der Brille
    const world = (o: typeof origin) => ({ x: o.x + local.x * Math.cos(o.yaw) + local.z * Math.sin(o.yaw), z: o.z - local.x * Math.sin(o.yaw) + local.z * Math.cos(o.yaw) });
    const head = world(origin);
    const turned = turnAbout(origin, head, 0.7);
    const after = world(turned);
    expect(after.x).toBeCloseTo(head.x, 9);
    expect(after.z).toBeCloseTo(head.z, 9);
    expect(turned.yaw).toBeCloseTo(1.0, 9);
  });

  it('Teleport: Bogen trifft den Boden, Ziel frei und nah genug', () => {
    const arc = teleportArc([1.5, 1.2, 3.5], [0, 0.1, -1]);
    expect(arc.target).not.toBeNull();
    expect(arc.points.at(-1)![1]).toBeCloseTo(0, 9);
    expect(arc.target![1]).toBeLessThan(0);
    expect(teleportOk(arc.target, [1.5, 3.5])).toBe(true);
    expect(teleportOk([GAME_TABLE.center[0], GAME_TABLE.center[2]], [0, 1.5])).toBe(false);
    expect(teleportOk([0, -3], [0, 3.5], 6)).toBe(false);
    // Bogen aus dem Raum hinaus: kein Ziel
    expect(teleportArc([0, 1.2, 3], [0, 0.4, 1]).target).toBeNull();
  });

  it('Blick vom Platz wie bisher: leicht nach unten auf den Tisch', () => {
    expect(SEAT_VIEW.pitch).toBeLessThan(0);
    expect(SEAT_VIEW.pitch).toBeGreaterThan(-0.8);
  });
});
