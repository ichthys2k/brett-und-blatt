/**
 * Änderungen am Gelände sind Befehle mit Takt, nie fertige Höhen. Wer führt (Gerät oder Server), ordnet sie nach `tick`, dann
 * `seq`, und rechnet. Zeit ist wie im Fabrikkern 1/20 Sekunde.
 */
import { isMaterial, type MaterialId } from './material';

interface CommandBase {
  tick: number;
  /** Fortlaufend je Absender. Ein doppelt gesendeter Befehl hat dieselbe Nummer und wirkt nur einmal. */
  seq: number;
  region: string;
  i: number;
  j: number;
  /** Menge in Einheiten (1 cm der Säule, 25 = 1 Ware). */
  units: number;
}

export type TerrainCommand =
  | (CommandBase & { kind: 'dig' })
  | (CommandBase & { kind: 'dump'; material: MaterialId });

/** Höchstmenge eines einzelnen Befehls: 40 Waren. Das Tempo der Werkzeuge begrenzt, wer führt. */
export const MAX_COMMAND_UNITS = 1000;

/** Prüft nur die Form; ob der Punkt im Gebiet liegt und das Werkzeug reicht, entscheidet, wer führt. */
export function validCommand(v: unknown): v is TerrainCommand {
  if (typeof v !== 'object' || v === null) return false;
  const c = v as Record<string, unknown>;
  if (![c.tick, c.seq, c.i, c.j, c.units].every((n) => typeof n === 'number' && Number.isSafeInteger(n))) return false;
  if ((c.tick as number) < 0 || (c.seq as number) < 0 || (c.units as number) < 1 || (c.units as number) > MAX_COMMAND_UNITS) return false;
  if (typeof c.region !== 'string' || c.region === '') return false;
  return c.kind === 'dig' || (c.kind === 'dump' && isMaterial(c.material));
}
