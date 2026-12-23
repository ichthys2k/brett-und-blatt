/** Wer beim Weg zum Drachenei auf dem VR-Tisch steht: Helden links, Gegenüber rechts, aus der Sicht. */
import { isTower, type RunView, type TowerView } from '@brett-und-blatt/abenteuer';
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
  const view = (isQuizHullId(game.gameId) ? (game.view as { inner: unknown }).inner : game.view) as RunView | TowerView;
  if (isTower(view)) return towerCast(view as TowerView);
  // Vor der Heldenwahl steht noch niemand fest.
  const heroes = view.phase.kind === 'heroes' ? [] : view.players.map((p) => ({ id: p.hero as FigureId, mood: 'normal' as Mood }));
  const foes = view.phase.kind === 'encounter' ? view.phase.encounter.foes.map((f) => ({ id: f.id as FigureId, mood: (f.grummel <= 0 ? 'won' : 'normal') as Mood })) : [];
  return placed(heroes, foes);
}

/** Im Turm der Eule rechnen Bär, Fuchs, Hase und Biber; bei den Gegenüber zählt die eigene Grummelzahl. */
function towerCast(view: TowerView): CastMember[] {
  if (view.phase.kind !== 'fight') return [];
  const { fight } = view.phase;
  const heroes = view.players.map((_, i) => ({ id: (['bear', 'fox', 'hare', 'beaver'] as const)[i % 4]!, mood: 'normal' as Mood }));
  const seat = Math.max(0, view.seat);
  const foes = fight.foes.map((f) => ({ id: f.id as FigureId, mood: (f.numbers[seat] === '0' ? 'won' : 'normal') as Mood }));
  return placed(heroes, foes);
}

function placed(heroes: { id: FigureId; mood: Mood }[], foes: { id: FigureId; mood: Mood }[]): CastMember[] {
  return [
    ...heroes.map((h, i) => ({ ...h, x: -(INNER + (heroes.length - 1 - i) * GAP) })),
    ...foes.map((f, i) => ({ ...f, x: INNER + i * GAP })),
  ];
}
