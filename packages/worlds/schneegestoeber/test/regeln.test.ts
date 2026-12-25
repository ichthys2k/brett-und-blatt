import { describe, expect, it } from 'vitest';
import {
  BAG_MAX, STACK_MAX, DT, FLIGHT_SECONDS, GRAUKARTE_1KM, LOBBY_SECONDS, SIGHT_RANGE, STORM_STEPS, THAW_SECONDS, TICK_HZ,
  createBots, botInputs, createRound, glideRange, hitFigure, playBotRound, roundResult, stepRound, viewFor,
  type Figure, type FigureInput, type Inputs, type MapSpec, type RoundState, type SquadSize,
} from '../src';

/** Leere Übungskarte ohne Kästen, damit die Prüfungen frei aufstellen können. */
const FLAT: MapSpec = {
  id: 'pruefwiese',
  size: 1000,
  places: [{ id: 'mitte', name: 'Mitte', class: 'hot', x: 0, z: 0, r: 40 }],
  obstacles: [],
  campfires: [{ x: 0, z: 60 }],
};

const run = (s: RoundState, seconds: number, inputs: Inputs | (() => Inputs) = {}): void => {
  for (let i = 0; i < Math.round(seconds * TICK_HZ) && s.phase !== 'over'; i += 1) stepRound(s, typeof inputs === 'function' ? inputs() : inputs);
};

const put = (f: Figure, x: number, z: number): void => {
  Object.assign(f, { state: 'up', x, y: 0, z, glide: null });
};

/** Spielphase ohne Sturmfortschritt: alle stehen weit verteilt, ohne Gegenstände am Boden. */
function field(squadSize: SquadSize = 2, slots = 4, map = FLAT): RoundState {
  const s = createRound({ seed: 'geheimer-startwert', squadSize, slots, map });
  s.phase = 'play';
  s.items = [];
  s.drops = [];
  s.figures.forEach((f, i) => put(f, -100 + 60 * i, 100));
  return s;
}

/** Waagrechter Wurf genau nach +x. */
const throwEast: FigureInput = { throw: { yaw: Math.PI / 2, pitch: 0.05, power: 1 } };

function duel(): { s: RoundState; me: Figure; pal: Figure; other: Figure } {
  const s = field();
  const [me, pal, other] = s.figures as [Figure, Figure, Figure];
  put(me, 0, 0);
  put(pal, 0, 40);
  put(other, 7, 0);
  return { s, me, pal, other };
}

describe('Aufbau und Determinismus', () => {
  it('füllt Plätze mit Bots und hält Freunde im selben Squad', () => {
    const s = createRound({ seed: 'a', squadSize: 4, players: ['anna', 'ben'] });
    expect(s.figures).toHaveLength(32);
    expect(s.squads).toHaveLength(8);
    expect(s.figures.slice(0, 2).map((f) => [f.by, f.squad])).toEqual([['anna', 0], ['ben', 0]]);
    expect(createBots(s)).toHaveLength(30);
    expect(createRound({ seed: 'a', squadSize: 2, players: ['anna'], fillWithBots: false }).figures).toHaveLength(1);
  });

  it('verteilt die Ausrüstung aus dem Startwert, dichter an heißen Orten', () => {
    const a = createRound({ seed: 'gleich', squadSize: 1 });
    expect(createRound({ seed: 'gleich', squadSize: 1 }).items).toEqual(a.items);
    expect(createRound({ seed: 'anders', squadSize: 1 }).items).not.toEqual(a.items);
    const density = (cls: string): number => {
      const places = GRAUKARTE_1KM.places.filter((p) => p.class === cls);
      return places.reduce((n, p) => n + a.items.filter((i) => Math.hypot(i.x - p.x, i.z - p.z) <= p.r).length / (p.r * p.r), 0) / places.length;
    };
    expect(density('hot')).toBeGreaterThan(density('town'));
  });

  it('gleicher Startwert ergibt denselben Verlauf; der Stand ist reines JSON', () => {
    const play = (): string => {
      const s = createRound({ seed: 'spur', squadSize: 2 });
      playBotRound(s, 220);
      return JSON.stringify(s);
    };
    const first = play();
    expect(play()).toBe(first);
    expect(JSON.stringify(JSON.parse(first))).toBe(first);
  });

  it('Luftschiff: Absprung in Gleitweite, spätestens am Ende automatisch', () => {
    const s = createRound({ seed: 'flug', squadSize: 1, players: ['ich'], slots: 2 });
    run(s, LOBBY_SECONDS + DT);
    expect(s.phase).toBe('flight');
    run(s, FLIGHT_SECONDS / 2);
    const from = { x: s.ship.x, z: s.ship.z };
    run(s, DT, { 0: { jump: { x: 5000, z: 5000 } } });
    const g = s.figures[0]!.glide!;
    expect(s.figures[0]!.state).toBe('gliding');
    expect(Math.hypot(g.tx - from.x, g.tz - from.z)).toBeLessThanOrEqual(glideRange(s.map) + 25);
    expect(s.figures[1]!.state).toBe('ship');
    run(s, FLIGHT_SECONDS / 2 + 1);
    expect(s.phase).toBe('play');
    expect(s.figures[1]!.state).not.toBe('ship');
    run(s, 20);
    expect(s.figures.every((f) => f.state === 'up')).toBe(true);
  });
});

