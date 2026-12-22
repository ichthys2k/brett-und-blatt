/**
 * Welches Bild gehört zur offenen Lernfrage (#2216)? Nur aus der Sicht. Ohne three.js, damit Tests es prüfen können.
 * Reihenfolge: eigene Frage bei „Mit Fragen“, sonst die Frage der Tischbeschreibung, sonst die Spiele ohne 3D-Tisch.
 */
import { isQuizHullId } from '@brett-und-blatt/engine';
import type { GameMessage } from '@brett-und-blatt/online';
import { tableFor } from '../tables';
import { inputPlan } from './input-spec';

export function questionFigureOf(game: GameMessage): { image: string; zones?: string } | null {
  const image = imageOf(game);
  const zones = inputPlan(game)?.spec.zones;
  if (zones) return { image: image ?? `figur:${zones}()`, zones };
  return image ? { image } : null;
}

type Pictured = { image?: string } | null | undefined;

function imageOf(game: GameMessage): string | undefined {
  const view = (game.view ?? {}) as {
    quiz?: { current?: Pictured[] };
    questions?: ({ image?: string; images?: string[] } | null)[];
    round?: number;
    question?: Pictured;
    pool?: Pictured[];
    racers?: ({ currentProblem?: Pictured } | null)[];
    climbers?: ({ question?: Pictured } | null)[];
    currentImage?: string;
  };
  if (isQuizHullId(game.gameId)) {
    const asked = game.yourSeat === null ? null : view.quiz?.current?.[game.yourSeat];
    if (asked) return asked.image;
  }
  const spec = tableFor(game);
  if (spec) return spec.question?.image;
  const seat = game.yourSeat ?? 0;
  switch (game.gameId) {
    case 'duck-rally':
      return view.racers?.[seat]?.currentProblem?.image;
    case 'tower-climb':
      return view.climbers?.[seat]?.question?.image;
    case 'estimate':
      return view.questions?.[view.round ?? 0]?.image;
    case 'timeline': {
      const question = view.questions?.[view.round ?? 0];
      return question?.images?.find(Boolean);
    }
    case 'word-salad':
    case 'who-has':
      return view.currentImage;
    case 'button-quiz':
      return view.questions?.[view.round ?? 0]?.image;
    case 'team-relay':
      return view.pool?.find((entry) => entry !== null)?.image;
    case 'knowledge-wheel':
    case 'treasure-ladder':
      return view.question?.image;
    default:
      return undefined;
  }
}
