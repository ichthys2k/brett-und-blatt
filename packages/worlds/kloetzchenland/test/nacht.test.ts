import { BLOCK_AIR, BLOCK_LEAF, BLOCK_LEUCHTSTEIN, BLOCK_STONE, STREAMING_VOXEL_WORLD_BOUNDS, VoxelWorldGrid, type Vec3 } from '@brett-und-blatt/welt3d/light';
import { HUD_VIOLENCE_WORDS, hudContractChecks } from '@brett-und-blatt/hud/light';
import { describe, expect, it } from 'vitest';
import { arrowPower, bestShield, bestStriker, isFood, shieldBlocks, strikeStats } from '../src/ausruestung';
import { LightProbe } from '../src/dunkel';
import { KLOETZCHEN_HUD, KLOETZCHEN_HUD_UEBERLEBEN, KLOETZCHEN_ITEMS, KLOETZCHEN_RECIPES, isSurvivalItem } from '../src/hud';
import { DEFAULT_LEISTE, isLeisteItem, parseLeiste } from '../src/inventar';
import { RECIPES, canCraft, craft, createKreislaufState, dropsOf, parseKreislauf, serializeKreislauf, useFromBeutel } from '../src/kreislauf';
import { HitBudget, MOBS, MOB_LIMIT_DESKTOP, MOB_SAFE_RADIUS, MobWorld, type Mob, type MobNight } from '../src/mobs';
import { MUT_MAX, RUHE_SEKUNDEN, SATT_MAX, SATT_SEKUNDEN, bumpVitals, eatVitals, freshVitals, parseVitals, serializeVitals, stepVitals, wakeVitals, type Vitals } from '../src/mut';
import { isValidKloetzchenEvent } from '../src/net';
import { NightRun, SwingDetector, handDraw, shieldRaised, type NightInput } from '../src/nacht';
import { kloetzchenSammelbuch } from '../src/sammelbuch';
import { GEAR_KEYS } from '../src/werkzeug';

/* Überlebensmodus, Etappe 2 (#2230): die erste Nacht. */
function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}
const AT: Vec3 = [40.5, 12, 40.5];
function world(center: readonly [number, number] = [40, 40]) {
  const grid = new VoxelWorldGrid('mob-test', STREAMING_VOXEL_WORLD_BOUNDS, [], { streaming: true, gen: 1 });
  const cx = Math.floor(center[0] / 16);
  const cz = Math.floor(center[1] / 16);
  for (let dx = -3; dx <= 3; dx += 1) for (let dz = -3; dz <= 3; dz += 1) for (const cy of [0, 1, 2]) grid.ensureChunk([cx + dx, cy, cz + dz]);
  return { grid, mobs: new MobWorld(grid, { limit: MOB_LIMIT_DESKTOP, rand: lcg(7) }) };
}
/** Ebene Fläche aus Stein mit freiem Himmel um `AT`. */
function arena() {
  const w = world();
  for (let x = 24; x <= 56; x += 1) for (let z = 24; z <= 56; z += 1) for (let y = 1; y < 40; y += 1) w.grid.setBlock(x, y, z, y < 12 ? BLOCK_STONE : BLOCK_AIR);
  return w;
}
const nightOf = (grid: VoxelWorldGrid, daylight = 0.28): MobNight & { probe: LightProbe } => {
  const probe = new LightProbe(grid);
  return { probe, light: (x, y, z) => probe.at(x, y, z, daylight) };
};
const LOOK: Vec3 = [0, 0, -1];
const input = (over: Partial<NightInput>): NightInput => ({
  dt: 0.05, feet: AT, eye: [AT[0], AT[1] + 1.5, AT[2]], look: LOOK, pressed: false, held: false, shield: false, item: null, beutel: {}, mobs: [], solid: () => false, nearFire: false, resting: false, ...over,
});
const mobAt = (m: MobWorld, dz: number, kind = 0): Mob => m.add(kind, [AT[0], AT[1], AT[2] + dz]);

