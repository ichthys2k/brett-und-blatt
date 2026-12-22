import type { BotDefinition, BotLevel } from '@brett-und-blatt/engine';
import { groupLegalMoves, helpOf, laneIndexOf, type Ballot, type LadderGroupView } from './group';
import { isGroup, type LadderAny, type LadderView } from './module';
import { ladderQuestionById } from './questions';
import { LIFELINE_ORDER, fallbackPrize, prizeBefore, solutionOf, type LadderMove, type LadderState } from './rules';

/** Wie oft die Schatzsucherin die Antwort je Klasse (1–5) sicher weiß. */
const KNOWS: Record<BotLevel, readonly number[]> = {
  easy: [0.9, 0.75, 0.55, 0.35, 0.2],
  medium: [0.95, 0.85, 0.7, 0.5, 0.35],
  hard: [0.98, 0.93, 0.82, 0.65, 0.5],
};

/** Wie vorsichtig sie aussteigt, wenn sie unsicher ist und keine Joker mehr hat. */
const CAUTION: Record<BotLevel, number> = { easy: 0.3, medium: 0.5, hard: 0.7 };

/** Was ein Bot von der Leiter weiß, für die er gerade denkt: Joker-Ergebnisse, Stufe, Sicherheit. */
interface Thought {
  question: LadderState['question'];
  stage: number;
  variant: LadderState['variant'];
  removed: number[];
  audience: number[] | null;
  advice: { option: number; confidence: number } | null;
  moves: LadderMove[];
  custom?: undefined;
}

/**
 * Wählt einen Zug nach dem Muster der Schatzsucherin: Rat annehmen, sonst die Antwort mit einer Wahrscheinlichkeit je Klasse
 * wissen, sonst Joker nehmen, aussteigen oder raten. `quitMove` ist, was „Aussteigen“ im jeweiligen Spiel heißt.
 */
function think(ctx: { level: BotLevel; rng: { chance(p: number): boolean; pick<T>(items: readonly T[]): T } }, t: Thought, ownProposal: (LadderMove | null)[] = []): LadderMove {
  const { rng } = ctx;
  const visible = [0, 1, 2, 3].filter((index) => !t.removed.includes(index));
  const answer = (option: number): LadderMove => ({ type: 'answer', option });
  const legal = (move: LadderMove) => t.moves.some((m) => JSON.stringify(m) === JSON.stringify(move));

  // Als Sprecher: den Vorschlägen der anderen folgen (meistens), sonst selbst denken.
  const proposals = ownProposal.filter((m): m is LadderMove => m !== null && m.type !== 'pass');
  if (proposals.length > 0) {
    const counts = new Map<string, { move: LadderMove; n: number }>();
    for (const m of proposals) {
      const k = JSON.stringify(m);
      counts.set(k, { move: m, n: (counts.get(k)?.n ?? 0) + 1 });
    }
    const top = [...counts.values()].sort((a, b) => b.n - a.n)[0]!;
    if (legal(top.move) && rng.chance(0.8)) return top.move;
  }

  if (t.advice && t.advice.confidence >= 60 && visible.includes(t.advice.option)) return answer(t.advice.option);
  if (t.audience) {
    const top = visible.reduce((best, index) => (t.audience![index]! > t.audience![best]! ? index : best), visible[0]!);
    if (t.audience[top]! >= 50) return answer(top);
  }
  // Eigener Stoff (#793): die Lösung steht nicht im Katalog, dann rät sie wie ein Mensch ohne Wissen.
  const known = solutionOf(t.question).correct;
  if (known >= 0 && visible.includes(known) && rng.chance(KNOWS[ctx.level][t.question.level - 1]!)) return answer(known);

  const lifeline = LIFELINE_ORDER.find((entry) => t.moves.some((move) => move.type === 'lifeline' && move.lifeline === entry));
  if (lifeline) return { type: 'lifeline', lifeline };

  const atStake = prizeBefore(t.stage) - fallbackPrize(t.variant, t.stage);
  if (atStake > 0 && rng.chance(CAUTION[ctx.level])) return { type: 'quit' };
  return answer(rng.pick(visible));
}

