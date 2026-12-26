/**
 * Spiele im Tisch-Baukasten (S1, #964): Spiel-id → Tischbeschreibung (`src/tisch.ts` des Spiels,
 * nur aus Sicht und erlaubten Zügen). Spiele ohne Eintrag behalten ihr handgebautes Brett bzw. die
 * Spieltafel; mit S3/S4 ziehen die übrigen um.
 */
import { baseGameId, isQuizHullId, quizTable, type TableOf, type TableSpec } from '@brett-und-blatt/engine';
import type { GameMessage } from '@brett-und-blatt/online';
import { inputPlan } from './scene/input-spec';
import { table as blackPeter } from '@brett-und-blatt/game-black-peter/tisch';
import { table as elevens } from '@brett-und-blatt/game-elevens/tisch';
import { table as fourInARow } from '@brett-und-blatt/game-four-in-a-row/tisch';
import { table as mauMau } from '@brett-und-blatt/game-mau-mau/tisch';
import { table as uno } from '@brett-und-blatt/game-uno/tisch';
import { table as skat } from '@brett-und-blatt/game-skat/tisch';
import { table as doppelkopf } from '@brett-und-blatt/game-doppelkopf/tisch';
import { table as drachenspiel } from '@brett-und-blatt/game-drachenspiel/tisch';
import { table as schafkopf } from '@brett-und-blatt/game-schafkopf/tisch';
import { table as binokel } from '@brett-und-blatt/game-binokel/tisch';
import { table as president } from '@brett-und-blatt/game-president/tisch';
import { table as speed } from '@brett-und-blatt/game-speed/tisch';
import { table as poker } from '@brett-und-blatt/game-poker/tisch';
import { table as mill } from '@brett-und-blatt/game-mill/tisch';
import { table as ticTacToe } from '@brett-und-blatt/game-tic-tac-toe/tisch';
import { table as go } from '@brett-und-blatt/game-go/tisch';
import { table as dragonTowers } from '@brett-und-blatt/game-dragon-towers/tisch';
import { table as moleTunnels } from '@brett-und-blatt/game-mole-tunnels/tisch';
import { table as turnipPatch } from '@brett-und-blatt/game-turnip-patch/tisch';
import { table as whisperWood } from '@brett-und-blatt/game-whisper-wood/tisch';
import { table as marketplace } from '@brett-und-blatt/game-marketplace/tisch';
import { table as marketStalls } from '@brett-und-blatt/game-market-stalls/tisch';
import { table as tenStages } from '@brett-und-blatt/game-ten-stages/tisch';
import { table as colorSorter } from '@brett-und-blatt/game-color-sorter/tisch';
import { table as describeDuel } from '@brett-und-blatt/game-describe-duel/tisch';
import { table as whoAmI } from '@brett-und-blatt/game-who-am-i/tisch';
import { table as wolvesSheep } from '@brett-und-blatt/game-wolves-sheep/tisch';
import { table as quartett } from '@brett-und-blatt/game-quartett/tisch';
import { table as bingo } from '@brett-und-blatt/game-bingo/tisch';
import { table as hangman } from '@brett-und-blatt/game-hangman/tisch';
import { table as bibleQuiz } from '@brett-und-blatt/game-bible-quiz/tisch';
import { table as einerGegenAlle } from '@brett-und-blatt/game-einer-gegen-alle/tisch';
import { table as grosserPreis } from '@brett-und-blatt/game-grosser-preis/tisch';
import { table as majority } from '@brett-und-blatt/game-majority/tisch';
import { table as symbolMatch } from '@brett-und-blatt/game-symbol-match/tisch';
import { table as fruitBell } from '@brett-und-blatt/game-fruit-bell/tisch';
import { table as ligretto } from '@brett-und-blatt/game-ligretto/tisch';
import { table as battleship } from '@brett-und-blatt/game-battleship/tisch';
import { table as pairs } from '@brett-und-blatt/game-pairs/tisch';
import { table as lowFlight } from '@brett-und-blatt/game-low-flight/tisch';
import { table as dominoes } from '@brett-und-blatt/game-dominoes/tisch';
import { table as scrabble } from '@brett-und-blatt/game-scrabble/tisch';
import { table as colorAndShape } from '@brett-und-blatt/game-color-and-shape/tisch';
import { table as factorGrid } from '@brett-und-blatt/game-factor-grid/tisch';
import { table as grafschaft } from '@brett-und-blatt/game-grafschaft/tisch';
import { table as kniffel } from '@brett-und-blatt/game-kniffel/tisch';
import { table as maexle } from '@brett-und-blatt/game-maexle/tisch';
import { table as mutscheltag } from '@brett-und-blatt/game-mutscheltag/tisch';
import { table as ludo } from '@brett-und-blatt/game-ludo/tisch';
import { table as chess } from '@brett-und-blatt/game-chess/tisch';
import { table as checkers } from '@brett-und-blatt/game-checkers/tisch';
import { table as fourPlayerChess } from '@brett-und-blatt/game-four-player-chess/tisch';
import { table as sixPlayerChess } from '@brett-und-blatt/game-six-player-chess/tisch';
import { table as chineseCheckers } from '@brett-und-blatt/game-chinese-checkers/tisch';
import { table as fiveWins } from '@brett-und-blatt/game-five-wins/tisch';
import { table as gomoku } from '@brett-und-blatt/game-gomoku/tisch';
import { table as reversi } from '@brett-und-blatt/game-reversi/tisch';
import { table as ultimate } from '@brett-und-blatt/game-ultimate-tic-tac-toe/tisch';
import { table as categorySprint } from '@brett-und-blatt/game-category-sprint/tisch';
import { table as duckRally } from '@brett-und-blatt/game-duck-rally/tisch';
import { table as estimate } from '@brett-und-blatt/game-estimate/tisch';
import { table as monasteryGarden } from '@brett-und-blatt/game-monastery-garden/tisch';
import { table as numberWall } from '@brett-und-blatt/game-number-wall/tisch';
import { table as targetNumber } from '@brett-und-blatt/game-target-number/tisch';
import { table as timeline } from '@brett-und-blatt/game-timeline/tisch';
import { table as towerClimb } from '@brett-und-blatt/game-tower-climb/tisch';
import { table as whoHas } from '@brett-und-blatt/game-who-has/tisch';
import { table as wordSalad } from '@brett-und-blatt/game-word-salad/tisch';