describe('Sturm', () => {
  it('hält den Zeitplan ein, und jeder neue Kreis liegt im alten', () => {
    for (const seed of ['s1', 's2', 's3', 's4']) {
      const s = field();
      s.seed = seed;
      let t = 0;
      for (const [i, step] of STORM_STEPS.entries()) {
        const old = { x: s.storm.x, z: s.storm.z, r: s.storm.r };
        const next = s.storm.next;
        expect(next.r).toBeCloseTo((step.diameter * 1000) / 2);
        expect(Math.hypot(next.x - old.x, next.z - old.z) + next.r).toBeLessThanOrEqual(old.r + 1e-6);
        // Figuren stets in die Mitte stellen, damit die Runde weiterläuft.
        const keep = (): Inputs => {
          s.figures.forEach((f) => Object.assign(f, { state: 'up', warmth: 3, x: s.storm.x, z: s.storm.z }));
          return {};
        };
        run(s, step.wait - 0.5, keep);
        expect(s.storm.stage).toBe('wait');
        run(s, 1, keep);
        expect(s.storm.stage).toBe('shrink');
        run(s, step.shrink - 0.5, keep);
        t += step.wait + step.shrink;
        expect(s.storm.step).toBe(i + 1);
        expect(s.storm.r).toBeCloseTo(next.r);
      }
      expect(t).toBe(760);
      expect(s.storm.stage).toBe('done');
    }
  });

  it('außerhalb sinkt die Wärme, auch durch Kleidung hindurch', () => {
    const s = field();
    const f = s.figures[0]!;
    f.clothing = 3;
    s.storm.r = 200;
    put(f, 400, 400);
    put(s.figures[1]!, 0, 0);
    put(s.figures[2]!, 10, 30);
    run(s, STORM_STEPS[0]!.cold + 0.1);
    expect(f.warmth).toBe(2);
    expect(f.clothing).toBe(3);
    expect(s.figures[1]!.warmth).toBe(3);
  });
});

describe('Wärme, Einschneien, Auftauen, Ausscheiden', () => {
  it('ein Wurf trifft nur fremde Squads und kostet erst Kleidung, dann Wärme', () => {
    const { s, me, pal, other } = duel();
    other.clothing = 1;
    run(s, DT, { [me.id]: throwEast });
    expect(me.balls).toBe(2);
    run(s, 1);
    expect([other.clothing, other.warmth, me.hits]).toEqual([0, 3, 1]);
    run(s, DT, { [me.id]: throwEast });
    run(s, 1);
    expect(other.warmth).toBe(2);
    put(pal, 7, 0);
    put(other, 0, 40);
    run(s, DT, { [me.id]: throwEast });
    run(s, 2);
    expect(pal.warmth).toBe(3);
  });

  it('Kästen geben Deckung', () => {
    const { s, me, other } = duel();
    s.walls = [{ x: 3.5, z: 0, w: 0.6, d: 3, h: 2.5 }];
    run(s, DT, { [me.id]: throwEast });
    run(s, 1);
    expect(other.warmth).toBe(3);
  });

  it('bei 0 eingeschneit, Auftauen braucht 5 Sekunden ohne Unterbrechung', () => {
    const { s, me, other } = duel();
    const mate = s.figures[3]!;
    put(mate, 7, 1);
    for (let i = 0; i < 3; i += 1) hitFigure(s, other);
    expect(other.state).toBe('snowed');
    run(s, DT, { [other.id]: throwEast });
    expect(s.balls).toHaveLength(0);
    const help = { [mate.id]: { thaw: true } };
    run(s, THAW_SECONDS - 1, help);
    run(s, DT);
    expect(other.thaw).toBeNull();
    run(s, THAW_SECONDS - 0.5, help);
    expect(other.state).toBe('snowed');
    run(s, 1, help);
    expect([other.state, other.warmth, mate.thawed]).toEqual(['up', 1, 1]);
    expect(me.thawed).toBe(0);
  });

  it('nach 30 Sekunden ohne Hilfe ausgeschieden; die Ausrüstung bleibt liegen', () => {
    const { s, me } = duel();
    me.bar[0] = { type: 'sling', rarity: 2, count: 1 };
    for (let i = 0; i < 3; i += 1) hitFigure(s, me);
    run(s, 29);
    expect(me.state).toBe('snowed');
    run(s, 2);
    expect(me.state).toBe('out');
    expect(s.items.map((i) => i.type).sort()).toEqual(['cap', 'sling']);
  });

  it('ein ganz eingeschneites Squad scheidet sofort aus', () => {
    const { s, me, pal } = duel();
    for (let i = 0; i < 3; i += 1) hitFigure(s, me);
    for (let i = 0; i < 3; i += 1) hitFigure(s, pal);
    run(s, DT);
    expect([me.state, pal.state]).toEqual(['out', 'out']);
    expect(s.phase).toBe('over');
  });
});

