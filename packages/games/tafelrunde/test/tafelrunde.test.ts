import { canonicalJson, computeBotMove, encodeLearnOption, isLegalMove, LocalSession, replay, resolveOptions, Rng, type BotLevel } from '@brett-und-blatt/engine';
import { gameContractChecks } from '@brett-und-blatt/engine/testing';
import { describe, expect, it } from 'vitest';
import {
  abilityText,
  actionProblem,
  arenaSpot,
  AUGMENT_IDS,
  AUGMENTS,
  fieldLimit,
  rerollCost,
  type AugmentId,
  BOND_IDS,
  BONDS,
  COACHES,
  copiesOf,
  countBonds,
  FIGURE_IDS,
  FIGURES,
  filmStateAt,
  flipFilm,
  gameModule,
  ITEMS,
  MAX_ACTIONS,
  MAX_TICKS,
  POOL_COPIES,
  rankingOf,
  SHOP_ODDS,
  simulate,
  type FigureId,
  type Lineup,
  type PlayerState,
  type TafelrundeMove,
  type TafelrundeState,
} from '../src/index';

for (const check of gameContractChecks(gameModule, { maxMoves: 30_000, secretMoves: 400, randomGames: 8 })) it(check.name, { timeout: 180_000 }, check.run);

const close: TafelrundeMove = { type: 'close' };
const play = (s: TafelrundeState, seat: number, move: TafelrundeMove): TafelrundeState => gameModule.applyMove(s, seat, move).state;
const system = (s: TafelrundeState): TafelrundeState => gameModule.applyMove(s, 'system', close).state;

/** Partie, in der alle den angegebenen Spielleiter haben und Runde 1 geplant wird. */
function started(seats = 2, seed = 'test', coach: 'bruno' | 'roessel' | 'herzeline' = 'bruno'): TafelrundeState {
  let s = gameModule.setup(seats, resolveOptions(gameModule, { augments: 'off' }), seed);
  for (let seat = 0; seat < seats; seat++) s = play(s, seat, { type: 'coach', coach });
  return s;
}
const patch = (s: TafelrundeState, seat: number, change: Partial<PlayerState>): TafelrundeState => ({ ...s, players: s.players.map((p, i) => (i === seat ? { ...p, ...change } : p)) });
/** Alle melden „Fertig“, der Film läuft durch. */
function round(s: TafelrundeState): TafelrundeState {
  for (const seat of gameModule.currentPlayers(s)) if (seat !== 'system') s = play(s, seat, { type: 'ready' });
  return system(s);
}
const lineup = (figures: FigureId[], cells?: number[]): Lineup => ({ coach: null, units: figures.map((figure, i) => ({ figure, stars: 1, item: null, cell: cells?.[i] ?? i })) });

function botGame(levels: BotLevel[], seed: string, each?: (s: TafelrundeState) => void): TafelrundeState {
  let s = gameModule.setup(levels.length, resolveOptions(gameModule), seed);
  for (let n = 0; !gameModule.result(s); n++) {
    const seat = gameModule.currentPlayers(s).find((a): a is number => a !== 'system');
    each?.(s);
    if (seat === undefined) s = system(s);
    else s = play(s, seat, computeBotMove(gameModule, { gameId: 'tafelrunde', botId: 'tafelrunde', level: levels[seat]!, seat, view: gameModule.playerView(s, seat), seed: `${seed}/${n}`, timeBudgetMs: 10 }) as TafelrundeMove);
  }
  return s;
}

describe('Daten', () => {
  it('dreißig Figuren: jede Spielart mit jeder Zunft, jede Zunft einmal je Kostenstufe', () => {
    expect(FIGURE_IDS).toHaveLength(30);
    expect(new Set(FIGURE_IDS).size).toBe(30);
    expect(new Set(FIGURE_IDS.map((id) => FIGURES[id].name)).size).toBe(30);
    for (const cost of [1, 2, 3, 4, 5]) expect(FIGURE_IDS.filter((id) => FIGURES[id].cost === cost)).toHaveLength(6);
  });
  it('Ladenchancen ergeben je Stufe 100 %', () => {
    for (const row of SHOP_ODDS) expect(row.reduce((a, b) => a + b, 0)).toBe(100);
  });
  it('alle Texte sind gewaltfrei', () => {
    // Dieselbe Liste wie HUD_VIOLENCE_WORDS in packages/hud (dort nicht als Abhängigkeit, damit das Spiel schlank bleibt).
    const words = ['töte', 'töten', 'waffe', 'schieß', 'schiess', 'erschie', 'munition', 'kampf', 'kämpf', 'angriff', 'angreif', 'blut', 'feind', 'zerstör'];
    const texts = [
      ...FIGURE_IDS.flatMap((id) => [FIGURES[id].name, FIGURES[id].ability!.name, abilityText(id, 1), abilityText(id, 3)]),
      ...BOND_IDS.flatMap((id) => [BONDS[id].name, BONDS[id].text(1), BONDS[id].text(2)]),
      ...Object.values(ITEMS).flatMap((i) => [i.name, i.text]),
      ...Object.values(COACHES).flatMap((c) => [c.power, c.text]),
      ...Object.values(AUGMENTS).flatMap((a) => [a.name, a.text]),
      gameModule.info.description,
      ...gameModule.info.howToPlay,
    ];
    for (const text of texts) for (const word of words) expect(text.toLowerCase()).not.toContain(word);
  });
  it('gleiche Figuren zählen im Bündnis nur einmal', () => {
    expect(countBonds(['chess-baker', 'chess-baker']).every((b) => b.step === 0)).toBe(true);
    expect(countBonds(['chess-baker', 'chess-tanner']).find((b) => b.bond === 'chess')).toEqual({ bond: 'chess', count: 2, step: 1 });
    expect(countBonds(['chess-baker', 'chess-tanner', 'chess-weaver', 'chess-fisher'])[0]!.step).toBe(2);
  });
});

