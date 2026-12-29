import { WorldPhysicsSimulation } from '@brett-und-blatt/physik3d';
import type { CharacterMoveInput } from '@brett-und-blatt/physik3d/light';
import { describe, expect, it } from 'vitest';
import { planSections } from '../../../physik3d/src/sectionsLight';
import { wasserSensoren } from '../src/bruecke';
import { ABSCHNITT, blockColliders, dauerColliders, weltAbschnitte } from '../src/physik';
import { WELT_SEED } from '../src/spec';
import { buildWelt } from '../src/welt';

const welt = buildWelt(WELT_SEED);
const ruhe: CharacterMoveInput = { moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false };
const DT = 1 / 60;

async function figur(x: number, z: number) {
  const sim = await WorldPhysicsSimulation.create({
    spawn: [x, welt.relief.y(x, z) + 0.1, z],
    colliders: dauerColliders(welt),
    sections: weltAbschnitte(welt),
    sensors: wasserSensoren(),
    character: { walkSpeed: 5.5, sprintSpeed: 9.5 },
  });
  for (let i = 0; i < 30; i += 1) sim.step(ruhe, DT);
  return sim;
}

describe('Physik in Abschnitten (#2250)', () => {
  it('hält an einem Block auf, der erst beim Laufen geladen wurde', async () => {
    // Ein Baum, zu dem man 130 m frei und flach hinlaufen kann: beim Start dort noch nicht geladen.
    const freierWeg = (x1: number, z: number) => {
      if (welt.blocker.some((b) => b.z0 - 1 < z && b.z1 + 1 > z && b.x1 > x1 - 132 && b.x0 < x1 - 0.1)) return false;
      for (let x = x1 - 130; x < x1; x += 2) if (welt.relief.y(x, z) < 0 || welt.relief.steigung(x, z) > 0.4) return false;
      return true;
    };
    const baum = welt.blocker.find((b) => b.from === 'baum' && Math.hypot(b.x0, b.z0) > 300 && freierWeg(b.x0, (b.z0 + b.z1) / 2))!;
    const [bx, bz] = [(baum.x0 + baum.x1) / 2, (baum.z0 + baum.z1) / 2];
    const sim = await figur(bx - 130, bz);
    let s = sim.getState();
    let naechste = Infinity;
    for (let i = 0; i < 60 * 20; i += 1) {
      s = sim.step({ ...ruhe, moveX: Math.sign(bx - s.pos[0]), moveZ: (bz - s.pos[2]) * 0.3, sprintHeld: true }, DT).state;
      naechste = Math.min(naechste, Math.max(baum.x0 - s.pos[0], s.pos[0] - baum.x1, baum.z0 - s.pos[2], s.pos[2] - baum.z1));
      if (s.pos[0] > bx + 3) break;
    }
    // Die Figur kommt heran, aber nicht in den Block hinein (Kapselradius).
    expect(naechste).toBeLessThan(2);
    expect(naechste).toBeGreaterThan(0.2);
    sim.dispose();
  });

  it('verteilt jeden Block auf die berührten Abschnitte und baut an den Rändern denselben Boden', () => {
    const a = weltAbschnitte(welt);
    const gefunden = new Set<string>();
    const n = ABSCHNITT / 4;
    // Die Ammerauen reichen weiter nach Nordwesten.
    for (let ix = -16; ix <= 11; ix += 1) {
      for (let iz = -18; iz <= 11; iz += 1) for (const c of a.at(ix, iz)) if (c.kind === 'cuboid') gefunden.add(c.id!);
    }
    expect(gefunden.size).toBe(blockColliders(welt).length);
    const links = a.at(-1, 0)[0]!;
    const rechts = a.at(0, 0)[0]!;
    if (links.kind !== 'heightfield' || rechts.kind !== 'heightfield') throw new Error('kein Boden');
    for (let j = 0; j <= n; j += 1) expect(links.heights[n + j * (n + 1)]).toBe(rechts.heights[j * (n + 1)]);
  });

  // Gerade Wege über Grenzen: am Stadtrand, ins Umland und schräg durch eine Abschnittsecke.
  for (const [name, x, z, dx, dz] of [
    ['nach Osten', 240, 200, 1, 0],
    ['nach Norden', 3, 200, 0, -1],
    ['schräg durch Ecken', 120, 120, Math.SQRT1_2, Math.SQRT1_2],
  ] as const) {
    it(`läuft ${name} ohne Ruck über Abschnittsgrenzen`, async () => {
      const sim = await figur(x, z);
      const frei = (p: readonly number[]) => !welt.blocker.some((b) => b.x0 - 1 < p[0]! && b.x1 + 1 > p[0]! && b.z0 - 1 < p[2]! && b.z1 + 1 > p[2]!);
      const zelle = (p: readonly number[]) => `${Math.floor(p[0]! / ABSCHNITT)},${Math.floor(p[2]! / ABSCHNITT)}`;
      let s = sim.getState();
      let grenzen = 0;
      let hoechstens = 0;
      for (let i = 0; i < 60 * 45; i += 1) {
        const vor = s.pos;
        s = sim.step({ ...ruhe, moveX: dx, moveZ: dz, sprintHeld: true }, DT).state;
        hoechstens = Math.max(hoechstens, sim.getStreamStats().sections);
        if (zelle(vor) !== zelle(s.pos)) grenzen += 1;
        // Anlauf und Hindernisse ausgenommen: volle Schrittweite, am Boden, Füße auf dem Gelände.
        if (i < 30 || !frei(vor) || !frei(s.pos)) continue;
        const ort = s.pos.map((v) => v.toFixed(2)).join(' ');
        expect(Math.hypot(s.pos[0] - vor[0], s.pos[2] - vor[2]), ort).toBeGreaterThan((9.5 * DT) * 0.8);
        expect(s.grounded, ort).toBe(true);
        expect(Math.abs(s.pos[1] - welt.relief.y(s.pos[0], s.pos[2])), ort).toBeLessThan(0.2);
        if (Math.hypot(s.pos[0] - x, s.pos[2] - z) > 215) break;
      }
      expect(grenzen).toBeGreaterThanOrEqual(2);
      expect(hoechstens).toBeLessThanOrEqual(16);
      sim.dispose();
    }, 60_000);
  }

  it('lädt nach einem Teleport sofort den Boden und räumt Fernes weg', async () => {
    const sim = await figur(0, 5.4);
    const vorher = sim.getStreamStats();
    for (const [x, z] of [[900, -700], [-900, 500], [0, 5.4]] as const) {
      sim.teleport([x, welt.relief.y(x, z) + 0.1, z]);
      let s = sim.getState();
      for (let i = 0; i < 40; i += 1) s = sim.step(ruhe, DT).state;
      expect(Math.abs(s.pos[1] - welt.relief.y(x, z))).toBeLessThan(0.3);
    }
    expect(sim.getStreamStats()).toEqual(vorher);
    sim.dispose();
  });

  it('hält auf langen Runden nur eine feste Zahl von Abschnitten (#2255)', () => {
    const a = weltAbschnitte(welt);
    const geladen = new Map<string, true>();
    const runde = () => {
      let hoechstens = 0;
      for (const [x, z] of [[0, 0], [400, 0], [400, 400], [-400, 400], [-400, -400], [400, -400], [0, 0]].flatMap((p, i, r) =>
        i === 0 ? [] : Array.from({ length: 100 }, (_, k) => [0, 1].map((n) => r[i - 1]![n]! + ((p[n]! - r[i - 1]![n]!) * (k + 1)) / 100) as [number, number]),
      )) {
        const plan = planSections(a, x, z, geladen);
        for (const s of plan.load) geladen.set(s.key, true);
        for (const key of plan.unload) geladen.delete(key);
        hoechstens = Math.max(hoechstens, geladen.size);
      }
      return { hoechstens, danach: [...geladen.keys()].sort() };
    };
    const erste = runde();
    // Höchstens 4 × 4: je Achse reicht `keep` (160 m) nach beiden Seiten über höchstens vier Abschnitte von 128 m.
    expect(erste.hoechstens).toBeLessThanOrEqual(16);
    const zweite = runde();
    expect(runde()).toEqual(zweite);
    expect(zweite.hoechstens).toBe(erste.hoechstens);
  });
});