describe('Rückkehr am Lagerfeuer', () => {
  const lose = (stormStep: number) => {
    const { s, me, pal } = duel();
    s.storm.step = stormStep;
    for (let i = 0; i < 3; i += 1) hitFigure(s, me);
    run(s, 31);
    return { s, me, pal };
  };

  it('Mütze aufheben, am Feuer einlösen, mit 2 Wärme zurückgleiten', () => {
    const { s, me, pal } = lose(2);
    put(pal, me.x, me.z);
    run(s, DT, { [pal.id]: {} });
    expect(pal.caps).toEqual([me.id]);
    put(pal, 0, 58);
    run(s, 3.1, { [pal.id]: { thaw: true } });
    expect(me.state).toBe('gliding');
    expect(me.warmth).toBe(2);
    run(s, 5);
    expect(me.state).toBe('up');
    expect(s.stats.returns).toBe(1);
  });

  it('geht nur in Sturmschritt 1 bis 3', () => {
    expect(lose(3).s.items.filter((i) => i.type === 'cap')).toHaveLength(0);
    const { s, me, pal } = lose(0);
    pal.caps = [me.id];
    s.storm.step = 3;
    put(pal, 0, 58);
    run(s, 4, { [pal.id]: { thaw: true } });
    expect(me.state).toBe('out');
  });
});

