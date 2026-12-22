import type { EncounterState, EncounterView } from './types';

/**
 * Sicht eines Platzes. Im Koop liegen die Handkarten aller offen (man plant gemeinsam,
 * wie am Tisch). Nie enthalten: Zufallszustand und Reihenfolge der Nachziehstapel.
 */
export function playerView(state: EncounterState, seat: number): EncounterView {
  const { rng: _rng, players, ...rest } = state;
  return structuredClone({
    ...rest,
    seat,
    players: players.map(({ draw, ...player }, i) => ({
      ...player,
      drawCount: draw.length,
      drawCards: i === seat ? draw.map((c) => c.card).sort() : null,
    })),
  });
}