function groupMove(ctx: { view: LadderGroupView; seat: number; level: BotLevel; rng: Parameters<typeof think>[0]['rng'] }): LadderMove {
  const { view, seat } = ctx;
  if (view.phase === 'reveal') return { type: 'next' };
  const moves = groupLegalMoves(view, seat);
  const lane = view.lanes[laneIndexOf(view, seat)];
  if (!lane || moves.length === 0) return { type: 'quit' };
  const help = helpOf(view, lane);
  if (view.typed) {
    // Sie sieht keine Antworten: Als Sprecherin folgt sie dem häufigsten Vorschlag, sonst würfeln die Regeln.
    const proposals = lane.ballots.flatMap((b) => (b?.type === 'answer' ? [b] : []));
    const common = [...proposals].sort((a, b) => proposals.filter((p) => p.option === b.option).length - proposals.filter((p) => p.option === a.option).length)[0];
    const adopt = common && moves.find((m) => JSON.stringify(m) === JSON.stringify(common));
    if (adopt) return adopt;
    if (moves.some((m) => m.type === 'typed')) return { type: 'quizBot', level: ctx.level };
    return moves.find((m) => m.type === 'answer') ?? moves[0]!;
  }
  const move = think(
    ctx,
    { question: view.question, stage: view.stage, variant: view.variant, removed: help.removed, audience: help.audience, advice: help.advice, moves },
    // Wer entscheidet (Sprecher), sieht die Vorschläge der anderen.
    moves.some((m) => m.type !== 'pass') && lane.ballots.some((b) => b !== null) ? (lane.ballots as (Ballot | null)[]) : [],
  );
  // In der Klasse und im Team gibt es nicht jeden Zug (Joker verbraucht, Tauschfrage fehlt): im Zweifel einen erlaubten wählen.
  return moves.some((m) => JSON.stringify(m) === JSON.stringify(move)) ? move : (moves.find((m) => m.type === 'answer') ?? moves[0]!);
}

/**
 * Die Schatzsucherin spielt die Leiter allein (für Vorführung, Prüfstand und „Zuschauen“) – oder als Mitglied eines Teams
 * bzw. als Schülerin der Klasse. Sie kennt den Katalog wie der Bibelkenner, weiß die Antwort aber nur mit einer
 * Wahrscheinlichkeit je Klasse; sonst nimmt sie Joker, folgt deren Rat oder steigt aus.
 */
export const ladderBot: BotDefinition<LadderAny, LadderMove, LadderView> = {
  id: 'schatzsucherin',
  name: 'Schatzsucherin',
  levels: ['easy', 'medium', 'hard'],
  chooseMove(ctx) {
    const view = ctx.view;
    if (isGroup(view)) return groupMove({ ...ctx, view: view as LadderGroupView });
    if (view.phase === 'reveal') return { type: 'next' };
    const moves = ctx.module.legalMoves(view, ctx.seat);
    // Antwort tippen (#1129, nur allein): Sie kennt nur Katalogfragen; sonst tippt sie ins Blaue.
    if (view.typed) {
      const raw = ladderQuestionById(view.question.id);
      return { type: 'typed', text: raw && ctx.rng.chance(KNOWS[ctx.level][view.question.level - 1]!) ? raw.options[0]! : '?' };
    }
    return think(ctx, { question: view.question, stage: view.stage, variant: view.variant, removed: view.removed, audience: view.audience, advice: view.advice, moves });
  },
  delayMs(ctx) {
    return ctx.view.phase === 'reveal' ? (isGroup(ctx.view) ? 3500 : 1800) : 900 + ctx.rng.int(900);
  },
};
