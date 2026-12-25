/**
 * Welche Lernfrage steht gerade offen und kann vorgelesen werden? Nur aus der Sicht, ohne Lösung. Ohne three.js, damit
 * Tests es prüfen können. Teile wie in der Web-App (`questionSpeechParts`): Frage, dann Buchstabe und Text je Antwort.
 */
import { isQuizHullId } from '@brett-und-blatt/engine';
import type { GameMessage } from '@brett-und-blatt/online';
import { tableFor } from '../tables';

export interface SpokenQuestion {
  parts: string[];
  /** Bausteine einer Vorlagenaufgabe (#1505); ersetzen die Frage, wenn alle aufgenommen sind. */
  task?: string[];
}

interface Asked {
  question?: string;
  text?: string;
  prompt?: string;
  title?: string;
  options?: unknown[];
  shuffledOptions?: unknown[];
  choices?: unknown[];
  items?: unknown[];
  speech?: string[];
}

type View = {
  quiz?: { current?: (Asked | null)[] };
  question?: Asked | null;
  questions?: (Asked | null)[];
  round?: number;
  pool?: (Asked | null)[];
  currentQuestion?: Asked | null;
  climbers?: ({ question?: Asked | null } | null)[];
  racers?: ({ currentProblem?: Asked | null } | null)[];
  charge?: { seats: ({ current?: Asked | null } | null)[] };
  own?: { question?: Asked | null } | null;
};

function askedOf(game: GameMessage): Asked | null {
  const view = (game.view ?? {}) as View;
  const me = game.yourSeat;
  const seat = me ?? 0;
  if (isQuizHullId(game.gameId)) {
    const own = me === null ? null : view.quiz?.current?.[me];
    if (own) return own;
  }
  switch (game.gameId) {
    case 'button-quiz':
    case 'einer-gegen-alle':
    case 'knowledge-wheel':
    case 'team-relay':
    case 'majority':
    case 'estimate':
    case 'timeline':
      return view.question ?? view.questions?.[view.round ?? 0] ?? view.pool?.find((entry) => entry !== null) ?? null;
    case 'bible-quiz':
      return view.currentQuestion ?? null;
    case 'treasure-ladder':
      return view.question ?? null;
    case 'tower-climb':
      return view.climbers?.[seat]?.question ?? null;
    case 'duck-rally':
      return view.racers?.[seat]?.currentProblem ?? null;
    case 'dragon-egg':
      return me === null ? null : (view.charge?.seats[me]?.current ?? null);
    case 'tafelrunde':
      return view.own?.question ?? null;
    default:
      return null;
  }
}

export function spokenQuestionOf(game: GameMessage): SpokenQuestion | null {
  if (game.result) return null;
  const asked = askedOf(game);
  const text = asked?.question ?? asked?.text ?? asked?.prompt ?? asked?.title ?? (isQuizHullId(game.gameId) ? undefined : tableFor(game)?.question?.text);
  if (!text) return null;
  const listed = asked?.options ?? asked?.shuffledOptions ?? asked?.choices ?? [];
  const options = listed.filter((o): o is string | number => (typeof o === 'string' && o !== '') || typeof o === 'number').map(String);
  // Zeitstrahl: statt Antworten die Ereignisse, die zu ordnen sind.
  const items = game.gameId === 'timeline' ? (asked?.items ?? []).filter((o): o is string => typeof o === 'string') : [];
  const parts = [text, ...items, ...options.flatMap((o, i) => [String.fromCharCode(65 + i), o])];
  return { parts, ...(asked?.speech && asked.speech.length > 1 ? { task: asked.speech } : {}) };
}
