import { beforeAll, describe, expect, it } from 'vitest';

import { PARCOURS } from '../src/bau/saetze';
import { ACHALM, LICHTENSTEIN, URACHER_KESSEL } from '../src/karten';
import { arena } from '../src/karten/arena';
import { GRAUKARTE_1KM, aloft, buildingsOf, floorAt, perchAt, withBuilding, type MapSpec } from '../src/map';
import { moveStep, type MoveWorld } from '../src/sim';
import type { Figure, FigureInput } from '../src/types';
import { loadAchalm, loadLichtenstein, loadUrach } from './hoehen';

/* Jeder Weg nach oben wird hier wirklich gegangen: mit denselben Schritten wie in der Runde, nur mit Eingaben. */

const FLAT: MapSpec = { id: 'parcourswiese', size: 200, places: [], obstacles: [], campfires: [], trees: [] };

const figure = (x: number, z: number, by = 'p'): Figure => ({
  id: 0, by, squad: 0, state: 'up', x, y: 0, z, yaw: 0, warmth: 100, clothing: 0, balls: 3, bar: [null, null, null, null, null, null], gear: -1, ammo: -1, shield: -1,
  cooldown: 0, catchT: 0, catchCooldown: 0, dazeT: 0, slowT: 0, springT: 0, gliderT: 0, coldT: 0, snowT: 0, thaw: null, glide: null, using: null, packT: 0, redeemT: 0, pingT: 0, caps: [], sled: -1,
} as unknown as Figure);

const DIRS = { n: { x: 0, z: -1 }, s: { x: 0, z: 1 }, o: { x: 1, z: 0 }, w: { x: -1, z: 0 } } as const;

/** Läuft zu einem Punkt und springt dabei, sooft es die Wege verlangen; `true`, wenn die Figur dort mindestens in Höhe `y` steht. */
function go(world: MoveWorld, f: Figure, x: number, z: number, y: number, how: { jump?: boolean; hop: number }, steps = 140): boolean {
  for (let i = 0; i < steps; i += 1) {
    const [dx, dz] = [x - f.x, z - f.z];
    const d = Math.hypot(dx, dz);
    if (d < 0.35 && !f.motion?.air && Math.abs(f.y - y) < 0.3) return true;
    const input: FigureInput = { move: d > 0.25 ? { x: dx / d, z: dz / d } : undefined };
    if (how.jump) {
      if (!f.motion?.air && i % 8 === 0) how.hop += 1;
      input.hop = how.hop;
      input.jumpHeld = true;
    }
    moveStep(world, f, input);
  }
  return false;
}

describe('Parcours', () => {
  const geruest = withBuilding(FLAT, 'geruest', 0, 0);
  const turm = withBuilding(FLAT, 'sprungturm', 0, 0);

  it('Gerüst: drei Stufen hinauf und über den Balken zum Ausguck', () => {
    const world: MoveWorld = { map: geruest, walls: [] };
    const f = figure(-2.8, 5.5);
    const how = { jump: true, hop: 0 };
    expect(go(world, f, -2.8, 2.8, 1.2, how), `Stufe 1: ${f.y}`).toBe(true);
    expect(go(world, f, -2.8, 0.4, 2.8, how), `Stufe 2: ${f.y}`).toBe(true);
    expect(go(world, f, -2.8, -2.1, 4.6, how), `Stufe 3: ${f.y}`).toBe(true);
    expect(go(world, f, 2.8, -2.1, 4.6, { hop: how.hop }), `Balken: ${f.x} ${f.y}`).toBe(true);
  });

  it('Gerüst: auch über die Leiter an der Rückseite', () => {
    const world: MoveWorld = { map: geruest, walls: [] };
    const f = figure(-2.8, -5.5);
    expect(go(world, f, -2.8, -2.4, 4.6, { hop: 0 }, 160), `${f.y} ${f.z}`).toBe(true);
  });

  it('Sprungturm: die Sprungfeder wirft aufs Podest, von dort geht es zur hohen Wand', () => {
    const world: MoveWorld = { map: turm, walls: [] };
    const f = figure(-2.6, 4.5);
    expect(go(world, f, -2.6, -0.6, 3.4, { hop: 0 }), `Podest: ${f.y} ${f.z}`).toBe(true);
    const how = { jump: true, hop: 0 };
    expect(go(world, f, 2.2, -2.8, 4.4, how), `Wand: ${f.x} ${f.y}`).toBe(true);
  });

  it('Sprungturm: an der Laufwand kommt man auch vom Boden hinauf', () => {
    const world: MoveWorld = { map: turm, walls: [] };
    const f = figure(2.2, 2);
    expect(go(world, f, 2.2, -2.8, 4.4, { jump: true, hop: 0 }), `${f.y} ${f.z}`).toBe(true);
  });

  it('Bots federn und klettern nicht', () => {
    const f = figure(-2.6, 4.5, '');
    go({ map: turm, walls: [] }, f, -2.6, -0.6, 3.4, { hop: 0 }, 60);
    expect(f.y).toBeLessThan(0.5);
  });

  it('gilt oben als unerreichbar für Bots und als kein Landeplatz', () => {
    expect(aloft(geruest, 2.8, 4.6, -2.1)).toBe(true);
    expect(aloft(geruest, 2.8, 0, -2.1)).toBe(false);
    expect(perchAt(geruest, -2.8, -2.1)).toBeNull();
  });
});

describe('Parcours auf den Karten', () => {
  beforeAll(async () => { await loadUrach(); await loadAchalm(); await loadLichtenstein(); });

  it('steht auf jeder Karte, beide Sorten, und die Funde oben liegen auf den Bauteilen', () => {
    const counts: string[] = [];
    for (const map of [URACHER_KESSEL, ACHALM, LICHTENSTEIN, GRAUKARTE_1KM, arena().map]) {
      const courses = buildingsOf(map).filter((b) => (PARCOURS as readonly string[]).includes(b.kit));
      counts.push(`${map.id}: ${courses.length}`);
      expect(new Set(courses.map((b) => b.kit)).size, map.id).toBeGreaterThan(1);
      for (const b of courses) for (const l of b.loot) expect(floorAt(map, l.x, l.z, l.y), `${map.id} ${b.place}`).toBeCloseTo(l.y, 2);
    }
    console.log(counts.join(', '));
  });
});
