import type { BotDefinition, BotLevel, Rng } from '@brett-und-blatt/engine';
import { BENCH_SIZE, COACH_IDS, type AugmentId, copiesOf, countBonds, FIELD_COLS, FIELD_SIZE, FIGURES, ITEMS, MAX_LEVEL, SHOP_SIZE, STAR_PERCENT, XP_COST, type BondId, type CoachId, type FigureId, type ItemId, type Role, type Stars } from './data';
import { actionProblem, applyMove, fieldLimit, fieldUnits, rerollCost, sameSpot, unitAt, type OwnedUnit, type PlanAction, type PlayerState, type Spot, type TafelrundeMove, type TafelrundeState } from './rules';
import { sampleHidden, type TafelrundeView } from './view';

/*
 * Der Bot plant heuristisch: Er bewertet Aufstellungen nach Stärke und Bündnissen, kauft, was die beste Aufstellung
 * verbessert, und spart für Zinsen. Die ganze Planung geht als ein Sammelzug hinaus (`batch`) – nur nach einem
 * Ladenwechsel muss er neu hinsehen. Er rechnet allein mit der eigenen Hand; Geratenes aus `sampleHidden` nutzt er nicht.
 */

interface Style {
  /** Kauft nur, was die Aufstellung voranbringt. */
  judge: boolean;
  /** Bezieht Bündnisse in die Bewertung ein. */
  bonds: boolean;
  /** So viel Geld hält er zurück. */
  reserve(round: number, courage: number): number;
  rerolls: boolean;
  tidy: boolean;
}
/* Gemessen (Dezember 2026): Mehr als 10 Mutscheln zurückzuhalten kostet den Bot mehr Mut, als die Zinsen einbringen. */
const STYLES: Record<BotLevel, Style> = {
  easy: { judge: false, bonds: false, reserve: () => 0, rerolls: false, tidy: false },
  medium: { judge: true, bonds: false, reserve: (round) => (round < 6 ? 0 : 20), rerolls: false, tidy: true },
  hard: { judge: true, bonds: true, reserve: (round, courage) => (round < 6 || courage < 40 ? 0 : 10), rerolls: true, tidy: true },
};

const COST_WORTH = [0, 100, 122, 148, 180, 220];
const worth = (figure: FigureId, stars: Stars): number => {
  const c = COST_WORTH[FIGURES[figure].cost]!;
  // Trockenheit und Nässe wachsen beide, die Wirkung also etwas stärker als linear.
  return Math.floor((c * STAR_PERCENT[stars] * (100 + (c * STAR_PERCENT[stars]) / 400)) / 20_000);
};
/** Geschätzter Zuwachs in Prozent: für die eigenen Figuren des Bündnisses, bei den drei Ausnahmen für alle. */
const BOND_GAIN: Readonly<Record<BondId, readonly [number, number]>> = {
  chess: [14, 32], cards: [13, 27], dice: [13, 27], ducks: [14, 32], blocks: [6, 13], baker: [14, 30], tanner: [7, 17], weaver: [7, 17], fisher: [9, 20], orchard: [4, 10], juggler: [10, 20],
};
const FOR_ALL = new Set<BondId>(['blocks', 'tanner', 'weaver']);

type Piece = Pick<OwnedUnit, 'figure' | 'stars'>;

function teamScore(team: readonly Piece[], withBonds: boolean): number {
  let score = 0;
  for (const u of team) score += worth(u.figure, u.stars);
  if (!withBonds) return score;
  const total = score;
  for (const { bond, step } of countBonds(team.map((u) => u.figure))) {
    if (step === 0) continue;
    const base = FOR_ALL.has(bond) ? total : team.reduce((sum, u) => (FIGURES[u.figure].species === bond || FIGURES[u.figure].guild === bond ? sum + worth(u.figure, u.stars) : sum), 0);
    score += Math.floor((base * BOND_GAIN[bond][step - 1]!) / 100);
  }
  return score;
}

