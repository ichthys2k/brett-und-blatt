import { describe, expect, it } from 'vitest';
import { PinchTracker } from '../src/input/pinch';
import { ORBIT_DEFAULT, ORBIT_ELEVATION_MAX, ORBIT_ELEVATION_MIN, ORBIT_MAX, ORBIT_MIN_THIRD, clampElevation, cycleOrbit, orbitCamera, zoomOrbit } from '../src/light/orbitCamera';
import { MAX_LOOK_PITCH, MIN_LOOK_PITCH } from '../src/light/inputMath';

describe('Kamera wie bei Roblox', () => {
  it('zoomt bis in die Ich-Ansicht und wieder heraus', () => {
    let d = ORBIT_DEFAULT;
    for (let i = 0; i < 40; i++) d = zoomOrbit(d, -1);
    expect(d).toBe(0);
    expect(zoomOrbit(0, -1)).toBe(0);
    expect(zoomOrbit(0, 1)).toBe(ORBIT_MIN_THIRD);
    for (let i = 0; i < 40; i++) d = zoomOrbit(d, 1);
    expect(d).toBe(ORBIT_MAX);
  });

  it('schaltet die drei Stufen reihum', () => {
    expect(cycleOrbit(0)).toBe(ORBIT_DEFAULT);
    expect(cycleOrbit(ORBIT_DEFAULT)).toBeGreaterThan(ORBIT_DEFAULT);
    expect(cycleOrbit(ORBIT_MAX)).toBe(0);
  });

  it('sitzt in der Ich-Ansicht auf Augenhöhe und blickt, wohin yaw und Neigung zeigen', () => {
    const k = orbitCamera({ feet: [0, 0, 0], yaw: 0, elevation: -0.5, distance: 0 });
    expect(k.position).toEqual([0, 1.6, 0]);
    expect(k.target[1]).toBeGreaterThan(k.position[1]);
    expect(k.target[2]).toBeLessThan(0);
    expect(k.hideFigure).toBe(true);
  });

  it('steht hinter der Figur, rückt vor Wänden näher und bleibt über dem Boden', () => {
    const frei = orbitCamera({ feet: [0, 0, 0], yaw: 0, elevation: 0.35, distance: ORBIT_DEFAULT });
    expect(frei.position[2]).toBeGreaterThan(9);
    expect(frei.hideFigure).toBe(false);
    const wand = orbitCamera({ feet: [0, 0, 0], yaw: 0, elevation: 0.35, distance: ORBIT_DEFAULT, blocked: (_x, z) => z > 4 });
    expect(wand.position[2]).toBeLessThan(4);
    // Niedrige Stände, über die der Sehstrahl hinweggeht, stören nicht.
    const niedrig = orbitCamera({ feet: [0, 0, 0], yaw: 0, elevation: 0.35, distance: ORBIT_DEFAULT, blocked: (_x, z, y) => z > 4 && y < 2 });
    expect(niedrig.position).toEqual(frei.position);
    const tief = orbitCamera({ feet: [0, 0, 0], yaw: 0, elevation: -0.8, distance: ORBIT_DEFAULT, ground: () => 0 });
    expect(tief.position[1]).toBeGreaterThanOrEqual(0.5);
    expect(tief.target[1]).toBeGreaterThan(tief.position[1]);
  });

  it('hält die Neigung im Bereich des Eingabeverwalters', () => {
    expect(clampElevation(9)).toBe(ORBIT_ELEVATION_MAX);
    expect(clampElevation(-9)).toBe(ORBIT_ELEVATION_MIN);
    expect(ORBIT_ELEVATION_MAX - 0.35).toBeLessThanOrEqual(-MIN_LOOK_PITCH);
    expect(0.35 - ORBIT_ELEVATION_MIN).toBeLessThanOrEqual(MAX_LOOK_PITCH);
  });

  it('rechnet zwei Finger in Zoomschritte um', () => {
    const p = new PinchTracker();
    p.down(1, 0, 0);
    expect(p.move(1, 10, 0)).toBe(0);
    p.down(2, 110, 0);
    expect(p.move(2, 210, 0)).toBeLessThan(0); // Finger auseinander = heran
    expect(p.move(2, 60, 0)).toBeGreaterThan(0);
    p.up(2);
    expect(p.active).toBe(false);
  });
});
