import { ALTSTADT as map, FZ_REACH, sightClear, type Vec3 } from '@brett-und-blatt/world-figurenzauber';
import { describe, expect, it } from 'vitest';
import { walls } from '../src/console/figurenzauber/logic';
import * as lauf from './figurenzauberLauf';
import type { Leg } from './figurenzauberLauf';

/* Die Altstadt mit der echten Bewegung: Jedes Siegel, jede Winde und der Ausgang sind erreichbar, die Dächer auch ohne Leiter. */

const run = (start: Vec3, legs: Leg[], options?: Parameters<typeof lauf.run>[3]) => lauf.run(map, start, legs, options);
const reaches = (start: Vec3, legs: Leg[], goal: Vec3, radius?: number, options?: Parameters<typeof lauf.run>[3]) => lauf.reaches(map, start, legs, goal, radius, options);
const seal = (id: string) => map.seals.find((s) => s.id === id)!.pos;
const winch = (id: string) => map.winches!.find((w) => w.id === id)!.pos;

describe('Altstadt: Aufbau', () => {
  it('Startplätze, Siegel, Winden, Geheimwege und Ausgang stehen frei und auf festem Grund', () => {
    const inside = (p: Vec3) => map.solids.find((b) => Math.abs(p[0] - b.x) < b.w / 2 + 0.25 && Math.abs(p[2] - b.z) < b.d / 2 + 0.25 && p[1] + 0.1 > b.y && p[1] + 0.1 < b.y + b.h);
    const floor = (p: Vec3) => map.solids.some((b) => Math.abs(p[0] - b.x) <= b.w / 2 && Math.abs(p[2] - b.z) <= b.d / 2 && Math.abs(b.y + b.h - p[1]) < 0.01);
    const points = [...map.spawns, ...map.seals.map((s) => s.pos), ...map.winches!.map((w) => w.pos), map.exit.pos, ...map.secrets!.flatMap((s) => [s.a, s.b])];
    for (const p of points) {
      expect(inside(p), p.join()).toBeUndefined();
      expect(floor(p), p.join()).toBe(true);
    }
  });

  it('Siegel sind nicht durch Dächer zu greifen', () => {
    const boxes = walls(map, new Set());
    for (const s of map.seals) {
      for (const dy of [-5, -3.8, 3.8, 5]) {
        expect(Math.abs(dy) <= FZ_REACH && sightClear([s.pos[0], s.pos[1] + dy + 1.5, s.pos[2]], [s.pos[0], s.pos[1] + 1, s.pos[2]], boxes)).toBe(false);
      }
    }
  });
});

describe('Altstadt: Wege', () => {
  it('Turm: über die beiden Leitern', () =>
    reaches([0, 0, 22], [{ to: [0, 17.6], climb: true, y: 3.8 }, { to: [-2.4, 18.3] }, { to: [-2.4, 13.7] }, { to: [0, 13.7] }, { to: [0, 16.8], climb: true, y: 7.6 }], seal('turm')));

  it('Turm: Wandlauf an der Westseite, dann die obere Leiter', () =>
    reaches([-7, 0, 16], [{ to: [-2.3, 16], jump: true, y: 3.8 }, { to: [-2.4, 13.7] }, { to: [0, 13.7] }, { to: [0, 16.8], climb: true, y: 7.6 }], seal('turm')));

  it('Rathausdach: Leiter an der Bäckerei, dann über den Steg', () =>
    reaches([-16, 0, -22], [{ to: [-16, -19], climb: true, y: 5 }, { to: [-16, -16] }, { to: [-10, -16] }, { to: [-5, -16] }, { to: [-3, -14.5] }, { to: [2.5, -17] }], seal('rathaus')));

  it('Rathausdach: mit der Markise', () => reaches([-6, 0, -7], [{ to: [-6, -10.4] }, { to: [-6, -15], y: 5 }, { to: [-3, -14.5] }, { to: [2.5, -17] }], seal('rathaus')));

  it('Gasthof und Speicher sind oben über Stege verbunden', async () => {
    await reaches([-16, 5, 0], [{ to: [-16, -5] }, { to: [-16, -11] }], [-16, 5, -11]);
    await reaches([4, 5, -16], [{ to: [10, -16] }, { to: [15, -16] }], [15, 5, -16]);
  });

  it('Hinterhof: über die Mauer oder durch das Loch', async () => {
    await reaches([-16, 0, 22], [{ to: [-16, 19.5], climb: true, y: 2.8 }, { to: [-16, 17.5], y: 0 }, { to: [-16, 15] }], seal('hof'));
    await reaches([-10, 0, 14.7], [{ to: [-14.5, 14.7], duck: true, sec: 12 }, { to: [-16, 15] }], seal('hof'));
    await reaches([-16, 0, 17], [{ to: [-16, 19.5], climb: true, y: 2.8 }, { to: [-16, 22], y: 0 }], [-16, 0, 22]);
  });

  it('Lager: durch die offene Tür oder die Klappe; die geschlossene Tür hält', async () => {
    await reaches([10, 0, -15], [{ to: [16.5, -16.5] }], seal('lager'), 0.8, { open: ['lagertor'] });
    await reaches([15.7, 0, -8], [{ to: [15.7, -9.5] }, { to: [15.7, -12], duck: true, sec: 10 }, { to: [16.5, -16.5] }], seal('lager'));
    const shut = await run([10, 0, -15], [{ to: [15, -15], sec: 4 }]);
    expect(shut.pos[0]).toBeLessThan(12);
  });

  it('Winde auf dem Mühlhaus: Leiter oder Wandsprung am Kamin', async () => {
    await reaches([22, 0, 16], [{ to: [18.5, 16], climb: true, y: 5 }, { to: [15.5, 16] }], winch('muehle'));
    await reaches([10.95, 0, 9], [{ to: [10.95, 13] }, { to: [12.6, 13], jump: true, off: true, y: 5, sec: 12 }, { to: [15.5, 16] }], winch('muehle'));
  });

  it('Winde auf der Bäckerei: über die Leiter', () => reaches([-16, 0, -22], [{ to: [-16, -18], climb: true, y: 5 }, { to: [-18, -18] }], winch('baecker')));

  it('Kontordach: Wandlauf an der Westseite', () => reaches([8, 0, 3], [{ to: [12.8, 3], jump: true, y: 3.8 }], [12.8, 3.8, 3]));

  it('Ausgang: durchs offene Stadttor', () => reaches([0, 0, 22], [{ to: [0, 27] }], map.exit.pos, 1, { open: ['ausgang'] }));

  it('niemand fällt aus der Karte', async () => {
    const west = await run([-22, 0, 2], [{ to: [-40, 2], jump: true, sec: 8 }]);
    expect(west.pos[0]).toBeGreaterThan(-24.5);
    const fly = await run([-16, 5, 3], [{ to: [-60, 3], glide: true, sec: 14 }]);
    expect(fly.pos[0]).toBeGreaterThan(-24.8);
  });
});
