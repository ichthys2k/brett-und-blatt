import { HUD_PRESSURE_WORDS, HUD_VIOLENCE_WORDS } from '@brett-und-blatt/hud/light';
import { FLAG_REMEMBERED, isBlockedAt, buildFlow, cellIndex, unpackActors, unpackGrid, type RosterEntry } from '@brett-und-blatt/strategie/light';
import { describe, expect, it } from 'vitest';
import {
  ARENA, ARENA_ACTOR_KINDS, ARENA_SIZE, BUFF_LABELS, HERO_MODULES, HEROES, HERO_IDS, ITEMS, LANES, NEWS, SLOTS, SNOWMEN, sees, aimShapes, arenaGame, castAbility, castProblem, flagsOf, freshMap, isOpen, laneAt, laneProgress, newsText, priceFor, readArea, readFx, runtimeOf, spawnOf,
  kindIndex, type Thing, type ArenaCommand, type ArenaState, type Hero, type HeroId,
} from '../src/rules';
import { buildWall, shove, soak } from '../src/core';
import { isFlipped } from '../src/ui/targets';

const dt = 1 / 20;
const me = (pick: HeroId | '' = '', team: 1 | 2 = 1, id = 'ich'): RosterEntry => ({ id, name: id, team, pick });
const run = (s: ArenaState, seconds: number): void => {
  for (let i = 0; i < seconds * 20 && !s.over; i += 1) arenaGame.tick(s, dt);
};
/** Runde nur mit Menschen, die nichts tun: ein ruhiger Übungsplatz. */
function quiet(a: HeroId, b: HeroId = 'bruno'): { s: ArenaState; me: Hero; pal: Hero; foe: Hero } {
  const rest = (x: HeroId): HeroId[] => HERO_IDS.filter((h) => h !== x).slice(0, 2);
  const roster = [me(a), ...rest(a).map((p, i) => me(p, 1, `a${i}`)), me(b, 2, 'gegner'), ...rest(b).map((p, i) => me(p, 2, `b${i}`))];
  const s = arenaGame.create({ minutes: 8, bots: 'mittel' }, roster, 'ruhe');
  return { s, me: s.heroes[0]!, pal: s.heroes[1]!, foe: s.heroes[3]! };
}
const put = (s: ArenaState, h: Hero, x: number, z: number): void => {
  h.x = x;
  h.z = z;
  h.order = { k: 'none' };
  void s;
};
const strong = (h: Hero): void => {
  h.level = 8;
  h.points = 0;
  h.ranks = [3, 3, 3, 2];
};
const snapshot = (s: ArenaState): string => JSON.stringify(s);

describe('Marktplatz', () => {
  it('ist punktsymmetrisch', () => {
    const last = ARENA_SIZE * ARENA_SIZE - 1;
    for (let i = 0; i <= last; i += 1) {
      expect(ARENA.blocked[i]).toBe(ARENA.blocked[last - i]);
      expect(ARENA.brush[i]).toBe(ARENA.brush[last - i]);
      if (ARENA.brush[i]) expect(ARENA.blocked[i]).toBe(0);
      if (ARENA.water[i]) expect(ARENA.blocked[i]).toBe(1);
    }
    for (const p of SNOWMEN) expect(SNOWMEN.some((q) => q.team !== p.team && q.row === p.row && q.x === -p.x && q.z === -p.z)).toBe(true);
  });

  it('verbindet beide Häuser über jeden der beiden Wege', () => {
    for (const lane of [0, 1] as const) {
      // Alles außer dem Weg und den Häusern zumachen: Der Weg allein muss reichen.
      const map = freshMap();
      for (let i = 0; i < map.blocked.length; i += 1) {
        const x = (i % ARENA_SIZE) + 0.5 - 36;
        const z = Math.floor(i / ARENA_SIZE) + 0.5 - 36;
        if (laneProgress(lane, x, z).d > 5 && Math.hypot(Math.abs(x) - 28, z) > 8) map.blocked[i] = 1;
      }
      const [ax, az] = spawnOf(1);
      const [bx, bz] = spawnOf(2);
      expect(buildFlow(map, cellIndex(map, ax, az)).dist[cellIndex(map, bx, bz)]).toBeLessThan(1200);
      for (const [x, z] of LANES[lane]!.slice(1, -1)) expect(map.blocked[cellIndex(map, x, z)]).toBe(0);
    }
  });

  it('hat kein unerreichbares freies Feld', () => {
    const map = freshMap();
    const flow = buildFlow(map, cellIndex(map, ...(spawnOf(1) as [number, number])));
    for (let i = 0; i < map.blocked.length; i += 1) if (!map.blocked[i]) expect(flow.dist[i]).toBeLessThan(0xffff);
  });
});

describe('Texte', () => {
  it('sind kurz und ohne Gewalt- oder Druckwörter', () => {
    const texts: string[] = [...ITEMS.flatMap((i) => [i.name, i.text]), ...Object.values(BUFF_LABELS)];
    for (const id of HERO_IDS) {
      const h = HEROES[id];
      texts.push(h.name, h.line, h.passive.name, h.passive.text);
      for (const k of SLOTS) for (const rank of [1, 2, 3]) texts.push(h.abilities[k].name, h.abilities[k].describe(rank, 60));
      expect(h.order).toHaveLength(8);
      for (const item of h.build) expect(ITEMS.some((i) => i.id === item)).toBe(true);
    }
    const heroes = [[1, 0, 1, 1, 1, 100, 0]];
    NEWS.forEach((_, kind) => texts.push(newsText([1, kind, 1, 1], heroes, 9) ?? '', newsText([1, kind, 2, 1], heroes, 1) ?? ''));
    for (const t of texts) {
      expect(t.length, t).toBeLessThanOrEqual(140);
      expect([...HUD_VIOLENCE_WORDS, ...HUD_PRESSURE_WORDS].filter((w) => t.toLowerCase().includes(w)), t).toEqual([]);
      expect(t).not.toMatch(/undefined|NaN/);
    }
  });
  it('nennt je Rang andere Zahlen', () => {
    for (const id of HERO_IDS) for (const k of SLOTS) expect(HEROES[id].abilities[k].describe(1)).not.toBe(HEROES[id].abilities[k].describe(2));
  });
});

describe('Aufstellung', () => {
  it('füllt mit Bots auf und vergibt jede Figur je Team nur einmal', () => {
    const s = arenaGame.create({ minutes: 5, bots: 'leicht' }, [me('ente'), me('ente', 1, 'zwei'), me('', 2, 'drei')], 'x');
    expect(s.heroes.map((h) => h.by)).toEqual(['ich', 'zwei', '', 'drei', '', '']);
    expect(HERO_IDS[s.heroes[0]!.hero]).toBe('ente');
    for (const t of [0, 3]) expect(new Set(s.heroes.slice(t, t + 3).map((h) => h.hero)).size).toBe(3);
  });
  it('gibt Plätze beim Weggang an Bots und beim Beitritt an Menschen', () => {
    const s = arenaGame.create({ minutes: 5, bots: 'leicht' }, [me('ente')], 'x');
    arenaGame.setRoster(s, [me('', 2, 'neu')]);
    expect(s.heroes[0]!.by).toBe('');
    expect(s.heroes.filter((h) => h.by === 'neu')).toHaveLength(1);
    expect(s.heroes.find((h) => h.by === 'neu')!.team).toBe(2);
    run(s, 5);
    expect(s.heroes[0]!.order.k).not.toBe('none');
  });
});

