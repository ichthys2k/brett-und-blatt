import { BLOCK_KISTE, BLOCK_LEUCHTSTEIN, BLOCK_STONE, VoxelWorldGrid, dungeonsUm, getVoxelBlockDef, hashVoxelSeed, voxelBoundsFor, type DungeonPlan, type DungeonThema, type Vec3 } from '@brett-und-blatt/welt3d/light';
import { worldMobsValid } from '@brett-und-blatt/online';
import { describe, expect, it } from 'vitest';
import { ALLE_NASS, BOSS_STEINE, DAME_LICHT, augenzahl, bossMut, bossPose, bossSteine, damenZug, feldAn, feldMitte, roesselZiele } from '../src/bosse';
import { LightProbe } from '../src/dunkel';
import { DUNGEON_INHALT, dungeonGeschuetzt, dungeonOffen, dungeonOrt, dungeonTruhe, inRaum, rastMitte } from '../src/dungeon';
import { KLOETZCHEN_ITEMS } from '../src/hud';
import { fundAt } from '../src/landschaften';
import { BOSS_WAIT, MOBS, MOB_LIMIT_SMALL, MobWorld, isValidMobList, type Mob, type MobNight } from '../src/mobs';
import { freshVitals } from '../src/mut';
import { NightRun } from '../src/nacht';

/* Dungeons, Dungeon-Wesen und Bosse (#2230, Etappe 6). */
const SEED = 'kloetzchenland';
const HASH = hashVoxelSeed(SEED);
const PLANS = dungeonsUm(8, 8, 400, HASH);
const planOf = (t: DungeonThema): DungeonPlan => PLANS.find((p) => p.thema === t)!;
const THEMEN = Object.keys(DUNGEON_INHALT) as DungeonThema[];
function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}
function setup(plan: DungeonPlan, seed = 5) {
  const grid = new VoxelWorldGrid(SEED, voxelBoundsFor(3, true), [], { streaming: true, gen: 3 });
  for (const key of plan.cells.keys()) {
    const [cx, , cz] = key.split(',').map(Number) as [number, number, number];
    for (let cy = 0; cy <= 3; cy += 1) grid.ensureChunk([cx, cy, cz]);
  }
  const probe = new LightProbe(grid);
  const night: MobNight = { light: (x, y, z) => probe.at(x, y, z, 0), lamp: (x, y, z) => probe.block(x, y, z) };
  const siege: DungeonPlan[] = [];
  const mobs = new MobWorld(grid, {
    limit: MOB_LIMIT_SMALL, rand: lcg(seed),
    onSieg: (p) => {
      siege.push(p);
      grid.setBlock(...(p.siegel as [number, number, number]), BLOCK_LEUCHTSTEIN);
    },
  });
  return { grid, night, mobs, siege, probe };
}
const mitte = (r: DungeonPlan['arena'], y: number): Vec3 => [(r.min[0] + r.max[0] + 1) / 2, y, (r.min[1] + r.max[1] + 1) / 2];
const boss = (w: MobWorld): Mob | undefined => w.list().find((m) => m.def.boss && m.gone <= 0);

describe('Dungeon als Ort', () => {
  it('kennt Räume, Rastplatz und Bossraum', () => {
    for (const t of THEMEN) {
      const p = planOf(t);
      expect(dungeonOrt(3, mitte(p.arena, p.y), HASH)).toMatchObject({ ort: 'arena', plan: { thema: t } });
      expect(dungeonOrt(3, rastMitte(p), HASH)?.ort).toBe('rast');
      expect(dungeonOrt(3, mitte(p.raeume[1], p.y), HASH)?.ort).toBe('raum2');
      expect(dungeonOrt(2, rastMitte(p), HASH)).toBeNull();
      expect(dungeonOrt(3, [p.arena.min[0], 45, p.arena.min[1]], HASH)).toBeNull();
    }
  });

  it('Mauern sind bis zum Sieg geschützt, freie Zellen nicht; das Siegel bleibt', () => {
    const p = planOf('backstube');
    const { grid } = setup(p);
    const wand = [p.arena.min[0] - 1, p.y + 1, p.arena.min[1] + 6] as const;
    expect(dungeonGeschuetzt(grid, ...wand)).toBe(true);
    expect(dungeonGeschuetzt(grid, p.arena.min[0] + 3, p.y, p.arena.min[1] + 6)).toBe(false);
    expect(dungeonGeschuetzt(grid, p.arena.min[0] - 30, 5, p.arena.min[1])).toBe(false);
    grid.setBlock(...(p.siegel as [number, number, number]), BLOCK_LEUCHTSTEIN);
    expect(dungeonOffen(grid, p)).toBe(true);
    expect(dungeonGeschuetzt(grid, ...wand)).toBe(false);
    expect(dungeonGeschuetzt(grid, ...p.siegel)).toBe(true);
  });

  it('die Truhe gibt jedem denselben festen Fund', () => {
    for (const t of THEMEN) {
      const p = planOf(t);
      expect(dungeonTruhe(3, p.truhe, HASH)?.thema).toBe(t);
      expect(fundAt({ seed: SEED, gen: 3 }, p.truhe)?.stacks).toBe(DUNGEON_INHALT[t]);
      expect(fundAt({ seed: SEED, gen: 2 }, p.truhe)).toBeNull();
      for (const s of DUNGEON_INHALT[t]) expect(KLOETZCHEN_ITEMS.some((i) => i.id === s.item)).toBe(true);
      expect(new VoxelWorldGrid(SEED, voxelBoundsFor(3, true), [], { streaming: true, gen: 3 }).getBlock(...(p.truhe as [number, number, number]))).toBe(BLOCK_KISTE);
    }
  });
});

