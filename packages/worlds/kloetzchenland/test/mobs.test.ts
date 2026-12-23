import { STREAMING_VOXEL_WORLD_BOUNDS, VoxelWorldGrid, type Vec3 } from '@brett-und-blatt/welt3d/light';
import { HUD_VIOLENCE_WORDS } from '@brett-und-blatt/hud/light';
import { describe, expect, it } from 'vitest';
import { applyKloetzchenEvent, createStarterKloetzchenDoc, isValidKloetzchenEvent } from '../src';
import { KLOETZCHEN_ITEMS } from '../src/hud';
import { BOSS_PARTS_MAX, MOBS, MOB_DESPAWN, MOB_LIMIT_DESKTOP, MOB_LIMIT_SMALL, MOB_PARTS_MAX, MOB_SAFE_RADIUS, MobWorld, hidePose, isValidMobList, mobPartPose, type MobPartPose } from '../src/mobs';

/* Klötzchen-Wesen, Etappe 1 (#2230). */
function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}
function world(center: readonly [number, number], gen: 1 | 2 = 2, limit = MOB_LIMIT_DESKTOP, seed = 'mob-test') {
  const grid = new VoxelWorldGrid(seed, STREAMING_VOXEL_WORLD_BOUNDS, [], { streaming: true, gen });
  const cx = Math.floor(center[0] / 16);
  const cz = Math.floor(center[1] / 16);
  for (let dx = -3; dx <= 3; dx += 1) for (let dz = -3; dz <= 3; dz += 1) for (const cy of [0, 1, 2]) grid.ensureChunk([cx + dx, cy, cz + dz]);
  return { grid, mobs: new MobWorld(grid, { limit, rand: lcg(7) }) };
}
const run = (m: MobWorld, players: Vec3[], seconds: number, dt = 0.05) => {
  for (let t = 0; t < seconds; t += dt) m.step(dt, players, true);
};