describe('Ablauf', () => {
  it('ist bei gleichem Startwert gleich', () => {
    const a = arenaGame.create({ minutes: 8, bots: 'schwer' }, [], 'gleich');
    const b = arenaGame.create({ minutes: 8, bots: 'schwer' }, [], 'gleich');
    run(a, 90);
    run(b, 90);
    expect(snapshot(a)).toBe(snapshot(b));
  });

  it('spielt ganze Bot-Runden schnell zu Ende', { timeout: 30_000 }, () => {
    for (const bots of ['leicht', 'schwer'] as const) {
      const s = arenaGame.create({ minutes: 8, bots }, [], `ende-${bots}`);
      const start = performance.now();
      run(s, 481);
      expect(performance.now() - start).toBeLessThan(12_000);
      expect(arenaGame.isOver(s)).toBe(true);
      expect(s.time).toBeGreaterThan(150);
      expect(flagsOf(s, 1) + flagsOf(s, 2)).toBeGreaterThan(0);
      for (const h of s.heroes) expect(h.level).toBeGreaterThanOrEqual(5);
    }
  });

  it('schickt nasse Figuren nach Hause und lässt sie wiederkommen', () => {
    const { s, me: h, foe } = quiet('roessel');
    put(s, h, 0, -19);
    put(s, foe, 2.5, -19);
    h.dry = 5;
    for (let i = 0; i < 400 && h.wet <= 0; i += 1) arenaGame.tick(s, dt);
    expect(h.wet).toBeGreaterThan(5);
    expect(foe.cookies).toBeGreaterThan(450);
    arenaGame.command(s, 'ich', { c: 'move', x: 0, z: 0 });
    expect(h.order.k).toBe('none');
    run(s, 21);
    expect(h.wet).toBe(0);
    expect(h.dry).toBeGreaterThan(h.max * 0.99);
    expect(Math.hypot(h.x - spawnOf(1)[0], h.z)).toBeLessThan(2);
  });

  it('öffnet innen erst nach außen und die Teamfahne erst nach einem ganzen Weg', () => {
    const { s, me: h } = quiet('roessel');
    expect(isOpen(s, s.snowmen[4]!)).toBe(true);
    expect(isOpen(s, s.snowmen[5]!)).toBe(false);
    arenaGame.command(s, 'ich', { c: 'target', id: s.snowmen[5]!.id });
    expect(h.order.k).toBe('none');
    s.snowmen[4]!.dry = 0;
    expect(isOpen(s, s.banners[1]!)).toBe(false);
    s.snowmen[5]!.dry = 0;
    expect(isOpen(s, s.banners[1]!)).toBe(true);
    s.banners[1]!.dry = 1;
    put(s, h, 20, 0);
    arenaGame.command(s, 'ich', { c: 'target', id: s.banners[1]!.id });
    run(s, 5);
    expect(s.over).toEqual({ winner: 1, why: 'teamfahne' });
  });

  it('entscheidet am Ende nach Fahnen, dann Schneekraft, sonst gleich', () => {
    const end = (prep: (s: ArenaState) => void): ArenaState['over'] => {
      const { s } = quiet('ente');
      s.waves = 99;
      s.time = s.len - 0.01;
      prep(s);
      arenaGame.tick(s, dt);
      return s.over;
    };
    expect(end((s) => (s.snowmen[0]!.dry = 0))).toEqual({ winner: 2, why: 'fahnen' });
    expect(end((s) => (s.snowmen[5]!.dry -= 300))).toEqual({ winner: 1, why: 'schneekraft' });
    expect(end(() => undefined)).toEqual({ winner: 0, why: 'gleich' });
  });

  it('verteilt Punkte und kauft von selbst, wenn niemand etwas tut', () => {
    const { s, me: h } = quiet('ente');
    run(s, 4);
    expect(h.ranks).toEqual([0, 0, 0, 0]);
    expect(h.items.filter((i) => i >= 0)).toHaveLength(1);
    run(s, 3);
    expect(h.ranks).toEqual([1, 0, 0, 0]);
  });

  it('Knüppelbewegung läuft, hält ohne Nachschub an und umgeht Hindernisse', () => {
    const { s, me: h } = quiet('ente');
    put(s, h, 0, -19);
    arenaGame.command(s, 'ich', { c: 'stick', dx: 1, dz: 0 });
    run(s, 0.9);
    const x = h.x;
    expect(x).toBeGreaterThan(2.5);
    run(s, 2);
    expect(h.x - x).toBeLessThan(1);
    put(s, h, 0, -19);
    for (let i = 0; i < 100; i += 1) {
      arenaGame.command(s, 'ich', { c: 'stick', dx: 0, dz: -1 });
      arenaGame.tick(s, dt);
      expect(ARENA.blocked[cellIndex(freshMap(), h.x, h.z)]).toBe(0);
    }
  });
});

describe('Fähigkeiten', () => {
  for (const id of HERO_IDS) {
    for (const [slot, key] of SLOTS.entries()) {
      it(`${HEROES[id].name}: ${HEROES[id].abilities[key].name}`, () => {
        const def = HEROES[id].abilities[key];
        const { s, me: h, pal, foe } = quiet(id, id === 'bruno' ? 'ente' : 'bruno');
        // Alle anderen aus dem Weg.
        s.waves = 99;
        put(s, h, -3, -19);
        put(s, pal, -4.5, -18.5);
        const knight = key === 'q' && id === 'roessel';
        put(s, foe, knight ? 1 : def.aim === 'selbst' ? -0.5 : 1, knight ? -17 : -19);
        const cast: ArenaCommand = def.aim === 'freund' ? { c: 'cast', slot: key, id: pal.id } : { c: 'cast', slot: key, x: foe.x, z: foe.z };
        // Ohne Rang wirkungslos.
        h.ranks = [0, 0, 0, 0];
        h.points = 0;
        arenaGame.command(s, 'ich', cast);
        expect(h.cds[slot]).toBe(0);
        strong(h);
        run(s, 0.05);
        h.dry = h.max * 0.5;
        pal.dry = pal.max * 0.3;
        // „Ass im Ärmel“ braucht eine Fähigkeit, die gerade lädt.
        if (id === 'poldi' && key === 'e') h.cds = [5, 0, 0, 0];
        // „Gemerkt“ braucht eine gesehene Fähigkeit: Bruno, Schneewall.
        if (id === 'memo' && key === 'e') h.hs = [0, HERO_IDS.indexOf('roessel') * 10 + 1, 0, 0];
        // Ohne Puste wirkungslos.
        h.puste = def.cost[def.cost.length - 1]! - 1;
        arenaGame.command(s, 'ich', cast);
        expect(h.cds[slot]).toBe(0);
        h.puste = h.s.maxPuste;
        h.cd = 99;
        for (const o of s.heroes) if (o !== h) o.cd = 99;
        const before = { foe: foe.dry, fx: foe.x, fz: foe.z, pal: pal.dry, px: pal.x, hx: h.x, hz: h.z };
        expect(castProblem(h, slot)).toBeNull();
        arenaGame.command(s, 'ich', cast);
        expect(h.cds[slot]).toBeGreaterThan(3);
        // „Ass im Ärmel“ gibt selbst Puste dazu.
        expect(h.puste).toBeCloseTo(id === 'poldi' && key === 'e' ? h.s.maxPuste : h.s.maxPuste - def.cost[def.cost.length - 1]!, 3);
        // Gleich noch einmal geht nicht.
        const puste = h.puste;
        arenaGame.command(s, 'ich', cast);
        expect(h.puste).toBe(puste);
        const walls = s.walls.length;
        const buffs = new Set(h.buffs.map((b) => b.k));
        const slowed = new Set<string>();
        let gone = 0;
        let far = 0;
        for (let i = 0; i < 40; i += 1) {
          if (id === 'roessel' && key === 'e') arenaGame.command(s, 'ich', { c: 'stick', dx: 1, dz: 0 });
          arenaGame.tick(s, dt);
          for (const b of foe.buffs) slowed.add(b.k);
          for (const b of pal.buffs) buffs.add(b.k);
          far = Math.max(far, Math.hypot(h.x - before.hx, h.z - before.hz));
          gone = Math.max(gone, Math.hypot(foe.x - before.fx, foe.z - before.fz));
        }
        const wet = before.foe - foe.dry;
        const what = `${id}-${key}`;
        if (['roessel-q', 'roessel-w', 'roessel-r', 'bruno-q', 'herzeline-w', 'joker-q', 'joker-r', 'wuerfel-q', 'wuerfel-e', 'wuerfel-r', 'ente-q', 'ente-e', 'ente-r'].includes(what)) expect(wet).toBeGreaterThan(50);
        if (['roessel-q', 'roessel-r'].includes(what)) expect(far).toBeGreaterThan(3.5);
        if (what === 'roessel-e') expect(h.x - before.hx).toBeGreaterThan(8);
        if (what === 'bruno-w') expect(walls).toBe(1);
        if (what === 'bruno-e') expect([buffs.has('schild'), Math.abs(h.x - before.px) < 1]).toEqual([true, true]);
        if (what === 'bruno-r') expect([buffs.has('festung'), pal.dry > before.pal + 30, slowed.has('langsam')]).toEqual([true, true, true]);
        if (['herzeline-q', 'herzeline-r'].includes(what)) expect(pal.dry - before.pal).toBeGreaterThan(100);
        if (what === 'herzeline-e') expect(slowed.has('langsam')).toBe(true);
        if (what === 'joker-w') expect(s.helpers.some((u) => u.sort === 'doppel' && u.kind === h.kind)).toBe(true);
        if (what === 'joker-e') expect(buffs.has('tarnung')).toBe(true);
        if (what === 'joker-r') expect(gone).toBeGreaterThan(3);
        if (what === 'wuerfel-w') expect(buffs.has('schild')).toBe(true);
        if (what === 'ente-w') expect(slowed.has('langsam')).toBe(true);
        if (['lotte-q', 'lotte-w', 'kalle-q', 'klara-q', 'nele-r', 'poldi-r', 'balduin-e', 'kalle-r'].includes(what)) expect(wet).toBeGreaterThan(50);
        if (['lotte-q', 'lotte-r', 'kalle-w'].includes(what)) expect(far).toBeGreaterThan(2);
        if (what === 'lotte-e') expect(buffs.has('tarnung')).toBe(true);
        if (what === 'kalle-e') expect(buffs.has('schild')).toBe(true);
        if (what === 'klara-w') expect(buffs.has('takt')).toBe(true);
        if (what === 'klara-r') expect(buffs.has('fruechte')).toBe(true);
        if (what === 'balduin-q') expect(pal.dry - before.pal).toBeGreaterThan(100);
        if (what === 'balduin-r') expect([pal.dry - before.pal > 60, buffs.has('schild'), buffs.has('flott')]).toEqual([true, true, true]);
        if (what === 'nele-w') expect(slowed.has('geblendet')).toBe(true);
        if (what === 'nele-e') expect(buffs.has('leise')).toBe(true);
        if (what === 'poldi-w') expect(buffs.has('pose')).toBe(true);
        if (['frieda-e', 'frieda-r', 'meta-r', 'dora-q', 'dora-e', 'dora-r', 'dora-w'].includes(what)) expect(wet).toBeGreaterThan(30);
        if (what === 'kunibert-w') expect(s.helpers.filter((u) => u.by === h.id)).toHaveLength(2);
        if (what === 'kunibert-e') expect([buffs.has('sitzt'), buffs.has('schild'), h.dry > h.max * 0.5 + 100]).toEqual([true, true, true]);
        if (what === 'kunibert-r') expect(s.helpers.filter((u) => u.kind === kindIndex('riese'))).toHaveLength(1);
        if (what === 'frieda-q') expect(s.things!.some((t) => t.kind === 'schaf')).toBe(true);
        if (what === 'frieda-w') expect(pal.dry - before.pal).toBeGreaterThan(25);
        if (['frieda-e', 'dora-w'].includes(what)) expect(slowed.has('fest')).toBe(true);
        if (['meta-q', 'meta-w'].includes(what)) expect(s.things!.filter((t) => t.kind === 'fass')).toHaveLength(1);
        if (what === 'meta-e') expect(slowed.has('geblendet')).toBe(true);
        if (what === 'meta-r') expect(s.things!.filter((t) => t.kind === 'fass')).toHaveLength(3);
        if (['molli-q', 'molli-w', 'molli-r', 'benno-w', 'benno-e', 'minna-q', 'minna-w', 'minna-r', 'mika-q', 'mika-r', 'konrad-q', 'konrad-w', 'konrad-r'].includes(what)) expect(wet).toBeGreaterThan(30);
        if (what === 'molli-q') expect(far).toBeGreaterThan(3);
        if (what === 'molli-w') expect(slowed.has('fest')).toBe(true);
        if (what === 'molli-e') expect(s.things!.filter((t) => t.kind === 'loch')).toHaveLength(2);
        if (what === 'molli-r') expect(slowed.has('fest')).toBe(true);
        if (what === 'benno-q') expect(buffs.has('turm')).toBe(true);
        if (what === 'benno-r') expect(s.things!.filter((t) => t.kind === 'schneeburg')).toHaveLength(1);
        if (what === 'minna-e') expect(s.things!.filter((t) => t.kind === 'rampe')).toHaveLength(1);
        if (what === 'mika-q') expect(slowed.has('langsam')).toBe(true);
        if (what === 'mika-e') expect([buffs.has('wackelfrei'), buffs.has('schild')]).toEqual([true, true]);
        if (what === 'konrad-e') expect(buffs.has('obenauf')).toBe(true);
        if (what === 'konrad-r') expect(gone).toBeGreaterThan(3);
        // Reichweite: Weit entfernt passiert dem anderen nichts.
        put(s, foe, 28, 6);
        foe.dry = foe.max;
        h.cds = [0, 0, 0, 0];
        h.puste = h.s.maxPuste;
        put(s, h, -20, -13);
        h.buffs = [];
        h.leap = null;
        castAbility(s, h, slot, { x: foe.x, z: foe.z });
        run(s, 3);
        expect(foe.dry).toBe(foe.max);
        // Lottes „Langer Zug“ reicht über den halben Platz.
        expect(Math.hypot(h.x + 20, h.z + 13)).toBeLessThan(what === 'lotte-r' || what === 'gretel-r' ? 40 : 18);
      });
    }
  }

  it('wirken nicht auf Schneemänner, und die Mauer verschwindet wieder', () => {
    const { s, me: h } = quiet('ente');
    s.waves = 99;
    strong(h);
    put(s, h, 4, -17);
    run(s, 0.05);
    h.cd = 99;
    const f = s.snowmen[4]!;
    castAbility(s, h, 0, { x: f.x, z: f.z });
    run(s, 2);
    expect(f.dry).toBe(f.max);
    const b = quiet('bruno');
    strong(b.me);
    put(b.s, b.me, 0, -19);
    castAbility(b.s, b.me, 1, { x: 4, z: -19 });
    expect(runtimeOf(b.s).map.blocked).not.toEqual(ARENA.blocked);
    run(b.s, 6);
    expect(runtimeOf(b.s).map.blocked).toEqual(ARENA.blocked);
  });
});