/** Beste Aufstellung: erst die stärksten, dann tauschen, solange es besser wird. */
function bestTeam<T extends Piece>(units: readonly T[], size: number, withBonds: boolean): { team: T[]; score: number } {
  const sorted = [...units].sort((a, b) => worth(b.figure, b.stars) - worth(a.figure, a.stars));
  let team = sorted.slice(0, size);
  const rest = sorted.slice(size);
  let score = teamScore(team, withBonds);
  if (!withBonds) return { team, score };
  for (let pass = 0; pass < 4; pass++) {
    let improved = false;
    for (let i = 0; i < team.length; i++) {
      for (let j = 0; j < rest.length; j++) {
        const trial = team.map((u, k) => (k === i ? rest[j]! : u));
        const value = teamScore(trial, true);
        if (value > score) {
          const out = team[i]!;
          team = trial;
          rest[j] = out;
          score = value;
          improved = true;
        }
      }
    }
    if (!improved) break;
  }
  return { team, score };
}

function withCopy(units: readonly Piece[], figure: FigureId): Piece[] {
  let list: Piece[] = [...units.map((u) => ({ figure: u.figure, stars: u.stars })), { figure, stars: 1 }];
  for (const stars of [1, 2] as const) {
    const same = list.filter((u) => u.figure === figure && u.stars === stars);
    if (same.length >= 3) list = [...list.filter((u) => !same.slice(0, 3).includes(u)), { figure, stars: (stars + 1) as Stars }];
  }
  return list;
}

const ROWS: Readonly<Record<Role, readonly number[]>> = { front: [0, 1, 2, 3], middle: [1, 2, 0, 3], back: [3, 2, 1, 0] };
const COLS = [3, 2, 4, 1, 5, 0, 6];

const STARTS: readonly CoachId[] = ['ente', 'bruno', 'wuerfel', 'roessel'];

function planTurn(view: TafelrundeView, seat: number, level: BotLevel, rng: Rng): TafelrundeMove {
  const style = STYLES[level];
  const actions: PlanAction[] = [];
  let state: TafelrundeState = sampleHidden(view, seat, rng);
  const me = (): PlayerState => state.players[seat]!;
  const attempt = (action: PlanAction): boolean => {
    if (actionProblem(me(), action) !== null) return false;
    state = applyMove(state, seat, action).state;
    actions.push(action);
    return true;
  };
  // Im Kurzmodus geht alles doppelt so schnell, die Schwellen für Sparen und Neumischen auch.
  const pace = view.short ? view.round * 2 : view.round;
  const reserve = style.reserve(pace, me().courage);
  const size = (): number => Math.min(fieldLimit(me()), FIELD_SIZE);

  /** Entbehrliche Bankfigur: nicht in der besten Aufstellung und ohne Partner zum Aufsteigen. */
  const spare = (): OwnedUnit | undefined => {
    const { team } = bestTeam(me().units, size(), style.bonds);
    return me()
      .units.filter((u) => u.at.zone === 'bench' && !team.includes(u) && me().units.filter((o) => o.figure === u.figure).length < 2)
      .sort((a, b) => worth(a.figure, a.stars) - worth(b.figure, b.stars))[0];
  };

  // Stufe kaufen, bevor der Laden dran ist: Mehr Platz auf dem Feld zählt am meisten.
  const wantsLevel = (): boolean => {
    const p = me();
    if (p.level >= MAX_LEVEL || p.units.length < fieldLimit(p)) return false;
    if (level === 'easy') return p.gold >= XP_COST + 5 && rng.chance(0.3);
    return p.gold - XP_COST >= Math.max(reserve, pace < 5 ? 3 : 4);
  };

  if (!style.judge) {
    for (let slot = 0; slot < SHOP_SIZE; slot++) if (rng.chance(0.6)) attempt({ type: 'buy', slot });
    while (wantsLevel()) if (!attempt({ type: 'xp' })) break;
  } else {
    for (let guard = 0; guard < 12; guard++) {
      const p = me();
      const now = bestTeam(p.units, size(), style.bonds).score;
      let best: { slot: number; gain: number } | null = null;
      p.shop.forEach((figure, slot) => {
        if (!figure) return;
        const cost = FIGURES[figure].cost;
        if (p.gold < cost) return;
        const list = withCopy(p.units, figure);
        const after = bestTeam(list, size(), style.bonds).score;
        const owned = p.units.reduce((n, u) => n + (u.figure === figure ? copiesOf(u.stars) : 0), 0);
        const merged = list.length <= p.units.length;
        // Paare sind Anwartschaften auf den nächsten Stern; einzelne Figuren zählen nur, wenn sie gleich helfen.
        const promise = owned > 0 && owned < 9 && !merged ? Math.floor(worth(figure, 1) * 0.45) : 0;
        const gain = after - now + promise + (merged ? 20 : 0);
        const need = (p.gold - cost < reserve ? 45 : 8) + cost * 3;
        if (gain > need && (!best || gain > best.gain)) best = { slot, gain };
      });
      if (!best) break;
      const { slot } = best as { slot: number };
      if (!attempt({ type: 'buy', slot })) {
        const u = spare();
        if (!u || !attempt({ type: 'sell', at: u.at }) || !attempt({ type: 'buy', slot })) break;
      }
    }
    while (wantsLevel()) if (!attempt({ type: 'xp' })) break;
    if (style.tidy) {
      while (me().units.filter((u) => u.at.zone === 'bench').length > BENCH_SIZE - 3) {
        const u = spare();
        if (!u || !attempt({ type: 'sell', at: u.at })) break;
      }
    }
    const pairs = me().units.some((u) => u.stars < 3 && me().units.filter((o) => o.figure === u.figure && o.stars === u.stars).length === 2);
    const p = me();
    const free = p.freeReroll;
    const spend = style.rerolls && p.actions < 30 && p.gold - rerollCost(p) >= Math.max(reserve, 4) && (pairs || p.courage < 30) && pace > 4;
    if ((free || spend) && attempt({ type: 'reroll' })) return actions.length === 1 ? actions[0]! : { type: 'batch', actions };
  }

  arrange(me, attempt, style.bonds, level === 'easy' ? rng : null);
  actions.push({ type: 'ready', skipFilm: true });
  return actions.length === 1 ? actions[0]! : { type: 'batch', actions };
}