describe('Schneebälle, Fangen, Ausrüstung', () => {
  it('Formen: ein Ball je Sekunde im Stehen, höchstens 12', () => {
    const { s, me } = duel();
    run(s, 2, { [me.id]: { pack: true } });
    expect(me.balls).toBe(5);
    run(s, 30, { [me.id]: { pack: true } });
    expect(me.balls).toBe(BAG_MAX);
  });

  it('Fangen: von vorn im Fenster in den Beutel, mit dem Rücken nicht; Abklingzeit', () => {
    for (const [look, warmth, balls] of [[-Math.PI / 2, 3, 4], [Math.PI / 2, 2, 3]] as const) {
      const { s, me, other } = duel();
      run(s, DT, { [me.id]: throwEast });
      run(s, 0.25, { [other.id]: { look } });
      run(s, 0.4, { [other.id]: { catch: true, look } });
      expect([other.warmth, other.balls]).toEqual([warmth, balls]);
      run(s, DT, { [other.id]: { catch: true } });
      expect(other.catchT).toBe(0);
    }
  });

  it('der Regenschirm fängt nach vorn ab und nutzt sich ab', () => {
    const { s, me, other } = duel();
    other.bar[0] = { type: 'umbrella', rarity: 1, count: 1 };
    run(s, DT, { [other.id]: { use: 0, look: -Math.PI / 2 } });
    expect(other.shield).toBe(0);
    run(s, DT, { [me.id]: throwEast });
    run(s, 1);
    expect([other.warmth, other.bar[0]]).toEqual([3, null]);
  });

  it('Kakao braucht Ruhe; Bewegung bricht ab', () => {
    const { s, me } = duel();
    me.warmth = 1;
    me.bar[0] = { type: 'cocoa', rarity: 1, count: 1 };
    run(s, DT, { [me.id]: { use: 0 } });
    run(s, 1, { [me.id]: { move: { x: 1, z: 0 } } });
    expect(me.using).toBeNull();
    run(s, DT, { [me.id]: { use: 0 } });
    run(s, 3);
    expect([me.warmth, me.bar[0]]).toEqual([2, null]);
  });

  it('Kleidung fängt je nach Stufe 1 bis 3 Treffer ab', () => {
    const { s, me } = duel();
    s.items = [{ id: 900, type: 'jacket', rarity: 4, count: 1, x: 0, z: 0 }];
    run(s, DT, { [me.id]: {} });
    expect(me.clothing).toBe(3);
    for (let i = 0; i < 3; i += 1) hitFigure(s, me);
    expect(me.warmth).toBe(3);
    hitFigure(s, me);
    expect(me.warmth).toBe(2);
  });

  it('von selbst aufheben: ein voller Stapel nimmt nur, was passt', () => {
    const { s, me } = duel();
    me.bar[0] = { type: 'soup', rarity: 1, count: STACK_MAX - 1 };
    s.items = [{ id: 900, type: 'soup', rarity: 1, count: 3, x: 0.5, z: 0 }];
    run(s, DT, {});
    expect([me.bar[0]!.count, s.items[0]!.count]).toEqual([STACK_MAX, 2]);
  });

  it('voller Beutel: nichts geht von selbst, Tauschen legt den einfachsten Gegenstand ab', () => {
    const { s, me } = duel();
    me.bar = (['sling', 'soup', 'cocoa', 'bell', 'spring', 'glider'] as const).map((type, i) => ({ type, rarity: i === 2 ? 1 : 3, count: 1 }));
    me.gear = 0;
    s.items = [{ id: 900, type: 'umbrella', rarity: 2, count: 3, x: 0.5, z: 0 }];
    run(s, DT, {});
    expect(s.items.map((i) => i.id)).toEqual([900]);
    run(s, DT, { [me.id]: { swap: true } });
    expect(me.bar[2]).toMatchObject({ type: 'umbrella' });
    expect(s.items.map((i) => i.type)).toEqual(['cocoa']);
  });

  it('Aufheben in Reichweite, nie zweimal derselbe Gegenstand', () => {
    const { s, me, other } = duel();
    put(other, 1, 0);
    s.items = [
      { id: 900, type: 'sling', rarity: 1, count: 1, x: 0.5, z: 0 },
      { id: 901, type: 'soup', rarity: 1, count: 1, x: 30, z: 0 },
    ];
    run(s, DT, { [me.id]: {}, [other.id]: {} });
    expect(s.items.map((i) => i.id)).toEqual([901]);
    expect([...me.bar, ...other.bar].filter(Boolean)).toHaveLength(1);
  });

  it('Ablegen: der Platz liegt vor den Füßen und kommt erst nach dem Weggehen von selbst zurück', () => {
    const { s, me } = duel();
    s.items = [];
    me.bar[0] = { type: 'soup', rarity: 1, count: 2 };
    run(s, DT, { [me.id]: { drop: 0 } });
    run(s, 1);
    expect([me.bar[0], s.items.map((i) => i.type)]).toEqual([null, ['soup']]);
    const [x, z] = [me.x, me.z];
    put(me, x + 10, z);
    run(s, DT, {});
    put(me, x, z);
    run(s, DT, {});
    expect([me.bar[0]?.type, s.items.length]).toEqual(['soup', 0]);
  });

  it('wer wirft, klappt den Regenschirm ein', () => {
    const { s, me } = duel();
    me.bar[0] = { type: 'umbrella', rarity: 1, count: 2 };
    run(s, DT, { [me.id]: { use: 0 } });
    expect(me.shield).toBe(0);
    run(s, DT, { [me.id]: throwEast });
    expect([me.shield, s.balls.length]).toEqual([-1, 1]);
  });

  it('1 bis 2 Ballon-Abwürfe mit besserer Ausrüstung in der Zone', () => {
    const s = createRound({ seed: 'ballon', squadSize: 1, map: FLAT });
    expect(s.drops.length).toBeGreaterThanOrEqual(1);
    expect(s.drops.length).toBeLessThanOrEqual(2);
    s.phase = 'play';
    s.items = [];
    s.figures.forEach((f, i) => put(f, i - 16, 0));
    s.phaseT = s.drops[0]!.at;
    run(s, DT);
    const d = s.drops[0]!;
    expect(Math.hypot(d.x - s.storm.next.x, d.z - s.storm.next.z)).toBeLessThanOrEqual(s.storm.next.r);
    run(s, 21);
    expect(s.items.length).toBeGreaterThanOrEqual(4);
    expect(s.items.every((i) => i.rarity >= 3)).toBe(true);
  });
});