describe('Neue Figuren', () => {
  it('Lotte: Haken machen flinker', () => {
    const { s, me: h } = quiet('lotte');
    put(s, h, 0, -19);
    for (const dx of [1, -1, 1]) {
      for (let i = 0; i < 6; i += 1) {
        arenaGame.command(s, 'ich', { c: 'stick', dx, dz: 0 });
        arenaGame.tick(s, dt);
      }
    }
    expect(h.buffs.some((b) => b.k === 'flott')).toBe(true);
  });

  it('Kalle wird mit Anlauf standfester', () => {
    const { s, me: h } = quiet('kalle');
    put(s, h, -10, -19);
    for (let i = 0; i < 120; i += 1) {
      arenaGame.command(s, 'ich', { c: 'stick', dx: 1, dz: 0 });
      arenaGame.tick(s, dt);
    }
    expect(HERO_MODULES.kalle.resist!(h)).toBeCloseTo(0.6, 2);
  });

  it('Klara: die fünfte Fähigkeit läutet', () => {
    const { s, me: h, pal } = quiet('klara');
    s.waves = 99;
    put(s, h, 0, -19);
    strong(pal);
    run(s, 0.05);
    for (let i = 0; i < 5; i += 1) {
      expect(pal.buffs.some((b) => b.k === 'flott')).toBe(false);
      pal.cds = [0, 0, 0, 0];
      pal.leap = null;
      pal.puste = pal.s.maxPuste;
      castAbility(s, pal, 0, { x: pal.x + 2, z: pal.z });
    }
    expect(pal.buffs.some((b) => b.k === 'flott')).toBe(true);
  });

  it('Balduin verliert Mutscheln, die Freunde trocknen', () => {
    const { s, me: h, pal } = quiet('balduin');
    s.waves = 99;
    put(s, h, 0, -19);
    put(s, pal, -12, -13);
    run(s, 12);
    const crumb = s.areas.find((a) => a.kind === 'mutschel')!;
    expect(crumb).toBeDefined();
    pal.dry = pal.max * 0.4;
    put(s, pal, crumb.x, crumb.z);
    run(s, 0.1);
    expect(pal.dry).toBeGreaterThan(pal.max * 0.4 + 30);
    expect(s.areas.some((a) => a.kind === 'mutschel')).toBe(false);
  });

  it('Balduins Ofentür schmilzt Würfe der anderen', () => {
    const { s, me: h, foe } = quiet('balduin', 'ente');
    s.waves = 99;
    strong(h);
    strong(foe);
    put(s, h, -3, -19);
    put(s, foe, 4, -19);
    run(s, 0.05);
    castAbility(s, h, 1, { x: -0.5, z: -19 });
    const before = h.dry;
    castAbility(s, foe, 0, { x: h.x, z: h.z });
    run(s, 1.5);
    expect(h.dry).toBeGreaterThanOrEqual(before);
  });

  it('Poldi: Trockenheit bleibt verdeckt, als Schneemann wird er nicht erkannt', () => {
    const { s, me: h, foe } = quiet('poldi');
    s.waves = 99;
    strong(h);
    put(s, h, -3, -19);
    put(s, foe, 2, -19);
    run(s, 0.1);
    const view = (who: string) => arenaGame.frame(s, who, 1);
    run(s, 0.5);
    const own = unpackActors(view('gegner').a)!.find((r) => r.id === h.id)!;
    expect(own.dry).toBe(1);
    h.dry = h.max * 0.3;
    expect(unpackActors(view('gegner').a)!.find((r) => r.id === h.id)!.dry).toBe(1);
    expect(view('gegner').heroes.find((r) => r[0] === h.id)![5]).toBeLessThan(0);
    arenaGame.command(s, 'ich', { c: 'cast', slot: 'w' });
    run(s, 0.6);
    const rows = unpackActors(view('gegner').a)!;
    expect(rows.some((r) => r.id === h.id)).toBe(false);
    expect(rows.some((r) => r.id === h.id + 60000 && r.kind === kindIndex('attrappe'))).toBe(true);
    // Wer sich rührt, fliegt auf.
    for (let i = 0; i < 4; i += 1) {
      arenaGame.command(s, 'ich', { c: 'stick', dx: 1, dz: 0 });
      arenaGame.tick(s, dt);
    }
    expect(unpackActors(view('gegner').a)!.some((r) => r.id === h.id)).toBe(true);
  });

  it('Nele: Laterne deckt Verstecke auf, „Hört, ihr Leut“ zeigt alles', () => {
    const { s, me: h, foe } = quiet('nele');
    s.waves = 99;
    strong(h);
    put(s, h, -3, -19);
    put(s, foe, 20, 6);
    run(s, 0.3);
    const seen = () => unpackActors(arenaGame.frame(s, 'ich', 1).a)!.some((r) => r.id === foe.id);
    expect(seen()).toBe(false);
    castAbility(s, h, 3, { x: h.x, z: h.z });
    run(s, 0.6);
    expect(seen()).toBe(true);
  });

  it('der Stand mit neuen Figuren übersteht die Übergabe', () => {
    const { s, me: h } = quiet('poldi', 'balduin');
    strong(h);
    run(s, 0.1);
    h.hs = [2, 0.25, 0, 0];
    const roster: RosterEntry[] = s.heroes.map((x) => ({ id: x.by || `bot${x.id}`, name: 'x', team: x.team, pick: '' }));
    const loaded = arenaGame.load(JSON.parse(JSON.stringify(arenaGame.save(s))), roster)!;
    expect(loaded).not.toBeNull();
    expect(loaded.heroes[0]!.hs).toEqual([2, 0.25, 0, 0]);
  });
});

