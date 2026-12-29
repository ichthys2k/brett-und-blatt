import { TOOL_POWER } from '@brett-und-blatt/graben';
import { UNITS_PER_WARE, firmMaterial, regionIndex, type HeightField, type LooseLayer } from '@brett-und-blatt/gelaende';
import { createWorksite, creditDug, loadWorksite, saveWorksite, type Tally } from '@brett-und-blatt/werkort';
import { describe, expect, it } from 'vitest';
import {
  GROW_STEPS, GROW_STEP_MS, MINE_MAX_POWER, MINE_POWER_PER_SECOND, RemoteMine, SharedMine, accountExpired, ACCOUNT_TTL_MS,
  MINE_SHAPE_VERSION, MINE_VERSION, mineDepths, mineMessage, mineRegion, mineStrata, readToMine, type FromMine, type MineAccount, type MineSpec, type StrokeRefusal, type ToMine,
} from '../src';

const SPEC: MineSpec = { id: 'berg', name: 'Berg', rock: 4, sole: 500, outline: [[-126, 160], [-60, 70], [40, 80], [62, 150], [20, 250], [-90, 240]] };
const AREA = mineRegion(SPEC);
const WORLD = { ground: 1 };
const groundM = (x: number, z: number): number => 20 + x / 50 + Math.sin(z / 30);
const MID = { i: (AREA.tx + 1.5) * 32, j: (AREA.tz + 1.5) * 32 };
const fresh = () => SharedMine.fresh(SPEC, WORLD, groundM);
const MINE_UNITS = fresh().full;
const sum = (tally: Tally | readonly LooseLayer[]): number => tally.reduce((n, [, units]) => n + units, 0);
const stroke = (seq: number, more = {}) => ({ seq, ...MID, power: 40, room: 500, ...more });
const ok = (r: MineAccount | StrokeRefusal): MineAccount => {
  if (typeof r === 'string') throw new Error(r);
  return r;
};
/** Räumt den Berg von außen nach innen ab; die Uhr läuft so schnell, dass die Tempogrenze nie greift. */
function clear(mine: SharedMine, keep: number, start: number): MineAccount {
  let account: MineAccount | null = null;
  let now = start;
  while (mine.left > keep) {
    for (let j = 32; j < 128; j++) for (let i = -64; i < 32; i++) {
      now += 10_000;
      const r = mine.dig('k', account, stroke((account?.seq ?? 0) + 1, { i, j, room: 100_000 }), now, () => 's');
      if (typeof r !== 'string') account = r;
    }
    while (mine.sliding > 0) mine.tend(start);
  }
  return account!;
}

