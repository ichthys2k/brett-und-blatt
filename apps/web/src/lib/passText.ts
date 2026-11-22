import type { PlayedGame } from './partiebuch';

/* Zeichen und Kurztext einer gespielten Partie im Pass (#144); seit #696 hier statt in `screens/Pass.tsx`. */

export const OUTCOME_ICON = { win: '🏆', draw: '🤝', loss: '▫️' } as const;

export function describe(game: PlayedGame): string {
  const others = game.seats.filter((seat) => !seat.you).map((seat) => `${seat.avatar ?? (seat.kind === 'bot' ? '🤖' : '🙂')} ${seat.name}`);
  return others.join(', ');
}
