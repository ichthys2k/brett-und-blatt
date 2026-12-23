import { FLAG_UNBUILT, unpackActors } from '@brett-und-blatt/strategie/light';
import { describe, expect, it } from 'vitest';
import { ACTOR_KINDS, DIG_WORK, FIND_CRUMBS, Ground, HOMES, ID, LOAD_MAX, NEWS, ROOMS, START, UNITS, antGame, blockCentre, canDig, colonyOf, createAntMap, isOpen, mirrorBlock, neighbours, nestOf, roomsOf, runtimeOf, supplyOf, wayTo, type AntCommand, type AntOptions, type AntState } from '../src/rules';

const ME = [{ id: 'ich', name: 'Ich', team: 1 as const, pick: '' }];
const start = (o: Partial<AntOptions> = {}, seed = 'probe', roster: typeof ME = ME): AntState => antGame.create({ ...antGame.defaultOptions, ...o }, roster, seed);
const run = (s: AntState, seconds: number) => {
  for (let i = 0; i < seconds * 20 && !antGame.isOver(s); i += 1) antGame.tick(s, 0.05);
};
const send = (s: AntState, c: AntCommand) => {
  expect(antGame.validCommand(c)).toBe(true);
  antGame.command(s, 'ich', c);
};
const mine = (s: AntState) => s.units.filter((u) => u.team === 1);
/** Beide Seiten spielt der Bot; gibt Sieger und Dauer zurück. */
const botMatch = (seed: string, bots: AntOptions['bots'], goal: AntOptions['goal'] = 1000) => {
  const s = start({ bots, goal }, seed, []);
  run(s, s.len + 5);
  return s;
};

describe('Karte', () => {
  it.each(['a', 'b', 'c', 'd', 'e', 'f'])('%s: punktsymmetrisch, alles erreichbar', (seed) => {
    const m = createAntMap(seed);
    m.ground.forEach((g, i) => {
      expect(m.ground[mirrorBlock(i)]).toBe(g);
      expect(m.finds[mirrorBlock(i)]).toBe(m.finds[i]);
    });
    expect([...m.ground].filter((g) => g === Ground.stein)).toHaveLength(6);
    expect([...m.finds].filter(Boolean)).toHaveLength(10);
    for (const o of m.obstacles) expect(m.obstacles.some((p) => p.what === o.what && Math.abs(p.x + o.x) < 1e-9 && Math.abs(p.z + o.z) < 1e-9)).toBe(true);
    const s = start({}, seed);
    for (const src of s.sources) for (const t of [1, 2] as const) expect(wayTo(s, { x: HOMES[t][0], z: HOMES[t][1] }, src.x, src.z)).toBeLessThan(75);
  });
});

describe('Sammeln', () => {
  it('trägt Krümel zur Königin und macht von allein weiter', () => {
    const s = start();
    send(s, { c: 'use', u: mine(s).map((u) => u.id), id: ID.source });
    run(s, 45);
    const c = colonyOf(s, 1);
    expect(c.stored).toBeGreaterThanOrEqual(2 * START.workers * LOAD_MAX * 0.8);
    expect(c.crumbs).toBe(START.crumbs + c.stored);
    expect(mine(s).every((u) => u.habit === 0)).toBe(true);
  });

  it('leere Stellen wachsen nach; bis dahin geht es woanders weiter', () => {
    const s = start();
    s.sources[0]!.left = 4;
    send(s, { c: 'use', u: mine(s).map((u) => u.id), id: ID.source });
    run(s, 60);
    // Kennt das Volk noch keine andere, suchen sie von allein.
    expect(mine(s).some((u) => u.habit !== 0)).toBe(true);
    expect(s.sources[0]!.left).toBeGreaterThan(0);
  });
});