describe('Dungeon-Wesen', () => {
  it('Räume füllen sich einmal je Besuch und wachsen mit der Gruppe; andere Wesen entstehen dort nicht', () => {
    const p = planOf('wuerfelkeller');
    for (const n of [1, 3]) {
      const { mobs, night } = setup(p);
      const tor: Vec3 = [p.tor[0], p.y, p.raeume[0].min[1] === Math.min(p.raeume[0].min[1], p.raeume[1].min[1]) ? p.raeume[0].min[1] + 0.5 : p.raeume[0].max[1] + 0.5];
      const players = Array.from({ length: n }, (): Vec3 => tor);
      for (let i = 0; i < 40; i += 1) mobs.step(0.05, players, true, night);
      const da = mobs.list().filter((m) => m.hirn);
      expect(da).toHaveLength(n + 1);
      expect(da[0]!.def.id).toBe('kippturm');
      for (const m of mobs.list()) mobs.mobs.delete(m.nr);
      for (let i = 0; i < 200; i += 1) mobs.step(0.05, players, true, night);
      expect(mobs.list()).toHaveLength(0);
    }
  });

  it('der Kippturm fährt nur längs oder quer, der Rösselhupf landet nur im L', () => {
    const p = planOf('schachgewoelbe');
    const { mobs, night, grid } = setup(p);
    const raum = p.raeume[1];
    const ich: Vec3 = [raum.min[0] + 2.5, p.y, raum.min[1] + 2.5];
    const turm = mobs.add(MOBS.findIndex((m) => m.id === 'kippturm'), [raum.max[0] - 1.5, p.y, raum.max[1] - 1.5]);
    let schuebe = 0;
    let vorher = turm.agent.pos;
    for (let i = 0; i < 400; i += 1) {
      mobs.step(0.05, [ich], true, night);
      const [dx, dz] = [turm.agent.pos[0] - vorher[0], turm.agent.pos[2] - vorher[2]];
      expect(Math.min(Math.abs(dx), Math.abs(dz))).toBeLessThan(1e-6);
      vorher = turm.agent.pos;
      if (turm.bump > 0) schuebe += 1;
      expect(inRaum(raum, turm.agent.pos[0], turm.agent.pos[2])).toBe(true);
    }
    expect(schuebe).toBeGreaterThan(3);
    for (const m of mobs.list()) mobs.mobs.delete(m.nr);
    const roessel = mobs.add(MOBS.findIndex((m) => m.id === 'roesselhupf'), [raum.max[0] - 1.5, p.y, raum.max[1] - 1.5]);
    let felder = [roessel.agent.pos[0], roessel.agent.pos[2]];
    let spruenge = 0;
    for (let i = 0; i < 400; i += 1) {
      mobs.step(0.05, [ich], true, night);
      if (roessel.hirn!.hop) continue;
      const jetzt = [roessel.agent.pos[0], roessel.agent.pos[2]];
      const d = [Math.abs(jetzt[0]! - felder[0]!), Math.abs(jetzt[1]! - felder[1]!)].sort();
      if (d[1]! > 0.01) {
        expect(d).toEqual([1, 2]);
        spruenge += 1;
      }
      felder = jetzt;
    }
    expect(spruenge).toBeGreaterThan(5);
    expect(roesselZiele([raum.min[0] + 0.5, p.y, raum.min[1] + 0.5], raum, () => true)).toHaveLength(2);
    void grid;
  });
});

