import { Rng, type QuizQuestion, type SeatId } from '@brett-und-blatt/engine';
import {
  BENCH_SIZE,
  BOND_STEPS,
  BONDS,
  COACH_IDS,
  copiesOf,
  countBonds,
  FIGURE_IDS,
  FIGURES,
  interestOf,
  AUGMENT_CHOICES,
  AUGMENT_VALUES,
  AUGMENT_IDS,
  type AugmentId,
  MAX_ACTIONS,
  paceOf,
  type Species,
  POOL_COPIES,
  sellValue,
  SHOP_ODDS,
  SHOP_SIZE,
  streakBonus,
  XP_COST,
  XP_STEP,
  XP_TO_NEXT,
  type BondCount,
  type BondId,
  type CoachId,
  type Cost,
  type FigureId,
  type FigureKind,
  type ItemId,
} from './data';
import { flipFilm, type Film, type Lineup, type SideReport } from './sim';
import { actionProblem, bondIncome, fieldLimit, fieldUnits, interestMax, poolOf, rerollCost, type Carousel, type Fight, type FightResult, type Hand, type Income, type OwnedUnit, type Phase, type PlayerState, type TafelrundeState, type LearnPart } from './rules';

/*
 * Die Sicht eines Platzes: alles, was die Oberfläche zeigt, fertig ausgerechnet. Fremde Läden, Mutscheln, Bänke und der
 * Zufallszustand kommen darin nicht vor; fremde Aufstellungen stehen auf dem Stand des letzten Wettstreits.
 */

export interface BondStatus {
  bond: BondId;
  count: number;
  step: 0 | 1 | 2;
  /** So viele verschiedene Figuren braucht die nächste Stufe; null: höchste Stufe erreicht. */
  next: number | null;
  /** Wirkung der erreichten Stufe, sonst der ersten. */
  text: string;
}
export interface Offer {
  slot: number;
  figure: FigureId;
  cost: Cost;
  /** Eigene Einzelfiguren dieser Art, in Sterne eingerechnet (2 Sterne zählen 3). */
  owned: number;
  /** Der Kauf ergibt sofort eine Figur mit so vielen Sternen. */
  completes: 2 | 3 | null;
  /** Warum der Kauf gerade nicht geht; null: Er geht. */
  problem: string | null;
}
export interface OwnUnit extends OwnedUnit {
  sellFor: number;
}
export interface OwnView extends Hand {
  units: OwnUnit[];
  xp: number;
  /** Erfahrung bis zur nächsten Stufe; 0: höchste Stufe. */
  xpNext: number;
  xpCost: number;
  xpStep: number;
  frozen: boolean;
  offers: Offer[];
  rerollCost: number;
  /** Chance in Prozent je Kostenstufe auf der jetzigen und der nächsten Stufe. */
  odds: readonly number[];
  nextOdds: readonly number[] | null;
  bonds: BondStatus[];
  income: Income | null;
  /** Vorschau: sicher in der nächsten Runde (ohne Siegbonus und Glück), beim jetzigen Geld. */
  nextIncome: { base: number; interest: number; streak: number; orchard: number; augment: number; total: number };
  fieldCount: number;
  /** Stufe = Feldgröße. */
  fieldMax: number;
  benchFree: number;
  /** So viele Figuren rücken bei „Fertig“ von der Bank nach. */
  autoFill: number;
  actionsLeft: number;
  dice: number | null;
  /** Die eigenen Angebote in der Phase „augment“. */
  augmentOffers: readonly AugmentId[];
  /** Die offene Lernfrage, ohne Lösung (`correct` = −1). */
  question: QuizQuestion | null;
  /** Die eigene Antwort dieser Runde mit Auflösung. */
  answer: PlayerState['answer'];
  /** Gründe für gesperrte Knöpfe; null: erlaubt. */
  problems: { reroll: string | null; xp: string | null; freeze: string | null };
}
export interface PublicPlayer {
  seat: SeatId;
  /** Vor Ende der Wahl nur der eigene. */
  coach: CoachId | null;
  augments: readonly AugmentId[];
  courage: number;
  level: number;
  streak: number;
  wins: number;
  ready: boolean;
  /** Endplatz; null: noch dabei. */
  place: number | null;
  /** Jetziger Rang 1–8 (Ausgeschiedene behalten ihren Platz). */
  rank: number;
  /** Aufstellung des letzten Wettstreits. */
  lineup: Lineup | null;
  /** Wirksame Bündnisse dieser Aufstellung (Texte in `BONDS`). */
  bonds: BondCount[];
}
export type ReportTotals = Omit<SideReport, 'figures' | 'bonds'>;
export interface FightView {
  /** Aus wessen Sicht (eigener Platz; wer ausgeschieden ist oder zuschaut, sieht den Wettstreit an der Spitze). */
  seat: SeatId;
  /** null: Schneefiguren. */
  opponent: SeatId | null;
  ghost: boolean;
  outcome: 'win' | 'loss' | 'draw';
  courageLoss: number;
  loot: ItemId | null;
  /** Nur in der Phase „fight“; `seat` ist darin immer Seite 0 (unten). */
  film: Film | null;
  /** Woran es lag: die Zahlen der eigenen Seite, dazu die Summen gegenüber. */
  report: SideReport;
  rival: ReportTotals;
}
export interface TafelrundeView {
  seats: number;
  seat: SeatId | null;
  /** Gewählter Lernstoff und die eigenen Ergebnisse (für den Karteikasten); null: ohne. */
  learn: { name: string; results: LearnPart['results'] } | null;
  phase: Phase;
  round: number;
  /** Runde gegen Schneefiguren. */
  neutral: boolean;
  planMs: number | null;
  players: PublicPlayer[];
  /** Plätze vom ersten bis zum letzten Rang. */
  ranking: SeatId[];
  /** Auslosung dieser Runde; steht schon beim Planen fest. */
  pairs: TafelrundeState['pairs'];
  /** Der eigene nächste oder laufende Gegner. */
  opponent: { seat: SeatId; ghost: boolean } | null;
  /** Alle Ergebnisse des letzten Wettstreits. */
  results: FightResult[];
  fight: FightView | null;
  /** Offen für alle; heißt wie im Spielstand, damit `isLegal` auch an der Sicht prüfen kann. */
  carousel: Carousel | null;
  withCarousel: boolean;
  withAugments: boolean;
  /** Kurzmodus: die fehlende Spielart; null: normale Partie. */
  short: { out: Species } | null;
  own: OwnView | null;
}