describe('Anführen und Aufstellen', () => {
  const still = (id: HeroId, other: HeroId = 'bruno') => {
    const q = quiet(id, other);
    q.s.waves = 99;
    strong(q.me);
    put(q.s, q.me, -3, -19);
    put(q.s, q.pal, -12, -13);
    put(q.s, q.foe, 20, 6);
    for (const h of q.s.heroes) h.cd = 99;
    run(q.s, 0.1);
    return q;
  };
  const cast = (s: ArenaState, h: Hero, slot: number, x = h.x, z = h.z): void => {
    h.cds = [0, 0, 0, 0];
    h.puste = h.s.maxPuste;
    expect(castAbility(s, h, slot, { x, z })).toBe(true);
  };

  it('Kunibert: Hofstaat bleibt bei zweien, es gibt nur einen Riesen, „Vorwärts!“ treibt an', () => {
    const { s, me: h } = still('kunibert');
    cast(s, h, 1);
    cast(s, h, 1);
    run(s, 0.1);
    expect(s.helpers.filter((u) => u.by === h.id)).toHaveLength(2);
    cast(s, h, 0);
    expect(s.helpers.every((u) => u.buffs.some((b) => b.k === 'flott' && b.v >= 0.5))).toBe(true);
    cast(s, h, 3);
    run(s, 0.1);
    cast(s, h, 3);
    run(s, 0.1);
    expect(s.helpers.filter((u) => u.kind === kindIndex('riese'))).toHaveLength(1);
  });

  it('Kunibert: Bäuerchen in seiner Nähe werfen schneller', () => {
    const { s, me: h } = still('kunibert');
    cast(s, h, 1);
    const [near, far] = s.helpers;
    put(s, h, far!.x, far!.z);
    far!.x = h.x + 12;
    near!.cd = far!.cd = 1;
    run(s, 0.5);
    expect(near!.cd).toBeLessThan(far!.cd - 0.05);
  });

  it('Frieda: Schafe folgen, höchstens drei, ein Schaf versperrt den Weg und der Pfiff holt es', () => {
    const { s, me: h, foe } = still('frieda');
    run(s, 40);
    expect(s.things!.filter((t) => t.kind === 'schaf')).toHaveLength(3);
    h.dry = h.max * 0.5;
    const before = h.dry;
    run(s, 2);
    expect(h.dry - before).toBeGreaterThan(20);
    cast(s, h, 0, 3, -19);
    run(s, 1.5);
    put(s, foe, 3.2, -19);
    run(s, 0.1);
    expect(Math.hypot(foe.x - 3, foe.z + 19)).toBeGreaterThan(0.8);
    put(s, foe, 20, 6);
    cast(s, h, 1);
    run(s, 2);
    expect(s.things!.every((t) => Math.hypot(t.x - h.x, t.z - h.z) < 2.5)).toBe(true);
  });

  it('Meta: höchstens vier Fässer, eine Mühle gibt Puste zurück, Fässer werfen von selbst', () => {
    const { s, me: h, foe } = still('meta');
    cast(s, h, 0, 0, -20);
    cast(s, h, 0, 0, -18);
    h.cds = [0, 0, 0, 0];
    h.puste = 60;
    castAbility(s, h, 0, { x: 0, z: -16 });
    expect(h.puste).toBeGreaterThan(50);
    cast(s, h, 0, 2, -14);
    cast(s, h, 0, 4, -14);
    expect(s.things!.filter((t) => t.kind === 'fass')).toHaveLength(4);
    put(s, foe, 3, -16);
    const dry = foe.dry;
    run(s, 4);
    expect(foe.dry).toBeLessThan(dry);
  });

  it('Meta: Mehlstaub verbirgt das eigene Team', () => {
    const { s, me: h, foe } = still('meta');
    put(s, foe, 4, -19);
    run(s, 0.3);
    const seen = () => unpackActors(arenaGame.frame(s, 'gegner', 1).a)!.some((r) => r.id === h.id);
    expect(seen()).toBe(true);
    cast(s, h, 2);
    run(s, 0.3);
    expect(seen()).toBe(false);
  });

  it('Dora: die Kette macht jeden weiteren Stein nasser, höchstens zehn Steine', () => {
    const { s, me: h, foe } = still('dora');
    cast(s, h, 0, 20, -19);
    cast(s, h, 0, 20, -14);
    cast(s, h, 0, 20, -24);
    expect(s.things!.length).toBeLessThanOrEqual(10);
    s.things = [];
    cast(s, h, 0, 20, -19);
    const stones = [...s.things!].sort((a, b) => a.x - b.x);
    const last = stones[stones.length - 1]!;
    put(s, foe, last.x + 0.6, last.z);
    run(s, 0.05);
    const dry = foe.dry;
    cast(s, h, 2, stones[0]!.x, stones[0]!.z);
    run(s, 2);
    expect(s.things).toHaveLength(0);
    const chained = dry - foe.dry;
    foe.dry = foe.max;
    put(s, foe, 20, 6);
    cast(s, h, 0, 20, -19);
    s.things = [s.things![s.things!.length - 1]!];
    put(s, foe, s.things[0]!.x + 0.6, s.things[0]!.z);
    run(s, 0.05);
    const again = foe.dry;
    cast(s, h, 2, s.things[0]!.x, s.things[0]!.z);
    run(s, 2);
    expect(chained).toBeGreaterThan((again - foe.dry) * 1.2);
  });

  it('Aufgestelltes ist kein Ziel und nur in Sicht zu sehen', () => {
    const { s, me: h } = still('meta');
    put(s, h, -26, -3);
    cast(s, h, 0, -24, -2);
    const id = s.things![0]!.id;
    const ids = (who: string) => unpackActors(arenaGame.frame(s, who, 1).a)!.map((r) => r.id);
    run(s, 0.3);
    expect(ids('ich')).toContain(id);
    expect(ids('gegner')).not.toContain(id);
    arenaGame.command(s, 'gegner', { c: 'target', id });
    expect(s.heroes[3]!.order.k).toBe('none');
  });

  it('Aufgestelltes und Riese überstehen die Übergabe, Unsinn nicht', () => {
    const { s, me: h } = still('kunibert', 'dora');
    cast(s, h, 3);
    const foe = s.heroes[3]!;
    strong(foe);
    cast(s, foe, 0, 0, 6);
    run(s, 0.1);
    const roster: RosterEntry[] = s.heroes.map((x) => ({ id: x.by || `bot${x.id}`, name: 'x', team: x.team, pick: '' }));
    const raw = JSON.parse(JSON.stringify(arenaGame.save(s))) as { q: number[][] };
    const loaded = arenaGame.load(raw, roster)!;
    expect(loaded.things!.map((t) => [t.kind, t.by, t.team])).toEqual(s.things!.map((t) => [t.kind, t.by, t.team]));
    const giant = loaded.helpers.find((u) => u.kind === kindIndex('riese'))!;
    expect([giant.by, giant.r]).toEqual([h.id, 0.75]);
    expect(arenaGame.load({ ...raw, q: [[1, 99, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0]] }, roster)).toBeNull();
    expect(arenaGame.load({ ...raw, q: 'x' }, roster)).toBeNull();
  });

  it('eine volle Runde mit Aufstellern bleibt klein genug fürs Netz', { timeout: 120_000 }, () => {
    const picks: HeroId[] = ['kunibert', 'frieda', 'meta', 'dora', 'frieda', 'meta'];
    const roster = picks.map((p, i) => me(p, i % 2 ? 2 : 1, `r${i}`));
    const s = arenaGame.create({ minutes: 8, bots: 'schwer' }, roster, 'voll');
    arenaGame.setRoster(s, []);
    let save = 0;
    let frame = 0;
    for (let n = 0; n < 9700 && !s.over; n += 1) {
      arenaGame.tick(s, dt);
      if (n % 100 === 0) {
        save = Math.max(save, JSON.stringify(arenaGame.save(s)).length);
        const f = arenaGame.frame(s, '', 3);
        expect(arenaGame.validFrame(JSON.parse(JSON.stringify(f)))).toBe(true);
        frame = Math.max(frame, JSON.stringify(f).length);
      }
    }
    expect(save).toBeLessThan(7000);
    expect(frame).toBeLessThan(6500);
  });
});

describe('Bude', () => {
  it('verkauft nur am Ofen, rechnet Vorstufen an und nimmt zurück', () => {
    const { s, me: h } = quiet('ente');
    h.autoBuy = false;
    h.cookies = 1000;
    arenaGame.command(s, 'ich', { c: 'buy', item: 'handschuhe' });
    expect(h.cookies).toBe(700);
    arenaGame.command(s, 'ich', { c: 'buy', item: 'wurfarm' });
    expect(h.cookies).toBe(150);
    expect(h.items.filter((i) => i >= 0)).toHaveLength(1);
    arenaGame.command(s, 'ich', { c: 'sell', slot: 0 });
    expect(h.cookies).toBe(660);
    put(s, h, 0, 0);
    arenaGame.command(s, 'ich', { c: 'buy', item: 'schal' });
    expect(h.cookies).toBe(660);
    expect(priceFor([], 999).price).toBe(Infinity);
  });
});

