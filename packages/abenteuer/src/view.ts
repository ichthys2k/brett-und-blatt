import { Rng } from '@brett-und-blatt/engine';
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
      deck: [...draw, ...player.hand, ...player.discard, ...player.exhausted, ...player.habits].sort((a, b) => a.uid - b.uid),
      drawCards: i === seat ? draw.map((c) => c.card).sort() : null,
    })),
  });
}

/**
 * Ein möglicher Stand zu einer Sicht: Die Nachziehstapel bekommen genau die Karten, die laut Deckliste
 * fehlen, in gemischter Reihenfolge; der Zufallszustand ist neu.
 */
export function sampleHidden(view: EncounterView, rng: Rng): EncounterState {
  const players = view.players.map(({ drawCount: _count, drawCards: _cards, deck, ...player }) => {
    const seen = new Set([...player.hand, ...player.discard, ...player.exhausted, ...player.habits].map((c) => c.uid));
    return { ...player, draw: rng.shuffle(deck.filter((c) => !seen.has(c.uid))) };
  });
  return structuredClone({ round: view.round, foes: view.foes, outcome: view.outcome, ...(view.recharge ? { recharge: true } : {}), players, rng: Rng.fromSeed(String(rng.next()), 'sample').state });
}