/** Beste Figuren aufs Feld, nach Rollen gestaffelt, dazu die Ausrüstung. `sloppy`: stellt ohne Rücksicht auf Rollen auf. */
function arrange(me: () => PlayerState, attempt: (a: PlanAction) => boolean, bonds: boolean, sloppy: Rng | null): void {
  const size = fieldLimit(me());
  const wanted = new Set(bestTeam(me().units, size, bonds).team.map((u) => u.uid));
  const free = (): Spot | null => {
    for (let i = 0; i < BENCH_SIZE; i++) if (!unitAt(me().units, { zone: 'bench', index: i })) return { zone: 'bench', index: i };
    return null;
  };
  const targets = new Map<number, number>();
  const taken = new Set<number>();
  const cells = sloppy ? sloppy.shuffle(Array.from({ length: FIELD_SIZE }, (_, i) => i)) : null;
  const team = me()
    .units.filter((u) => wanted.has(u.uid))
    .sort((a, b) => worth(b.figure, b.stars) - worth(a.figure, a.stars) || a.uid - b.uid);
  for (const u of team) {
    const order = cells ?? ROWS[FIGURES[u.figure].role].flatMap((r) => COLS.map((c) => r * FIELD_COLS + c));
    const stays = sloppy && u.at.zone === 'field' && !taken.has(u.at.index);
    const cell = stays ? u.at.index : order.find((c) => !taken.has(c) && !(sloppy && unitAt(me().units, { zone: 'field', index: c })))!;
    targets.set(u.uid, cell);
    taken.add(cell);
  }
  // Wer nicht mehr mitspielt, macht erst Platz: durch Tausch mit einem Neuen oder zurück auf die Bank.
  for (const [uid, cell] of targets) {
    const unit = me().units.find((u) => u.uid === uid)!;
    const to: Spot = { zone: 'field', index: cell };
    if (sameSpot(unit.at, to)) continue;
    if (unit.at.zone === 'bench' && fieldUnits(me().units).length >= fieldLimit(me()) && !unitAt(me().units, to)) {
      const leaver = fieldUnits(me().units).find((u) => !wanted.has(u.uid));
      if (leaver) {
        const seatOf = leaver.at;
        attempt({ type: 'move', from: unit.at, to: seatOf });
        if (!sameSpot(seatOf, to)) attempt({ type: 'move', from: seatOf, to });
        continue;
      }
    }
    attempt({ type: 'move', from: unit.at, to });
  }
  for (const u of fieldUnits(me().units)) {
    if (wanted.has(u.uid)) continue;
    const spot = free();
    if (spot) attempt({ type: 'move', from: u.at, to: spot });
  }
  for (let i = me().items.length - 1; i >= 0; i--) {
    const item = me().items[i]!;
    const carriers = fieldUnits(me().units).filter((u) => !u.item);
    const fit = (u: OwnedUnit): number => worth(u.figure, u.stars) * (FIGURES[u.figure].role === ITEMS[item].fits ? 2 : 1);
    const best = sloppy ? carriers[0] : carriers.sort((a, b) => fit(b) - fit(a))[0];
    if (best) attempt({ type: 'equip', item: i, at: best.at });
  }
}