describe('Graben und Kammern', () => {
  const someBlock = (s: AntState) => [...s.ground.keys()].find((i) => nestOf(i) === 1 && canDig(s, i))!;

  it('gräbt nur, wo schon ein Gang hinführt; aus dem Block wird ein Raum', () => {
    const s = start();
    const hidden = [...s.ground.keys()].find((i) => nestOf(i) === 1 && s.ground[i] === Ground.erde && !canDig(s, i))!;
    send(s, { c: 'use', u: [], id: ID.block + hidden });
    expect(s.news[0].at(-1)![1]).toBe(NEWS.wege);
    const b = someBlock(s);
    // Ohne Auswahl helfen die zwei nächsten.
    send(s, { c: 'use', u: [], id: ID.block + b });
    expect(mine(s).filter((u) => u.orders[0]?.k === 'dig')).toHaveLength(2);
    run(s, DIG_WORK / 2 + 12);
    expect(s.ground[b]).toBe(Ground.raum);
    expect(runtimeOf(s).walk.blocked.length).toBe(48 * 48);
  });

  it('angehängte Blöcke gräbt sie nacheinander', () => {
    const s = start();
    const a = someBlock(s);
    const b = neighbours(a).find((j) => nestOf(j) === 1 && s.ground[j] === Ground.erde)!;
    const u = mine(s).map((v) => v.id);
    send(s, { c: 'use', u, id: ID.block + a });
    send(s, { c: 'use', u, id: ID.block + b, q: true });
    run(s, 30);
    expect(isOpen(s.ground[a]) && isOpen(s.ground[b])).toBe(true);
  });

  it('ein vergrabener Samen bringt Krümel', () => {
    const s = start();
    const b = someBlock(s);
    runtimeOf(s).map.finds[b] = 1;
    send(s, { c: 'use', u: [], id: ID.block + b });
    // Nur bis der Block offen ist: Danach sammeln die Ameisen von selbst weiter.
    for (let i = 0; i < 40 && !isOpen(s.ground[b]); i++) run(s, 1);
    expect(isOpen(s.ground[b])).toBe(true);
    expect(colonyOf(s, 1).stored).toBe(FIND_CRUMBS);
  });

  it('richtet eine Kinderstube ein, schafft Plätze und lässt mehr schlüpfen', () => {
    const s = start();
    colonyOf(s, 1).crumbs = 300;
    for (let i = 0; i < 6; i += 1) send(s, { c: 'train', k: 'arbeiterin' });
    // Fünf Ameisen, acht Plätze: drei Eier.
    expect(colonyOf(s, 1).queue).toHaveLength(3);
    send(s, { c: 'train', k: 'waechterin' });
    expect(colonyOf(s, 1).queue).toHaveLength(3);
    const b = someBlock(s);
    send(s, { c: 'use', u: [], id: ID.block + b });
    run(s, 25);
    send(s, { c: 'build', u: [], id: ID.room + b, k: 'kinderstube' });
    expect(supplyOf(s, 1)).toBe(8);
    run(s, 25);
    expect(roomsOf(s, 1, 'kinderstube')).toHaveLength(1);
    expect(supplyOf(s, 1)).toBe(14);
    expect(mine(s)).toHaveLength(8);
  });

  it('gibt beim Abbrechen alles zurück und nimmt keine fremden oder belegten Räume', () => {
    const s = start();
    const b = someBlock(s);
    send(s, { c: 'build', u: [], id: ID.room + b, k: 'kinderstube' });
    expect(s.rooms).toHaveLength(0);
    s.ground[b] = Ground.raum;
    send(s, { c: 'build', u: [], id: ID.room + b, k: 'kinderstube' });
    expect(colonyOf(s, 1).crumbs).toBe(START.crumbs - ROOMS.kinderstube.cost);
    send(s, { c: 'cancel', id: ID.room + b });
    expect(colonyOf(s, 1).crumbs).toBe(START.crumbs);
    expect(s.rooms).toHaveLength(0);
  });
});

describe('Wächterinnen', () => {
  function meet() {
    const s = start({}, 'treff', [...ME, { id: 'du', name: 'Du', team: 2 as unknown as 1, pick: '' }]);
    colonyOf(s, 1).crumbs = 100;
    s.rooms.push({ block: 200, team: 1, kind: 'wachstube', done: 1, timer: 0 });
    send(s, { c: 'train', k: 'waechterin' });
    run(s, 10);
    const guard = s.units.find((u) => u.kind === 'waechterin')!;
    const foe = s.units.find((u) => u.team === 2)!;
    return { s, guard, foe };
  }
  it('macht fremde Ameisen nass; die laufen heim, trocknen und sind wieder da', () => {
    const { s, guard, foe } = meet();
    Object.assign(guard, { x: 0, z: 5, post: [0, 5], orders: [] });
    Object.assign(foe, { x: 1, z: 7, load: 3 });
    run(s, 6);
    expect(foe.wet).toBe(true);
    expect(foe.load).toBe(0);
    const n = s.units.length;
    run(s, 25);
    expect(foe.wet).toBe(false);
    expect(foe.dry).toBe(1);
    expect(s.units.length).toBe(n);
  });
  it('im eigenen Bau bleibt jede trocken', () => {
    const { s, guard, foe } = meet();
    Object.assign(guard, { x: HOMES[2][0], z: HOMES[2][1] + 2, post: [HOMES[2][0], HOMES[2][1] + 2], orders: [] });
    run(s, 8);
    expect(foe.dry).toBe(1);
  });
});