describe('Wettstreit', () => {
  const rng = Rng.fromSeed('aufstellungen');
  const random = (n: number): Lineup => lineup(rng.shuffle(FIGURE_IDS).slice(0, n), rng.shuffle(Array.from({ length: 28 }, (_, i) => i)).slice(0, n));

  it('ist wiederholbar, ganzzahlig, zeitlich sortiert und höchstens 30 Sekunden lang', () => {
    for (let i = 0; i < 60; i++) {
      const [a, b] = [random(1 + (i % 9)), random(1 + ((i * 5) % 9))];
      const { film } = simulate(a, b, `s${i}`);
      expect(canonicalJson(simulate(a, b, `s${i}`).film)).toBe(canonicalJson(film));
      expect(film.ticks).toBeLessThanOrEqual(MAX_TICKS);
      let last = 0;
      for (const e of film.events) {
        expect(e[1]).toBeGreaterThanOrEqual(last);
        last = e[1];
        for (const v of e) if (typeof v === 'number') expect(Number.isInteger(v)).toBe(true);
      }
    }
  });

  it('auf jedem Feld steht höchstens eine trockene Figur, alle bleiben auf dem Brett', () => {
    for (let i = 0; i < 30; i++) {
      const { film } = simulate(random(8), random(8), `p${i}`);
      const spots = film.units.map((u) => `${u.x}/${u.y}`);
      const out = new Set<number>();
      for (const e of film.events) {
        if (e[0] === 'x') out.add(e[2]);
        if (e[0] !== 'm') continue;
        expect(e[3] >= 0 && e[3] < 7 && e[4] >= 0 && e[4] < 8).toBe(true);
        spots[e[2]] = `${e[3]}/${e[4]}`;
        const dry = spots.filter((_, id) => !out.has(id));
        expect(new Set(dry).size).toBe(dry.length);
      }
    }
  });

  it('der Endstand des Films passt zu Gewinner und Bericht', () => {
    for (let i = 0; i < 40; i++) {
      const { film, reports, survivors } = simulate(random(6), random(6), `e${i}`);
      const end = filmStateAt(film, film.ticks);
      expect(end.done).toBe(true);
      expect(end.units.flatMap((u, id) => (u.out ? [] : [id]))).toEqual(survivors);
      const dry = [0, 1].map((side) => end.units.reduce((sum, u, id) => sum + (film.units[id]!.side === side ? u.dry : 0), 0));
      expect(film.winner).toBe(dry[0] === dry[1] ? null : dry[0]! > dry[1]! ? 0 : 1);
      expect(reports[0].dryLeft + reports[1].dryLeft).toBe(survivors.length);
      for (const u of end.units) expect(u.dry >= 0 && u.puste >= 0 && u.puste <= 100).toBe(true);
    }
  });

  it('filmStateAt: am Anfang volle Trockenheit, Schritte und Würfe mit Zwischenstand', () => {
    const { film } = simulate(lineup(['chess-baker'], [21]), lineup(['cards-orchard'], [24]), 'x');
    const start = filmStateAt(film, 0);
    expect(start.units.map((u) => u.dry)).toEqual(film.units.map((u) => u.max));
    expect(start.units[0]).toMatchObject(arenaSpot(0, 21));
    const step = film.events.find((e) => e[0] === 'm' && e[5] > 0)!;
    const mid = filmStateAt(film, step[1] + 2.5).units[step[2]]!;
    expect(Number.isInteger(mid.x) && Number.isInteger(mid.y)).toBe(false);
    const ball = film.events.find((e) => e[0] === 'w')!;
    expect(filmStateAt(film, ball[1] - 0.5).balls.length).toBeGreaterThan(0);
  });

  it('gespiegelter Film: Seiten und Felder getauscht, zweimal gespiegelt wieder gleich', () => {
    const { film } = simulate(random(5), random(5), 'spiegel');
    expect(canonicalJson(flipFilm(flipFilm(film)))).toBe(canonicalJson(film));
    const flipped = flipFilm(film);
    expect(flipped.units[0]!.side).toBe(1);
    expect(flipped.units[0]!.y).toBe(7 - film.units[0]!.y);
  });

  it('keine Seite ist im Vorteil', () => {
    let home = 0;
    const games = 1500;
    for (let i = 0; i < games; i++) if (simulate(random(5), random(5), `f${i}`).film.winner === 0) home++;
    expect(home / games).toBeGreaterThan(0.45);
    expect(home / games).toBeLessThan(0.55);
  });

  it('mehr Sterne und Ausrüstung helfen; leer gegen leer ist unentschieden', () => {
    const plain = lineup(['chess-baker'], [3]);
    let wins = 0;
    for (let i = 0; i < 20; i++) if (simulate({ coach: null, units: [{ ...plain.units[0]!, stars: 2 }] }, plain, `${i}`).film.winner === 0) wins++;
    expect(wins).toBe(20);
    const capped = simulate({ coach: null, units: [{ ...plain.units[0]!, item: 'cap' }] }, plain, 'm').film;
    expect(capped.units[0]!.max).toBe(Math.floor(capped.units[1]!.max * 1.3));
    expect(simulate(lineup([]), lineup([]), 'leer').film.winner).toBeNull();
    expect(simulate(plain, lineup([]), 'halb').film.winner).toBe(0);
  });
});

