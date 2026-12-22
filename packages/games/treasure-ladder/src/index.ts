import type { GameModule, PrepareContext } from '@brett-und-blatt/engine';
import { ladderBot } from './bots';
import { describeMove } from './describe';
import { meta } from './meta';
import { hasLadderPack, ladderCatalog, parseBiblePack, parseCompendiumPack, setLadderCatalog, type LadderQuestion } from './questions';
import {
  ladderApplyMove,
  ladderCurrentPlayers,
  ladderIsLegal,
  ladderLegalMoves,
  ladderPlayerView,
  ladderResult,
  ladderSampleHidden,
  ladderSetup,
  ladderTimeoutMove,
  type LadderAny,
  type LadderView,
} from './module';
import { options, timePresets, timePresetsFor, type LadderMove } from './rules';

export { meta } from './meta';
export * from './questions';
export * from './rules';
export * from './group';
export * from './module';
export { ladderBot } from './bots';
export { describeMove, OPTION_LETTERS } from './describe';

/** Das Bibel-Paket teilt sich die Schatzleiter mit dem Bibel-Quiz: dieselbe Serverroute, dieselbe Datei. */
export const BIBEL_PFAD = '/bibelquiz/fragen';
export const BIBEL_DATEI = 'bibelquiz/fragen.json';
/** Das Paket „Allgemeinwissen“ kommt aus dem gemeinsamen Fragen-Kompendium (#1094/#1092). */
export const KOMPENDIUM_PFAD = '/kompendium/fragen';
export const KOMPENDIUM_DATEI = 'kompendium/fragen.json';
/** Sonderkategorien des Kompendiums (Star Trek, Star Wars). */
export const STAR_TREK_PFAD = '/kompendium/star-trek';
export const STAR_TREK_DATEI = 'kompendium/star-trek.json';
export const STAR_WARS_PFAD = '/kompendium/star-wars';
export const STAR_WARS_DATEI = 'kompendium/star-wars.json';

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

/** Holt alle Fragenpakete der Schatzleiter: zuerst vom Spieleserver, sonst aus den mitgelieferten Dateien (auch ohne Netz). */
export async function prepare(context: PrepareContext): Promise<void> {
  if (hasLadderPack('bibel') && hasLadderPack('kompendium') && hasLadderPack('star-trek') && hasLadderPack('star-wars')) return;
  const [bibel, kompendium, starTrek, starWars] = await Promise.all([
    hasLadderPack('bibel') ? Promise.resolve(ladderCatalog().filter((q) => q.pack === 'bibel')) : ladePaket(context, 'Bibel', BIBEL_PFAD, BIBEL_DATEI, parseBiblePack),
    hasLadderPack('kompendium')
      ? Promise.resolve(ladderCatalog().filter((q) => q.pack === 'kompendium'))
      : ladePaket(context, 'Allgemeinwissen', KOMPENDIUM_PFAD, KOMPENDIUM_DATEI, (d) => parseCompendiumPack(d, 'kompendium')),
    hasLadderPack('star-trek')
      ? Promise.resolve(ladderCatalog().filter((q) => q.pack === 'star-trek'))
      : ladePaket(context, 'Star Trek', STAR_TREK_PFAD, STAR_TREK_DATEI, (d) => parseCompendiumPack(d, 'star-trek')),
    hasLadderPack('star-wars')
      ? Promise.resolve(ladderCatalog().filter((q) => q.pack === 'star-wars'))
      : ladePaket(context, 'Star Wars', STAR_WARS_PFAD, STAR_WARS_DATEI, (d) => parseCompendiumPack(d, 'star-wars')),
  ]);
  setLadderCatalog([...bibel, ...kompendium, ...starTrek, ...starWars]);
}

export const gameModule: GameModule<LadderAny, LadderMove, LadderView> = {
  info: meta,
  options,
  // Partien, die vor dem Tippen im Team begonnen wurden, behalten die Auswahlfragen.
  savedOptions: { teamTippen: 'aus' },
  timePresets,
  timePresetsFor,
  prepare,
  setup: ladderSetup,
  currentPlayers: ladderCurrentPlayers,
  legalMoves: ladderLegalMoves,
  isLegal: ladderIsLegal,
  applyMove: ladderApplyMove,
  playerView: ladderPlayerView,
  describeMove,
  sampleHidden: ladderSampleHidden,
  strictTime: true,
  timeoutMove: ladderTimeoutMove,
  result: ladderResult,
  bots: [ladderBot],
};
