import { MUTSCHELBACH_FLIGHT_PATHS, MUTSCHELBACH_SCENE_MAX_X, MUTSCHELBACH_TRAVEL_TARGETS, WORLD_FLIGHT_CORRIDOR, WORLD_NET_RADIUS, WORLD_POSE_FLAG_FLIGHT, WorldMotionTracker, nearFlightPath } from '@brett-und-blatt/online';
import { WORLD_POSE_FLAG_RIDE } from '@brett-und-blatt/welt3d/light';
import { placementBox } from '@brett-und-blatt/kenney3d/light';
import { describe, expect, it } from 'vitest';
import {
  FLUG_TEMPO,
  GREIF_STATIONEN,
  GREIF_VERBINDUNGEN,
  HORST_FREI,
  HORST_REICHWEITE,
  ORTE,
  SPAWN,
  absteigen,
  begrenze,
  buildWelt,
  dachHoehe,
  flugLage,
  flugSchritt,
  flugStart,
  greifBahn,
  greifHorste,
  greifLinien,
  greifRoute,
  naechsterHalt,
  standHoehe,
  type Flug,
} from '../src';
import { echazAuen } from '../src/auen';
import { auenOrte } from '../src/auenOrte';
import { baueBiome } from '../src/biome';
import { ALLE_BIOME } from '../src/biome/index';
import { Kollision } from '../src/kollision';
import { marbachBlocker } from '../src/pferd/marbach';
import { mitBlockern } from '../src/welt';
import { baueNebenTore } from '../src/nebenwelt';

const welt = buildWelt();
// Mit Gestüt Marbach (`?pferd=1`), damit auch dessen Horst geprüft wird.
const gestuet = mitBlockern(welt, [...welt.blocker, ...marbachBlocker(welt.relief.y)]);
const horste = greifHorste(gestuet);
const ids = GREIF_STATIONEN.map((s) => s.id);
const paare = ids.flatMap((a) => ids.filter((b) => b !== a).map((b) => [a, b] as const));
// Für die Flugproben: alle direkten Strecken (beide Richtungen) und jedes vierte Paar mit Umsteigen, damit der Test kurz bleibt.
const direkt = (a: string, b: string) => GREIF_VERBINDUNGEN.some((v) => (v.von === a && v.nach === b) || (v.von === b && v.nach === a));
const probe = paare.filter(([a, b], i) => direkt(a, b) || i % 4 === 0);
// Alles, was die Bühne zusätzlich aufstellt: Pflanzen, Felsen und Orte der Landschaften, die Auen und die Tore.
const biome = baueBiome(welt, ALLE_BIOME);
const tore = baueNebenTore(welt);
const zierBlocker = [...biome.blocker, ...tore.blocker];
const zier = new Kollision(zierBlocker);
const zierTeile = [...biome.gross, ...biome.klein, ...tore.teile, ...echazAuen(welt).teile, ...auenOrte(welt).teile];

/** Alle Punkte, die ein Flug wirklich durchläuft, in Schritten von einem Bruchteil einer Sekunde. */
function fliege(flug: Flug, tu?: (flug: Flug, t: number) => void) {
  const spur: { pos: [number, number, number]; vel: [number, number, number]; s: number }[] = [];
  let t = 0;
  for (let i = 0; i < 4000; i += 1) {
    const fertig = flugSchritt(flug, 0.1);
    t += 0.1;
    const l = flugLage(flug);
    spur.push({ pos: l.pos, vel: l.vel, s: flug.s });
    tu?.(flug, t);
    if (fertig) return spur;
  }
  throw new Error('nie gelandet');
}

