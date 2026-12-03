import type { BotDefinition, BotLevel, SeatId } from '@brett-und-blatt/engine';
import { BOARD, CATEGORY_COUNT, HUB, distance, reachable } from './board';
import { questionById } from './questions';
import { isFinalist, solutionOf, type KnowledgeWheelMove, type KnowledgeWheelState } from './rules';

/** Trefferquote nach Stufe und Schwierigkeit der Frage (leicht, mittel, schwer). */
const ACCURACY: Record<BotLevel, [number, number, number]> = {
  easy: [0.6, 0.45, 0.3],
  medium: [0.8, 0.65, 0.5],
  hard: [0.95, 0.85, 0.7],
};

/** Jeder Bot hat eine Lieblingskategorie (aus Platz abgeleitet), in der er etwas besser ist. */
const favorite = (seat: SeatId) => (seat * 7 + 3) % CATEGORY_COUNT;

function accuracy(level: BotLevel, seat: SeatId, category: number, difficulty: 1 | 2 | 3): number {
  const base = ACCURACY[level][difficulty - 1];
  return Math.min(0.98, category === favorite(seat) ? base + 0.1 : base);
}

/** Bewertet ein Zielfeld für den Platz am Zug. */
function scoreField(view: KnowledgeWheelState, seat: SeatId, to: number): number {
  const field = BOARD[to]!;
  const owned = view.wedges[seat]!;
  if (isFinalist(view, seat)) {
    if (field.kind === 'hub') return 1000;
    if (field.kind === 'again') return 60;
    // Möglichst nah an die Nabe.
    return 100 - distance(to, HUB) * 10;
  }
  if (field.kind === 'corner' && field.category !== null && !owned.includes(field.category)) return 500;
  if (field.kind === 'again') return 80;
  if (field.kind === 'hub') return 40;
  // Sonst: Nähe zur nächsten fehlenden Ecke, starke Kategorie leicht bevorzugt.
  let nearest = Infinity;
  for (const corner of BOARD) {
    if (corner.kind === 'corner' && corner.category !== null && !owned.includes(corner.category)) nearest = Math.min(nearest, distance(to, corner.id));
  }
  return 50 - Math.min(nearest, 20) * 2 + (field.category === favorite(seat) ? 3 : 0);
}

/** Kategorie, in der der Platz bisher am schwächsten war (für Nabe und Schlussabstimmung). */
function weakest(view: KnowledgeWheelState, seat: SeatId): number {
  const { asked, right } = view.stats[seat]!;
  let best = 0;
  let bestRate = Infinity;
  for (let c = 0; c < CATEGORY_COUNT; c++) {
    const rate = (right[c]! + 1) / (asked[c]! + 2);
    if (rate < bestRate) {
      bestRate = rate;
      best = c;
    }
  }
  return best;
}

export const wheelBot: BotDefinition<KnowledgeWheelState, KnowledgeWheelMove> = {
  id: 'knowledge-wheel',
  name: 'Rätselfreund',
  levels: ['easy', 'medium', 'hard'],
  chooseMove({ view, seat, level, rng }) {
    switch (view.phase) {
      case 'roll':
        return { type: 'roll' };
      case 'move': {
        const targets = reachable(view.positions[seat]!, view.die ?? 1);
        // Leicht wählt manchmal einfach irgendein Feld.
        if (level === 'easy' && rng.chance(0.4)) return { type: 'move', to: rng.pick(targets) };
        let best = targets[0]!;
        let bestScore = -Infinity;
        for (const to of targets) {
          const score = scoreField(view, seat, to) + rng.next();
          if (score > bestScore) {
            bestScore = score;
            best = to;
          }
        }
        return { type: 'move', to: best };
      }
      case 'pick':
        return { type: 'pick', category: favorite(seat) };
      case 'vote':
        return { type: 'vote', category: weakest(view, view.turn) };
      case 'question': {
        const question = view.question!;
        // Antwort tippen (#1129): Der Bot kennt nur Katalogfragen; sonst tippt er ins Blaue.
        if (view.typed) {
          const raw = questionById(question.id);
          return { type: 'typed', text: raw && rng.chance(accuracy(level, seat, question.category, question.difficulty)) ? raw.options[0] : '?' };
        }
        const correct = solutionOf(question);
        if (correct >= 0 && rng.chance(accuracy(level, seat, question.category, question.difficulty))) return { type: 'answer', option: correct };
        const wrong = [0, 1, 2, 3].filter((i) => i !== correct);
        return { type: 'answer', option: rng.pick(wrong) };
      }
      default:
        return { type: 'roll' };
    }
  },
  delayMs({ view, rng }) {
    if (view.phase === 'question') return 1200 + rng.int(1200);
    if (view.phase === 'roll' && view.last && view.last.seat === view.turn) return 1800;
    return 500 + rng.int(300);
  },
};