describe('Ausrüstung: Daten', () => {
  it('fünf Sorten in drei Stufen, jede mit Rezept an der Werkbank und ohne verbotene Wörter', () => {
    expect(GEAR_KEYS).toHaveLength(15);
    for (const k of GEAR_KEYS) expect(KLOETZCHEN_RECIPES.find((r) => r.id === k)).toMatchObject({ station: 'werkbank', makes: [{ item: k, count: 1 }] });
    for (const i of KLOETZCHEN_ITEMS.filter((x) => isSurvivalItem(x.id))) for (const w of HUD_VIOLENCE_WORDS) expect(`${i.name} ${i.text}`.toLowerCase()).not.toContain(w);
    expect(isSurvivalItem('schild')).toBe(false);
  });

  it('höhere Stufen sind kräftiger; alle Werkzeuge treffen, der Speer reicht am weitesten', () => {
    expect(strikeStats(null).power).toBe(1);
    expect(strikeStats('schaufel-erz').power).toBe(3);
    expect(strikeStats('schwert-holz').power).toBeLessThan(strikeStats('schwert-erz').power);
    expect(strikeStats('speer-holz').reach).toBeGreaterThan(strikeStats('schwert-erz').reach);
    expect(strikeStats('schlaegel-holz').push).toBeGreaterThan(strikeStats('schwert-erz').push);
    expect(arrowPower('erz', 1)).toBeGreaterThan(arrowPower('erz', 0.3));
    expect(bestStriker({ 'axt-holz': 1, 'schwert-stein': 1 })).toBe('schwert-stein');
    expect(bestStriker({})).toBeNull();
    expect(bestShield({ 'schutzschild-holz': 1, 'schutzschild-stein': 1 })).toBe('schutzschild-stein');
  });

  it('der Schild deckt vorn, höhere Stufen breiter', () => {
    const side = [Math.sin(1.2), -Math.cos(1.2)] as const;
    expect(shieldBlocks('holz', [0, -1], [0, -1])).toBe(true);
    expect(shieldBlocks('holz', [0, -1], side)).toBe(false);
    expect(shieldBlocks('erz', [0, -1], side)).toBe(true);
    expect(shieldBlocks('erz', [0, -1], [0, 1])).toBe(false);
  });

  it('gebastelt wird mit den vorhandenen Regeln, jedes Stück einmal; Pfeile und Essen werden verbraucht', () => {
    const s = { ...createKreislaufState(), beutel: { planken: 9, zweig: 9, pflaster: 2 } };
    const sword = RECIPES.find((r) => r.id === 'schwert-holz')!;
    expect(canCraft(s, sword)).toBe(false);
    const got = craft(s, 'schwert-holz', ['werkbank'])!;
    expect(got.beutel['schwert-holz']).toBe(1);
    expect(canCraft(got, sword, ['werkbank'])).toBe(false);
    const arrows = craft(got, 'pfeil')!;
    expect(arrows.beutel.pfeil).toBe(4);
    expect(useFromBeutel(arrows, 'pfeil')!.beutel.pfeil).toBe(3);
    expect(useFromBeutel(got, 'pfeil')).toBeNull();
    expect(parseKreislauf(serializeKreislauf(arrows)).beutel).toEqual(arrows.beutel);
  });
});

describe('ohne Schalter bleibt alles wie vorher', () => {
  it('Leiste, Sammelbuch und Funde zeigen außer dem Schwert (Schmuck) nichts Neues', () => {
    expect(isLeisteItem('speer-holz')).toBe(false);
    expect(isLeisteItem('schwert-holz')).toBe(true);
    expect(isLeisteItem('schwert-holz', true)).toBe(true);
    expect(isLeisteItem('pfeil', true)).toBe(false);
    const own = JSON.stringify(['speer-holz', ...DEFAULT_LEISTE.slice(1)]);
    expect(parseLeiste(own)).toEqual(DEFAULT_LEISTE);
    expect(parseLeiste(own, true)[0]).toBe('speer-holz');
    const ids = (on: boolean) => kloetzchenSammelbuch({ gesammelt: {}, gebastelt: {}, tiere: null, ueberleben: on }).sections.flatMap((s) => s.entries.map((e) => e.id));
    expect(ids(false).some(isSurvivalItem)).toBe(false);
    expect(ids(true).filter(isSurvivalItem)).toHaveLength(19);
    let berries = 0;
    for (let x = 0; x < 200; x += 1) {
      expect(dropsOf(BLOCK_LEAF, [x, 9, 3]).some((d) => d.item === 'beere')).toBe(false);
      if (dropsOf(BLOCK_LEAF, [x, 9, 3], true).some((d) => d.item === 'beere')) berries += 1;
    }
    expect(berries).toBeGreaterThan(30);
    expect(KLOETZCHEN_HUD.widgets).not.toContain('status');
  });
});