/** Die offene Frage ohne alles, was die Lösung verrät. */
function hideSolution(question: QuizQuestion): QuizQuestion {
  const { info: _info, traps: _traps, aliases: _aliases, hint: _hint, form: _form, ...rest } = question;
  return { ...rest, correct: -1 };
}

export function bondStatus(figures: readonly FigureKind[]): BondStatus[] {
  return countBonds(figures)
    .map((b) => ({ ...b, next: b.step === 2 ? null : BOND_STEPS[b.step]!, text: BONDS[b.bond].text(BONDS[b.bond].values[b.step === 2 ? 1 : 0]) }))
    .sort((a, b) => b.step - a.step || b.count - a.count);
}

export function rankingOf(players: readonly Pick<PlayerState, 'place' | 'courage' | 'wins'>[]): SeatId[] {
  return players
    .map((_, seat) => seat)
    .sort((a, b) => {
      const x = players[a]!;
      const y = players[b]!;
      if (x.place !== null || y.place !== null) return (x.place ?? 0) - (y.place ?? 0);
      return y.courage - x.courage || y.wins - x.wins || a - b;
    });
}

function ownView(p: PlayerState, baseIncome: number): OwnView {
  const field = fieldUnits(p.units);
  const singles = (figure: FigureId, stars: number): number => p.units.filter((u) => u.figure === figure && u.stars === stars).length;
  const orchard = bondIncome(p.units);
  const interest = interestOf(p.gold, interestMax(p));
  const allowance = p.augments.includes('allowance') ? AUGMENT_VALUES.allowance : 0;
  const streak = streakBonus(p.streak);
  const waiting = p.units.length - field.length;
  return {
    gold: p.gold,
    level: p.level,
    shop: p.shop,
    units: p.units.map((u) => ({ ...u, sellFor: sellValue(u.figure, u.stars) })),
    items: p.items,
    freeReroll: p.freeReroll,
    actions: p.actions,
    augments: p.augments,
    augmentOffers: p.augmentOffers,
    question: p.question && hideSolution(p.question),
    answer: p.answer,
    xp: p.xp,
    xpNext: XP_TO_NEXT[p.level - 1]!,
    xpCost: XP_COST,
    xpStep: XP_STEP,
    frozen: p.frozen,
    offers: p.shop.flatMap((figure, slot) =>
      figure
        ? [
            {
              slot,
              figure,
              cost: FIGURES[figure].cost,
              owned: p.units.reduce((n, u) => n + (u.figure === figure ? copiesOf(u.stars) : 0), 0),
              completes: singles(figure, 1) < 2 ? null : singles(figure, 2) < 2 ? 2 : 3,
              problem: actionProblem(p, { type: 'buy', slot }),
            } satisfies Offer,
          ]
        : [],
    ),
    rerollCost: rerollCost(p),
    odds: SHOP_ODDS[p.level - 1]!,
    nextOdds: SHOP_ODDS[p.level] ?? null,
    bonds: bondStatus(field.map((u) => u.figure)),
    income: p.income,
    nextIncome: { base: baseIncome, interest, streak, orchard, augment: allowance, total: baseIncome + interest + streak + orchard + allowance },
    fieldCount: field.length,
    fieldMax: fieldLimit(p),
    benchFree: BENCH_SIZE - waiting,
    autoFill: Math.max(0, Math.min(waiting, fieldLimit(p) - field.length)),
    actionsLeft: Math.max(0, MAX_ACTIONS - p.actions),
    dice: p.dice,
    problems: { reroll: actionProblem(p, { type: 'reroll' }), xp: actionProblem(p, { type: 'xp' }), freeze: actionProblem(p, { type: 'freeze' }) },
  };
}