/** Brettspiele und Kampftisch: gezeichnet vom Baukasten (`BaukastenTable`). */
export const TABLES: Record<string, TableOf> = {
  'tic-tac-toe': ticTacToe as TableOf,
  'four-in-a-row': fourInARow as TableOf,
  mill: mill as TableOf,
  // Steine auf Raster (S3a, #966)
  reversi: reversi as TableOf,
  gomoku: gomoku as TableOf,
  'five-wins': fiveWins as TableOf,
  go: go as TableOf,
  'ultimate-tic-tac-toe': ultimate as TableOf,
  // Figuren (S3b, #966)
  chess: chess as TableOf,
  checkers: checkers as TableOf,
  'four-player-chess': fourPlayerChess as TableOf,
  'six-player-chess': sixPlayerChess as TableOf,
  'chinese-checkers': chineseCheckers as TableOf,
  // Würfel (S3c, #966)
  kniffel: kniffel as TableOf,
  maexle: maexle as TableOf,
  mutscheltag: mutscheltag as TableOf,
  ludo: ludo as TableOf,
  // Plättchen (S3d, #966)
  'factor-grid': factorGrid as TableOf,
  grafschaft: grafschaft as TableOf,
  // Legespiele (S3e, #966)
  dominoes: dominoes as TableOf,
  scrabble: scrabble as TableOf,
  'color-and-shape': colorAndShape as TableOf,
  // Rest (S3f, #966)
  battleship: battleship as TableOf,
  pairs: pairs as TableOf,
  'low-flight': lowFlight as TableOf,
  // Reaktionsspiele (S5, #968)
  'fruit-bell': fruitBell as TableOf,
  ligretto: ligretto as TableOf,
  'symbol-match': symbolMatch as TableOf,
  // Verdecktes und Gesellschaft (S6, #969)
  'who-am-i': whoAmI as TableOf,
  // Familien- und Handelsspiele (S10, #973)
  'dragon-towers': dragonTowers as TableOf,
  'mole-tunnels': moleTunnels as TableOf,
  'turnip-patch': turnipPatch as TableOf,
  'whisper-wood': whisperWood as TableOf,
  'marketplace': marketplace as TableOf,
  'market-stalls': marketStalls as TableOf,
  'ten-stages': tenStages as TableOf,
  // Narrenhof als Narrenbühne (S9, #972)
  'color-sorter': colorSorter as TableOf,
  'describe-duel': describeDuel as TableOf,
  'wolves-sheep': wolvesSheep as TableOf,
  'quartett': quartett as TableOf,
  'bingo': bingo as TableOf,
  'hangman': hangman as TableOf,
  'bible-quiz': bibleQuiz as TableOf,
  'majority': majority as TableOf,
  'einer-gegen-alle': einerGegenAlle as TableOf,
  'grosser-preis': grosserPreis as TableOf,
  // Eingabe- und Quizspiele (#964 S7): Schild und Knöpfe am Tisch, freie Antworten über die Eingabe (`scene/input.tsx`).
  'category-sprint': categorySprint as TableOf,
  'duck-rally': duckRally as TableOf,
  estimate: estimate as TableOf,
  'number-wall': numberWall as TableOf,
  'target-number': targetNumber as TableOf,
  timeline: timeline as TableOf,
  'tower-climb': towerClimb as TableOf,
  'who-has': whoHas as TableOf,
  'word-salad': wordSalad as TableOf,
  'monastery-garden': monasteryGarden as TableOf,
  // Kampftisch (S8, #971): Sockel, Figuren, Helden, Mana; ersetzt die Spieltafel.
  drachenspiel: drachenspiel as TableOf,
};

