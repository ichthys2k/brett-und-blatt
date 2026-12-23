import { computeBotMove, type BotRequest, type ReplayData, type SeatId } from '@brett-und-blatt/engine';
import { loadRules } from './lib/modules';

/** Rückblick nach der Partie (#2381): Er rechnet mit denselben Regeln wie die Bots, darum im selben Thread. */
export interface HindsightRequest {
  gameId: string;
  game: ReplayData;
  seats: SeatId[];
}

/** Der Hintergrund-Thread für Bots: bekommt eine Anfrage, schickt einen Zug zurück. */
const scope = self as unknown as {
  onmessage: ((event: MessageEvent<{ id: number; request: BotRequest; hindsight?: HindsightRequest }>) => void) | null;
  postMessage(message: unknown): void;
};

scope.onmessage = async (event) => {
  const { id, request, hindsight } = event.data;
  try {
    if (hindsight) {
      const rules = await loadRules(hindsight.gameId);
      const notes = hindsight.seats.map((seat) => ({ seat, text: rules.hindsight?.(hindsight.game, seat, () => performance.now()) ?? null }));
      scope.postMessage({ id, notes });
      return;
    }
    const module = await loadRules(request.gameId);
    scope.postMessage({ id, move: computeBotMove(module, request, () => performance.now()) });
  } catch (error) {
    scope.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
  }
};