const isIn = (fight: FightResult, seat: SeatId): boolean => fight.home === seat || (fight.away === seat && !fight.ghost);
const totalsOf = ({ wet, taken, shielded, dried, dryLeft }: SideReport): ReportTotals => ({ wet, taken, shielded, dried, dryLeft });

function fightView(state: TafelrundeState, viewer: SeatId | null, ranking: SeatId[]): FightView | null {
  const own = viewer === null ? undefined : state.fights.find((f) => isIn(f, viewer));
  const leader = ranking.find((seat) => state.fights.some((f) => isIn(f, seat)));
  const fight = own ?? state.fights.find((f) => leader !== undefined && isIn(f, leader));
  if (!fight?.reports) return null;
  const seat = own ? viewer! : leader!;
  const side = fight.home === seat ? 0 : 1;
  return {
    seat,
    opponent: side === 0 ? fight.away : fight.home,
    ghost: fight.ghost,
    outcome: fight.winner === null ? 'draw' : fight.winner === side ? 'win' : 'loss',
    courageLoss: fight.loss[side],
    loot: fight.loot,
    film: fight.film && (side === 0 ? fight.film : flipFilm(fight.film)),
    report: fight.reports[side],
    rival: totalsOf(fight.reports[side === 0 ? 1 : 0]),
  };
}

export function playerView(state: TafelrundeState, seat: SeatId | 'spectator'): TafelrundeView {
  const me = seat === 'spectator' ? null : seat;
  const ranking = rankingOf(state.players);
  const pair = me === null ? undefined : state.pairs.find((p) => p.home === me || (p.away === me && !p.ghost));
  return {
    seats: state.seats,
    seat: me,
    learn: state.learn ? { name: state.learn.name, results: state.learn.results.filter((r) => r.seat === me) } : null,
    phase: state.phase,
    round: state.round,
    neutral: state.round >= 1 && state.round <= paceOf(state.short).neutralRounds,
    planMs: state.planMs,
    players: state.players.map((p, i) => ({
      seat: i,
      coach: state.phase === 'pick' && i !== me ? null : p.coach,
      augments: p.augments,
      courage: p.courage,
      level: p.level,
      streak: p.streak,
      wins: p.wins,
      ready: p.ready,
      place: p.place,
      rank: ranking.indexOf(i) + 1,
      lineup: p.lineup,
      bonds: countBonds(p.lineup?.units.map((u) => u.figure) ?? []).filter((b) => b.step > 0),
    })),
    ranking,
    pairs: state.pairs,
    opponent: pair ? { seat: pair.home === me ? pair.away : pair.home, ghost: pair.ghost } : null,
    results: state.fights.map(({ home, away, ghost, winner, loss, loot }) => ({ home, away, ghost, winner, loss, loot })),
    fight: fightView(state, me, ranking),
    carousel: state.carousel ?? null,
    withCarousel: state.withCarousel,
    withAugments: state.withAugments,
    short: state.short ?? null,
    own: me === null || state.players[me]!.place !== null ? null : ownView(state.players[me]!, paceOf(state.short).baseIncome),
  };
}