describe('Wesen: Tabelle', () => {
  it('hat fünfzehn Wesen mit eigenen Namen, wenigen Quadern und passenden Körpern', () => {
    expect(MOBS.map((m) => m.id)).toEqual(['kruemling', 'teigling', 'mehlwolke', 'frostling', 'kaktusigel', 'moorblubb', 'stollenwuehler', 'flatterkarte', 'rollwuerfel', 'glutling', 'kippturm', 'roesselhupf', 'ofenkoloss', 'meister-sechs', 'schattendame']);
    for (const m of MOBS) {
      expect(m.parts.length).toBeLessThanOrEqual(m.boss ? BOSS_PARTS_MAX : MOB_PARTS_MAX);
      // Entweder eine Landschaft oder die Höhle, nie beides, oder ein Dungeon.
      expect([m.biomes.length > 0, m.cave !== undefined, m.dungeon === true].filter(Boolean)).toHaveLength(1);
      for (const w of HUD_VIOLENCE_WORDS) expect(m.name.toLowerCase()).not.toContain(w);
      for (const q of m.parts) {
        expect(q.color).toMatch(/^#[0-9a-f]{6}$/);
        expect(q.at[1] - q.size[1] / 2).toBeGreaterThanOrEqual(-1e-6);
        expect(q.at[1] + q.size[1] / 2).toBeLessThanOrEqual(m.height + (m.boss ? 1 : 0) + 0.1);
      }
    }
    // Ein Netz für alle: weit unter dem Dreieck-Budget.
    expect(MOB_LIMIT_DESKTOP * MOB_PARTS_MAX * 12).toBeLessThan(5000);
  });

  it('bewegt jede Gangart und hält bei reduzierter Bewegung still', () => {
    const pose = (): MobPartPose => ({ x: 0, y: 0, z: 0, sx: 0, sy: 0, sz: 0 });
    for (const def of MOBS) {
      const at = (t: number, calm: boolean) => def.parts.map((q, i) => ({ ...mobPartPose(def, q, i, t, true, calm, pose()) }));
      expect(at(0.3, false)).not.toEqual(at(0.6, false));
      expect(at(0.3, true)).toEqual(at(0.6, true));
      for (const q of at(0.37, false)) for (const v of Object.values(q)) expect(Number.isFinite(v)).toBe(true);
    }
  });
});

describe('Wesen: Landschaften (Etappe 4)', () => {
  it('jede Landschaft hat ihr eigenes Wesen, jeder Fund ist fest und bekannt', () => {
    const only = (b: string) => MOBS.filter((m) => (m.biomes as readonly string[]).includes(b)).map((m) => m.id);
    expect(['wueste', 'schnee', 'sumpf'].map(only)).toEqual([['kaktusigel'], ['frostling'], ['moorblubb']]);
    expect(only('wiese')).toContain('kruemling');
    expect(only('wald')).toContain('teigling');
    for (const m of MOBS) for (const d of m.drops) expect(KLOETZCHEN_ITEMS.some((i) => i.id === d.item) && d.count > 0).toBe(true);
  });

  it('Tarnung: Kaktusigel mit geschlossenen Augen, Moorblubb bis zu den Augen im Boden', () => {
    const [igel, blubb] = [MOBS[4]!, MOBS[5]!];
    const pose = (def: (typeof MOBS)[number], i: number, awake: number) => hidePose(def, def.parts[i]!, awake, mobPartPose(def, def.parts[i]!, i, 0, false, true, { x: 0, y: 0, z: 0, sx: 0, sy: 0, sz: 0 }));
    expect(pose(igel, 10, 0).sy).toBeLessThan(pose(igel, 10, 1).sy / 3);
    expect(pose(igel, 0, 0)).toEqual(pose(igel, 0, 1));
    const body = pose(blubb, 0, 0);
    expect(body.y + body.sy / 2).toBeLessThan(0.05);
    const eye = pose(blubb, 6, 0);
    expect(eye.y).toBeGreaterThan(0.1);
  });
});

describe('Wesen: Welt', () => {
  it('entstehen um die Person, laufen auf festem Boden, bleiben unter der Grenze und ändern nichts', () => {
    const at: Vec3 = [40, 12, 40];
    for (const gen of [1, 2] as const) {
      const { grid, mobs } = world([40, 40], gen, MOB_LIMIT_SMALL);
      const chunks = grid.chunks.size;
      const revs = [...grid.chunks.values()].map((c) => c.revision).join();
      run(mobs, [at], 40);
      expect(mobs.mobs.size).toBeGreaterThan(1);
      expect(mobs.mobs.size).toBeLessThanOrEqual(MOB_LIMIT_SMALL);
      const before = new Map(mobs.list().map((m) => [m.nr, [...m.agent.pos]]));
      run(mobs, [at], 10);
      expect(mobs.list().some((m) => before.has(m.nr) && Math.hypot(m.agent.pos[0] - before.get(m.nr)![0]!, m.agent.pos[2] - before.get(m.nr)![2]!) > 0.5)).toBe(true);
      expect(grid.chunks.size).toBe(chunks);
      expect([...grid.chunks.values()].map((c) => c.revision).join()).toBe(revs);
    }
  });

  it('entstehen nie am Startplatz und verschwinden, wenn alle weit weg sind', () => {
    const { mobs } = world([8, 8], 1);
    for (let x = -10; x <= 26; x += 1) for (let z = -10; z <= 26; z += 1) if (Math.hypot(x - 8, z - 8) < MOB_SAFE_RADIUS) expect(mobs.freeGround(MOBS[0]!, x, z)).toBeNull();
    const far = world([40, 40]).mobs;
    run(far, [[40, 12, 40]], 30);
    expect(far.mobs.size).toBeGreaterThan(0);
    far.step(0.05, [[40 + 2 * MOB_DESPAWN, 12, 40]], true);
    expect(far.mobs.size).toBe(0);
  });

  it('passen zur Landschaft', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 8; i += 1) {
      const c = [200 * Math.cos(i), 200 * Math.sin(i)] as const;
      const { mobs } = world([c[0], c[1]]);
      run(mobs, [[c[0], 12, c[1]]], 20);
      for (const m of mobs.list()) seen.add(MOBS[m.kind]!.id);
    }
    expect(seen.size).toBeGreaterThanOrEqual(3);
  });

  it('schickt einen kleinen Stand, Gäste gleiten nach, und der nächste Host rechnet damit weiter', () => {
    const at: Vec3 = [40, 12, 40];
    const host = world([40, 40]).mobs;
    const guest = world([40, 40]).mobs;
    run(host, [at], 40);
    const packed = host.pack();
    expect(JSON.stringify({ k: 'e', s: 1, p: { type: 'mobs', l: packed, by: 'x'.repeat(24) } }).length).toBeLessThan(2000);
    expect(guest.receive(JSON.parse(JSON.stringify(packed)))).toBe(true);
    expect(guest.pack().map((m) => m.slice(0, 2))).toEqual(packed.map((m) => m.slice(0, 2)));
    run(host, [at], 2);
    guest.receive(host.pack());
    for (let i = 0; i < 40; i += 1) guest.step(0.05, [at], false);
    for (const m of host.list()) {
      const g = guest.mobs.get(m.nr)!;
      expect(Math.hypot(g.agent.pos[0] - m.agent.pos[0], g.agent.pos[2] - m.agent.pos[2])).toBeLessThan(0.1);
    }
    const numbers = [...guest.mobs.keys()];
    guest.step(0.05, [at], true);
    expect([...guest.mobs.keys()].filter((n) => numbers.includes(n)).length).toBe(numbers.length);
    // Ohne Nachricht räumt ein Gast auf, statt Wesen einfrieren zu lassen.
    guest.receive(host.pack());
    for (let i = 0; i < 450; i += 1) guest.step(0.05, [at], false);
    expect(guest.mobs.size).toBe(0);
  });

  it('nimmt nur geprüfte Listen und nur vom Host an; das Dokument bleibt unberührt', () => {
    expect(isValidMobList([[1, 0, 1, 2, 3, 4, 0]])).toBe(true);
    for (const bad of [null, [[1]], [[1, 0, 'x', 0, 0, 0, 0]], [[1, 0, 0.5, 0, 0, 0, 0]], [[0, 0, 0, 0, 0, 0, 0]], Array.from({ length: 33 }, () => [1, 0, 0, 0, 0, 0, 0])]) expect(isValidMobList(bad)).toBe(false);
    const ev = { type: 'mobs' as const, l: [[1, 0, 1, 2, 3, 4, 0]] as [number, number, number, number, number, number, number][], by: 'a' };
    expect(isValidKloetzchenEvent(ev, 'a', 'a', true)).toBe(true);
    expect(isValidKloetzchenEvent(ev, 'a', 'b', true)).toBe(false);
    const doc = createStarterKloetzchenDoc();
    expect(applyKloetzchenEvent(doc, ev, 'a')).toBe(doc);
    const { mobs } = world([40, 40]);
    expect(mobs.receive([[5, 99, 0, 0, 0, 0, 0]])).toBe(true);
    expect(mobs.mobs.size).toBe(0);
  });

  it('rechnet 24 Wesen in kleinen Schritten', () => {
    const { mobs } = world([40, 40]);
    const at: Vec3[] = [[40, 12, 40], [30, 12, 50], [55, 12, 40], [40, 12, 60]];
    run(mobs, at, 60);
    const start = performance.now();
    run(mobs, at, 10, 1 / 60);
    const perFrame = (performance.now() - start) / 600;
    console.info(`Wesen: ${mobs.mobs.size}, ${perFrame.toFixed(3)} ms je Bild`);
    expect(perFrame).toBeLessThan(4);
  });
});