describe('Regeln', () => {
  it('die Planungsfrist ist öffentlich, damit die Uhr nach dem Neuladen stimmt', () => {
    const session = new LocalSession(
      gameModule,
      { gameId: 'tafelrunde', seats: [{ kind: 'human', name: 'A' }, { kind: 'human', name: 'B' }], options: resolveOptions(gameModule, { planTime: '60' }), time: { kind: 'none' }, seed: 'uhr' },
      { botRunner: { requestMove: async () => null }, now: () => 1_000 },
    );
    session.submit(0, { type: 'coach', coach: 'bruno' });
    session.submit(1, { type: 'coach', coach: 'bruno' });
    expect(session.systemDueAt()).toBe(61_000);
    session.dispose();
  });

  it('prüft Züge an der eigenen Sicht wie am Stand (so fragt der Browser online vor dem Senden)', () => {
    let s = started(2);
    s = patch(s, 0, { gold: 20 });
    s = play(s, 0, { type: 'buy', slot: 0 });
    const view = gameModule.playerView(s, 0) as unknown as TafelrundeState;
    const at = s.players[0]!.units[0]!.at;
    const moves: TafelrundeMove[] = [
      ...gameModule.legalMoves(s, 0),
      { type: 'move', from: at, to: { zone: 'field', index: 17 } },
      { type: 'buy', slot: 0 },
      { type: 'sell', at: { zone: 'field', index: 40 } },
      { type: 'leave' },
      { type: 'next' },
      { type: 'batch', actions: [{ type: 'xp' }, { type: 'ready' }] },
    ];
    for (const move of moves) expect(gameModule.isLegal!(view, 0, move), JSON.stringify(move)).toBe(gameModule.isLegal!(s, 0, move));
    // Ein Zuschauer hat keine Hand.
    expect(gameModule.isLegal!(gameModule.playerView(s, 'spectator') as unknown as TafelrundeState, 0, { type: 'xp' })).toBe(false);
  });

  it('Wahl des Spielleiters bleibt bis zum Ende der Wahl verdeckt', () => {
    let s = gameModule.setup(2, resolveOptions(gameModule), 'wahl');
    s = play(s, 0, { type: 'coach', coach: 'ente' });
    expect(gameModule.playerView(s, 1).players[0]).toMatchObject({ coach: null, ready: true });
    s = play(s, 1, { type: 'coach', coach: 'joker' });
    expect(s.phase).toBe('plan');
    expect(gameModule.playerView(s, 1).players[0]!.coach).toBe('ente');
  });

  it('drei gleiche werden eine mit zwei Sternen, auch bei voller Bank; der Vorrat stimmt danach', () => {
    const unit = (uid: number, figure: FigureId, index: number, item: 'cap' | 'scarf' | null = null) => ({ uid, figure, stars: 1 as const, item, at: { zone: 'bench' as const, index } });
    const others = FIGURE_IDS.filter((f) => f !== 'chess-baker').slice(0, 6);
    const units = [unit(1, 'chess-baker', 0, 'cap'), unit(2, 'chess-baker', 1, 'scarf'), ...others.map((f, i) => unit(3 + i, f, 2 + i))];
    const s = patch(started(), 0, { units, nextUid: 20, gold: 10, shop: ['chess-baker', 'cards-baker', null, null, null] });
    expect(actionProblem(s.players[0]!, { type: 'buy', slot: 1 })).toBe('Die Bank ist voll.');
    expect(gameModule.playerView(s, 0).own!.offers[0]).toMatchObject({ owned: 2, completes: 2, problem: null });
    const p = play(s, 0, { type: 'buy', slot: 0 }).players[0]!;
    expect(p.units).toHaveLength(7);
    expect(p.units.find((u) => u.figure === 'chess-baker')).toMatchObject({ uid: 1, stars: 2, item: 'cap', at: { zone: 'bench', index: 0 } });
    expect(p.items).toEqual(['scarf']);
    expect(p.gold).toBe(9);
  });

  it('die Stufe begrenzt das Feld, Tauschen geht trotzdem', () => {
    const at = (zone: 'bench' | 'field', index: number) => ({ zone, index });
    const units = [
      { uid: 1, figure: 'chess-baker' as const, stars: 1 as const, item: null, at: at('field', 3) },
      { uid: 2, figure: 'cards-baker' as const, stars: 1 as const, item: null, at: at('bench', 0) },
    ];
    const s = patch(started(), 0, { units });
    expect(isLegalMove(gameModule, s, 0, { type: 'move', from: at('bench', 0), to: at('field', 4) })).toBe(false);
    const swapped = play(s, 0, { type: 'move', from: at('bench', 0), to: at('field', 3) }).players[0]!.units;
    expect(swapped.map((u) => u.at)).toEqual([at('bench', 0), at('field', 3)]);
  });

  // Gegen den Schneemann verliert, wer nichts aufstellt; dafür gibt es 2 Mutscheln Trost.
  it('Zinsen: 1 je 10 Mutscheln, höchstens 5', () => {
    for (const [gold, interest] of [[7, 0], [8, 1], [47, 4], [90, 5]] as const) {
      const s = round(patch(started(), 0, { gold }));
      expect(s.players[0]!.income!.interest).toBe(interest);
    }
  });

  it('eingefrorener Laden bleibt liegen, ein Wechsel kostet und mischt neu; Rosa wechselt einmal umsonst', () => {
    let s = started();
    const shop = s.players[0]!.shop;
    s = round(play(s, 0, { type: 'freeze' }));
    expect(s.players[0]!.shop).toEqual(shop);
    expect(s.players[0]!.frozen).toBe(false);
    const gold = s.players[0]!.gold;
    expect(play(s, 0, { type: 'reroll' }).players[0]!.gold).toBe(gold - 2);
    const rosa = started(2, 'rosa', 'roessel');
    const once = play(rosa, 0, { type: 'reroll' });
    expect(once.players[0]!.gold).toBe(rosa.players[0]!.gold);
    expect(gameModule.playerView(once, 0).own!.rerollCost).toBe(2);
  });

  it('nach dem Höchstmaß an Handlungen geht nur noch „Fertig“', () => {
    const s = patch(started(), 0, { actions: MAX_ACTIONS });
    expect(gameModule.legalMoves(s, 0)).toEqual([{ type: 'ready' }]);
  });

  it('Sammelzug wirkt wie die einzelnen Handlungen und verlangt den Ladenwechsel am Ende', () => {
    const s = started();
    const single = play(play(s, 0, { type: 'buy', slot: 0 }), 0, { type: 'ready', skipFilm: true });
    const batch = play(s, 0, { type: 'batch', actions: [{ type: 'buy', slot: 0 }, { type: 'ready', skipFilm: true }] });
    expect(canonicalJson(batch)).toBe(canonicalJson(single));
    expect(isLegalMove(gameModule, s, 0, { type: 'batch', actions: [{ type: 'reroll' }, { type: 'buy', slot: 0 }] })).toBe(false);
  });

  it('Mut ändert sich erst nach dem Film; der Film kommt aus der eigenen Sicht von unten', () => {
    let s = started();
    for (let i = 0; i < 3; i++) s = round(s);
    expect(s.round).toBe(4);
    s = patch(s, 0, { units: [{ uid: 9, figure: 'chess-orchard', stars: 2, item: null, at: { zone: 'field', index: 3 } }] });
    const before = s.players[1]!.courage;
    for (const seat of [0, 1]) s = play(s, seat, { type: 'ready' });
    expect(s.phase).toBe('fight');
    expect(s.players[1]!.courage).toBe(before);
    const views = [0, 1].map((seat) => gameModule.playerView(s, seat).fight!);
    expect(views.map((v) => v.outcome)).toEqual(['win', 'loss']);
    expect(views[1]!.film!.units[0]).toMatchObject({ figure: 'chess-orchard', side: 1 });
    expect(views[0]!.film!.units[0]).toMatchObject({ figure: 'chess-orchard', side: 0 });
    const after = system(s);
    expect(after.players[1]!.courage).toBe(before - views[1]!.courageLoss);
    expect(gameModule.playerView(after, 0).fight!.film).toBeNull();
  });

  it('Dame Herzeline verliert weniger Mut, mindestens aber 1', () => {
    const lossWith = (coach: 'bruno' | 'herzeline'): number => {
      let s = started(2, 'herz', coach);
      s = { ...s, round: 9, pairs: [{ home: 0, away: 1, ghost: false }] };
      s = patch(s, 0, { units: [{ uid: 9, figure: 'chess-orchard', stars: 3, item: null, at: { zone: 'field', index: 3 } }] });
      for (const seat of [0, 1]) s = play(s, seat, { type: 'ready' });
      return s.fights[0]!.loss[1];
    };
    expect(lossWith('bruno')).toBe(8);
    expect(lossWith('herzeline')).toBe(3);
  });

  it('ungerade Zahl: Einer spielt gegen einen Geist, dessen Besitzer nichts verliert', () => {
    let s = started(3);
    for (let i = 0; i < 3; i++) s = round(s);
    expect(s.pairs.filter((p) => p.ghost)).toHaveLength(1);
    expect(s.pairs.filter((p) => !p.ghost)).toHaveLength(1);
    for (const seat of [0, 1, 2]) s = play(s, seat, { type: 'ready' });
    expect(s.fights.find((f) => f.ghost)!.loss[1]).toBe(0);
  });

  it('Aufgeben: letzter Platz unter den Übrigen, die anderen spielen weiter; der Letzte gewinnt', () => {
    let s = started(3);
    s = play(s, 1, gameModule.resignMove!(s, 1)!);
    expect(s.players[1]!.place).toBe(3);
    expect(gameModule.resignMove!(s, 1)).toBeNull();
    s = play(s, 0, gameModule.resignMove!(s, 0)!);
    expect(gameModule.result(s)).toEqual({ kind: 'win', winners: [2] });
    expect(rankingOf(s.players)).toEqual([2, 0, 1]);
  });

  it('Bots halten den Film nicht auf: Ein Mensch allein beendet ihn', () => {
    let s = started(3);
    s = play(s, 0, { type: 'ready' });
    for (const seat of [1, 2]) s = play(s, seat, { type: 'ready', skipFilm: true });
    expect(gameModule.currentPlayers(s)).toEqual([0, 'system']);
    expect(play(s, 0, { type: 'next' }).round).toBe(2);
  });

  it('mit Planungszeit schließt die Spielleitung die Planung; Bankfiguren rücken nach', () => {
    let s = gameModule.setup(2, resolveOptions(gameModule, { planTime: '60' }), 'uhr');
    s = system(s);
    expect(s.players.every((p) => p.coach !== null)).toBe(true);
    expect(gameModule.systemDelayMs!(s)).toBe(60_000);
    s = play(s, 0, { type: 'buy', slot: 0 });
    expect(gameModule.playerView(s, 0).own!.autoFill).toBe(1);
    s = system(s);
    expect(s.players[0]!.lineup!.units).toHaveLength(1);
  });
});