describe('Greifenreisen (#2409): Stationen und Netz', () => {
  it('hat 26 Stationen, jede mit stehendem Horst am ersten Platz', () => {
    expect(ids).toEqual(['stadt', 'echaz-auen', 'buchenwald', 'sonnensteine', 'streuobstwiese', 'achalm', 'savanne', 'bambusberge', 'regenwald', 'wueste', 'mutschelhorn',
      'betzingen', 'pfullingen', 'metzingen', 'tuebingen', 'ammerbuch', 'mittelstadt', 'goenningen', 'lichtenstein', 'stausee', 'gestuet', 'bodensee',
      'schieferberg', 'kalkberg', 'steinberg', 'erzberg']);
    // Ohne gebautes Gestüt steht dort kein Horst.
    expect(greifHorste(welt).map((h) => h.id)).toEqual(ids.filter((id) => id !== 'gestuet'));
    expect(horste.map((h) => [h.x, h.z])).toEqual(GREIF_STATIONEN.map((s) => s.plaetze[0]));
  });

  it('die Horste stehen frei: nicht auf Bauten, Pflanzen, Tischen, Ankunftsplätzen oder Wasser', () => {
    for (const s of GREIF_STATIONEN) {
      for (const [x, z] of s.plaetze) {
        const wo = `${s.id} ${x}/${z}`;
        const y = standHoehe(welt.relief, x, z);
        expect(y, wo).toBeGreaterThanOrEqual(0);
        expect(welt.kollision.blockedAt(x, z, HORST_FREI, y), wo).toBe(false);
        expect(dachHoehe(welt, x, z, HORST_FREI), wo).toBeLessThan(y + 0.4);
        expect(zier.blocked(x, z, HORST_FREI), wo).toBe(false);
        const nah = zierTeile.filter((t) => !/grass|flower|lily/.test(t.model)).filter((t) => {
          const b = placementBox(t);
          return x > b.min[0] - 1.8 && x < b.max[0] + 1.8 && z > b.min[2] - 1.8 && z < b.max[2] + 1.8 && b.max[1] > y + 0.4;
        });
        expect(nah.map((t) => t.model), wo).toEqual([]);
        for (const o of ORTE) expect(Math.hypot(o.x - x, o.z - z), `${wo} ${o.id}`).toBeGreaterThan(HORST_REICHWEITE + 2);
        expect(Math.hypot(SPAWN[0] - x, SPAWN[1] - z), wo).toBeGreaterThan(HORST_REICHWEITE + 2);
        for (const [tx, , tz] of MUTSCHELBACH_TRAVEL_TARGETS) expect(Math.hypot(tx - x, tz - z), `${wo} Ankunft`).toBeGreaterThan(HORST_REICHWEITE);
      }
    }
  });

  it('wo gebaut wurde, weicht der Horst aus; ist alles verbaut, steht keiner', () => {
    const s = GREIF_STATIONEN[2]!;
    const mitBauten = (plaetze: typeof s.plaetze, halb: number) => {
      const blocker = [...welt.blocker, ...plaetze.map(([x, z]) => ({ x0: x - halb, z0: z - halb, x1: x + halb, z1: z + halb, from: 'editor', y0: -5, y1: 60 }))];
      return { ...welt, blocker, kollision: new Kollision(blocker) };
    };
    expect(greifHorste(mitBauten([s.plaetze[0]!], 0.2)).find((h) => h.id === s.id)?.x).toBe(s.plaetze[1]![0]);
    const voll = mitBauten(s.plaetze, 3);
    expect(greifHorste(voll).some((h) => h.id === s.id)).toBe(false);
    // Überflogen wird die Station trotzdem.
    expect(greifBahn(voll, greifRoute('stadt', 'sonnensteine')!).laenge).toBeGreaterThan(100);
  });

  it('erreicht jede Station von jeder, mit Umsteigen', () => {
    for (const [a, b] of paare) {
      const route = greifRoute(a, b);
      expect(route?.[0], `${a} ${b}`).toBe(a);
      expect(route?.at(-1), `${a} ${b}`).toBe(b);
    }
    expect(greifRoute('stadt', 'wueste')).toEqual(['stadt', 'streuobstwiese', 'wueste']);
    // Die Nachbarländer sind direkt verbunden.
    for (const [a, b] of [['regenwald', 'wueste'], ['wueste', 'savanne'], ['savanne', 'bambusberge'], ['bambusberge', 'regenwald']] as const) expect(greifRoute(a, b)).toEqual([a, b]);
    expect(greifRoute('stadt', 'stadt')).toBeNull();
    expect(greifRoute('stadt', 'nirgends')).toBeNull();
  });

  it('die Verbindungen stehen wortgleich beim Raum', () => {
    // Der Raum kennt die Linien beider Landschaften, die Welt nur ihre eigenen.
    expect(GREIF_VERBINDUNGEN.length).toBe(63);
    for (const linie of greifLinien()) expect(MUTSCHELBACH_FLIGHT_PATHS).toContainEqual(linie);
    expect(WORLD_POSE_FLAG_FLIGHT).toBe(WORLD_POSE_FLAG_RIDE);
  });
});