describe('Abbauberg', () => {
  it('ist ein Stück Gelände: am Umriss läuft er aus, tiefer als bis zur Sohle geht es nie', () => {
    const mine = fresh();
    expect(AREA).toMatchObject({ tx: -2, tz: 1, tw: 3, th: 3 });
    const depths = mineDepths(SPEC, mine.ground);
    const at = (x: number, z: number): number => regionIndex(AREA, x / 2, z / 2);
    expect(mine.ground.cm[at(0, 150)]).toBe(Math.round(groundM(0, 150) * 100));
    expect(depths[at(0, 150)]).toBe(mine.ground.cm[at(0, 150)]! - SPEC.sole);
    expect(depths[at(-122, 70)]).toBe(0);
    expect(depths[at(-122, 160)]).toBeGreaterThan(0);
    expect(depths[at(-122, 160)]).toBeLessThan(700);
    expect(mine.left).toBe(depths.reduce((n, d) => n + d, 0));
  });

  it('schreibt dem Konto genau das gut, was dem Berg fehlt', () => {
    const mine = fresh();
    let account: MineAccount | null = null;
    for (let n = 1; n <= 400; n++) {
      account = ok(mine.dig('k', account, stroke(n, { i: MID.i + (n % 5), j: MID.j + (n % 7) }), n * 250, () => 'serie'));
      mine.tend(n * 250);
    }
    expect(account).toMatchObject({ serial: 'serie', seq: 400 });
    expect(sum(account!.total)).toBeGreaterThan(50 * UNITS_PER_WARE);
    expect(MINE_UNITS - mine.left).toBe(sum(account!.total));
  });

  it('führt einen doppelt gesendeten Stich einmal aus', () => {
    const mine = fresh();
    const first = ok(mine.dig('k', null, stroke(1), 0, () => 's'));
    const { left } = mine;
    expect(mine.dig('k', first, stroke(1), 0, () => 'x')).toBe(first);
    expect(mine.left).toBe(left);
  });

  it('gibt nicht mehr heraus, als in den Beutel passt', () => {
    expect(sum(ok(fresh().dig('k', null, stroke(1, { room: 3 }), 0, () => 's')).total)).toBe(3);
  });

  it('kennt das beste Grabewerkzeug', () => {
    expect(MINE_MAX_POWER).toBe(Math.max(...TOOL_POWER.hoe));
  });

  it('begrenzt nur das Tempo, und zwar je Konto', () => {
    const mine = fresh();
    let done = 0;
    let account: MineAccount | null = null;
    for (let now = 0; now < 10_000; now += 20) {
      const r = mine.dig('k', account, stroke(done + 1, { power: MINE_MAX_POWER }), now, () => 's');
      if (typeof r === 'string') expect(r).toBe('tempo');
      else {
        account = r;
        done++;
      }
    }
    // Zehn Sekunden Werkzeugtempo und zwei Sekunden Vorrat.
    expect(done).toBeLessThanOrEqual((12 * MINE_POWER_PER_SECOND) / MINE_MAX_POWER);
    expect(done).toBeGreaterThanOrEqual((11 * MINE_POWER_PER_SECOND) / MINE_MAX_POWER);
    expect(typeof mine.dig('anderes', null, stroke(1), 9_990, () => 't')).toBe('object');
  });

  it('gräbt nicht außerhalb, nicht am Rand und nicht unter das Grundgelände', () => {
    const mine = fresh();
    expect(mine.dig('k', null, stroke(1, { i: MID.i + 500 }), 0, () => 's')).toBe('bounds');
    expect(mine.dig('k', null, stroke(1, { i: AREA.tx * 32 }), 0, () => 's')).toBe('bounds');
    expect(mine.dig('k', null, stroke(1, { i: AREA.tx * 32 + 1, j: AREA.tz * 32 + 1 }), 0, () => 's')).toBe('ground');
    expect(mine.left).toBe(MINE_UNITS);
  });

  it('wächst leer in zwei Wochen ganz nach und übersteht dabei das Neuladen', () => {
    let mine = fresh();
    const start = 1e12;
    const account = clear(mine, MINE_UNITS / 20, start);
    expect(sum(account.total)).toBe(MINE_UNITS - mine.left);
    mine.tend(start);
    expect(mine.growing).toBe(start);
    expect(mine.due()).toBe(start + GROW_STEP_MS);
    expect(mine.tend(start + GROW_STEP_MS - 1)).toBe(false);
    mine.tend(start + (GROW_STEPS / 2) * GROW_STEP_MS);
    expect(mine.left / MINE_UNITS).toBeGreaterThan(0.49);
    expect(mine.left / MINE_UNITS).toBeLessThan(0.56);
    const again = SharedMine.load(SPEC, WORLD, mine.entries());
    if (typeof again === 'string') throw new Error(again);
    mine = again;
    mine.tend(start + GROW_STEPS * GROW_STEP_MS);
    expect(mine.left).toBe(MINE_UNITS);
    expect(mine.rows()).toEqual([]);
    expect(mine.growing).toBeNull();
    expect(mine.due()).toBeNull();
  }, 120_000);

  it('lässt sich zurücksetzen, ohne Konten anzufassen', () => {
    const mine = fresh();
    const account = ok(mine.dig('k', null, stroke(1), 0, () => 's'));
    mine.changes();
    mine.reset();
    expect(mine.left).toBe(MINE_UNITS);
    expect(mine.changes()).toEqual([[48 * 96 + 48]]);
    expect(sum(ok(mine.dig('k', account, stroke(2), 1000, () => 'x')).total)).toBeGreaterThan(sum(account.total));
  });

  it('erkennt beim Laden neue Landschaft, neuere Server und Beschädigtes', () => {
    const saved = fresh().entries();
    expect(SharedMine.load(SPEC, WORLD, saved)).toBeInstanceOf(SharedMine);
    expect(SharedMine.load(SPEC, { ground: 2 }, saved)).toBe('outdated');
    expect(SharedMine.load({ ...SPEC, outline: SPEC.outline.map(([x, z]) => [x + 64, z] as const) }, WORLD, saved)).toBe('outdated');
    expect(SharedMine.load(SPEC, { ground: 0 }, saved)).toBe('newer');
    expect(SharedMine.load(SPEC, WORLD, { ...saved, berg: '{}' })).toBe('broken');
    expect(SharedMine.load(SPEC, WORLD, {})).toBe('broken');
  });

  it('behält Löcher und Loses, wenn sich nur das Gestein ändert', () => {
    const mine = fresh();
    let account: MineAccount | null = null;
    for (let n = 1; n <= 60; n++) account = ok(mine.dig('k', account, stroke(n), n * 1000, () => 's'));
    while (mine.sliding > 0) mine.tend(0);
    const saved = mine.entries();
    const [key, head] = Object.entries(saved).find(([, text]) => text.includes('"strata"'))!;
    const before = (strata: number) => ({ ...saved, [key]: head.replace(`"strata":${MINE_VERSION}`, `"strata":${strata}`) });
    const crumbly: MineSpec = { ...SPEC, weathered: 200 };
    const read = SharedMine.load(crumbly, WORLD, before(MINE_SHAPE_VERSION)) as SharedMine;
    expect(read.rows()).toEqual(mine.rows());
    expect(read.rows().length).toBeGreaterThan(0);
    expect(read.left).toBe(mine.left);
    expect(read.stamp.strata).toBe(MINE_VERSION);
    // Das Konto zählt weiter.
    expect(sum(ok(read.dig('k', account, stroke(61), 100_000, () => 'neu')).total)).toBeGreaterThan(sum(account!.total));
    expect(SharedMine.load(crumbly, WORLD, before(MINE_SHAPE_VERSION - 1))).toBe('outdated');
  });

  it('verwittertes Gestein: gleich unter dem Gras Platten mit Erde dazwischen, darunter nur Fels', () => {
    const bands = mineStrata({ ...SPEC, weathered: 200 }).bands(0, 0, 3000);
    const at = (depth: number) => firmMaterial(bands, 3000 - depth);
    expect([0, 19, 20, 39, 40, 49, 50, 199, 200, 900].map(at)).toEqual([1, 1, 4, 4, 1, 1, 4, 1, 4, 4]);
    expect(mineStrata(SPEC).bands(0, 0, 3000)).toHaveLength(2);
  });

  it('löscht Konten 90 Tage nach dem letzten Stich', () => {
    const account = { serial: 's', seq: 1, total: [], at: 5 };
    expect(accountExpired(account, 4 + ACCOUNT_TTL_MS)).toBe(false);
    expect(accountExpired(account, 5 + ACCOUNT_TTL_MS)).toBe(true);
  });

  it('nimmt nur wohlgeformte Nachrichten', () => {
    const key = 'ab'.repeat(16);
    expect(readToMine(JSON.stringify({ t: 'hallo', key, name: 'x' }))).toEqual({ t: 'hallo', key });
    expect(readToMine(JSON.stringify({ t: 'stich', ...stroke(1), extra: 1 }))).toEqual({ t: 'stich', ...stroke(1) });
    for (const bad of ['', 'null', '{}', '{"t":"hallo","key":"kurz"}', 'x'.repeat(500), JSON.stringify({ t: 'stich', ...stroke(1, { power: MINE_MAX_POWER + 1 }) }), JSON.stringify({ t: 'stich', ...stroke(0) }), JSON.stringify({ t: 'stich', ...stroke(1, { room: 1.5 }) })]) expect(readToMine(bad)).toBeNull();
  });
});

