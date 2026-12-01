import type { GameModule, PrepareContext } from '@brett-und-blatt/engine';
import { ladderBot } from './bots';
import { describeMove } from './describe';
import { meta } from './meta';
import { hasLadderPack, ladderCatalog, parseBiblePack, parseCompendiumPack, setLadderCatalog, type LadderQuestion } from './questions';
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
/** Das Paket „Allgemeinwissen“ kommt aus dem gemeinsamen Fragen-Kompendium (#1094/#1092). */
export const KOMPENDIUM_PFAD = '/kompendium/fragen';
export const KOMPENDIUM_DATEI = 'kompendium/fragen.json';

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

async function ladePaket(context: PrepareContext, name: string, pfad: string, datei: string, parse: (data: unknown) => LadderQuestion[]): Promise<LadderQuestion[]> {
  const quellen = [
    ...(context.serverUrl ? [`${context.serverUrl.replace(/\/+$/, '')}${pfad}`] : []),
    `${context.baseUrl}${datei}`,
  ];
  const fehler: string[] = [];
  for (const url of quellen) {
    try {
      const response = await fetchMitGrenze(url);
      if (!response.ok) {
        fehler.push(`${url}: ${response.status}`);
        continue;
      }
      return parse(await response.json());
    } catch (error) {
      fehler.push(`${url}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  throw new Error(`Schatzleiter: Das Paket „${name}“ ließ sich nicht laden (${fehler.join('; ')})`);
}

/** Holt Bibel- und Kompendium-Paket: zuerst vom Spieleserver, sonst aus den mitgelieferten Dateien (auch ohne Netz). */
export async function prepare(context: PrepareContext): Promise<void> {
  if (hasLadderPack('bibel') && hasLadderPack('kompendium')) return;
  const [bibel, kompendium] = await Promise.all([
    hasLadderPack('bibel') ? Promise.resolve(ladderCatalog().filter((q) => q.pack === 'bibel')) : ladePaket(context, 'Bibel', BIBEL_PFAD, BIBEL_DATEI, parseBiblePack),
    hasLadderPack('kompendium')
      ? Promise.resolve(ladderCatalog().filter((q) => q.pack === 'kompendium'))
      : ladePaket(context, 'Allgemeinwissen', KOMPENDIUM_PFAD, KOMPENDIUM_DATEI, parseCompendiumPack),
  ]);
  setLadderCatalog([...bibel, ...kompendium]);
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