describe('Greifenreisen: Flugbahn', () => {
  const bahnen = probe.map(([a, b]) => ({ name: `${a} → ${b}`, bahn: greifBahn(welt, greifRoute(a, b)!) }));
  const dachZier = (x: number, z: number) => Math.max(-Infinity, ...zierBlocker.filter((k) => x > k.x0 - 2 && x < k.x1 + 2 && z > k.z0 - 2 && z < k.z1 + 2).map((k) => k.y1 ?? 0));

  it('bleibt über Boden, Dächern und Kollisionsboxen', () => {
    for (const { name, bahn } of bahnen) {
      const [start, ziel] = [bahn.punkte[0]!, bahn.punkte.at(-1)!];
      for (const [x, y, z] of bahn.punkte) {
        const boden = standHoehe(welt.relief, x, z);
        expect(y, name).toBeGreaterThanOrEqual(boden - 1e-6);
        const rand = Math.min(Math.hypot(x - start[0], z - start[2]), Math.hypot(x - ziel[0], z - ziel[2]));
        if (rand > 60) {
          const top = Math.max(boden, dachHoehe(welt, x, z, 2), dachZier(x, z));
          expect(y - top, `${name} bei ${x.toFixed(0)}/${z.toFixed(0)}`).toBeGreaterThan(8);
        } else if (rand > 3) {
          const top = Math.max(dachHoehe(welt, x, z, 1.5), dachZier(x, z));
          expect(y, `${name} nahe Station bei ${x.toFixed(0)}/${z.toFixed(0)}`).toBeGreaterThan(top);
        }
      }
    }
  });

  it('fliegt in weiten Bögen: auch beim Umsteigen kein Knick', () => {
    for (const [a, b] of probe) {
      const flug = flugStart(welt, a, b)!;
      let alt = flugLage(flug).yaw;
      let meiste = 0;
      fliege(flug, (f) => {
        const { yaw } = flugLage(f);
        meiste = Math.max(meiste, Math.abs(Math.atan2(Math.sin(yaw - alt), Math.cos(yaw - alt))));
        alt = yaw;
      });
      // Je Zehntelsekunde höchstens rund 6 Grad (ohne Ausrunden waren es über 40).
      expect(meiste, `${a} → ${b}`).toBeLessThan(0.11);
    }
  });

  it('bleibt in den Weltgrenzen und nahe den Linien des Raums', () => {
    for (const { name, bahn } of bahnen) {
      for (const p of bahn.punkte) {
        const [x, y, z] = p;
        expect(begrenze(x, z), name).toEqual([x, z]);
        expect(x, name).toBeLessThan(MUTSCHELBACH_SCENE_MAX_X);
        expect(Math.abs(x) < WORLD_NET_RADIUS && Math.abs(z) < WORLD_NET_RADIUS && y < 600, name).toBe(true);
        // Mit reichlich Reserve im Korridor.
        expect(nearFlightPath(p, MUTSCHELBACH_FLIGHT_PATHS), name).toBe(true);
        const nah = MUTSCHELBACH_FLIGHT_PATHS.some((l) => l.some(([bx, bz], i) => {
          if (i === 0) return false;
          const [ax, az] = l[i - 1]!;
          const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
          return Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az)) < WORLD_FLIGHT_CORRIDOR * 0.85;
        }));
        expect(nah, `${name} ${x.toFixed(0)}/${z.toFixed(0)}`).toBe(true);
      }
    }
  });

  it('fliegt mit etwa 30 m/s, sanft an und ab, und kommt am Ziel an', () => {
    const flug = flugStart(welt, 'stadt', 'wueste')!;
    const spur = fliege(flug);
    const tempo = spur.map((p) => Math.hypot(...p.vel));
    expect(Math.max(...tempo)).toBeLessThanOrEqual(FLUG_TEMPO + 0.1);
    expect(tempo[0]).toBeLessThan(5);
    expect(tempo.at(-1)).toBeLessThan(6);
    expect(tempo.filter((v) => v > 29).length).toBeGreaterThan(tempo.length * 0.8);
    const h = horste.find((e) => e.id === 'wueste')!;
    expect(spur.at(-1)!.pos[0]).toBeCloseTo(h.x, 0);
    expect(spur.at(-1)!.pos[2]).toBeCloseTo(h.z, 0);
    expect(spur.at(-1)!.pos[1]).toBeCloseTo(h.y, 0);
    // Ohne Ruck: je Zehntelsekunde höchstens 3,5 m.
    for (let i = 1; i < spur.length; i += 1) expect(Math.hypot(...spur[i]!.pos.map((v, k) => v - spur[i - 1]!.pos[k]!))).toBeLessThan(3.6);
  });

  it('„am nächsten Halt absteigen“ landet dort ohne Sprung', () => {
    for (const zeit of [0.1, 3, 8, 20, 45, 70]) {
      // Von der Savanne zur Wüste: lang genug für alle Zeitpunkte.
      const flug = flugStart(welt, 'savanne', 'wueste')!;
      let geklickt = false;
      let halt = '';
      const spur = fliege(flug, (f, t) => {
        if (geklickt || t < zeit) return;
        geklickt = true;
        halt = naechsterHalt(f).id;
        absteigen(f);
      });
      expect(flug.ziel, String(zeit)).toBe(halt);
      const h = horste.find((e) => e.id === halt)!;
      expect(Math.hypot(spur.at(-1)!.pos[0] - h.x, spur.at(-1)!.pos[2] - h.z), String(zeit)).toBeLessThan(1);
      expect(spur.at(-1)!.pos[1], String(zeit)).toBeCloseTo(h.y, 0);
      for (let i = 1; i < spur.length; i += 1) expect(Math.hypot(...spur[i]!.pos.map((v, k) => v - spur[i - 1]!.pos[k]!)), `${zeit} ${i}`).toBeLessThan(3.6);
    }
    const kurz = flugStart(welt, 'stadt', 'echaz-auen')!;
    absteigen(kurz);
    expect(kurz.ziel).toBe('echaz-auen');
  });

  it('der Raum nimmt jeden Flug an, auch ausgedünnt, mit Absteigen und Ankunft', () => {
    for (const takt of [1, 20]) {
      for (const [a, b] of probe) {
        const flug = flugStart(welt, a, b)!;
        const raum = new WorldMotionTracker();
        const sende = (pos: readonly [number, number, number], flags: number, ms: number) => raum.check(pos, flags, ms, [], MUTSCHELBACH_TRAVEL_TARGETS, MUTSCHELBACH_FLIGHT_PATHS).ok;
        const h = horste.find((e) => e.id === a)!;
        sende([h.x + 2, h.y, h.z], 0, 0);
        let n = 0;
        let ms = 0;
        const spur = fliege(flug, (f, t) => {
          if (t > 6 && t < 6.15) absteigen(f);
          n += 1;
          if (n % takt === 0) {
            ms = t * 1000;
            expect(sende(flugLage(f).pos, WORLD_POSE_FLAG_FLIGHT, ms), `${a} ${b} ${takt} ${t.toFixed(1)}`).toBe(true);
          }
        });
        // Ankunft: neben dem Greif, ohne Merkmal.
        const [x, y, z] = spur.at(-1)!.pos;
        expect(sende([x + 2.2, y, z], 0, spur.length * 100 + 100), `${a} ${b} Ankunft`).toBe(true);
      }
    }
  });

  it('ohne Merkmal oder abseits der Bahn bleibt alles beim Alten', () => {
    const versuch = (von: [number, number, number], nach: [number, number, number], flags: number, fluege = MUTSCHELBACH_FLIGHT_PATHS) => {
      const raum = new WorldMotionTracker();
      raum.check(von, flags, 0, [], [], fluege);
      return raum.check(nach, flags, 1000, [], [], fluege).ok;
    };
    // 30 m in einer Sekunde.
    expect(versuch([-234, 90, 1080], [-228, 90, 1110], 0)).toBe(false);
    expect(versuch([-234, 90, 1080], [-228, 90, 1110], WORLD_POSE_FLAG_FLIGHT)).toBe(true);
    expect(versuch([-234, 90, 1080], [-228, 90, 1110], WORLD_POSE_FLAG_FLIGHT, [])).toBe(false);
    expect(versuch([600, 30, 900], [630, 30, 900], WORLD_POSE_FLAG_FLIGHT)).toBe(false);
    // Auch im Flug kein beliebiges Tempo.
    expect(versuch([-234, 90, 1080], [-206, 90, 1180], WORLD_POSE_FLAG_FLIGHT)).toBe(false);
  });
});