describe('HUD im Überlebensmodus', () => {
  for (const check of hudContractChecks(KLOETZCHEN_HUD_UEBERLEBEN, { world: 'kloetzchenland' })) it(check.name, check.run);
});

describe('Mut und Hunger', () => {
  const run = (v: Vitals, seconds: number, fire = false) => {
    for (let t = 0; t < seconds; t += 0.5) v = stepVitals(v, 0.5, fire);
    return v;
  };
  it('Mut sinkt je Schubser um eins, mit Schonzeit, und kommt in Ruhe zurück – am Feuer schneller', () => {
    const one = bumpVitals(freshVitals())!;
    expect(one).toMatchObject({ down: false, vitals: { mut: MUT_MAX - 1 } });
    expect(bumpVitals(one.vitals)).toBeNull();
    const low = { ...one.vitals, mut: 3 };
    expect(run(low, RUHE_SEKUNDEN - 1).mut).toBe(3);
    expect(run(low, 30).mut).toBeGreaterThan(5);
    expect(run(low, 10, true).mut).toBeGreaterThan(run(low, 10).mut);
  });
  it('leerer Hunger: der Mut erholt sich nicht, sinkt aber auch nicht', () => {
    const v = run({ ...freshVitals(), mut: 4, satt: 0 }, 60, true);
    expect(v.mut).toBe(4);
    expect(run(freshVitals(), SATT_SEKUNDEN * 2 + 1).satt).toBe(SATT_MAX - 2);
  });
  it('bei null wacht man mit vollem Mut auf; Essen macht satt, satt isst man nicht', () => {
    const end = bumpVitals({ ...freshVitals(), mut: 1, satt: 0 })!;
    expect(end.down).toBe(true);
    expect(wakeVitals(end.vitals)).toMatchObject({ mut: MUT_MAX, satt: 3 });
    expect(eatVitals(freshVitals(), 2)).toBeNull();
    expect(eatVitals({ ...freshVitals(), satt: 4 }, 5)!.satt).toBe(9);
    expect(parseVitals(serializeVitals({ ...freshVitals(), mut: 4, satt: 2 }))).toMatchObject({ mut: 4, satt: 2 });
    for (const bad of [null, '', '{', '{"mut":99,"satt":-1}', '[]']) expect(parseVitals(bad)).toEqual(freshVitals());
  });
});

describe('Licht für Wesen', () => {
  it('Tag hell, Nacht dunkel, Höhle dunkel, Lampe hell – und Mauern halten sie auf', () => {
    const { grid } = arena();
    const probe = new LightProbe(grid);
    expect(probe.at(40, 12, 40, 1)).toBe(15);
    expect(probe.at(40, 12, 40, 0.28)).toBeLessThan(5);
    grid.setBlock(40, 5, 40, BLOCK_AIR);
    expect(probe.at(40, 5, 40, 1)).toBe(0);
    grid.setBlock(44, 12, 40, BLOCK_LEUCHTSTEIN);
    const near = probe.at(41, 12, 40, 0.28);
    expect(near).toBeGreaterThan(8);
    for (let z = 24; z <= 56; z += 1) for (let y = 12; y < 28; y += 1) grid.setBlock(43, y, z, BLOCK_STONE);
    probe.tick(3);
    expect(probe.at(41, 12, 40, 0.28)).toBeLessThan(near);
    const chunks = grid.chunks.size;
    probe.at(5000, 12, 5000, 1);
    expect(grid.chunks.size).toBe(chunks);
  });
});

