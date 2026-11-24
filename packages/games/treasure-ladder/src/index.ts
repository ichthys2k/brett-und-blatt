import type { GameModule, PrepareContext } from '@brett-und-blatt/engine';
import { ladderBot } from './bots';
import { describeMove } from './describe';
import { meta } from './meta';
import { hasLadderCatalog, parseBiblePack, setLadderCatalog } from './questions';
import {
  applyMove,
  currentPlayers,
  isLegal,
  legalMoves,
  options,
  playerView,
  result,
  sampleHidden,
  setup,
  timePresets,
  timeoutMove,
  type LadderMove,
  type LadderState,
} from './rules';

export { meta } from './meta';
export * from './questions';
export * from './rules';
export { ladderBot } from './bots';
export { describeMove, OPTION_LETTERS } from './describe';

/** Das Bibel-Paket teilt sich die Schatzleiter mit dem Bibel-Quiz: dieselbe Serverroute, dieselbe Datei. */
export const BIBEL_PFAD = '/bibelquiz/fragen';
export const BIBEL_DATEI = 'bibelquiz/fragen.json';

const ZEITGRENZE_MS = 3000;

async function fetchMitGrenze(url: string): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ZEITGRENZE_MS);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** Holt die Fragen: zuerst vom Spieleserver, sonst aus der mitgelieferten Datei (auch ohne Netz). */
export async function prepare(context: PrepareContext): Promise<void> {
  if (hasLadderCatalog()) return;
  const quellen = [
    ...(context.serverUrl ? [`${context.serverUrl.replace(/\/+$/, '')}${BIBEL_PFAD}`] : []),
    `${context.baseUrl}${BIBEL_DATEI}`,
  ];
  const fehler: string[] = [];
  for (const url of quellen) {
    try {
      const response = await fetchMitGrenze(url);
      if (!response.ok) {
        fehler.push(`${url}: ${response.status}`);
        continue;
      }
      setLadderCatalog(parseBiblePack(await response.json()));
      return;
    } catch (error) {
      fehler.push(`${url}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  throw new Error(`Schatzleiter: Die Fragen ließen sich nicht laden (${fehler.join('; ')})`);
}

export const gameModule: GameModule<LadderState, LadderMove> = {
  info: meta,
  options,
  timePresets,
  prepare,
  setup,
  currentPlayers,
  legalMoves,
  isLegal,
  applyMove,
  playerView,
  describeMove,
  sampleHidden,
  timeoutMove,
  result,
  bots: [ladderBot],
};