/**
 * Kartenspiele mit Tischbeschreibung (S4a–S4c, alle 11): Karten und Handlungen kommen aus `tisch.ts`; gezeichnet vom
 * Kartentisch der VR-App (`scene/cards.tsx`: Fächer an der Hand, Flüge, Greifen, Ansage-Tafeln, Marken).
 */
export const CARD_TABLES: Record<string, TableOf> = {
  'mau-mau': mauMau as TableOf,
  'black-peter': blackPeter as TableOf,
  elevens: elevens as TableOf,
  uno: uno as TableOf,
  skat: skat as TableOf,
  doppelkopf: doppelkopf as TableOf,
  schafkopf: schafkopf as TableOf,
  binokel: binokel as TableOf,
  president: president as TableOf,
  speed: speed as TableOf,
  poker: poker as TableOf,
};

/* Die Fassungen „Mit Fragen“ (`quiz-<id>`, #2216) sitzen am Tisch des Grundspiels, die Frage steht als Schild darüber. Kartenspiele
 * mit Fragen zeigt die VR-App auf der Spieltafel. */
const quizTables = new Map<string, TableOf>();
function boardTableOf(gameId: string): TableOf | undefined {
  if (!isQuizHullId(gameId)) return TABLES[gameId];
  const inner = TABLES[baseGameId(gameId)];
  if (!inner) return undefined;
  let table = quizTables.get(gameId);
  if (!table) quizTables.set(gameId, (table = quizTable(inner) as TableOf));
  return table;
}

export const hasTable = (gameId: string | null | undefined): boolean => gameId != null && boardTableOf(gameId) !== undefined;

/** Tisch zur Partie, oder `null`, wenn das Spiel (noch) nicht im Baukasten ist. */
export function tableFor(game: GameMessage): TableSpec | null {
  const of = boardTableOf(game.gameId) ?? CARD_TABLES[game.gameId];
  return of ? of(game.view, game.legalMoves, game.yourSeat) : null;
}

/**
 * Spiele, bei denen die Eingabe (`scene/input.tsx`) Frage und Wahl schon zeigt: Am Tisch stünde beides doppelt.
 * `true`: auch das Schild entfällt, solange die Eingabe es ersetzt (bei Wahlknöpfen bleibt es, etwa Band und Hinweise im Zeitstrahl).
 */
const INPUT_COVERS_SIGN: Record<string, boolean> = {
  'category-sprint': true,
  'duck-rally': true,
  estimate: true,
  'number-wall': true,
  'target-number': true,
  timeline: true,
  'tower-climb': false, // Das Schild nennt Turmstand bzw. Höhe und Lager.
  'word-salad': true,
};

/** Was der Baukasten in der VR-App zeichnet: `tableFor` ohne das, was die Eingabe übernimmt. */
export function drawnTable(game: GameMessage): TableSpec | null {
  const spec = tableFor(game);
  if (!spec || !(game.gameId in INPUT_COVERS_SIGN)) return spec;
  const plan = inputPlan(game);
  if (!plan) return spec;
  const sign = INPUT_COVERS_SIGN[game.gameId] && plan.spec.kind !== 'choice';
  return {
    ...spec,
    zones: sign ? spec.zones.filter((z) => z.kind !== 'sign') : spec.zones,
    actions: spec.actions.filter((a) => a.kind === 'enter' || !plan.hide.includes((game.legalMoves[a.move] as { type?: string }).type ?? '')),
  };
}
