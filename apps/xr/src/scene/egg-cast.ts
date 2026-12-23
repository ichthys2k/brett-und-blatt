/** Wer beim Weg zum Drachenei auf dem VR-Tisch steht: Helden links, Gegenüber rechts, aus der Sicht. */
import type { RunView } from '@brett-und-blatt/abenteuer';
import type { FigureId, Mood } from '@brett-und-blatt/buehne2d';
import { baseGameId, isQuizHullId } from '@brett-und-blatt/engine';
import type { GameMessage } from '@brett-und-blatt/online';

export interface CastMember {
  id: FigureId;
  mood: Mood;
  /** Versatz von der Tischmitte nach rechts in Metern. */
  x: number;
}

const GAP = 0.13;
const INNER = 0.07;

export function eggCast(game: GameMessage): CastMember[] {
  if (baseGameId(game.gameId) !== 'dragon-egg') return [];
  const view = (isQuizHullId(game.gameId) ? (game.view as { inner: unknown }).inner : game.view) as RunView;
  // Vor der Heldenwahl steht noch niemand fest.
  const heroes = view.phase.kind === 'heroes' ? [] : view.players.map((p) => ({ id: p.hero as FigureId, mood: 'normal' as Mood }));
  const foes = view.phase.kind === 'encounter' ? view.phase.encounter.foes.map((f) => ({ id: f.id as FigureId, mood: (f.grummel <= 0 ? 'happy' : 'normal') as Mood })) : [];
  return [
    ...heroes.map((h, i) => ({ ...h, x: -(INNER + (heroes.length - 1 - i) * GAP) })),
    ...foes.map((f, i) => ({ ...f, x: INNER + i * GAP })),
  ];
}
