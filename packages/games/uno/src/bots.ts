import type { BotDefinition } from '@brett-und-blatt/engine';
import { getActiveFace, LAUNCHER_ANIMATION_MS, SPIN_ANIMATION_MS, targetKind } from './rules';
import { DARK_COLORS, LIGHT_COLORS, type UnoCard, type UnoColor, type UnoMove, type UnoState } from './types';

/** Zählt die Häufigkeit jeder Farbe auf der Hand. */
function countColors(cards: UnoCard[], side: 'light' | 'dark'): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const c of cards) {
    const f = getActiveFace(c, side);
    if (f.color !== 'wild') {
      counts[f.color] = (counts[f.color] ?? 0) + 1;
    }
  }
  return counts;
}

/** Ermittelt die häufigste Farbe auf der Hand. */
function mostFrequentColor(cards: UnoCard[], side: 'light' | 'dark'): UnoColor {
  const counts = countColors(cards, side);
  const colors = side === 'dark' ? DARK_COLORS : LIGHT_COLORS;
  let bestCol: UnoColor = colors[0];
  let maxCount = -1;
  for (const col of colors) {
    const c = counts[col] ?? 0;
    if (c > maxCount) {
      maxCount = c;
      bestCol = col;
    }
  }
  return bestCol;
}

/** Standard-Bot für Eins! */
export const unoBot: BotDefinition<UnoState, UnoMove> = {
  id: 'standard',
  name: 'Kartenprofi',
  levels: ['easy', 'medium', 'hard'],
  chooseMove(ctx) {
    const { view, seat: actor, level, rng, module } = ctx;
    // Die Bots legen immer nur eine Karte; Doppelzüge bleiben den Menschen.
    const moves = module.legalMoves(view, actor).filter((m) => !((m.type === 'play' || m.type === 'jumpIn') && m.alsoCardId));
    if (moves.length === 1) return moves[0];

    const hand = view.hands[actor];
    const side = view.activeSide;

    // Glücksrad: Farbe abwerfen – die Farbe mit den meisten Karten; Joker-Farbe ziehen – die seltenste eigene
    // Farbe (von ihr sind im Stapel noch am meisten); Handtausch – mit dem, der am wenigsten hat.
    if (moves.every((m) => m.type === 'spinColor')) {
      const counts = countColors(hand, side);
      const colorMoves = moves.filter((m): m is Extract<UnoMove, { type: 'spinColor' }> => m.type === 'spinColor');
      const byCount = [...colorMoves].sort((a, b) => (counts[a.color] ?? 0) - (counts[b.color] ?? 0));
      return view.spinChoice?.field === 'colorDiscard' ? byCount[byCount.length - 1]! : byCount[0]!;
    }
    if (moves.every((m) => m.type === 'spinTarget')) {
      const targets = moves.filter((m): m is Extract<UnoMove, { type: 'spinTarget' }> => m.type === 'spinTarget');
      return targets.reduce((best, m) => (view.hands[m.target]!.length < view.hands[best.target]!.length ? m : best));
    }

    // Farbroulette: die Farbe wählen, von der man selbst am meisten hat (die gezogenen Karten passen dann gut).
    if (moves.every((m) => m.type === 'rouletteColor')) {
      const color = mostFrequentColor(hand, side);
      return moves.find((m) => m.type === 'rouletteColor' && m.color === color) ?? moves[0];
    }

    // 1. Zuerst prüfen: Gibt es jemanden zum Anprangern (catchUno)?
    const catchMove = moves.find((m) => m.type === 'catchUno');
    if (catchMove) {
      const chance = level === 'hard' ? 1.0 : level === 'medium' ? 0.85 : 0.4;
      if (rng.next() < chance) return catchMove;
    }

    // 2. Muss/kann gestapelt werden?
    if (view.pendingDraw > 0) {
      const stackMoves = moves.filter((m) => m.type === 'play');
      if (stackMoves.length > 0) {
        // Größte oder passende Strafe legen
        return stackMoves[stackMoves.length - 1];
      }
      return moves.find((m) => m.type === 'draw') ?? moves[0];
    }

    // 3. Zielkarten: Ziel ist immer der Gegner mit den wenigsten Karten.
    let bestTarget = -1;
    let minCards = 999;
    for (let s = 0; s < view.hands.length; s++) {
      if (s !== actor && !view.eliminated[s] && view.hands[s].length < minCards) {
        minCards = view.hands[s].length;
        bestTarget = s;
      }
    }
    const kindOf = (m: UnoMove) => {
      if (m.type !== 'play' || m.targetPlayer === undefined) return null;
      const card = hand.find((c) => c.id === m.cardId);
      return card ? targetKind(getActiveFace(card, side), view.options) : null;
    };
    // Handtausch nur, wenn der Gegner weniger Karten hat; sonst bleibt die Karte für später.
    const swapMoves = moves.filter((m) => kindOf(m) === 'swap');
    if (swapMoves.length > 0 && bestTarget !== -1 && minCards < hand.length) {
      const move = swapMoves.find((m) => m.type === 'play' && m.targetPlayer === bestTarget);
      if (move) return move;
    }
    // Sonst bei jeder Zielkarte nur das beste Ziel behalten (Zieh 2 für den Führenden, notfalls Tausch mit ihm).
    const filtered = moves.filter((m) => kindOf(m) === null || (m.type === 'play' && m.targetPlayer === bestTarget));
    if (filtered.length > 0 && filtered.length < moves.length) moves.splice(0, moves.length, ...filtered);

    // 4. Spielbare Karten filtern
    const playMoves = moves.filter((m) => m.type === 'play');
    if (playMoves.length === 0) {
      return moves.find((m) => m.type === 'draw') ?? moves.find((m) => m.type === 'pass') ?? moves.find((m) => m.type === 'endTurn') ?? moves[0];
    }

    // Heuristik je nach Schwierigkeitsgrad
    if (level === 'easy') {
      return rng.pick(playMoves);
    }

    const bestColor = mostFrequentColor(hand, side);

    // Auf 'medium' und 'hard':
    // Karten bewerten
    const scored = playMoves.map((m) => {
      let score = 0;
      const card = hand.find((c) => c.id === m.cardId);
      if (!card) return { move: m, score: -1 };

      const face = getActiveFace(card, side);

      // Eigene Mehrheitsfarbe bevorzugen
      if (face.color === bestColor) score += 10;

      // Farbkarten vor Jokern loswerden (Joker für Notfall aufsparen)
      if (face.color !== 'wild') score += 5;

      // Aktionskarten taktisch spielen
      if (face.type === 'skip' || face.type === 'draw2' || face.type === 'draw4' || face.type === 'skipAll') {
        score += 8;
      }

      // Werfer: Angriffe auf andere sind wertvoll, Dauerfeuer und Alle drücken besonders
      if (face.type === 'hit2') score += 8;
      if (face.type === 'wildHitFire' || face.type === 'wildAllHit') score += 6;

      // Alle einer Farbe abwerfen: je mehr Karten mitgehen, desto besser
      if (face.type === 'discardAll') {
        score += 4 * hand.filter((c) => c.id !== card.id && getActiveFace(c, side).color === face.color).length;
      }

      // Bei Farbwahl bevorzugt die eigene stärkste Farbe wählen
      if (m.chosenColor === bestColor) {
        score += 15;
      }

      return { move: m, score };
    });

    scored.sort((a, b) => b.score - a.score);
    return scored[0]?.move ?? playMoves[0];
  },
  delayMs(ctx) {
    if (ctx.move.type === 'catchUno') return 3000;
    // Nach Werfer oder Glücksrad erst die Spannungs-Animation abwarten (#1038, #1039).
    const kind = ctx.view.lastAction?.kind;
    if (kind === 'launcher') return LAUNCHER_ANIMATION_MS;
    if (kind === 'spin') return SPIN_ANIMATION_MS;
    return 0;
  },
};