describe('Karussell', () => {
  /** Spielt die Runden 1 bis 5; Platz 1 hat danach am wenigsten Mut. */
  function atCarousel(seats = 3, options: Record<string, string> = {}): TafelrundeState {
    let s = gameModule.setup(seats, resolveOptions(gameModule, { augments: 'off', ...options }), 'karussell');
    for (let seat = 0; seat < seats; seat++) s = play(s, seat, { type: 'coach', coach: 'bruno' });
    for (let i = 0; i < 4; i++) s = round(s);
    s = round(patch(s, 1, { courage: 60 }));
    return s;
  }
  const picker = (s: TafelrundeState): number => s.carousel!.order[s.carousel!.turn]!;
  const total = (s: TafelrundeState): number => s.pool.reduce((a, b) => a + b, 0) + s.players.reduce((sum, p) => sum + p.units.reduce((n, u) => n + copiesOf(u.stars), 0) + p.shop.filter(Boolean).length, 0) + (s.carousel?.offers.filter((o) => o.takenBy === null).length ?? 0);

  it('kommt vor Runde 6, eine Figur mehr als Plätze, wenig Mut wählt zuerst', () => {
    const s = atCarousel();
    expect(s.phase).toBe('carousel');
    expect(s.round).toBe(5);
    expect(s.carousel!.offers).toHaveLength(4);
    expect(s.carousel!.offers.every((o) => FIGURES[o.figure].cost === 2)).toBe(true);
    expect(picker(s)).toBe(1);
    expect(gameModule.currentPlayers(s)).toEqual([1]);
    expect(gameModule.legalMoves(s, 0)).toEqual([]);
    for (const viewer of [0, 1, 2, 'spectator'] as const) expect(gameModule.playerView(s, viewer).carousel).toEqual(s.carousel);
    expect(gameModule.describeMove!(gameModule.playerView(s, 1), { type: 'take', slot: 0 })).toContain(FIGURES[s.carousel!.offers[0]!.figure].name);
  });

  it('reihum nimmt jeder eine Figur samt Ausrüstung, dann beginnt Runde 6; der Vorrat geht auf', () => {
    let s = atCarousel();
    const before = total(s);
    const taken: { seat: number; figure: FigureId }[] = [];
    while (s.phase === 'carousel') {
      const seat = picker(s);
      const slot = s.carousel!.offers.findIndex((o) => o.takenBy === null);
      const offer = s.carousel!.offers[slot]!;
      taken.push({ seat, figure: offer.figure });
      const view = gameModule.playerView(s, seat) as unknown as TafelrundeState;
      expect(gameModule.isLegal!(view, seat, { type: 'take', slot })).toBe(true);
      expect(gameModule.isLegal!(view, (seat + 1) % 3, { type: 'take', slot })).toBe(false);
      s = play(s, seat, { type: 'take', slot });
      if (s.phase === 'carousel') {
        expect(gameModule.isLegal!(s, picker(s), { type: 'take', slot })).toBe(false);
        expect(s.players[seat]!.units.some((u) => u.figure === offer.figure && u.item === offer.item)).toBe(true);
      }
    }
    expect(s).toMatchObject({ phase: 'plan', round: 6, carousel: null });
    expect(taken).toHaveLength(3);
    for (const t of taken) expect(s.players[t.seat]!.units.some((u) => u.figure === t.figure)).toBe(true);
    expect(total(s)).toBe(before);
  });

  it('volle Bank und volles Feld: Mutscheln und die Ausrüstung; drei gleiche bleiben auf der Bank', () => {
    const s = atCarousel();
    const offer = s.carousel!.offers[0]!;
    const others = FIGURE_IDS.filter((f) => f !== offer.figure);
    const unit = (uid: number, figure: FigureId, zone: 'bench' | 'field', index: number) => ({ uid, figure, stars: 1 as const, item: null, at: { zone, index } });
    const bench = (figures: FigureId[]) => figures.map((f, i) => unit(i + 1, f, 'bench', i));
    const full = patch(s, 1, { level: 1, items: [], units: [...bench(others.slice(0, 8)), unit(9, others[8]!, 'field', 3)], nextUid: 10 });
    const sold = play(full, 1, { type: 'take', slot: 0 }).players[1]!;
    expect(sold.units).toHaveLength(9);
    expect(sold.items).toEqual([offer.item]);
    expect(sold.gold).toBe(full.players[1]!.gold + FIGURES[offer.figure].cost);

    const pair = patch(s, 1, { level: 1, items: [], units: [...bench([offer.figure, offer.figure, ...others.slice(0, 6)]), unit(9, others[8]!, 'field', 3)], nextUid: 10 });
    const merged = play(pair, 1, { type: 'take', slot: 0 }).players[1]!.units.find((u) => u.figure === offer.figure)!;
    expect(merged).toMatchObject({ stars: 2, item: offer.item, at: { zone: 'bench' } });
    expect(merged.at.index).toBeLessThan(8);
  });

  it('mit Planungszeit nimmt die Spielleitung nach Ablauf selbst, je Wahl neue Uhr', () => {
    let s = atCarousel(3, { planTime: '60' });
    expect(gameModule.currentPlayers(s)).toEqual([1, 'system']);
    expect(gameModule.systemDelayMs!(s)).toBe(20_000);
    const key = gameModule.systemTimerKey!(s);
    s = system(s);
    expect(gameModule.systemTimerKey!(s)).not.toBe(key);
    expect(s.carousel!.offers.filter((o) => o.takenBy !== null)).toHaveLength(1);
    expect(s.players[1]!.units.length).toBeGreaterThan(0);
  });

  it('Aufgeben während der Wahl: die anderen wählen weiter', () => {
    let s = atCarousel();
    const before = total(s);
    s = play(s, 1, gameModule.resignMove!(s, 1)!);
    expect(s.phase).toBe('carousel');
    expect(s.carousel!.order).not.toContain(1);
    expect(total(s)).toBe(before);
    s = play(s, picker(s), gameModule.timeoutMove!(s, picker(s)));
    s = play(s, picker(s), gameModule.timeoutMove!(s, picker(s)));
    expect(s).toMatchObject({ phase: 'plan', round: 6 });
  });
});