describe('Gerät am Abbauberg', () => {
  const flat: HeightField = { cm: () => 7, surface: () => null, revision: () => 0 };
  /** Kleiner Server mit einem Konto, dessen Leitung abreißen kann. */
  function table() {
    const mine = fresh();
    let account: MineAccount | null = null;
    let now = 0;
    const hello = (): FromMine => mineMessage(SPEC.id, mine, account);
    const handle = (m: ToMine): FromMine => {
      if (m.t === 'hallo') return hello();
      now += 250;
      const r = mine.dig('k', account, m, now, () => 'serie');
      if (typeof r !== 'string') account = r;
      mine.tend(now);
      return { t: 'stich', seq: m.seq, refused: typeof r === 'string' ? r : null, account };
    };
    return { mine, hello, handle, total: () => sum(account?.total ?? []), ground: (): FromMine => ({ t: 'boden', rows: mine.changes(), left: mine.left, growing: mine.growing }) };
  }

  it('zeigt überall dieselben Höhen wie der Server und meldet nur geänderte Kacheln', () => {
    const { mine, hello, handle, ground } = table();
    const remote = new RemoteMine(SPEC, flat);
    expect(remote.covers(AREA.tx, AREA.tz)).toBe(false);
    expect(remote.cm(MID.i, MID.j)).toBe(7);
    remote.receive(hello());
    const before = remote.revision(AREA.tx + 1, AREA.tz + 1);
    const corner = remote.revision(AREA.tx, AREA.tz);
    for (let n = 0; n < 60; n++) remote.receive(handle(remote.dig({ ...MID, power: 40, room: 500 })!));
    while (mine.sliding > 0) mine.tend(0);
    remote.receive(ground());
    const twin = new RemoteMine(SPEC, flat);
    twin.receive(hello());
    for (let j = 32; j < 128; j++) for (let i = -64; i < 32; i++) {
      expect(remote.cm(i, j)).toBe(twin.cm(i, j));
      expect(remote.surface(i, j)).toEqual(twin.surface(i, j));
    }
    expect(remote.revision(AREA.tx + 1, AREA.tz + 1)).toBeGreaterThan(before);
    expect(remote.revision(AREA.tx, AREA.tz)).toBe(corner);
    expect(remote.cm(200, 200)).toBe(7);
  });

  it('bringt bei Abbrüchen, verlorenen Antworten und Abstürzen jede Einheit genau einmal in den Beutel', () => {
    let state = 12345;
    const chance = (percent: number): boolean => (state = (state * 1103515245 + 12345) % 2147483648) % 100 < percent;
    const server = table();
    let remote = new RemoteMine(SPEC, flat);
    let worksite = createWorksite('w');
    let saved = saveWorksite(worksite);
    const take = (m: FromMine): void => {
      const { account, send } = remote.receive(m);
      if (account) worksite = creditDug(worksite, account);
      if (send) take(server.handle(send));
    };
    take(server.hello());
    for (let n = 0; n < 600; n++) {
      const sent = remote.dig({ i: MID.i + (n % 9), j: MID.j + (n % 4), power: 40, room: 500 });
      if (sent && !chance(10)) {
        const answer = server.handle(sent);
        if (chance(10)) server.handle(sent);
        if (!chance(15)) take(answer);
      }
      if (chance(30)) saved = saveWorksite(worksite);
      if (chance(8)) {
        // Die App endet und startet mit dem letzten gesicherten Stand.
        const read = loadWorksite(saved, { ground: 1, strata: 1 });
        if (!read.ok) throw new Error(read.reason);
        worksite = read.worksite;
        remote = new RemoteMine(SPEC, flat);
      }
      if (remote.waiting || !remote.ready) take(server.hello());
    }
    take(server.hello());
    expect(server.total()).toBeGreaterThan(1000);
    expect(sum(worksite.bag.materials)).toBe(server.total());
  });
});