describe('Wesen in der Nacht', () => {
  const run = (m: MobWorld, seconds: number, night: MobNight | null, players: Vec3[] = [AT]) => {
    for (let t = 0; t < seconds; t += 0.05) m.step(0.05, players, true, night);
  };
  it('entstehen im Dunkeln, nie im Hellen und nie am Startplatz', () => {
    const dark = world();
    run(dark.mobs, 30, nightOf(dark.grid));
    expect(dark.mobs.mobs.size).toBeGreaterThan(0);
    for (const m of dark.mobs.list()) expect(Math.hypot(m.agent.pos[0] - 8, m.agent.pos[2] - 8)).toBeGreaterThan(MOB_SAFE_RADIUS - 10);
    const day = world();
    run(day.mobs, 30, { light: () => 15 });
    expect(day.mobs.mobs.size).toBe(0);
  });

  it('bleiben schräg an einer Stufe hinab nicht hängen', () => {
    const { grid, mobs } = arena();
    // Podest hinter einer Ecke: der kurze Weg führt schräg über die Kante.
    for (let x = 44; x <= 56; x += 1) for (let z = 24; z <= 56; z += 1) if (x - 44 >= z - 44) grid.setBlock(x, 12, z, BLOCK_STONE);
    const mob = mobs.add(0, [48.5, 13, 44.5]);
    let bump = false;
    for (let t = 0; t < 20 && !bump; t += 0.03) {
      mobs.step(0.03, [[41.5, 12, 51.5]], true, { light: () => 0 });
      bump = mob.bump > 0;
    }
    expect(bump).toBe(true);
  });

  it('laufen auf jemanden zu, holen aus, schubsen und weichen zurück; friedlich tun sie nichts davon', () => {
    const { grid, mobs } = arena();
    const mob = mobAt(mobs, -8);
    const night = nightOf(grid);
    let wind = false;
    let bump = false;
    for (let t = 0; t < 14 && !bump; t += 0.05) {
      mobs.step(0.05, [AT], true, night);
      wind ||= mob.wind > 0;
      bump ||= mob.bump > 0;
    }
    expect([wind, bump]).toEqual([true, true]);
    const calm = arena();
    const quiet = mobAt(calm.mobs, -3);
    for (let t = 0; t < 14; t += 0.05) {
      calm.mobs.step(0.05, [AT], true);
      expect(quiet.wind + quiet.bump).toBe(0);
      expect(quiet.hunting).toBe(false);
    }
  });

  it('Licht schützt: in den Schein einer Lampe folgt keines', () => {
    const { grid, mobs } = arena();
    grid.setBlock(40, 12, 39, BLOCK_LEUCHTSTEIN);
    const night = nightOf(grid);
    for (const dz of [-12, 12, -11]) mobAt(mobs, dz);
    for (let t = 0; t < 40; t += 0.05) {
      mobs.step(0.05, [AT], true, night);
      for (const m of mobs.list()) {
        expect(m.bump).toBe(0);
        expect(Math.hypot(m.agent.pos[0] - AT[0], m.agent.pos[2] - AT[2])).toBeGreaterThan(3);
      }
    }
  });

  it('Treffer nehmen Mut, schubsen weg und lassen am Ende zerfallen; Gäste sehen es', () => {
    const { grid, mobs } = arena();
    const mob = mobAt(mobs, -2);
    const guest = new MobWorld(grid, { limit: 24, rand: lcg(3) });
    expect(mobs.hit(mob.nr, 2, [0, -1], 1)).toBe(true);
    for (let i = 0; i < 6; i += 1) mobs.step(0.05, [], true, nightOf(grid));
    guest.receive(mobs.pack());
    expect(mobs.mobs.size).toBe(0);
    const two = mobAt(mobs, -2);
    mobs.hit(two.nr, 1, [0, -1], 1);
    for (let i = 0; i < 6; i += 1) mobs.step(0.05, [AT], true, nightOf(grid));
    expect(two.agent.pos[2]).toBeLessThan(AT[2] - 2.6);
    guest.receive(mobs.pack());
    expect(guest.mobs.get(two.nr)!.gone).toBe(0);
    mobs.hit(two.nr, 9, [0, -1], 0);
    expect(mobs.hit(two.nr, 9, [0, -1], 0)).toBe(false);
    guest.receive(mobs.pack());
    expect(guest.mobs.get(two.nr)!.gone).toBeGreaterThan(0);
    for (let i = 0; i < 20; i += 1) mobs.step(0.05, [AT], true, nightOf(grid));
    expect(mobs.mobs.has(two.nr)).toBe(false);
  });

  it('Treffer übers Netz: nur in Form, vom Absender selbst und mit Takt', () => {
    const ev = { type: 'mobtreffer', n: 5, k: 20, x: 0, z: -100, s: 6, by: 'a' };
    expect(isValidKloetzchenEvent(ev, 'a', 'b', false)).toBe(true);
    expect(isValidKloetzchenEvent(ev, 'c', 'b', false)).toBe(false);
    for (const bad of [{ k: 900 }, { k: 1.5 }, { n: 0 }, { x: 'x' }, { s: -1 }]) expect(isValidKloetzchenEvent({ ...ev, ...bad }, 'a', 'b', false)).toBe(false);
    const b = new HitBudget();
    expect(Array.from({ length: 20 }, () => b.take('a', 0)).filter(Boolean)).toHaveLength(12);
    expect(b.take('b', 0)).toBe(true);
    expect(b.take('a', 1200)).toBe(true);
  });
});