describe('Partien von vor dem Karussell', () => {
  it('gehen mit ihrer Zugliste weiter wie vorher, ohne Karussell', () => {
    const config = { gameId: 'tafelrunde', options: { planTime: 'none' }, seed: 'alt', seats: [{ kind: 'human' as const, name: 'A' }, { kind: 'human' as const, name: 'B' }], time: { kind: 'none' as const } };
    const log: { actor: number | 'system'; move: TafelrundeMove }[] = [];
    let s = gameModule.setup(2, resolveOptions(gameModule, { carousel: 'off', augments: 'off' }), 'alt');
    const step = (actor: number | 'system', move: TafelrundeMove) => {
      log.push({ actor, move });
      s = gameModule.applyMove(s, actor, move).state;
    };
    for (const seat of [0, 1]) step(seat, { type: 'coach', coach: 'bruno' });
    for (let i = 0; i < 6; i++) {
      for (const seat of [0, 1]) step(seat, { type: 'ready' });
      step('system', close);
    }
    expect(s).toMatchObject({ phase: 'plan', round: 7, carousel: null });
    expect(replay(gameModule, 2, config.options, 'alt', log)).toEqual(s);
    const restored = LocalSession.restore(gameModule, { version: 1, config, log: log.map((e) => ({ ...e, at: 0, cause: e.actor === 'system' ? ('system' as const) : ('player' as const) })), forfeit: null }, { botRunner: { run: async () => ({ type: 'ready' }) } } as unknown as Parameters<typeof LocalSession.restore>[2]);
    expect(restored.state).toEqual(s);
    expect(restored.config.options.carousel).toBe('off');
    restored.dispose();
  });

  it('neue Partien haben das Karussell', () => {
    expect(resolveOptions(gameModule, {}).carousel).toBe('on');
    expect(replay<TafelrundeState, TafelrundeMove>(gameModule, 2, {}, 'neu', []).withCarousel).toBe(true);
  });
});

