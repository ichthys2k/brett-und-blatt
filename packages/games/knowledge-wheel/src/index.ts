import type { GameModule, PrepareContext } from '@brett-und-blatt/engine';
import { wheelBot } from './bots';
import { describeMove } from './describe';
import { meta } from './meta';
import { hasQuestionCatalog, parseQuestionCatalog, setQuestionCatalog } from './questions';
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
  timeoutMove,
  timePresets,
  type KnowledgeWheelMove,
  type KnowledgeWheelState,
} from './rules';

export { meta } from './meta';
export * from './board';
export * from './questions';
export * from './rules';
export { wheelBot } from './bots';
export { describeMove, categoryName, fieldLabel } from './describe';

/** Pfad der Fragen auf dem Spieleserver (kommt mit W3, bis dahin greift die Datei). */
export const KATALOG_PFAD = '/wissensrad/fragen';
/** Dieselben Fragen als Datei neben dem JS-Paket – für den Start ohne Server und ohne Internet. */
export const KATALOG_DATEI = 'wissensrad/fragen.json';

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

/** Holt den Fragenkatalog: zuerst vom Spieleserver, sonst aus der mitgelieferten Datei. */
export async function prepare(context: PrepareContext): Promise<void> {
  if (hasQuestionCatalog()) return;
  const quellen = [
    ...(context.serverUrl ? [`${context.serverUrl.replace(/\/+$/, '')}${KATALOG_PFAD}`] : []),
    `${context.baseUrl}${KATALOG_DATEI}`,
  ];
  const fehler: string[] = [];
  for (const url of quellen) {
    try {
      const response = await fetchMitGrenze(url);
      if (!response.ok) {
        fehler.push(`${url}: ${response.status}`);
        continue;
      }
      setQuestionCatalog(parseQuestionCatalog(await response.json()));
      return;
    } catch (error) {
      fehler.push(`${url}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  throw new Error(`Wissensrad: Der Fragenkatalog ließ sich nicht laden (${fehler.join('; ')})`);
}

export const gameModule: GameModule<KnowledgeWheelState, KnowledgeWheelMove> = {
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
  bots: [wheelBot],
};
