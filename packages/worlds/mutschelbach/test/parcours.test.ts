import { beforeAll, describe, expect, it, vi } from 'vitest';
import { type CharacterMoveInput, type CharacterMotionState } from '@brett-und-blatt/physik3d/character';
import { WorldPhysicsSimulation } from '../../../physik3d/src/WorldPhysics';
import {
  BAHN_Z as BAHN_Z_WELT,
  BOXEN,
  H,
  H2,
  MUTSCHELN,
  PLATTFORMEN,
  PLATTEN,
  RASTPLAETZE,
  SENSOREN,
  fehlendePlatten,
  laufSchritt,
  neuerLauf,
  parcoursColliders,
  parcoursTreffer,
  type Lauf,
} from '../src/parcours';
import { aufbautenColliders, dachColliders, dingColliders } from '../src/festigkeit';
import { holeSpielWelt } from '../src/welt';
import { PARCOURS_GROB_VR, parcoursTeile } from '../src/parcoursKenney';
import { buecherNah, rathausMoebel } from '../src/rathaus';
import { PARCOURS_VERSATZ, STADT_NEU } from '../src/stadtNeu/an';
import { mitNeuerStadt } from '../src/stadtNeu/viertel';

// Hier der alte Platz im Kirchviertel; `parcoursNeu.test.ts` setzt vorher `stadt=neu` und prüft den neuen.
vi.hoisted(() => {
  if (!('location' in globalThis)) Object.assign(globalThis, { location: { hash: '#/welt/mutschelbach?stadt=alt' } });
});

const DT = 1 / 60;
// In der neuen Stadt steht die Strecke versetzt; die Wege hier sind in ihren eigenen Maßen.
const [VX, VZ] = PARCOURS_VERSATZ;
const BAHN_Z = BAHN_Z_WELT - VZ;
/** Lage in der Strecke → Lage in der Welt. */
const inWelt = (p: readonly [number, number, number]): [number, number, number] => [p[0] + VX, p[1], p[2] + VZ];

beforeAll(async () => {
  const sim = await WorldPhysicsSimulation.create({});
  sim.dispose();
});

// Die festen Dächer, Säulen und Dinge der Stadt stehen mit in der Bahn.
const welt = mitNeuerStadt(holeSpielWelt(), STADT_NEU);
const STADT = [...dachColliders(welt.teile), ...dingColliders(welt.teile, welt.blocker), ...aufbautenColliders(welt)];

async function neueSim(spawn: [number, number, number]) {
  return WorldPhysicsSimulation.create({
    spawn: inWelt(spawn),
    colliders: [{ kind: 'cuboid', id: 'boden', position: inWelt([33, -1, -33]), half: [60, 1, 60] }, ...STADT, ...parcoursColliders()],
    platforms: PLATTFORMEN,
    sensors: SENSOREN,
    character: { walkSpeed: 5.5, sprintSpeed: 9.5 },
  });
}