describe('Verstärkungen', () => {
  /** Spielt die Runden 1 bis 3; danach wird vor Runde 4 gewählt. */
  function atAugment(options: Record<string, string> = {}): TafelrundeState {
    let s = gameModule.setup(2, resolveOptions(gameModule, options), 'verstaerkung');
    for (let seat = 0; seat < 2; seat++) s = play(s, seat, { type: 'coach', coach: 'bruno' });
    for (let i = 0; i < 3; i++) s = round(s);
    return s;
  }
  const offering = (s: TafelrundeState, id: AugmentId): TafelrundeState => patch(s, 0, { augmentOffers: [id, ...AUGMENT_IDS.filter((a) => a !== id).slice(0, 2)] });

  it('jeder bekommt drei eigene Angebote, die nur er sieht; alle wählen gleichzeitig', () => {
    let s = atAugment();
    expect(s).toMatchObject({ phase: 'augment', round: 3 });
    expect(gameModule.currentPlayers(s)).toEqual([0, 1]);
    for (const seat of [0, 1]) {
      expect(new Set(s.players[seat]!.augmentOffers).size).toBe(3);
      const view = gameModule.playerView(s, seat);
      expect(view.own!.augmentOffers).toEqual(s.players[seat]!.augmentOffers);
      expect(gameModule.isLegal!(view as unknown as TafelrundeState, seat, { type: 'augment', slot: 2 })).toBe(true);
      expect(gameModule.isLegal!(view as unknown as TafelrundeState, seat, { type: 'augment', slot: 3 })).toBe(false);
      expect(gameModule.describeMove!(view, { type: 'augment', slot: 0 })).toContain(AUGMENTS[s.players[seat]!.augmentOffers[0]!].name);
    }
    const other = patch(s, 1, { augmentOffers: ['piggy', 'stool', 'heart'] });
    expect(gameModule.playerView(other, 0)).toEqual(gameModule.playerView(s, 0));
    const picked = s.players[0]!.augmentOffers[1]!;
    s = play(s, 0, { type: 'augment', slot: 1 });
    expect(gameModule.currentPlayers(s)).toEqual([1]);
    s = play(s, 1, { type: 'augment', slot: 0 });
    expect(s).toMatchObject({ phase: 'plan', round: 4 });
    expect(s.players[0]!.augments).toEqual([picked]);
    expect(s.players[0]!.augmentOffers).toEqual([]);
  });

  it('wirken: Gold, Mut, Ausrüstung, Feldplatz, Zinsen, Ladenpreis', () => {
    const s = atAugment();
    const pick = (id: AugmentId, change: Partial<PlayerState> = {}) => play(play(patch(offering(s, id), 0, change), 0, { type: 'augment', slot: 0 }), 1, { type: 'augment', slot: 0 }).players[0]!;
    const plain = pick('lookout');
    expect(pick('windfall').gold).toBeGreaterThan(plain.gold);
    expect(pick('heart').courage).toBe(plain.courage + 15);
    expect(pick('toolbox').items.length).toBe(plain.items.length + 2);
    expect(pick('allowance').income!.augment).toBe(2);
    expect(pick('piggy', { gold: 90 }).income!.interest).toBe(7);
    expect(rerollCost(pick('bargain'))).toBe(1);
    expect(fieldLimit(pick('stool'))).toBe(plain.level + 1);
  });

  it('wirken im Wettstreit, ohne Verstärkung bleibt der Film gleich', () => {
    const a = lineup(['chess-baker'], [3]);
    const b = lineup(['cards-orchard'], [3]);
    const first = simulate(a, b, 'v').film.units[0]!;
    expect(simulate({ ...a, augments: ['pullover'] }, b, 'v').film.units[0]!.max).toBe(Math.floor((first.max * 112) / 100));
    expect(simulate({ ...a, augments: ['rampart'] }, b, 'v').film.units[0]!.shield).toBeGreaterThan(first.shield);
    expect(simulate({ ...a, augments: ['breath'] }, b, 'v').film.units[0]!.puste).toBe(40);
    expect(canonicalJson(simulate({ ...a, augments: [] }, b, 'v').film)).toBe(canonicalJson(simulate(a, b, 'v').film));
  });

  it('mit Planungszeit wählt die Spielleitung nach Ablauf das erste Angebot', () => {
    let s = atAugment({ planTime: '60' });
    expect(gameModule.systemDelayMs!(s)).toBe(30_000);
    const first = s.players[0]!.augmentOffers[0]!;
    s = system(s);
    expect(s).toMatchObject({ phase: 'plan', round: 4 });
    expect(s.players[0]!.augments).toEqual([first]);
  });

  it('Aufgeben während der Wahl hält nichts auf', () => {
    let s = gameModule.setup(3, resolveOptions(gameModule), 'geht');
    for (let seat = 0; seat < 3; seat++) s = play(s, seat, { type: 'coach', coach: 'bruno' });
    for (let i = 0; i < 3; i++) s = round(s);
    s = play(s, 0, { type: 'augment', slot: 0 });
    s = play(s, 1, { type: 'augment', slot: 0 });
    s = play(s, 2, gameModule.resignMove!(s, 2)!);
    expect(s).toMatchObject({ phase: 'plan', round: 4 });
  });

  it('eine Partie mit Karussell, aber ohne Verstärkungen begonnen, läuft ohne sie weiter', () => {
    const config = { gameId: 'tafelrunde', options: { planTime: 'none', carousel: 'on' }, seed: 'mittel', seats: [{ kind: 'human' as const, name: 'A' }, { kind: 'human' as const, name: 'B' }], time: { kind: 'none' as const } };
    const log: { actor: number | 'system'; move: TafelrundeMove }[] = [];
    let s = gameModule.setup(2, resolveOptions(gameModule, { augments: 'off' }), 'mittel');
    const step = (actor: number | 'system', move: TafelrundeMove) => {
      log.push({ actor, move });
      s = gameModule.applyMove(s, actor, move).state;
    };
    for (const seat of [0, 1]) step(seat, { type: 'coach', coach: 'bruno' });
    for (let i = 0; i < 5; i++) {
      for (const seat of [0, 1]) step(seat, { type: 'ready' });
      step('system', close);
    }
    expect(s.phase).toBe('carousel');
    const restored = LocalSession.restore(gameModule, { version: 1, config, log: log.map((e) => ({ ...e, at: 0, cause: e.actor === 'system' ? ('system' as const) : ('player' as const) })), forfeit: null }, { botRunner: { run: async () => ({ type: 'ready' }) } } as unknown as Parameters<typeof LocalSession.restore>[2]);
    expect(restored.state).toEqual(s);
    expect(restored.config.options.augments).toBe('off');
    restored.dispose();
  });
});