describe('Sicht', () => {
  it('verbirgt Fremde hinter Hindernissen und außer Reichweite und enthält keinen Zufall', () => {
    const { s, other } = duel();
    const seen = (): number[] => viewFor(s, 0).others.map((o) => o.id);
    expect(seen()).toContain(other.id);
    s.walls = [{ x: 3.5, z: 0, w: 1, d: 200, h: 3 }];
    expect(seen()).not.toContain(other.id);
    s.walls = [];
    put(other, SIGHT_RANGE + 60, 0);
    expect(seen()).not.toContain(other.id);
    const view = viewFor(s, 0);
    const text = JSON.stringify(view);
    expect(view).not.toHaveProperty('rng');
    expect(view).not.toHaveProperty('seed');
    expect(text).not.toContain('"rng"');
    expect(text).not.toContain(s.seed);
    expect(view.own.map((f) => f.squad)).toEqual([0, 0]);
  });

  it('zeigt Gegenstände nur nah, Zeichen nur dem eigenen Squad und gibt Kopien heraus', () => {
    const { s, me, other } = duel();
    s.items = [
      { id: 900, type: 'soup', rarity: 1, count: 1, x: 50, z: 0 },
      { id: 901, type: 'soup', rarity: 1, count: 1, x: 200, z: 0 },
    ];
    run(s, DT, { [me.id]: { ping: { x: 1, z: 2, kind: 'dahin' } } });
    run(s, DT, { [me.id]: { ping: { x: 9, z: 9, kind: 'hier' } } });
    expect(viewFor(s, 0).pings.map((p) => p.kind)).toEqual(['dahin']);
    expect(viewFor(s, 1).pings).toEqual([]);
    expect(viewFor(s, 0).items.map((i) => i.id)).toEqual([900]);
    expect(viewFor(s, 1).others.every((o) => !('warmth' in o) && !('balls' in o))).toBe(true);
    viewFor(s, 0).own[0]!.warmth = 0;
    expect(me.warmth).toBe(3);
    expect(other.warmth).toBe(3);
  });
});

describe('Sieg', () => {
  it('das letzte Squad gewinnt; Plätze sind eindeutig, ohne Angabe wer wen', () => {
    const s = field(2, 6);
    for (const id of [2, 3]) for (let i = 0; i < 3; i += 1) hitFigure(s, s.figures[id]!);
    run(s, DT);
    expect(s.squads.map((q) => q.place)).toEqual([0, 3, 0]);
    for (const id of [0, 1, 4, 5]) for (let i = 0; i < 3; i += 1) hitFigure(s, s.figures[id]!);
    run(s, DT);
    const result = roundResult(s)!;
    expect(result.squads.map((q) => q.place).sort()).toEqual([1, 2, 3]);
    expect(result.squads[result.winner!]!.place).toBe(1);
    expect(Object.keys(result.figures[0]!).sort()).toEqual(['hits', 'id', 'squad', 'thawed']);
  });

  it('ein eingeschneites Mitglied zählt, solange eines warm ist', () => {
    const s = field(2, 4);
    for (let i = 0; i < 3; i += 1) hitFigure(s, s.figures[0]!);
    run(s, 1);
    expect([s.phase, s.squads[0]!.place]).toEqual(['play', 0]);
  });
});

describe('Bot-Runden', () => {
  it('Bots handeln nur aus der Sicht ihres Squads', () => {
    const s = createRound({ seed: 'blick', squadSize: 2 });
    const bots = createBots(s);
    while (s.tick < 90 * TICK_HZ) stepRound(s, botInputs(s, bots));
    expect(bots[0]!.seen.size).toBeLessThanOrEqual(s.figures.length);
    for (const id of bots[0]!.seen.keys()) expect(s.figures[id]!.squad).not.toBe(s.figures[0]!.squad);
  });

  // Nur wenige Runden, damit der Test kurz bleibt; 200 und mehr: `node scripts/schneegestoeber-runden.mjs`.
  for (const squadSize of [1, 2, 4] as const) {
    it(`3 Runden mit 32 Figuren (Squads zu ${squadSize}) enden in 7,5 bis 16 Minuten mit genau einem Sieger`, () => {
      for (let i = 0; i < 3; i += 1) {
        const s = createRound({ seed: `test-${squadSize}-${i}`, squadSize });
        const seconds = playBotRound(s);
        expect(s.phase).toBe('over');
        expect(s.squads.filter((q) => q.place === 1)).toHaveLength(1);
        expect(new Set(s.squads.map((q) => q.place)).size).toBe(s.squads.length);
        // Seit dem Bewegungskern (5,5 m/s, Rennen) sind Runden allein etwas kürzer als vorher.
        expect(seconds).toBeGreaterThanOrEqual(7.5 * 60);
        expect(seconds).toBeLessThanOrEqual(16 * 60);
      }
    });
  }
});