describe('Eigenarten der Wesen (Etappe 4)', () => {
  const [TEIG, MEHL, FROST, IGEL, BLUBB] = [1, 2, 3, 4, 5];
  const day: MobNight = { light: () => 15, lamp: () => 0 };
  const dark: MobNight = { light: () => 0, lamp: () => 0 };
  /** Spielt, bis `done` gilt; meldet die Zeit oder `null`. */
  const play = (mobs: MobWorld, n: NightRun, night: MobNight, over: Partial<NightInput>, seconds: number, seen: (r: ReturnType<NightRun['step']>) => boolean) => {
    for (let t = 0; t < seconds; t += 0.05) {
      mobs.step(0.05, [over.feet ?? AT], true, night);
      if (seen(n.step(input({ mobs: mobs.list(), ...over })))) return t;
    }
    return null;
  };

  it('Teigling klebt: kurz langsamer; Mehlwolke pustet weiter weg', () => {
    const bump = (kind: number) => {
      const { mobs } = arena();
      mobAt(mobs, -1, kind).bump = 0.4;
      const n = new NightRun(freshVitals());
      return { r: n.step(input({ mobs: mobs.list() })), n };
    };
    const teig = bump(TEIG!);
    expect(teig.r.bumped).not.toBeNull();
    expect(teig.n.pace).toBeLessThan(1);
    for (let i = 0; i < 60; i += 1) teig.n.step(input({}));
    expect(teig.n.pace).toBe(1);
    expect(bump(0).n.pace).toBe(1);
    expect(bump(MEHL!).r.bumpForce).toBeGreaterThan(bump(0).r.bumpForce);
  });

  it('Kaktusigel steht still, bis jemand nah kommt, und rollt dann geradeaus – auch bei Tag', () => {
    const { mobs } = arena();
    const mob = mobAt(mobs, -10, IGEL);
    mob.agent.timer = 99;
    const n = new NightRun(freshVitals());
    expect(play(mobs, n, day, {}, 5, () => mob.hunting || mob.bump > 0)).toBeNull();
    mob.agent.pos = [AT[0], AT[1], AT[2] - 5];
    let far = 0;
    const from = mob.agent.pos[2];
    expect(play(mobs, n, day, {}, 6, (r) => {
      if (mob.bump > 0) far = Math.max(far, mob.agent.pos[2] - from);
      return r.bumped !== null;
    })).not.toBeNull();
    expect(far).toBeGreaterThan(2);
    // Wer zur Seite geht, wird verfehlt.
    const two = arena();
    const other = mobAt(two.mobs, -5, IGEL);
    const m = new NightRun(freshVitals());
    let rolled = false;
    for (let t = 0; t < 1.6; t += 0.05) {
      rolled ||= other.bump > 0;
      const feet: Vec3 = rolled || other.wind > 0 ? [AT[0] + 3, AT[1], AT[2]] : AT;
      two.mobs.step(0.05, [feet], true, day);
      expect(m.step(input({ mobs: two.mobs.list(), feet })).bumped).toBeNull();
    }
    expect(rolled).toBe(true);
  });

  it('eine Wand hält das Rollen auf, und niemand rollt oder wirft durch sie hindurch', () => {
    const { grid, mobs } = arena();
    for (let x = 24; x <= 56; x += 1) for (let y = 12; y < 16; y += 1) grid.setBlock(x, y, 37, BLOCK_STONE);
    for (const kind of [IGEL, FROST, BLUBB]) mobAt(mobs, -5, kind);
    const n = new NightRun(freshVitals());
    expect(play(mobs, n, dark, { solid: (x, y, z) => grid.getBlock(x, y, z) !== BLOCK_AIR }, 6, (r) => r.bumped !== null || mobs.list().some((m) => m.wind > 0))).toBeNull();
  });

  it('Lampen halten auch die fern, die bei Tag wach sind; sie entstehen bei Tag, die anderen nicht', () => {
    const { mobs } = arena();
    const mob = mobAt(mobs, -5, IGEL);
    const lit: MobNight = { light: () => 15, lamp: (_x, _y, z) => (z > 38 ? 12 : 0) };
    for (let t = 0; t < 10; t += 0.05) {
      mobs.step(0.05, [AT], true, lit);
      expect(mob.wind + mob.bump).toBe(0);
    }
    expect(MOBS.filter((d) => d.maxLight === 15 && d.cave === undefined && !d.dungeon).map((d) => d.id)).toEqual(['kaktusigel', 'moorblubb']);
  });

  it('Frostling und Moorblubb werfen aus der Ferne; Ausweichen und der Schild helfen, Schlamm bremst', () => {
    for (const kind of [FROST!, BLUBB!]) {
      const { mobs } = arena();
      const mob = mobAt(mobs, -5, kind);
      const n = new NightRun(freshVitals());
      expect(play(mobs, n, dark, {}, 8, (r) => r.bumped !== null)).not.toBeNull();
      expect(Math.abs(mob.agent.pos[2] - AT[2])).toBeGreaterThan(3);
      expect(n.vitals.mut).toBe(MUT_MAX - 1);
      expect(n.pace < 1).toBe(kind === BLUBB);
      const shield = new NightRun(freshVitals());
      const again = arena();
      mobAt(again.mobs, -5, kind);
      expect(play(again.mobs, shield, dark, { item: 'schutzschild-holz', beutel: { 'schutzschild-holz': 1 }, shield: true }, 8, (r) => r.blocked)).not.toBeNull();
      expect(shield.vitals.mut).toBe(MUT_MAX);
      const side = new NightRun(freshVitals());
      const third = arena();
      const thrower = mobAt(third.mobs, -5, kind);
      let balls = 0;
      for (let t = 0; t < 1.6; t += 0.05) {
        third.mobs.step(0.05, [AT], true, dark);
        const r = side.step(input({ mobs: third.mobs.list(), feet: thrower.bump > 0 || side.throws.list.length > 0 ? [AT[0] + 1.5, AT[1], AT[2]] : AT }));
        balls = Math.max(balls, side.throws.list.length);
        expect(r.bumped).toBeNull();
      }
      expect(balls).toBe(1);
    }
  });

  it('Gäste sehen Wurf und Rollen aus dem gemeldeten Stand, je Wurf einen Ball', () => {
    const { grid, mobs } = arena();
    mobAt(mobs, -5, FROST);
    const guest = new MobWorld(grid, { limit: 24, rand: lcg(3) });
    const n = new NightRun(freshVitals());
    let balls = 0;
    let before = 0;
    for (let i = 0; i < 40; i += 1) {
      mobs.step(0.05, [AT], true, dark);
      if (i % 5 === 0) guest.receive(JSON.parse(JSON.stringify(mobs.pack())));
      guest.step(0.05, [AT], false, dark);
      n.step(input({ mobs: guest.list(), feet: [AT[0] + 5, AT[1], AT[2]] }));
      if (n.throws.list.length > before) balls += 1;
      before = n.throws.list.length;
    }
    expect(balls).toBe(1);
  });
});