describe('Rahmen', () => {
  it('zeigt nur, was das eigene Volk sieht', () => {
    const s = start();
    const f = antGame.frame(s, 'ich', 1);
    expect(antGame.validFrame(JSON.parse(JSON.stringify(f)))).toBe(true);
    const rows = unpackActors(f.a)!;
    expect(rows.filter((r) => r.team === 2)).toEqual([]);
    expect(rows.filter((r) => r.kind === ACTOR_KINDS.indexOf('arbeiterin'))).toHaveLength(START.workers);
    // Was das andere Volk gräbt, bleibt verborgen, bis es jemand sieht.
    const far = mirrorBlock([...s.ground.keys()].find((i) => nestOf(i) === 1 && canDig(s, i))!);
    s.ground[far] = Ground.raum;
    run(s, 1);
    expect(unpackActors(antGame.frame(s, 'ich', 2).a)!.some((r) => r.id === ID.block + far)).toBe(true);
    expect(JSON.stringify(f)).not.toContain('finds');
  });
  it('Baustellen tragen ihren Fortschritt', () => {
    const s = start();
    const b = [...s.ground.keys()].find((i) => nestOf(i) === 1 && canDig(s, i))!;
    s.ground[b] = Ground.raum;
    s.known[0][b] = Ground.raum;
    s.rooms.push({ block: b, team: 1, kind: 'pilzgarten', done: 0.5, timer: 0 });
    const row = unpackActors(antGame.frame(s, 'ich', 1).a)!.find((r) => r.id === ID.room + b)!;
    expect(row.flags & FLAG_UNBUILT).toBeTruthy();
    expect(row.extra).toBe(50);
  });
  it('unsinnige Befehle bleiben ohne Wirkung', () => {
    const s = start();
    for (const c of [null, {}, { c: 'go', u: [1], x: NaN, z: 0 }, { c: 'use', u: ['1'], id: 3 }, { c: 'train', k: 'riese' }, { c: 'build', u: [], id: 2, k: 'burg' }]) expect(antGame.validCommand(c)).toBe(false);
    const theirs = s.units.find((u) => u.team === 2)!;
    send(s, { c: 'go', u: [theirs.id], x: 0, z: 0 });
    expect(theirs.orders).toEqual([]);
    for (const id of [ID.block, ID.block + 999, ID.source + 99, 777]) send(s, { c: 'use', u: mine(s).map((u) => u.id), id });
    expect(mine(s).every((u) => u.orders.length === 0)).toBe(true);
  });
});

describe('Ganze Runden', () => {
  it.each(['leicht', 'mittel', 'schwer'] as const)('Bot gegen Bot (%s) endet mit einem Ergebnis', (bots) => {
    for (const seed of ['r1', 'r2', 'r3']) {
      const s = botMatch(seed, bots);
      expect(s.over, seed).not.toBeNull();
      expect(s.time).toBeLessThanOrEqual(s.len + 0.1);
      expect(Math.max(s.teams[0].stored, s.teams[1].stored)).toBeGreaterThan(200);
      expect(s.units.every((u) => Number.isFinite(u.x) && Number.isFinite(u.z))).toBe(true);
    }
  });
  it('höhere Stufen sind schneller am Ziel', () => {
    const time = (bots: AntOptions['bots']) => ['t1', 't2'].reduce((n, seed) => n + botMatch(seed, bots).time, 0) / 2;
    const [a, b, c] = [time('leicht'), time('mittel'), time('schwer')];
    expect(a).toBeGreaterThan(b);
    expect(b).toBeGreaterThan(c);
    // Zielgröße: 5 bis 10 Minuten.
    expect(c).toBeGreaterThan(270);
    expect(a).toBeLessThan(600);
  });
  it('gleicher Startwert, gleiche Runde', () => {
    const [a, b] = [botMatch('gleich', 'mittel', 500), botMatch('gleich', 'mittel', 500)];
    expect(a.time).toBe(b.time);
    expect(a.teams.map((t) => t.stored)).toEqual(b.teams.map((t) => t.stored));
  });
  it('ein gesicherter Stand spielt sich zu Ende', () => {
    const s = start({ goal: 500, bots: 'mittel' }, 'pause', []);
    run(s, 90);
    const t = antGame.load(JSON.parse(JSON.stringify(antGame.save(s))), [])!;
    expect(t.units).toHaveLength(s.units.length);
    run(t, t.len);
    expect(t.over).not.toBeNull();
    expect(antGame.load({ quatsch: 1 }, [])).toBeNull();
  });
  it('wer nichts tut, verliert gegen den Bot, ohne eine Ameise zu verlieren', () => {
    const s = start({ goal: 500, bots: 'leicht' }, 'ruhe');
    run(s, s.len + 5);
    expect(s.over!.winner).toBe(2);
    expect(mine(s)).toHaveLength(START.workers);
    expect(UNITS.arbeiterin.cost).toBeGreaterThan(0);
  });
});