describe('Rahmen', () => {
  const ids = (s: ArenaState, who: string): number[] => unpackActors(arenaGame.frame(s, who, 1).a)!.map((r) => r.id);

  it('zeigt Gegner nur in Sicht, im Gebüsch nur aus der Nähe', () => {
    const { s, me: h, foe } = quiet('ente');
    s.waves = 99;
    run(s, 0.5);
    expect(ids(s, 'ich')).not.toContain(foe.id);
    expect(arenaGame.frame(s, 'ich', 1).heroes[3]!.slice(4)).toEqual([0, -1, 0]);
    h.cd = 99;
    foe.cd = 99;
    put(s, h, 0, -17);
    put(s, foe, 7, -18);
    run(s, 0.4);
    expect(ids(s, 'ich')).toContain(foe.id);
    // Gebüsch am Wegrand.
    put(s, foe, 3.5, -22.5);
    foe.reveal = 0;
    foe.cd = 99;
    h.cd = 99;
    run(s, 0.4);
    expect(ids(s, 'ich')).not.toContain(foe.id);
    expect(ids(s, 'gegner')).toContain(foe.id);
    put(s, h, 2.5, -20.8);
    run(s, 0.1);
    expect(ids(s, 'ich')).toContain(foe.id);
  });

  it('kennt fremde Schneemänner im Nebel nur vom letzten Mal', () => {
    const { s } = quiet('ente');
    s.snowmen[4]!.dry *= 0.5;
    run(s, 0.6);
    const f = arenaGame.frame(s, 'ich', 1);
    expect(f.snow[4]).toBe(100);
    expect(unpackActors(f.a)!.find((r) => r.id === s.snowmen[4]!.id)!.flags & FLAG_REMEMBERED).toBeTruthy();
    expect(arenaGame.frame(s, 'gegner', 1).snow[4]).toBe(50);
  });

  it('verrät keine Zeichen des anderen Teams und keine fremden Werte', () => {
    const { s } = quiet('ente');
    arenaGame.command(s, 'gegner', { c: 'ping', kind: 'hilfe', x: 3, z: 3 });
    arenaGame.command(s, 'gegner', { c: 'phrase', i: 0 });
    expect(arenaGame.frame(s, 'gegner', 1).pings).toHaveLength(1);
    expect(arenaGame.frame(s, 'gegner', 1).says).toHaveLength(1);
    const f = arenaGame.frame(s, 'ich', 1);
    expect([f.pings, f.says]).toEqual([[], []]);
    expect(JSON.stringify(f)).not.toContain('gegner');
    expect(f.own!.id).toBe(1);
  });

  it('bleibt in ganzen Runden klein, gültig und lesbar; der Stand unter 7 KB', { timeout: 60_000 }, () => {
    let most = 0;
    let save = 0;
    const seen = new Set<string>();
    for (const seed of ['a', 'b']) {
      const roster = [me('ente', 1, 'm'.repeat(40)), me('joker', 2, 'n'.repeat(40))];
      const s = arenaGame.create({ minutes: 8, bots: 'schwer' }, roster, seed);
      let n = 0;
      while (!s.over) {
        arenaGame.tick(s, dt);
        // Die beiden Menschen lassen Bots für sich denken, damit etwas los ist.
        if (s.tick % 400 === 0) arenaGame.command(s, roster[0]!.id, { c: 'advance', x: (s.tick % 7) * 2, z: -19 });
        if (s.tick % 2 !== 0) continue;
        n += 1;
        for (const r of roster) {
          const f = arenaGame.frame(s, r.id, n);
          const text = JSON.stringify(f);
          most = Math.max(most, text.length);
          if (n % 10 === 0) {
            expect(arenaGame.validFrame(JSON.parse(text))).toBe(true);
            for (const a of unpackActors(f.a)!) expect(ARENA_ACTOR_KINDS[a.kind]).toBeDefined();
          }
          for (const row of f.fx) {
            const e = readFx(row);
            expect(e.stage.length + (e.cue ? 1 : 0)).toBeGreaterThan(0);
            for (const x of e.stage) seen.add(x.kind);
          }
          for (const row of f.areas) expect(readArea(row).r).toBeGreaterThan(0);
        }
        if (n % 40 === 0) save = Math.max(save, JSON.stringify(arenaGame.save(s)).length);
      }
      expect(arenaGame.validFrame(arenaGame.frame(s, roster[0]!.id, 3))).toBe(true);
      expect(unpackGrid(arenaGame.frame(s, roster[0]!.id, 3).fog, new Uint8Array(ARENA_SIZE * ARENA_SIZE))).toBe(true);
    }
    expect(most).toBeLessThan(6500);
    expect(save).toBeLessThan(7000);
    expect([...seen]).toEqual(expect.arrayContaining(['throw', 'splash', 'wave']));
  });

  it('lehnt kaputte Rahmen ab', () => {
    const { s } = quiet('ente');
    const f = arenaGame.frame(s, 'ich', 3);
    for (const bad of [null, 1, {}, { ...f, a: 5 }, { ...f, own: { id: 1 } }, { ...f, heroes: [[1]] }, { ...f, team: 3 }, { ...f, fx: [['x']] }]) expect(arenaGame.validFrame(bad)).toBe(false);
  });
});

describe('Übergabe', () => {
  it('spielt nach dem Laden sinngleich weiter', () => {
    const roster = [me('herzeline')];
    const s = arenaGame.create({ minutes: 8, bots: 'mittel' }, roster, 'uebergabe');
    run(s, 200);
    const raw = JSON.parse(JSON.stringify(arenaGame.save(s))) as unknown;
    const l = arenaGame.load(raw, roster)!;
    expect(l).not.toBeNull();
    expect(l.time).toBeCloseTo(s.time, 1);
    s.heroes.forEach((h, i) => {
      const o = l.heroes[i]!;
      expect([o.hero, o.by, o.level, o.items, o.ranks, o.team]).toEqual([h.hero, h.by, h.level, h.items, h.ranks, h.team]);
      expect(Math.abs(o.dry - h.dry)).toBeLessThan(1);
      expect(Math.hypot(o.x - h.x, o.z - h.z)).toBeLessThan(0.05);
    });
    expect(l.helpers.length).toBe(s.helpers.filter((h) => h.sort === 'helfer').length);
    run(s, 2);
    run(l, 2);
    // Würfe in der Luft gehen bei der Übergabe verloren: Wer deshalb nur in einem Stand nass wird, läuft anders weiter.
    s.heroes.forEach((h, i) => {
      const o = l.heroes[i]!;
      if (h.wet > 0 === o.wet > 0) expect(Math.hypot(o.x - h.x, o.z - h.z)).toBeLessThan(6);
    });
    expect(ids(l)).toContain(1);
    run(l, 481);
    expect(l.over).not.toBeNull();
    function ids(st: ArenaState): number[] {
      return unpackActors(arenaGame.frame(st, 'ich', 1).a)!.map((r) => r.id);
    }
  });
  it('lehnt Unsinn ab', () => {
    for (const bad of [null, 5, {}, { v: 1 }, { v: 1, h: [1, 2, 3, 4, 5, 6] }, [], 'x']) expect(arenaGame.load(bad, [])).toBeNull();
  });
});