/** Ein einfacher Mitspieler: weicht nach dem Ausholen aus, bleibt sonst nah dran; am Ofen lockt er zum nächsten trockenen Becken. */
interface Bot {
  run: NightRun;
  pos: Vec3;
  downs: number;
}
function spiele(thema: DungeonThema, n: number, item: string, maxSekunden: number, seed = 5) {
  const p = planOf(thema);
  const w = setup(p, seed);
  const solid = (x: number, y: number, z: number) => getVoxelBlockDef(w.grid.getBlock(x, y, z)).solid;
  const a = p.arena;
  const start = mitte(a, p.y);
  const bots: Bot[] = Array.from({ length: n }, (_, i) => ({ run: new NightRun(freshVitals()), pos: [start[0] + (i - n / 2) * 1.5, p.y, start[2]], downs: 0 }));
  const dt = 0.05;
  let zeit = 0;
  const beutel = { [item]: 1, 'schutzschild-holz': 1 };
  for (; zeit < maxSekunden && w.siege.length === 0; zeit += dt) {
    w.mobs.step(dt, bots.map((b) => b.pos), true, w.night);
    const list = w.mobs.list();
    const b = boss(w.mobs);
    bots.forEach((bot, i) => {
      const gegner = list.filter((m) => m.gone <= 0 && m.hirn?.area === a).sort((x, y) => (x.def.boss ? 1 : 0) - (y.def.boss ? 1 : 0) || 0)[0] ?? b;
      if (!gegner) return;
      const g = gegner.agent.pos;
      const d = Math.hypot(g[0] - bot.pos[0], g[2] - bot.pos[2]) || 1;
      let ziel: readonly [number, number] = [g[0], g[2]];
      let naehe = gegner.def.radius + 1.6;
      if (gegner.def.trick === 'ofen' && (gegner.extra & 15) !== ALLE_NASS && i === 0) {
        // Hinter das nächste trockene Becken stellen, dann kommt er von selbst daran vorbei.
        const k = p.becken.findIndex((_, q) => (gegner.extra & (1 << q)) === 0);
        const c = p.becken[k]!;
        ziel = [c[0] + Math.sign(c[0] - start[0]) * 1.4, c[1]];
        naehe = 0.2;
      } else if (gegner.wind > 0 || (gegner.bump > 0 && gegner.def.boss)) naehe = 5;
      const zd = Math.hypot(ziel[0] - bot.pos[0], ziel[1] - bot.pos[2]) || 1;
      const go = zd > naehe + 0.2 ? 1 : zd < naehe - 0.3 ? -1 : 0;
      const step = Math.min(3.6 * dt, Math.abs(zd - naehe)) * go * bot.run.pace;
      const nx = Math.min(a.max[0] + 0.6, Math.max(a.min[0] + 0.4, bot.pos[0] + ((ziel[0] - bot.pos[0]) / zd) * step));
      const nz = Math.min(a.max[1] + 0.6, Math.max(a.min[1] + 0.4, bot.pos[2] + ((ziel[1] - bot.pos[2]) / zd) * step));
      bot.pos = [nx, p.y, nz];
      const eye: Vec3 = [nx, p.y + 1.5, nz];
      const look: Vec3 = [(g[0] - nx) / d, 0, (g[2] - nz) / d];
      const res = bot.run.step({
        dt, feet: bot.pos, eye, look, pressed: Math.floor(zeit / dt) % 9 === 0, held: false, shield: false, item, beutel, mobs: list, solid, nearFire: false, resting: false, together: n > 1,
        lamp: w.night.lamp!,
      });
      for (const s of res.strikes) w.mobs.hit(s.nr, s.power, s.dir, s.push);
      if (res.bumped) {
        const l = Math.hypot(...res.bumped) || 1;
        bot.pos = [Math.min(a.max[0] + 0.6, Math.max(a.min[0] + 0.4, nx + res.bumped[0] / l)), p.y, Math.min(a.max[1] + 0.6, Math.max(a.min[1] + 0.4, nz + res.bumped[1] / l))];
      }
      if (res.down) {
        bot.downs += 1;
        // Vom Rastplatz ist man in wenigen Sekunden wieder da.
        bot.pos = [p.tor[0], p.y, p.tor[1]];
      }
    });
  }
  return { zeit: Math.round(zeit), downs: bots.reduce((s, b) => s + b.downs, 0), sieg: w.siege.length > 0, w, p };
}