describe('Lernfrage', () => {
  const items = Array.from({ length: 10 }, (_, i) => ({ kind: 'choice' as const, id: `n-${i}`, question: `Frage ${i}?`, correct: `Ja ${i}`, wrong: [`Nein ${i}`, `Vielleicht ${i}`, `Nie ${i}`], info: `Weil ${i}` }));
  const lern = encodeLearnOption({ name: 'Probe', kind: 'choice', items });
  const learning = (seats = 2): TafelrundeState => {
    let s = gameModule.setup(seats, resolveOptions(gameModule, { augments: 'off', lern }), 'lernen');
    for (let seat = 0; seat < seats; seat++) s = play(s, seat, { type: 'coach', coach: 'bruno' });
    return s;
  };

  it('stellt jedem Platz beim Planen eine eigene Frage ohne Lösung', () => {
    const s = learning();
    const view = gameModule.playerView(s, 0);
    expect(view.own!.question!.correct).toBe(-1);
    expect(view.own!.question!.info).toBeUndefined();
    expect(view.own!.question!.id).not.toBe(gameModule.playerView(s, 1).own!.question!.id);
    expect(JSON.stringify(view)).not.toContain('Weil');
    expect(gameModule.legalMoves(s, 0).filter((m) => m.type === 'answer')).toHaveLength(4);
    expect(gameModule.describeMove!(view, { type: 'answer', option: 1 })).toBe(`Antwort B: ${view.own!.question!.options[1]}`);
    // Auch mit der Sicht darf der Browser antworten (Prüfung vor dem Senden).
    expect(gameModule.isLegal!(view as unknown as TafelrundeState, 0, { type: 'answer', option: 3 })).toBe(true);
  });

  it('gibt für richtig eine Mutschel, für falsch nichts, je Runde nur einmal', () => {
    const s = learning();
    const correct = s.players[0]!.question!.correct;
    const right = play(s, 0, { type: 'answer', option: correct });
    expect(right.players[0]!.gold).toBe(s.players[0]!.gold + 1);
    expect(right.learn!.results).toMatchObject([{ seat: 0, right: true }]);
    expect(isLegalMove(gameModule, right, 0, { type: 'answer', option: 0 })).toBe(false);
    expect(gameModule.playerView(right, 0).own!.answer!.question.correct).toBe(correct);
    expect(gameModule.playerView(right, 1).learn!.results).toEqual([]);
    const wrong = play(s, 0, { type: 'answer', option: (correct + 1) % 4 });
    expect(wrong.players[0]!.gold).toBe(s.players[0]!.gold);
    const next = round(round(right));
    expect(next.players[0]!.question).not.toBeNull();
    expect(next.players[0]!.answer).toBeNull();
  });

  it('ohne Lernstoff gibt es keine Frage', () => {
    const s = started();
    expect(s.learn).toBeNull();
    expect(gameModule.playerView(s, 0).own!.question).toBeNull();
    expect(gameModule.legalMoves(s, 0).some((m) => m.type === 'answer')).toBe(false);
  });
});

describe('Geheimnisse', () => {
  it('fremde Läden, Mutscheln, Bänke und Protokolle stehen in keiner Sicht', () => {
    let s = started(4);
    for (let i = 0; i < 3; i++) s = round(s);
    // Fremdes zu ändern, darf die eigene Sicht nicht verändern.
    const other = patch(s, 1, { gold: 77, shop: ['ducks-baker', null, null, null, null], items: ['cap'], units: [{ uid: 50, figure: 'chess-orchard', stars: 3, item: null, at: { zone: 'field', index: 0 } }] });
    for (const viewer of [0, 2, 'spectator'] as const) expect(canonicalJson(gameModule.playerView(other, viewer))).toBe(canonicalJson(gameModule.playerView(s, viewer)));
    expect(gameModule.eventView!({ type: 'bought', seat: 1, figure: 'ducks-baker' }, 0)).toBeNull();
    expect(gameModule.eventView!({ type: 'bought', seat: 1, figure: 'ducks-baker' }, 1)).not.toBeNull();
  });
});