describe('Befehle', () => {
  const bad: unknown[] = [
    null, 7, 'move', {}, { c: 'x' }, { c: 'move' }, { c: 'move', x: NaN, z: 0 }, { c: 'move', x: 1e9, z: 0 }, { c: 'target', id: -1 }, { c: 'target', id: 1.5 }, { c: 'cast', slot: 'x' }, { c: 'cast', slot: 'q', x: 1 }, { c: 'cast', slot: 'q', x: '1', z: 2 }, { c: 'buy', item: 'gibtsnicht' }, { c: 'sell', slot: 9 },
    { c: 'stick', dx: 50, dz: 0 }, { c: 'ping', kind: 'hallo', x: 0, z: 0 }, { c: 'phrase', i: 99 }, { c: 'autoBuy' }, { c: 'level', slot: 4 },
  ];
  it('lehnt falsche Befehle ab, ohne den Stand zu ändern', () => {
    const { s } = quiet('ente');
    const before = snapshot(s);
    for (const c of bad) {
      expect(arenaGame.validCommand(c), JSON.stringify(c)).toBe(false);
      arenaGame.command(s, 'ich', c as ArenaCommand);
    }
    // Fremde, unerreichbare und nicht bezahlbare Wünsche.
    arenaGame.command(s, 'niemand', { c: 'move', x: 0, z: 0 });
    arenaGame.command(s, '', { c: 'move', x: 0, z: 0 });
    arenaGame.command(s, 'ich', { c: 'target', id: 2 });
    arenaGame.command(s, 'ich', { c: 'target', id: 4 });
    arenaGame.command(s, 'ich', { c: 'target', id: 9999 });
    arenaGame.command(s, 'ich', { c: 'buy', item: 'kessel' });
    arenaGame.command(s, 'ich', { c: 'level', slot: 'r' });
    arenaGame.command(s, 'ich', { c: 'sell', slot: 3 });
    arenaGame.command(s, 'ich', { c: 'recall' });
    expect(snapshot(s)).toBe(before);
  });

  it('bremst Zeichen je Person', () => {
    const { s } = quiet('ente');
    for (let i = 0; i < 9; i += 1) arenaGame.command(s, 'ich', i % 2 ? { c: 'phrase', i: 1 } : { c: 'ping', kind: 'danke', x: 0, z: 0 });
    expect(s.notes).toHaveLength(4);
    run(s, 10.1);
    arenaGame.command(s, 'ich', { c: 'phrase', i: 1 });
    expect(s.notes).toHaveLength(1);
  });

  it('Heimweg dauert fünf Sekunden und bricht beim Loslaufen ab', () => {
    const { s, me: h } = quiet('ente');
    put(s, h, 0, 0);
    arenaGame.command(s, 'ich', { c: 'recall' });
    run(s, 2);
    arenaGame.command(s, 'ich', { c: 'move', x: 1, z: 0 });
    run(s, 4);
    expect(h.x).toBeGreaterThan(-5);
    arenaGame.command(s, 'ich', { c: 'recall' });
    run(s, 5.2);
    expect(h.x).toBeLessThan(-28);
  });

  it('auf „Hilfe bitte“ kommt ein Bot', () => {
    const s = arenaGame.create({ minutes: 8, bots: 'mittel' }, [me('ente')], 'hilfe');
    run(s, 14);
    const spot = laneAt(1 as const, 12);
    arenaGame.command(s, 'ich', { c: 'ping', kind: 'hilfe', x: spot[0], z: spot[1] });
    run(s, 1.5);
    expect(s.heroes.slice(1, 3).some((h) => h.brain.hUntil > s.time)).toBe(true);
  });

  it('hält beliebige Befehlsfolgen aus', () => {
    const s = arenaGame.create({ minutes: 5, bots: 'leicht' }, [me('joker'), me('bruno', 2, 'zwei')], 'chaos');
    let r = 1;
    const rnd = (n: number): number => (r = (r * 48271) % 2147483647) % n;
    for (let i = 0; i < 6000 && !s.over; i += 1) {
      if (i % 5 === 0) {
        const x = rnd(120) - 60;
        const z = rnd(120) - 60;
        const slot = SLOTS[rnd(4)]!;
        const all: ArenaCommand[] = [{ c: 'move', x, z }, { c: 'advance', x, z }, { c: 'cast', slot, x, z }, { c: 'cast', slot }, { c: 'cast', slot, id: rnd(40) }, { c: 'target', id: rnd(300) }, { c: 'stick', dx: (x / 60) * 0.9, dz: (z / 60) * 0.9 }, { c: 'recall' }, { c: 'level', slot }, { c: 'buy', item: ITEMS[rnd(ITEMS.length)]!.id }, { c: 'stop' }];
        arenaGame.command(s, rnd(2) ? 'ich' : 'zwei', all[rnd(all.length)]!);
      }
      arenaGame.tick(s, dt);
    }
    for (const h of s.heroes) {
      expect(Number.isFinite(h.x + h.z + h.dry + h.puste + h.cookies)).toBe(true);
      expect(Math.max(Math.abs(h.x), Math.abs(h.z))).toBeLessThanOrEqual(36);
      expect(h.cookies).toBeGreaterThanOrEqual(0);
    }
    expect(arenaGame.validFrame(JSON.parse(JSON.stringify(arenaGame.frame(s, 'ich', 3))))).toBe(true);
  });
});

it('Zielhilfen gibt es für jede Fähigkeit mit Ziel', () => {
  for (const id of HERO_IDS) for (const k of SLOTS) if (HEROES[id].abilities[k].aim !== 'selbst') expect(aimShapes(HEROES[id].abilities[k], 0, 0, 3, 3).length).toBeGreaterThan(0);
});