describe('Bosse', () => {
  it('mit einem Holzschwert allein, zu zweit und zu viert schaffbar, aber nicht im Vorbeigehen', () => {
    const werte: string[] = [];
    for (const t of THEMEN) for (const n of [1, 2, 4]) {
      const r = spiele(t, n, 'schwert-holz', 420);
      werte.push(`${t} zu ${n}: ${r.zeit} s, ${r.downs}× aufgewacht`);
      expect(r.sieg, werte.at(-1)).toBe(true);
      expect(r.zeit, werte.at(-1)).toBeGreaterThan(12);
      expect(dungeonOffen(r.w.grid, r.p)).toBe(true);
      // Danach kommt er nicht wieder.
      for (let i = 0; i < 100; i += 1) r.w.mobs.step(0.05, [mitte(r.p.arena, r.p.y)], true, r.w.night);
      expect(boss(r.w.mobs)).toBeUndefined();
    }
    if (process.env.DUNGEON_ZAHLEN) console.log(werte.join('\n'));
  }, 60_000);

  it('Ofenkoloss: verliert erst Mut, wenn alle Klappen nass sind; ein ausgegossener Eimer hilft auch', () => {
    const p = planOf('backstube');
    const { mobs, night, grid } = setup(p);
    const ich = mitte(p.arena, p.y);
    for (let i = 0; i < 20; i += 1) mobs.step(0.05, [ich], true, night);
    const b = boss(mobs)!;
    const mut = b.courage;
    expect(mut).toBe(bossMut(b.def, 1));
    mobs.hit(b.nr, 5, [0, 1], 1);
    expect(b.courage).toBe(mut);
    b.agent.pos = [ich[0], p.y, ich[2]];
    const [x, z] = [Math.floor(ich[0]) + 1, Math.floor(ich[2])];
    grid.setBlock(x, p.y, z, 8);
    mobs.step(0.05, [ich], true, night);
    expect(b.extra & 15).toBe(1);
    b.extra |= 14;
    b.hirn!.kalt = 5;
    mobs.hit(b.nr, 5, [0, 1], 1);
    expect(b.courage).toBe(mut - 5);
  });

  it('Meister Sechs: jede Zahl kommt vor, nie zweimal dieselbe, und er verschnauft regelmäßig', () => {
    const p = planOf('wuerfelkeller');
    const { mobs, night } = setup(p);
    const ich = mitte(p.arena, p.y);
    const folge: number[] = [];
    for (let i = 0; i < 6000; i += 1) {
      mobs.step(0.05, [ich], true, night);
      const z = augenzahl(boss(mobs)?.extra ?? 0);
      if (z > 0 && z !== folge.at(-1)) folge.push(z);
      expect(mobs.list().length).toBeLessThanOrEqual(7);
    }
    expect(new Set(folge)).toEqual(new Set([1, 2, 3, 4, 5, 6]));
    for (let i = 0; i + 3 <= folge.length; i += 1) expect(folge.slice(i, i + 3)).toContain(1);
  });

  it('Schattendame: zieht wie im Schach und verliert im Licht mehr Mut als im Schatten', () => {
    const p = planOf('schachgewoelbe');
    const { mobs, night } = setup(p);
    const a = p.arena;
    for (let f = 0; f < 64; f += 1) expect(feldAn(a, ...feldMitte(a, f))).toBe(f);
    const zug = damenZug(a, 0, 63, () => true, () => 0)!;
    expect(zug).toBe(63);
    expect(damenZug(a, 0, 10, () => true, () => 0)! % 8).toBeLessThanOrEqual(2);
    expect(damenZug(a, 0, 63, () => false, () => 0)).toBeNull();
    const hell = Array.from({ length: 64 }, (_, f) => f).map((f) => [f, night.lamp!(Math.floor(feldMitte(a, f)[0]), p.y, Math.floor(feldMitte(a, f)[1]))] as const);
    const helle = hell.filter(([, l]) => l >= DAME_LICHT);
    expect(helle.length).toBeGreaterThan(12);
    expect(helle.length).toBeLessThan(56);
    for (let i = 0; i < 20; i += 1) mobs.step(0.05, [mitte(a, p.y)], true, night);
    const b = boss(mobs)!;
    const an = (f: number) => {
      const [x, z] = feldMitte(a, f);
      b.agent.pos = [x, p.y, z];
      const vor = b.courage;
      mobs.hit(b.nr, 5, [0, 1], 1);
      return vor - b.courage;
    };
    expect(an(helle[0]![0])).toBeCloseTo(5);
    expect(an(hell.find(([, l]) => l < DAME_LICHT)![0])).toBeCloseTo(2);
  });

  it('kommt jemand nach, wächst der Mut im selben Verhältnis mit und schrumpft nie', () => {
    const p = planOf('wuerfelkeller');
    const { mobs, night } = setup(p);
    const ich = mitte(p.arena, p.y);
    const rast = rastMitte(p);
    for (let i = 0; i < 30; i += 1) mobs.step(0.05, [ich, rast], true, night);
    const b = boss(mobs)!;
    expect(b.courage).toBe(bossMut(b.def, 1));
    b.courage /= 2;
    for (let i = 0; i < 30; i += 1) mobs.step(0.05, [ich, ich], true, night);
    expect(b.courage).toBeCloseTo(bossMut(b.def, 2) / 2, 3);
    for (let i = 0; i < 30; i += 1) mobs.step(0.05, [ich, rast], true, night);
    for (let i = 0; i < 30; i += 1) mobs.step(0.05, [ich, ich], true, night);
    expect(b.courage).toBeCloseTo(bossMut(b.def, 2) / 2, 3);
  });

  it('gehen alle hinaus, zieht er sich zurück und beginnt neu; im Frieden schubst er nie', () => {
    const p = planOf('wuerfelkeller');
    const { mobs, night } = setup(p);
    const ich = mitte(p.arena, p.y);
    for (let i = 0; i < 20; i += 1) mobs.step(0.05, [ich], true, night);
    boss(mobs)!.courage = 20;
    for (let i = 0; i < (BOSS_WAIT + 2) * 10; i += 1) mobs.step(0.1, [rastMitte(p)], true, night);
    expect(boss(mobs)).toBeUndefined();
    for (let i = 0; i < 400; i += 1) {
      mobs.step(0.05, [ich], true, null);
      for (const m of mobs.list()) expect(m.bump).toBe(0);
    }
    expect(bossSteine(boss(mobs)!.extra)).toBe(0);
  });

  it('Netz: Mutsteine, Zahl und Klappen reisen im Zustand mit, der Server nimmt ihn an, eine neue Führung macht weiter', () => {
    const p = planOf('backstube');
    const host = setup(p);
    const ich = mitte(p.arena, p.y);
    for (let i = 0; i < 20; i += 1) host.mobs.step(0.05, [ich, ich, ich, ich], true, host.night);
    const b = boss(host.mobs)!;
    b.extra |= 0b0101;
    b.courage = 100.5;
    host.mobs.step(0.05, [ich], true, host.night);
    const l = host.mobs.pack();
    expect(isValidMobList(l)).toBe(true);
    expect(worldMobsValid({ type: 'mobs', l, by: 'h' }, 'h')).toBe(true);
    const gast = setup(p);
    gast.mobs.receive(JSON.parse(JSON.stringify(l)));
    const g = boss(gast.mobs)!;
    expect([g.extra, g.courage]).toEqual([b.extra, 100.5]);
    expect(bossSteine(g.extra)).toBeGreaterThan(0);
    gast.mobs.step(0.05, [ich], false, gast.night);
    gast.mobs.step(0.05, [ich], true, gast.night);
    expect(boss(gast.mobs)!.hirn!.plan.thema).toBe('backstube');
    expect(boss(gast.mobs)!.extra & 5).toBe(5);
    expect(gast.mobs.list().filter((m) => m.def.boss)).toHaveLength(1);
    gast.mobs.hit(g.nr, 0, [1, 0], 1);
  });

  it('Bild: nur so viele Mutsteine und Augen, wie der Zustand sagt', () => {
    const def = MOBS.find((m) => m.id === 'meister-sechs')!;
    const zahl = (extra: number, von: number, bis: number) => def.parts.filter((part, i) => i >= von && i <= bis && bossPose(def, i, { t: 1, extra, bump: 0, moving: false }, false, { x: 0, y: 0, z: 0, sx: part.size[0], sy: 1, sz: 1 }).sx > 0).length;
    expect(zahl((3 << 6) | 4, 1, 6)).toBe(4);
    expect(zahl((3 << 6) | 4, def.parts.length - BOSS_STEINE, def.parts.length - 1)).toBe(3);
  });
});
void BLOCK_STONE;
