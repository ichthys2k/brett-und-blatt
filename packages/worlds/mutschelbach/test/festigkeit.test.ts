import { WorldPhysicsSimulation } from '@brett-und-blatt/physik3d';
import { placementBox } from '@brett-und-blatt/kenney3d/light';
import { describe, expect, it } from 'vitest';
import { aufbautenColliders, dachColliders, dingColliders } from '../src/festigkeit';
import { greifHorste } from '../src/greifen';
import { ankunftVon, ORTE } from '../src/orte';
import { SPAWN, STADT_R } from '../src/spec';
import { TORE } from '../src/stadt';
import { holeSpielWelt } from '../src/welt';

const welt = holeSpielWelt();
const fest = [...dachColliders(welt.teile), ...dingColliders(welt.teile, welt.blocker), ...aufbautenColliders(welt)];

/** Umschließender Kasten eines Körpers. */
function kasten(c: (typeof fest)[number]): { min: number[]; max: number[] } {
  if (c.kind === 'cuboid') return { min: c.position.map((p, k) => p - c.half[k]!), max: c.position.map((p, k) => p + c.half[k]!) };
  if (c.kind !== 'trimesh') throw new Error('unerwartet');
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  c.vertices.forEach((v, i) => {
    min[i % 3] = Math.min(min[i % 3]!, v);
    max[i % 3] = Math.max(max[i % 3]!, v);
  });
  return { min, max };
}
const kaesten = fest.map((c) => ({ id: c.id, ...kasten(c) }));

/** Körper, in denen eine stehende Figur an `(x, z)` stecken würde. */
function imWeg(x: number, z: number, radius = 0.35): string[] {
  const y = welt.relief.y(x, z);
  return kaesten.filter((k) => x > k.min[0]! - radius && x < k.max[0]! + radius && z > k.min[2]! - radius && z < k.max[2]! + radius && k.min[1]! < y + 1.7 && k.max[1]! > y + 0.45).map((k) => k.id);
}

describe('Feste Körper für Dächer und Dinge', () => {
  it('jedes Dach der Welt bekommt einen Körper', () => {
    const daecher = welt.teile.filter((t) => /(^roof)|(-roof)|^tent_/.test(t.model));
    expect(daecher.length).toBeGreaterThan(50);
    expect(dachColliders(welt.teile).length).toBe(daecher.length);
  });

  it('niemand steckt beim Ankommen in einem Körper (Start, Orte, Greifenhorste)', () => {
    const punkte: [string, number, number][] = [['start', SPAWN[0], SPAWN[1]]];
    for (const o of ORTE) punkte.push([o.id, ...ankunftVon(o.id)!]);
    for (const h of greifHorste(welt)) punkte.push([`horst-${h.id}`, h.x, h.z]);
    expect(punkte.flatMap(([name, x, z]) => imWeg(x, z).map((id) => `${name}: ${id}`))).toEqual([]);
  });

  it('die Stadttore bleiben offen', () => {
    for (const tor of TORE) {
      for (let a = -6; a <= 6; a += 0.5) {
        for (let q = -3; q <= 3; q += 1) {
          const [x, z] = tor.seite === 'o' || tor.seite === 'w' ? [tor.x + a, tor.z + q] : [tor.x + q, tor.z + a];
          expect(imWeg(x, z), `${tor.id} ${x}/${z}`).toEqual([]);
        }
      }
    }
    expect(STADT_R).toBeGreaterThan(0);
  });

  it('man landet auf einem Dach, statt durchzufallen', async () => {
    const daecher = welt.teile.filter((t) => t.model === 'roof-high' && t.from !== 'umland').slice(0, 12);
    for (const dach of daecher) {
      const box = placementBox(dach);
      const x = (box.min[0] + box.max[0]) / 2;
      const z = (box.min[2] + box.max[2]) / 2;
      const sim = await WorldPhysicsSimulation.create({ spawn: [x, box.max[1] + 1, z], colliders: dachColliders([dach]) });
      let y = 0;
      for (let i = 0; i < 40; i += 1) y = sim.step({ moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false }, 1 / 60).state.pos[1];
      sim.dispose();
      expect(y, dach.from).toBeGreaterThan(box.min[1] - 0.1);
    }
  });
});