/** Läufer: läuft zu Wegpunkten und wartet, springt oder klettert, wie ein Kind es täte. */
class Bot {
  t = 0;
  lauf: Lauf = neuerLauf();
  s!: CharacterMotionState;
  treffer: string[] = [];
  private luft = 0;
  private fehlend = new Set<string>();
  constructor(private sim: WorldPhysicsSimulation) {
    this.tick({});
  }
  tick(inp: Partial<CharacterMoveInput>) {
    this.t += DT;
    const jetzt = this.t * 1000;
    const weg = new Set(fehlendePlatten(jetzt));
    for (const p of PLATTEN) if (weg.has(p.id) !== this.fehlend.has(p.id)) this.sim.setColliderEnabled(p.id, !weg.has(p.id));
    this.fehlend = weg;
    const r = this.sim.step({ moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false, ...inp }, DT, [], this.t);
    // `s` steht in den Maßen der Strecke.
    this.s = { ...r.state, pos: [r.state.pos[0] - VX, r.state.pos[1], r.state.pos[2] - VZ] };
    const l = laufSchritt(this.lauf, { pos: r.state.pos, grounded: r.state.grounded, jetzt });
    this.lauf = l.lauf;
    const hit = parcoursTreffer(r.state.pos, jetzt);
    if (hit && !this.treffer.includes(hit.by)) this.treffer.push(hit.by);
  }
  /** Läuft zu (x, z); `sprung`: beim Losgehen abspringen und gehalten lassen. */
  zu(x: number, z: number, o: { sprung?: boolean; sprint?: boolean; climb?: boolean; duck?: boolean; huepfen?: boolean; sek?: number } = {}) {
    const n = Math.round((o.sek ?? 6) / DT);
    for (let i = 0; i < n; i += 1) {
      const dx = x - this.s.pos[0];
      const dz = z - this.s.pos[2];
      const d = Math.hypot(dx, dz);
      if (d < 0.25 && (this.s.grounded || o.climb)) return;
      const k = Math.min(1, d / 0.4) / (d || 1);
      // Kurz bevor ein Balken träfe, abspringen.
      const bald = !!o.huepfen && this.s.grounded && [80, 140, 200].some((ms) => parcoursTreffer(inWelt([this.s.pos[0] + (dx / d) * (ms / 1000) * 5.5, this.s.pos[1], this.s.pos[2] + (dz / d) * (ms / 1000) * 5.5]), this.t * 1000 + ms));
      if (bald) this.luft = 30;
      if (this.luft > 0) this.luft -= 1;
      this.tick({ moveX: dx * k, moveZ: dz * k, jumpHeld: !!o.sprung || this.luft > 0, jumpPressed: (!!o.sprung && i === 1) || bald, sprintHeld: !!o.sprint, crouchHeld: !!o.duck, climbAxis: o.climb ? 1 : 0 });
    }
    throw new Error(`Ziel (${x}, ${z}) nicht erreicht, steht bei ${this.s.pos.map((v) => v.toFixed(2)).join(' ')} nach ${this.t.toFixed(1)} s`);
  }
  warte(bis: () => boolean, sek = 15) {
    for (let i = 0; i < sek / DT; i += 1) {
      if (bis()) return;
      this.tick({});
    }
    throw new Error(`Warten abgelaufen bei ${this.s.pos.map((v) => v.toFixed(2)).join(' ')}`);
  }
  get y() {
    return this.s.pos[1];
  }
}

/** Die Platten einer Spalte, die in den nächsten `ms` fest bleiben. */
function plattenReihe(t: number, ms: number): number {
  for (const r of [1, 0, 2]) {
    let ok = true;
    for (let dt = 0; dt <= ms; dt += 100) {
      const weg = fehlendePlatten(t + dt);
      if ([0, 1, 2, 3].some((c) => Math.floor(dt / 250) === c && weg.includes(`pk-platte-${c}-${r}`))) ok = false;
    }
    if (ok) return r;
  }
  return -1;
}

