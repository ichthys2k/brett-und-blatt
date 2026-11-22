import { resolveOptions } from './module-helpers';
import { Rng } from './random';
import type { LogEntry, SessionConfig } from './session';
import type { Actor, AnyGameModule, SeatId } from './types';

/**
 * Vorspielen (#717): Spielt ab dem Start `moves` zufällige erlaubte Züge und gibt sie als Zugprotokoll zurück, aus dem
 * `LocalSession` die Partie aufbaut. So zeigen etwa die Bildschirmfotos der Spielseite eine Stellung mitten in der
 * Partie statt eines leeren Bretts. Züge, die die Partie (auch erst über die folgenden Systemzüge) beenden, werden gemieden; zum Schluss wird bis zu einem Zug
 * weitergespielt, an dem ein menschlicher Platz am Zug ist (höchstens `moves` weitere Züge). Systemzüge kommen,
 * sobald nur noch die Spielleitung am Zug ist. Der Zufall hängt nur am Startwert der Partie.
 */
export function prefillLog<M = unknown>(module: AnyGameModule, config: SessionConfig, moves: number): LogEntry<M>[] {
  const rng = Rng.fromSeed(config.seed, 'vorspielen');
  const seats = config.initialSeats ?? config.seats.length;
  let state = module.setup(seats, resolveOptions(module, config.options), config.seed);
  const log: LogEntry<M>[] = [];
  const humanTurn = (actors: Actor[]) => actors.some((actor) => actor !== 'system' && config.seats[actor as SeatId]?.kind === 'human');
  const limit = Math.max(0, Math.floor(moves));
  for (let step = 0; step < limit * 2 + 50; step++) {
    if (module.result(state)) break;
    const actors = module.currentPlayers(state) as Actor[];
    // Systemzüge nur, wenn sonst niemand am Zug ist: Bei Rundenspielen mit Uhr steht die Spielleitung neben den
    // Plätzen bereit („Zeit ist um“) und würde sonst alle Runden sofort durchziehen.
    const seatsToAct = actors.filter((actor) => actor !== 'system');
    if (seatsToAct.length === 0 && actors.includes('system')) {
      const move = module.legalMoves(state, 'system')[0] as M | undefined;
      if (move === undefined) break;
      state = module.applyMove(state, 'system', move).state;
      log.push({ actor: 'system', move, cause: 'system' });
      continue;
    }
    const played = log.filter((entry) => entry.actor !== 'system').length;
    if (played >= limit && (humanTurn(seatsToAct) || played >= limit * 2)) break;
    if (seatsToAct.length === 0) break;
    const actor = rng.pick(seatsToAct);
    const options = rng.shuffle(module.legalMoves(state, actor) as M[]);
    let chosen: { move: M; next: unknown } | null = null;
    for (const move of options) {
      const next = module.applyMove(state, actor, move).state;
      // Auch die folgenden Systemzüge dürfen die Partie nicht beenden (Rundenspiele werten erst danach aus).
      if (!module.result(next) && !module.result(settleAlone(module, next))) {
        chosen = { move, next };
        break;
      }
    }
    if (!chosen) break;
    state = chosen.next;
    log.push({ actor, move: chosen.move, cause: 'bot' });
  }
  return log;
}

/** Spielt Systemzüge, solange nur die Spielleitung am Zug ist (wie danach im Vorspielen). */
function settleAlone(module: AnyGameModule, state: unknown): unknown {
  let current = state;
  for (let guard = 0; guard < 1000 && !module.result(current); guard++) {
    const actors = module.currentPlayers(current) as Actor[];
    if (actors.length === 0 || actors.some((actor) => actor !== 'system')) break;
    const move = module.legalMoves(current, 'system')[0];
    if (move === undefined) break;
    current = module.applyMove(current, 'system', move).state;
  }
  return current;
}