describe('Ablauf der Nacht', () => {
  it('schlägt nur Wesen vor sich, in Reichweite und nicht durch Wände', () => {
    const { mobs } = arena();
    const mob = mobAt(mobs, -2);
    const hit = (over: Partial<NightInput>) => new NightRun(freshVitals()).step(input({ mobs: mobs.list(), pressed: true, ...over }));
    expect(hit({})).toMatchObject({ act: 'schlag', consumed: true, strikes: [{ nr: mob.nr, power: 1 }] });
    expect(hit({ beutel: { 'axt-stein': 1 } }).strikes[0]!.power).toBe(2);
    expect(hit({ look: [0, 0, 1] })).toMatchObject({ act: null, consumed: false, strikes: [] });
    expect(hit({ solid: () => true }).strikes).toEqual([]);
    expect(hit({ resting: true }).strikes).toEqual([]);
    mob.agent.pos = [AT[0], AT[1], AT[2] - 4.5];
    expect(hit({ item: 'schwert-erz', beutel: { 'schwert-erz': 1 } })).toMatchObject({ act: 'schlag', strikes: [] });
    expect(hit({ item: 'speer-holz', beutel: { 'speer-holz': 1 } }).strikes).toHaveLength(1);
  });

  it('Schwert gehalten: ein Rundschwung trifft alle ringsum, einmal je Halten', () => {
    const { mobs } = arena();
    mobAt(mobs, -2);
    mobAt(mobs, 2);
    const n = new NightRun(freshVitals());
    let spins = 0;
    for (let i = 0; i < 60; i += 1) {
      const r = n.step(input({ mobs: mobs.list(), held: true, item: 'schwert-holz', beutel: { 'schwert-holz': 1 } }));
      if (r.act === 'rund') {
        spins += 1;
        expect(r.strikes).toHaveLength(2);
      }
    }
    expect(spins).toBe(1);
  });

  it('Bogen: kleine, nahe Wesen trifft man mit waagrechtem Blick, aber nicht seitlich, durch Wände oder beim Blick nach oben', () => {
    const shoot = (dz: number, over: Partial<NightInput> = {}, kind = 0) => {
      const { mobs } = arena();
      mobAt(mobs, dz, kind);
      const n = new NightRun(freshVitals());
      const bow = { item: 'bogen-holz', beutel: { 'bogen-holz': 1, pfeil: 3 }, mobs: mobs.list(), ...over };
      for (let i = 0; i < 24; i += 1) n.step(input({ ...bow, held: true }));
      // Der Schuss selbst zählt mit: Ganz nah trifft er noch im selben Bild.
      return Array.from({ length: 41 }, () => n.step(input(bow)).strikes).flat().length;
    };
    for (const kind of MOBS.keys()) for (const dz of [-1.2, -2, -3.5, -5, -6.5, -9]) expect([kind, dz, shoot(dz, {}, kind)]).toEqual([kind, dz, 1]);
    expect(shoot(-3, { look: [Math.sin(0.5), 0, -Math.cos(0.5)] })).toBe(0);
    expect(shoot(-3, { look: [0, Math.sin(0.6), -Math.cos(0.6)] })).toBe(0);
    expect(shoot(-4, { solid: (_x, _y, z) => z === Math.floor(AT[2]) - 2 })).toBe(0);
  });

  it('Bogen: spannen, loslassen, Pfeil verbraucht, Wesen getroffen; ohne Pfeil ein Hinweis', () => {
    const { mobs } = arena();
    const mob = mobAt(mobs, -10);
    const n = new NightRun(freshVitals());
    const bow = { item: 'bogen-holz', beutel: { 'bogen-holz': 1, pfeil: 3 }, mobs: mobs.list() };
    for (let i = 0; i < 24; i += 1) n.step(input({ ...bow, held: true, shield: true }));
    expect(n.drawn).toBe(1);
    expect(n.step(input({ ...bow, shield: true }))).toMatchObject({ act: 'schuss', used: ['pfeil'] });
    const strikes = Array.from({ length: 30 }, () => n.step(input(bow)).strikes).flat();
    expect(strikes).toHaveLength(1);
    expect(strikes[0]!.nr).toBe(mob.nr);
    expect(new NightRun(freshVitals()).step(input({ ...bow, beutel: { 'bogen-holz': 1 }, held: true, pressed: true })).notice).toBe('pfeile');
  });

  it('Schubser: Mut sinkt, der Schild hält von vorn, bei null wacht man auf', () => {
    const { mobs } = arena();
    const mob = mobAt(mobs, -1);
    mob.bump = 0.4;
    const n = new NightRun({ ...freshVitals(), mut: 2 });
    const shield = { item: 'schutzschild-holz', beutel: { 'schutzschild-holz': 1 }, shield: true, mobs: mobs.list() };
    expect(n.step(input(shield))).toMatchObject({ blocked: true, bumped: null, strikes: [{ power: 0 }] });
    expect(n.vitals.mut).toBe(2);
    mob.bump = 0.4;
    const r = n.step(input({ mobs: mobs.list() }));
    expect(r.bumped![1]).toBeGreaterThan(0);
    expect(r.down).toBe(false);
    for (let i = 0; i < 40; i += 1) n.step(input({}));
    mob.bump = 0.4;
    expect(n.step(input({ mobs: mobs.list() })).down).toBe(true);
    expect(n.vitals.mut).toBe(MUT_MAX);
  });

  it('wer mitgeholfen hat, bekommt den Fund genau einmal', () => {
    const { mobs } = arena();
    const mob = mobAt(mobs, -2);
    const n = new NightRun(freshVitals());
    const other = new NightRun(freshVitals());
    for (const s of n.step(input({ mobs: mobs.list(), pressed: true })).strikes) mobs.hit(s.nr, 99, s.dir, s.push);
    expect(mob.gone).toBeGreaterThan(0);
    const r = n.step(input({ mobs: mobs.list() }));
    expect(r.drops).toEqual([{ item: 'broesel', count: 1 }]);
    // Der Fund fällt dort, wo das Wesen zerfällt.
    expect(r.found).toEqual([{ pos: [mob.agent.pos[0], mob.agent.pos[1] + 0.5, mob.agent.pos[2]], drops: r.drops }]);
    expect(n.step(input({ mobs: mobs.list() }))).toMatchObject({ drops: [], found: [] });
    expect(other.step(input({ mobs: mobs.list() })).drops).toEqual([]);
  });

  it('Essen aus der Hand', () => {
    const n = new NightRun({ ...freshVitals(), satt: 3 });
    expect(isFood('beere')).toBe(true);
    expect(n.step(input({ item: 'beere', beutel: { beere: 1 }, pressed: true }))).toMatchObject({ ate: 'beere', used: ['beere'], consumed: true });
    expect(n.vitals.satt).toBe(5);
    expect(new NightRun(freshVitals()).step(input({ item: 'beere', beutel: { beere: 1 }, pressed: true }))).toMatchObject({ ate: null, used: [], notice: 'satt' });
  });

  it('VR-Gesten: Schwung einmal je Bewegung, Schild bei gehobener Hand, Bogen aus dem Abstand', () => {
    const d = new SwingDetector();
    const got = [0, 0.05, 0.1, 0.15, 0.151, 0.152, 0.2].map((x) => d.feed([x, 0, 0], 1 / 72));
    expect(got.filter(Boolean)).toHaveLength(2);
    expect(d.feed(null, 1 / 72)).toBe(false);
    expect(shieldRaised([0.1, -0.2, -0.4])).toBe(true);
    expect(shieldRaised([0.1, -0.7, -0.4])).toBe(false);
    expect(handDraw([0, 0, 0], [0.6, 0, 0])).toBe(1);
    expect(handDraw(null, [0, 0, 0])).toBeNull();
  });
});