describe('Glockenlauf', () => {
  it('ist vom Start bis zur Glocke zu schaffen', async () => {
    const sim = await neueSim([17, 0.05, BAHN_Z]);
    const b = new Bot(sim);
    b.zu(20.3, BAHN_Z);
    b.zu(21.1, BAHN_Z, { sprung: true });
    b.zu(23.5, BAHN_Z);
    b.zu(27.5, BAHN_Z, { sprung: true });
    b.zu(28.7, BAHN_Z);
    b.zu(33.2, BAHN_Z, { sprung: true });
    expect(b.y).toBeCloseTo(H, 1);
    // Über die Platten in einem Zug, sobald eine Reihe lange genug hält.
    b.zu(33.7, BAHN_Z);
    b.warte(() => plattenReihe(b.t * 1000, 1300) >= 0);
    const z = -24.5 + (7 / 3) * (plattenReihe(b.t * 1000, 1300) + 0.5);
    b.zu(33.7, z);
    b.zu(41, z);
    expect(b.lauf.rast).toBe(1);
    // Über den Drehbalken: abspringen, kurz bevor er einen träfe.
    b.zu(48.8, BAHN_Z, { huepfen: true, sek: 10 });
    b.zu(52, BAHN_Z);
    expect(b.lauf.rast).toBe(2);
    // Über die rollenden Fässer: abspringen, kurz bevor eines einen träfe.
    b.zu(52, -36.4, { huepfen: true, sek: 10 });
    b.zu(52, -41.3, { duck: true, sek: 8 });
    expect(b.y).toBeCloseTo(H, 1);
    b.zu(52, -44);
    b.zu(52, -49.5, { sprung: true, sek: 4 });
    expect(b.y).toBeCloseTo(H2, 1);
    expect(b.lauf.rast).toBe(3);
    // Fahrende Karren.
    const karre = (i: number) => sim.getPlatformPositions().get(PLATTFORMEN[i]!.id)![0] - VX;
    /** Springt nach Westen und mitten auf das Ziel (das fahren darf). */
    const hopp = (ziel: () => number) => {
      for (let i = 0; i < 90; i += 1) {
        const dx = ziel() - b.s.pos[0];
        b.tick({ moveX: Math.abs(dx) < 0.2 ? 0 : Math.sign(dx) * Math.min(1, Math.abs(dx)), jumpHeld: true, jumpPressed: i === 0 });
        if (i > 10 && b.s.grounded) return;
      }
    };
    b.zu(49, -49.5);
    b.warte(() => karre(0) > 45.7);
    hopp(() => karre(0));
    b.warte(() => karre(0) < 43.4 && karre(1) > 39.4);
    hopp(() => karre(1));
    b.warte(() => karre(1) < 37.6);
    hopp(() => 34);
    expect(b.y).toBeCloseTo(H2, 1);
    // Klopfer: warten, bis beide nicht im Weg sind.
    b.zu(32.4, -49.5);
    b.warte(() => [0, 200, 400, 600, 800].every((d) => !parcoursTreffer(inWelt([32 - d / 200 * 1.1, H2, -49.5]), b.t * 1000 + d)));
    b.zu(25.2, -49.5);
    expect(b.lauf.rast).toBe(4);
    // Gerüst: Kante greifen, Sprungfeder, Leiter.
    b.zu(24.7, -49.5);
    b.zu(23.6, -49.5, { sprung: true, sek: 4 });
    expect(b.y).toBeCloseTo(5.7, 1);
    b.zu(21, -49.5, { sek: 4 });
    expect(b.y).toBeCloseTo(9.2, 1);
    b.zu(18.2, -49.5, { climb: true, sek: 8 });
    expect(b.lauf.phase).toBe('finished');
    console.log('Botzeit', (b.lauf.zeitMs / 1000).toFixed(1), 's, Stürze', b.lauf.stuerze);
    expect(b.lauf.stuerze).toBe(0);
    expect(b.treffer.filter((t) => t !== 'pk-balken')).toEqual([]);
    sim.dispose();
  });

  it('lässt stehend niemanden durch den Tunnel', async () => {
    const b = new Bot(await neueSim([52, H + 0.05, -36.6]));
    for (let i = 0; i < 180; i += 1) b.tick({ moveZ: -1 });
    expect(b.s.pos[2]).toBeGreaterThan(-37);
    for (let i = 0; i < 240; i += 1) b.tick({ moveZ: -1, crouchHeld: true });
    expect(b.s.pos[2]).toBeLessThan(-40.5);
  });

  it('kleidet jeden Baustein in Kenney-Teile', () => {
    const teile = parcoursTeile();
    expect(teile.length).toBeGreaterThan(BOXEN.length);
    for (const t of teile) expect(t.pos.every(Number.isFinite), t.model).toBe(true);
  });

  it('baut in der Brille aus weniger, größeren Teilen', () => {
    const fein = parcoursTeile();
    const grob = parcoursTeile(PARCOURS_GROB_VR);
    expect(grob.length).toBeLessThan(fein.length / 2);
    expect(grob.some((t) => t.model === 'crate-strong')).toBe(false);
    expect(fein.some((t) => t.model === 'crate-strong')).toBe(true);
  });
  it('zeigt in der Brille Bücher nur beim Rathaus', () => {
    expect(rathausMoebel().filter((k) => k.buch).length).toBeGreaterThan(200);
    expect(buecherNah(-15, 0)).toBe(true);
    expect(buecherNah(-4, 0)).toBe(true);
    expect(buecherNah(0, 6)).toBe(false);
  });
  it('setzt nach einem Sturz an den letzten Rastplatz und bricht außerhalb ab', () => {
    let l = laufSchritt({ ...neuerLauf(), vorX: 19 + VX }, { pos: inWelt([19.8, 0, BAHN_Z]), grounded: true, jetzt: 1000 }).lauf;
    expect(l.phase).toBe('running');
    const sturz = laufSchritt(l, { pos: inWelt([25, 0, BAHN_Z]), grounded: true, jetzt: 2000 });
    expect(sturz.ereignisse).toContainEqual({ art: 'sturz', ziel: RASTPLAETZE[0]!.pos });
    l = laufSchritt(sturz.lauf, { pos: inWelt([0, 0, 0]), grounded: true, jetzt: 3000 }).lauf;
    expect(l.phase).toBe('ready');
  });

  const nah = (p: readonly number[], id: string) => {
    const m = MUTSCHELN.find((x) => x.id === id)!;
    return Math.hypot(p[0]! + VX - m.pos[0], p[2]! + VZ - m.pos[2]) < 0.9 && Math.abs(p[1]! + 0.7 - m.pos[1]) < 1.2;
  };

  it('Kamin: per Wandsprung zur Mutschel', async () => {
    const b = new Bot(await neueSim([16.65, 0.05, -28.5]));
    let seite = -1;
    let hoch = 0;
    let gefunden = false;
    for (let i = 0; i < 400 && !gefunden; i += 1) {
      const w = b.s.wall;
      const anWand = !b.s.grounded && !!w && w.coyoteMs > 0 && w.lockMs <= 0;
      if (anWand) seite = w!.normal[0] > 0 ? 1 : -1;
      b.tick({ moveX: seite, jumpHeld: true, jumpPressed: i === 2 || anWand });
      hoch = Math.max(hoch, b.y);
      gefunden = nah(b.s.pos, 'kamin');
    }
    expect(gefunden, `höchster Punkt ${hoch.toFixed(1)}`).toBe(true);
  });

  it('Wandlauf und Hecht-Sims führen zu ihren Mutscheln', async () => {
    let gefunden = '';
    for (let z0 = -27; z0 >= -30 && !gefunden; z0 -= 0.5) {
      for (let kurz = 0; kurz < 40 && !gefunden; kurz += 4) {
        const b = new Bot(await neueSim([54.2, H + 0.05, z0 + 2.5]));
        for (let i = 0; i < 140; i += 1) {
          b.tick({ moveX: 0.45, moveZ: -1, sprintHeld: true, jumpHeld: i >= kurz, jumpPressed: i === kurz });
          if (nah(b.s.pos, 'wandlauf')) gefunden = `z ${z0}, Sprung nach ${kurz}`;
        }
      }
    }
    expect(gefunden).not.toBe('');
    let sims = false;
    for (let ab = 0; ab < 30 && !sims; ab += 2) {
      for (let hecht = 8; hecht < 40 && !sims; hecht += 4) {
        const b = new Bot(await neueSim([23.4, 8.05, -28]));
        for (let i = 0; i < 90; i += 1) {
          b.tick({ moveX: 1, sprintHeld: true, jumpHeld: i >= ab, jumpPressed: i === ab, actionPressed: i === ab + hecht });
          sims ||= nah(b.s.pos, 'sims');
        }
      }
    }
    expect(sims).toBe(true);
  });

  it('hat acht Mutscheln', () => expect(MUTSCHELN).toHaveLength(8));
});