describe('Gelände und Bewegung (Etappe 3)', () => {
  /** Übungsplatz oben auf dem Kastanienweg, alle anderen stehen still. */
  function yard(id: HeroId, b: HeroId = 'bruno'): ReturnType<typeof quiet> {
    const q = quiet(id, b);
    q.s.waves = 99;
    put(q.s, q.me, -3, -19);
    put(q.s, q.pal, -10, -18);
    put(q.s, q.foe, 12, -19);
    strong(q.me);
    run(q.s, 0.05);
    for (const o of q.s.heroes) o.cd = 99;
    return q;
  }
  const rest = (s: ArenaState): void => {
    for (const o of s.heroes) o.cd = 99;
  };
  const free = (s: ArenaState, h: { x: number; z: number }): boolean => Math.max(Math.abs(h.x), Math.abs(h.z)) <= 36 && !isBlockedAt(runtimeOf(s).map, h.x, h.z);

  it('Molli spürt Versteckte, auf beiden Karten nur in ihrer Nähe', () => {
    for (const [pick, seen] of [['molli', true], ['ente', false]] as const) {
      const { s, me: h, foe } = yard(pick);
      put(s, foe, 3.5, -22.5);
      put(s, h, -2.5, -20);
      rest(s);
      foe.reveal = 0;
      run(s, 0.1);
      expect(sees(1, foe)).toBe(seen);
      put(s, h, -12, -19);
      run(s, 0.1);
      expect(sees(1, foe)).toBe(false);
    }
  });

  it('Mollis Gang trägt Freunde durch, ohne hin und her zu springen', () => {
    const { s, me: h, pal } = yard('molli');
    castAbility(s, h, 2, { x: 6, z: -19 });
    const [a, b] = s.things!.filter((t) => t.kind === 'loch');
    put(s, pal, a!.x, a!.z);
    run(s, 0.1);
    expect(Math.hypot(pal.x - b!.x, pal.z - b!.z)).toBeLessThan(0.5);
    run(s, 3);
    expect(Math.hypot(pal.x - b!.x, pal.z - b!.z)).toBeLessThan(0.5);
    run(s, 12);
    expect(s.things!.filter((t) => t.kind === 'loch')).toHaveLength(0);
  });

  it('höchstens drei Hügel und zwölf Stäbchen', () => {
    const m = yard('molli');
    for (let i = 0; i < 6; i += 1) {
      m.me.cds = [0, 0, 0, 0];
      m.me.puste = m.me.s.maxPuste;
      castAbility(m.s, m.me, 1, { x: -1 + i * 0.6, z: -19 });
      run(m.s, 0.2);
    }
    expect(m.s.things!.filter((t) => t.kind === 'huegel')).toHaveLength(3);
    const k = yard('mika');
    for (let i = 0; i < 20; i += 1) {
      k.me.cds = [0, 0, 0, 0];
      k.me.puste = k.me.s.maxPuste;
      castAbility(k.s, k.me, i % 7 === 6 ? 3 : 0, { x: 6, z: -19 });
      run(k.s, 0.1);
    }
    expect(k.s.things!.filter((t) => t.kind === 'stab').length).toBeLessThanOrEqual(12);
  });

  it('Benno wirft vom Turm weiter, steht fest und steigt beim Loslaufen herunter', () => {
    const { s, me: h, foe } = yard('benno');
    const range = h.s.range;
    castAbility(s, h, 0, {});
    run(s, 0.1);
    expect(h.s.range).toBeCloseTo(range + 2, 5);
    expect(h.s.speed).toBe(0);
    shove(s, h, 1, 0, 3);
    expect(h.x).toBeCloseTo(-3, 1);
    put(s, foe, 0, -19);
    arenaGame.command(s, 'ich', { c: 'move', x: 2, z: -19 });
    run(s, 1);
    expect(h.buffs.some((b) => b.k === 'turm')).toBe(false);
    expect(h.x).toBeGreaterThan(-2);
  });

  it('Bennos Schaufel räumt Mauern und fremde Fallen weg, seine Burg stärkt das Team', () => {
    const { s, me: h, pal, foe } = yard('benno', 'molli');
    strong(foe);
    put(s, foe, 6, -19);
    castAbility(s, foe, 1, { x: 0, z: -19 });
    buildWall(s, 2, 0, -19, 1, 0, 8);
    expect(s.things!.filter((t) => t.kind === 'huegel')).toHaveLength(1);
    castAbility(s, h, 2, { x: 0, z: -19 });
    run(s, 0.2);
    expect(s.things!.filter((t) => t.kind === 'huegel')).toHaveLength(0);
    expect(s.walls).toHaveLength(0);
    expect(runtimeOf(s).map.blocked).toEqual(ARENA.blocked);
    put(s, pal, -5, -19);
    const range = pal.s.range;
    castAbility(s, h, 3, { x: -5, z: -19 });
    run(s, 0.2);
    expect(pal.s.range).toBeCloseTo(range + 2, 5);
  });

  it('Minnas Ball prallt ab, macht dann nasser und bleibt auf der Karte', () => {
    for (const map of ['marktplatz', 'kugel'] as const) {
      const s = arenaGame.create({ minutes: 8, bots: 'mittel', map }, [me('minna')], `bande-${map}`);
      s.waves = 99;
      const h = s.heroes[0]!;
      strong(h);
      run(s, 0.05);
      let banked = 0;
      for (let i = 0; i < 8; i += 1) {
        h.cds = [0, 0, 0, 0];
        h.puste = h.s.maxPuste;
        const a = (i / 8) * Math.PI * 2 + 0.3;
        castAbility(s, h, 0, { x: h.x + Math.sin(a) * 9, z: h.z + Math.cos(a) * 9 });
        for (let t = 0; t < 30; t += 1) {
          arenaGame.tick(s, dt);
          for (const p of s.shots.filter((p) => p.by === h.id && p.r > 0.4)) {
            expect(Math.max(Math.abs(p.x), Math.abs(p.z))).toBeLessThanOrEqual(36);
            if (p.banked) banked += 1;
          }
        }
      }
      expect(banked).toBeGreaterThan(0);
    }
  });

  it('Minnas Rampe lässt Freunde hüpfen, ohne dass beim Landen etwas passiert', () => {
    const { s, me: h, pal, foe } = yard('minna', 'kalle');
    castAbility(s, h, 2, { x: 0, z: -19 });
    put(s, pal, 0, -19);
    put(s, foe, 5.5, -19);
    rest(s);
    const dry = foe.dry;
    run(s, 0.8);
    expect(pal.x).toBeGreaterThan(4);
    expect(foe.dry).toBe(dry);
    expect(free(s, pal)).toBe(true);
  });

  it('Mika wirft nach kurzem Stillstehen weiter und sammelt ihre Stäbchen ein', () => {
    const { s, me: h, foe } = yard('mika');
    arenaGame.command(s, 'ich', { c: 'stick', dx: 1, dz: 0 });
    run(s, 0.5);
    const walking = h.s.range;
    run(s, 3);
    expect(h.s.range).toBeCloseTo(walking + 2, 5);
    castAbility(s, h, 0, { x: h.x + 8, z: h.z });
    run(s, 1);
    put(s, foe, h.x + 4, h.z);
    rest(s);
    const dry = foe.dry;
    castAbility(s, h, 1, {});
    run(s, 1.5);
    expect(foe.dry).toBeLessThan(dry - 30);
    expect(s.things!.filter((t) => t.kind === 'stab')).toHaveLength(0);
  });

  it('Konrads Kugel wächst, schützt von vorn und geht verloren, wenn er nass wird', () => {
    const { s, me: h, foe } = yard('konrad');
    const ball = (): Thing => s.things!.find((t) => t.kind === 'schubkugel')!;
    run(s, 0.2);
    const small = ball().n;
    arenaGame.command(s, 'ich', { c: 'move', x: 8, z: -19 });
    run(s, 2.5);
    expect(ball().n).toBeGreaterThan(small + 10);
    put(s, h, 0, -19);
    h.yaw = Math.PI / 2;
    const hit = (x: number): number => {
      h.dry = h.max;
      put(s, foe, x, -19);
      soak(s, h, 100, foe, true);
      return h.max - h.dry;
    };
    expect(hit(5)).toBeLessThan(hit(-5) - 5);
    h.dry = 1;
    soak(s, h, 100, foe, true);
    run(s, 0.2);
    expect(s.things!.some((t) => t.kind === 'schubkugel')).toBe(false);
  });

  it('die Lawine setzt niemanden in eine Hecke und nicht außerhalb ab, auf beiden Karten', () => {
    for (const map of ['marktplatz', 'kugel'] as const) {
      const s = arenaGame.create({ minutes: 8, bots: 'mittel', map }, [me('konrad')], `lawine-${map}`);
      s.waves = 99;
      const h = s.heroes[0]!;
      const foes = s.heroes.slice(3);
      strong(h);
      run(s, 0.05);
      for (let i = 0; i < 16; i += 1) {
        const a = (i / 16) * Math.PI * 2;
        put(s, h, 0, map === 'kugel' ? 0 : -19);
        foes.forEach((f, n) => {
          f.wet = 0;
          f.dry = f.max;
          put(s, f, h.x + Math.sin(a) * (2 + n), h.z + Math.cos(a) * (2 + n));
          if (!free(s, f)) put(s, f, h.x, h.z);
          f.by = `f${n}`;
        });
        h.by = 'ich';
        h.cds = [0, 0, 0, 0];
        h.puste = h.s.maxPuste;
        castAbility(s, h, 3, { x: h.x + Math.sin(a) * 9, z: h.z + Math.cos(a) * 9 });
        for (let t = 0; t < 40; t += 1) {
          arenaGame.tick(s, dt);
          for (const f of foes) if (f.wet <= 0 && !f.leap) expect(free(s, f)).toBe(true);
        }
      }
    }
  });

  it('sichert Dinge, Gestalten und Merkzettel bei der Übergabe', () => {
    const roster = [me('mika'), me('konrad', 2, 'zwei')];
    const s = arenaGame.create({ minutes: 8, bots: 'mittel' }, roster, 'gelaende');
    s.waves = 99;
    for (const h of [s.heroes[0]!, s.heroes[3]!]) strong(h);
    run(s, 0.1);
    castAbility(s, s.heroes[0]!, 0, { x: 0, z: 0 });
    run(s, 0.3);
    const l = arenaGame.load(JSON.parse(JSON.stringify(arenaGame.save(s))), roster)!;
    expect(l.things!.map((t) => [t.kind, t.by, t.mode])).toEqual(s.things!.map((t) => [t.kind, t.by, t.mode]));
    expect(arenaGame.validFrame(JSON.parse(JSON.stringify(arenaGame.frame(l, 'ich', 3))))).toBe(true);
  });

  it('hält ganze Bot-Runden mit den fünf neuen klein, gültig und ohne Hängenbleiben', { timeout: 60_000 }, () => {
    for (const map of ['marktplatz', 'kugel'] as const) {
      const roster = [me('molli'), me('benno', 1, 'b'), me('minna', 1, 'c'), me('mika', 2, 'd'), me('konrad', 2, 'e'), me('molli', 2, 'f')];
      const s = arenaGame.create({ minutes: 8, bots: 'schwer', map }, roster, `neu-${map}`);
      arenaGame.setRoster(s, []);
      let most = 0;
      let save = 0;
      const stuck = s.heroes.map(() => 0);
      for (let i = 1; !s.over; i += 1) {
        arenaGame.tick(s, dt);
        s.heroes.forEach((h, k) => {
          expect(Math.max(Math.abs(h.x), Math.abs(h.z))).toBeLessThanOrEqual(36);
          stuck[k] = h.wet <= 0 && !h.leap && isBlockedAt(runtimeOf(s).map, h.x, h.z) ? stuck[k]! + 1 : 0;
          expect(stuck[k]).toBeLessThan(100);
        });
        expect((s.things ?? []).length).toBeLessThanOrEqual(90);
        if (i % 20 === 0) most = Math.max(most, JSON.stringify(arenaGame.frame(s, '', 3)).length);
        if (i % 80 === 0) save = Math.max(save, JSON.stringify(arenaGame.save(s)).length);
      }
      expect(most).toBeLessThan(6500);
      expect(save).toBeLessThan(7000);
    }
  });
});