describe('Bot-Partien', () => {
  it('acht Bots: 18 bis 34 Runden, Plätze 1 bis 8, der Vorrat geht immer auf, Sichten bleiben klein', { timeout: 120_000 }, () => {
    const total = FIGURE_IDS.reduce((sum, id) => sum + POOL_COPIES[FIGURES[id].cost - 1]!, 0);
    for (let g = 0; g < 4; g++) {
      const s = botGame(Array<BotLevel>(8).fill('hard'), `voll${g}`, (state) => {
        const held = state.players.reduce((sum, p) => sum + p.units.reduce((n, u) => n + copiesOf(u.stars), 0) + p.shop.filter(Boolean).length, 0) + (state.carousel?.offers.filter((o) => o.takenBy === null).length ?? 0);
        expect(state.pool.reduce((a, b) => a + b, 0) + held).toBe(total);
        expect(Math.min(...state.pool)).toBeGreaterThanOrEqual(0);
        expect(JSON.stringify(gameModule.playerView(state, 0)).length).toBeLessThan(40_000);
      });
      expect(s.round).toBeGreaterThanOrEqual(18);
      expect(s.round).toBeLessThanOrEqual(34);
      expect(s.players.map((p) => p.place).sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    }
  });

  it('schwer schlägt leicht klar', { timeout: 120_000 }, () => {
    let wins = 0;
    for (let g = 0; g < 10; g++) if (botGame([g % 2 ? 'hard' : 'easy', g % 2 ? 'easy' : 'hard'], `duell${g}`).players[g % 2 ? 0 : 1]!.place === 1) wins++;
    expect(wins).toBeGreaterThanOrEqual(9);
  });
});

describe('Kurzmodus', () => {
  const short = (seats = 4, seed = 'kurz') => gameModule.setup(seats, resolveOptions(gameModule, { mode: 'short', augments: 'off' }), seed);

  it('ohne die Option bleibt alles wie bisher, auch für gespeicherte Partien', () => {
    const before = gameModule.setup(3, resolveOptions(gameModule), 'alt');
    const { mode: _mode, ...saved } = resolveOptions(gameModule);
    expect(gameModule.setup(3, saved, 'alt')).toEqual(before);
    expect(before).not.toHaveProperty('short');
    expect(before.players[0]!.courage).toBe(100);
    expect(resolveOptions(gameModule, {}).mode).toBe('normal');
  });
  it('20 Figuren, je Kostenstufe 4, ohne eine Spielart und ohne Gaukler', () => {
    const outs = new Set<string>();
    for (let n = 0; n < 40; n++) {
      const s = short(4, `k${n}`);
      outs.add(s.short!.out);
      const left = FIGURE_IDS.filter((_, i) => s.pool[i]! > 0);
      expect(left).toHaveLength(20);
      for (const cost of [1, 2, 3, 4, 5]) expect(left.filter((id) => FIGURES[id].cost === cost)).toHaveLength(4);
      expect(left.some((id) => FIGURES[id].species === s.short!.out || FIGURES[id].guild === 'juggler')).toBe(false);
    }
    expect(outs.size).toBe(5);
  });
  it('schnelleres Tempo: weniger Mut, mehr Mutscheln, zwei Runden Schneefiguren, kein Ranglistenplatz', () => {
    let s = short(2);
    for (let seat = 0; seat < 2; seat++) s = play(s, seat, { type: 'coach', coach: 'bruno' });
    expect(s.players[0]!.courage).toBe(50);
    expect(s.players[0]!.income!.base).toBe(7);
    expect(gameModule.playerView(s, 0).own!.nextIncome.base).toBe(7);
    expect(gameModule.playerView(s, 0).neutral).toBe(true);
    s = round(round(s));
    expect(s.round).toBe(3);
    expect(gameModule.playerView(s, 0).neutral).toBe(false);
    expect(gameModule.rankedPlaces!({ ...s, phase: 'finished', round: 12 })).toBeNull();
    expect(gameModule.rankedPlaces!({ ...s, short: undefined, phase: 'finished', round: 12 })).not.toBeNull();
  });
  it('Karussell vor Runde 4, Verstärkungen vor Runde 3', () => {
    let s = gameModule.setup(2, resolveOptions(gameModule, { mode: 'short' }), 'k');
    for (let seat = 0; seat < 2; seat++) s = play(s, seat, { type: 'coach', coach: 'bruno' });
    s = round(round(s));
    expect(s.phase).toBe('augment');
    for (let seat = 0; seat < 2; seat++) s = play(s, seat, { type: 'augment', slot: 0 });
    s = round(s);
    expect(s.phase).toBe('carousel');
  });
  it('Bot-Partien sind nach höchstens 18 Runden entschieden', { timeout: 120_000 }, () => {
    for (let n = 0; n < 4; n++) {
      let s = gameModule.setup(8, resolveOptions(gameModule, { mode: 'short' }), `b${n}`);
      for (let m = 0; !gameModule.result(s); m++) {
        const seat = gameModule.currentPlayers(s).find((a): a is number => a !== 'system');
        s = seat === undefined ? system(s) : play(s, seat, computeBotMove(gameModule, { gameId: 'tafelrunde', botId: 'tafelrunde', level: 'medium', seat, view: gameModule.playerView(s, seat), seed: `${n}/${m}`, timeBudgetMs: 10 }) as TafelrundeMove);
      }
      expect(s.round).toBeLessThanOrEqual(18);
      for (const out of FIGURE_IDS.filter((id) => FIGURES[id].species === s.short!.out)) expect(s.players.flatMap((p) => p.units).map((u) => u.figure)).not.toContain(out);
    }
  });
});