/** Im Karussell: Was die beste Aufstellung am meisten voranbringt, samt Anwartschaft auf einen Stern. */
function takeTurn(view: TafelrundeView, level: BotLevel, rng: Rng): TafelrundeMove {
  const own = view.own!;
  const open = view.carousel!.offers.flatMap((o, slot) => (o.takenBy === null ? [{ ...o, slot }] : []));
  if (level === 'easy') return { type: 'take', slot: rng.pick(open).slot };
  const value = (figure: FigureId, item: ItemId): number => {
    const copies = own.units.reduce((n, u) => n + (u.figure === figure ? copiesOf(u.stars) : 0), 0);
    const gain = bestTeam(withCopy(own.units, figure), own.fieldMax, level === 'hard').score - bestTeam(own.units, own.fieldMax, level === 'hard').score;
    // Ausrüstung zählt, wenn eine eigene Figur der passenden Rolle sie brauchen kann.
    const fits = FIGURES[figure].role === ITEMS[item].fits || own.units.some((u) => !u.item && FIGURES[u.figure].role === ITEMS[item].fits);
    return gain + worth(figure, 1) + (copies > 0 ? Math.floor(worth(figure, 1) / 2) : 0) + (fits ? 15 : 0);
  };
  return { type: 'take', slot: open.sort((a, b) => value(b.figure, b.item) - value(a.figure, a.item))[0]!.slot };
}

/** Was der Bot am liebsten nimmt, das Beste zuerst. */
const AUGMENT_ORDER: readonly AugmentId[] = ['stool', 'pullover', 'training', 'fingers', 'toolbox', 'allowance', 'breath', 'scholar', 'rampart', 'heart', 'windfall', 'piggy', 'lookout', 'bargain'];

function augmentTurn(view: TafelrundeView, level: BotLevel, rng: Rng): TafelrundeMove {
  const offers = view.own!.augmentOffers;
  if (level === 'easy') return { type: 'augment', slot: rng.int(offers.length) };
  const rank = (slot: number): number => AUGMENT_ORDER.indexOf(offers[slot]!);
  return { type: 'augment', slot: offers.map((_, slot) => slot).sort((a, b) => rank(a) - rank(b))[0]! };
}

export const tafelrundeBot: BotDefinition<TafelrundeState, TafelrundeMove, TafelrundeView> = {
  id: 'tafelrunde',
  name: 'Tafelbot',
  levels: ['easy', 'medium', 'hard'],
  chooseMove({ view, seat, level, rng }) {
    if (view.phase === 'pick') return { type: 'coach', coach: rng.pick(level === 'hard' ? STARTS : COACH_IDS) };
    if (view.phase === 'fight') return { type: 'next' };
    if (view.phase === 'carousel') return takeTurn(view, level, rng);
    if (view.phase === 'augment') return augmentTurn(view, level, rng);
    // Bots raten die Lernfrage; „schwer“ lässt sie liegen, denn so rechnet auch der Tipp-Knopf, und der soll nichts raten.
    const question = view.own?.question;
    if (question && level !== 'hard') return { type: 'answer', option: rng.int(question.options.length) };
    return planTurn(view, seat, level, rng);
  },
  // Kurz und gestaffelt: Bots sind fertig, bevor ein Mensch es ist.
  delayMs: ({ move, rng }) => (move.type === 'next' ? 500 : move.type === 'coach' ? 400 + rng.int(1200) : 300 + rng.int(900)),
};