describe('Besondere Figuren (Etappe 4)', () => {
  const free = (s: ArenaState, u: { x: number; z: number }): boolean => !isBlockedAt(runtimeOf(s).map, u.x, u.z);
  const ready = (h: Hero): void => {
    strong(h);
    h.cds = [0, 0, 0, 0];
    h.puste = h.s.maxPuste;
  };
  function duel(a: HeroId, b: HeroId = 'bruno') {
    const q = quiet(a, b);
    q.s.waves = 99;
    for (const h of q.s.heroes) h.cd = 99;
    for (const [i, h] of q.s.heroes.entries()) put(q.s, h, -30 + i, 25);
    put(q.s, q.me, -6, -19);
    put(q.s, q.foe, 0, -19);
    run(q.s, 0.6);
    for (const h of [q.me, q.foe]) ready(h);
    return q;
  }

  it('Zurücksetzen bringt den anderen dorthin, wo er vor drei Sekunden stand', () => {
    const { s, me: h, foe } = duel('zenzi');
    put(s, foe, 6, -19);
    run(s, 4);
    put(s, foe, 0, -19);
    run(s, 0.05);
    h.cd = 99;
    castAbility(s, h, 0, { x: foe.x, z: foe.z });
    expect(Math.abs(foe.x - 6)).toBeLessThan(0.5);
    expect(foe.dry).toBeLessThan(foe.max);
    expect(free(s, foe)).toBe(true);
  });

  it('im sicheren Feld wird niemand nass und keiner wirft', () => {
    const { s, me: h, foe } = duel('zenzi');
    castAbility(s, h, 2, { x: h.x, z: h.z });
    soak(s, h, 200, foe, true);
    expect(h.dry).toBe(h.max);
    const mine = (): number => s.shots.filter((p) => p.by === h.id || p.by === foe.id).length;
    h.cd = 0;
    h.order = { k: 'target', id: foe.id };
    put(s, foe, h.x + 2.4, h.z);
    arenaGame.tick(s, dt);
    expect(mine()).toBe(0);
    run(s, 4);
    soak(s, h, 50, foe, true);
    expect(h.dry).toBeLessThan(h.max);
  });

  it('„Alles auf Anfang“ schiebt Richtung Haus und setzt niemanden in eine Hecke, auf beiden Karten', () => {
    for (const map of ['marktplatz', 'kugel'] as const) {
      const s = arenaGame.create({ minutes: 8, bots: 'mittel', map }, [me('zenzi')], `anfang-${map}`);
      s.waves = 99;
      const h = s.heroes[0]!;
      const foe = s.heroes[3]!;
      const [hx, hz] = spawnOf(2);
      run(s, 0.05);
      for (let x = -24; x <= 24; x += 8) {
        for (let z = -24; z <= 24; z += 8) {
          foe.wet = 0;
          foe.dry = foe.max;
          foe.buffs = [];
          put(s, foe, x, z);
          if (!free(s, foe)) continue;
          ready(h);
          put(s, h, x, z);
          const before = Math.hypot(hx - x, hz - z);
          castAbility(s, h, 3, { x, z });
          expect(free(s, foe)).toBe(true);
          if (before > 14) expect(Math.hypot(hx - foe.x, hz - foe.z)).toBeLessThan(before - 1);
        }
      }
    }
  });

  it('ein Pärchen wird zusammen nass, und Memo trifft zweimal Gleiche stärker', () => {
    const { s, me: h, foe } = duel('memo');
    const other = s.heroes[4]!;
    put(s, other, 1.5, -19);
    run(s, 0.6);
    castAbility(s, h, 0, { x: 0.7, z: -19 });
    const before = [foe.dry, other.dry];
    soak(s, foe, 100, h, true);
    expect(before[1]! - other.dry).toBeGreaterThan(20);
    expect(before[1]! - other.dry).toBeLessThan(before[0]! - foe.dry);
    const hit = (t: Hero): number => {
      const was = t.dry;
      soak(s, t, 40, h, true);
      return was - t.dry;
    };
    foe.buffs = [];
    foe.dry = other.dry = foe.max;
    h.hs[0] = 0;
    const first = hit(foe);
    expect(hit(foe)).toBeCloseTo(first * 1.25, 3);
  });

  it('„Gemerkt“ merkt sich nie die große Fähigkeit und nie sich selbst', () => {
    const { s, me: h, foe } = duel('memo', 'memo');
    expect(castProblem(h, 2, s)).not.toBeNull();
    for (const slot of [3, 2] as const) {
      ready(foe);
      foe.hs = [0, HERO_IDS.indexOf('roessel') * 10 + 1, 0, 0];
      castAbility(s, foe, slot, { x: h.x, z: h.z });
      expect(h.hs[1]).toBe(0);
    }
    ready(foe);
    castAbility(s, foe, 0, { x: h.x, z: h.z });
    expect(h.hs[1]).toBe(HERO_IDS.indexOf('memo') * 10 + 1);
    expect(arenaGame.frame(s, 'ich', 3).own!.echo).toEqual([HERO_IDS.indexOf('memo'), 0]);
  });

  it('„Alles umgedreht“ ändert nur die Anzeige: Daten und Befehle bleiben', () => {
    const { s, me: h, foe } = duel('memo');
    const before = arenaGame.frame(s, 'gegner', 3);
    castAbility(s, h, 3, { x: foe.x, z: foe.z });
    const after = arenaGame.frame(s, 'gegner', 3);
    expect(isFlipped(after.own)).toBe(true);
    expect(isFlipped(arenaGame.frame(s, 'ich', 3).own)).toBe(false);
    expect(after.heroes).toHaveLength(before.heroes.length);
    arenaGame.command(s, 'gegner', { c: 'target', id: h.id });
    expect(foe.order.k).toBe('target');
  });

  it('wer aussetzt, läuft, wirft und zaubert kurz nicht', () => {
    const { s, me: h, foe } = duel('vera');
    castAbility(s, h, 1, { x: foe.x, z: foe.z });
    expect(castProblem(foe, 0)).not.toBeNull();
    const x = foe.x;
    foe.order = { k: 'move', x: 10, z: -19 };
    run(s, 0.6);
    expect(foe.x).toBeCloseTo(x, 3);
    run(s, 2);
    expect(castProblem(foe, 0)).toBeNull();
  });

  it('Richtungswechsel und Flügelschlag schicken Bälle zurück', () => {
    for (const [id, slot] of [['vera', 2], ['gretel', 1]] as const) {
      const { s, me: h, foe } = duel(id);
      put(s, h, -3, -19);
      foe.cd = 0;
      arenaGame.command(s, 'gegner', { c: 'target', id: h.id });
      for (let i = 0; i < 20 && s.shots.length === 0; i += 1) arenaGame.tick(s, dt);
      expect(s.shots.length).toBeGreaterThan(0);
      castAbility(s, h, slot, { x: foe.x, z: foe.z });
      run(s, 0.1);
      for (const p of s.shots) expect(p.team).toBe(h.team);
    }
  });

  it('Huckepack und Rundflug setzen nie jemanden in eine Hecke oder nach draußen, auf beiden Karten', () => {
    for (const map of ['marktplatz', 'kugel'] as const) {
      // Alle am Platz sind Menschen, damit keine Bots dazwischenfunken.
      const roster = [me('gretel'), me('bruno', 1, 'a'), me('herzeline', 1, 'b'), me('bruno', 2, 'c'), me('herzeline', 2, 'd'), me('ente', 2, 'e')];
      const s = arenaGame.create({ minutes: 8, bots: 'mittel', map }, roster, `flug-${map}`);
      s.waves = 99;
      const h = s.heroes[0]!;
      const pals = s.heroes.slice(1, 3);
      for (const o of s.heroes) o.cd = 99;
      run(s, 0.05);
      for (let i = 0; i < 24; i += 1) {
        const x = ((i % 6) - 2.5) * 13;
        const z = (Math.floor(i / 6) - 1.5) * 18;
        for (const slot of [3, 0] as const) {
          for (const [n, o] of [h, ...pals].entries()) {
            o.leap = null;
            o.buffs = [];
            o.wet = 0;
            o.dry = o.max;
            put(s, o, -20 + n, -19);
          }
          ready(h);
          castAbility(s, h, slot, { x, z, id: pals[0]!.id });
          run(s, 3);
          for (const o of [h, ...pals]) {
            expect(o.leap).toBeNull();
            expect(free(s, o), `${map} i=${i} slot=${slot} x=${o.x} z=${o.z} hero=${o.slot}`).toBe(true);
            expect(Math.max(Math.abs(o.x), Math.abs(o.z))).toBeLessThanOrEqual(36);
          }
        }
      }
    }
  });

  it('Funkel taut Schneewälle weg', () => {
    const { s, me: h } = duel('funkel', 'roessel');
    buildWall(s, 2, -3, -19, 1, 0, 20);
    expect(s.walls).toHaveLength(1);
    castAbility(s, h, 1, { x: -3, z: -19 });
    run(s, 0.1);
    expect(s.walls).toHaveLength(0);
  });

  it('sichert Verlauf, Zustände und Flächen bei der Übergabe', () => {
    const roster = [me('zenzi'), me('memo', 2, 'zwei')];
    const s = arenaGame.create({ minutes: 8, bots: 'mittel' }, roster, 'besonders');
    s.waves = 99;
    for (const h of [s.heroes[0]!, s.heroes[3]!]) ready(h);
    run(s, 4);
    castAbility(s, s.heroes[0]!, 2, { x: s.heroes[0]!.x, z: s.heroes[0]!.z });
    const l = arenaGame.load(JSON.parse(JSON.stringify(arenaGame.save(s))), roster)!;
    expect(l.past).toEqual(s.past!.map((p) => p.map((n) => Math.round(n * 10) / 10)));
    expect(arenaGame.validFrame(JSON.parse(JSON.stringify(arenaGame.frame(l, 'ich', 3))))).toBe(true);
    expect(arenaGame.validFrame(JSON.parse(JSON.stringify(arenaGame.frame(l, 'zwei', 3))))).toBe(true);
    run(l, 1);
  });

  it('hält ganze Bot-Runden mit den besonderen fünf klein, gültig und ohne Hängenbleiben', { timeout: 90_000 }, () => {
    for (const map of ['marktplatz', 'kugel'] as const) {
      const roster = [me('zenzi'), me('funkel', 1, 'b'), me('gretel', 1, 'c'), me('memo', 2, 'd'), me('vera', 2, 'e'), me('gretel', 2, 'f')];
      const s = arenaGame.create({ minutes: 8, bots: 'schwer', map }, roster, `besonders-${map}`);
      arenaGame.setRoster(s, []);
      let most = 0;
      let save = 0;
      const stuck = s.heroes.map(() => 0);
      for (let i = 1; !s.over; i += 1) {
        arenaGame.tick(s, dt);
        s.heroes.forEach((h, k) => {
          expect(Math.max(Math.abs(h.x), Math.abs(h.z))).toBeLessThanOrEqual(36);
          stuck[k] = h.wet <= 0 && !h.leap && isBlockedAt(runtimeOf(s).map, h.x, h.z) ? stuck[k]! + 1 : 0;
          expect(stuck[k]).toBeLessThan(100);
        });
        expect((s.things ?? []).length).toBeLessThanOrEqual(90);
        if (i % 20 === 0) for (const who of ['', 'b']) most = Math.max(most, JSON.stringify(arenaGame.frame(s, who, 3)).length);
        if (i % 80 === 0) save = Math.max(save, JSON.stringify(arenaGame.save(s)).length);
      }
      expect(most).toBeLessThan(6500);
      expect(save).toBeLessThan(7000);
    }
  });
});