/** Steht in geratenen Spielständen für den unbekannten Lernstoff. */
const PLACEHOLDER_QUESTION: QuizQuestion = { id: 'probe', question: '?', options: ['?', '¿'], correct: 0 };

/** Ein möglicher Spielstand zur Sicht: Eigenes genau, fremde Läden, Mutscheln und Bänke geraten. */
export function sampleHidden(view: TafelrundeView, seat: SeatId, rng: Rng): TafelrundeState {
  const pool = poolOf(view.short);
  const take = (figure: FigureKind, copies: number): void => {
    const i = FIGURE_IDS.indexOf(figure as FigureId);
    if (i >= 0) pool[i] = Math.max(0, pool[i]! - copies);
  };
  const players = view.players.map((pub): PlayerState => {
    const own = pub.seat === seat ? view.own : null;
    const lineup = pub.lineup;
    const units: OwnedUnit[] = own
      ? own.units.map(({ sellFor: _sellFor, ...u }) => u)
      : pub.place === null
        ? (lineup?.units ?? []).map((u, i) => ({ uid: i + 1, figure: u.figure as FigureId, stars: u.stars, item: u.item, at: { zone: 'field', index: u.cell } }))
        : [];
    for (const u of units) take(u.figure, copiesOf(u.stars));
    for (const figure of own?.shop ?? []) if (figure) take(figure, 1);
    return {
      coach: pub.coach ?? (pub.ready && pub.seat !== seat ? rng.pick(COACH_IDS) : null),
      courage: pub.courage,
      gold: own?.gold ?? rng.int(20),
      level: pub.level,
      xp: own?.xp ?? 0,
      streak: pub.streak,
      wins: pub.wins,
      lastWon: pub.streak > 0,
      shop: own?.shop ?? new Array<null>(SHOP_SIZE).fill(null),
      frozen: own?.frozen ?? false,
      freeReroll: own?.freeReroll ?? false,
      units,
      items: own?.items ?? [],
      nextUid: Math.max(0, ...units.map((u) => u.uid)) + 1,
      ready: pub.ready,
      skipFilm: false,
      actions: own?.actions ?? 0,
      place: pub.place,
      lastOpponent: null,
      lineup,
      income: own?.income ?? null,
      dice: own?.dice ?? null,
      augments: [...pub.augments],
      question: own?.question ? { ...own.question, correct: rng.int(Math.max(1, own.question.options.length)) } : null,
      answer: own?.answer ?? null,
      augmentOffers: own ? [...own.augmentOffers] : view.phase === 'augment' && pub.place === null && !pub.ready ? rng.shuffle(AUGMENT_IDS.filter((id) => !pub.augments.includes(id))).slice(0, AUGMENT_CHOICES) : [],
    };
  });
  const shown = view.fight;
  const fights = view.results.map((r): Fight => {
    if (!shown || !isIn(r, shown.seat)) return { ...r, film: null, reports: null };
    const rival: SideReport = { ...shown.rival, figures: [], bonds: [] };
    const home = r.home === shown.seat;
    return { ...r, film: shown.film && (home ? shown.film : flipFilm(shown.film)), reports: home ? [shown.report, rival] : [rival, shown.report] };
  });
  for (const offer of view.carousel?.offers ?? []) if (offer.takenBy === null) take(offer.figure, 1);
  return { ...(view.short ? { short: view.short } : {}), seats: view.seats, phase: view.phase, round: view.round, players, pool, pairs: view.pairs, fights, carousel: view.carousel, withCarousel: view.withCarousel, withAugments: view.withAugments, planMs: view.planMs, learn: view.learn && { name: view.learn.name, questions: [PLACEHOLDER_QUESTION], next: 0, results: view.learn.results.map((r) => ({ ...r })) }, rng: Rng.fromSeed(`${rng.next()}`, 'stichprobe').state };
}
