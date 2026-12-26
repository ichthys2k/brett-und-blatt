/**
 * Was die XR-App über Spiele weiß: nur Namen und welche in 3D erscheinen. Keine Regeln –
 * Spiele ohne eigenen Übersetzer laufen über das 2D-Fenster mit der Zugliste des Servers.
 */
import { QUIZ_EXCLUDED, baseGameId, quizHullId } from '@brett-und-blatt/engine';
import { CARD_GAMES } from './scene/card-views';
import { hasTable } from './tables';

export const BOARD_GAMES = [
  'tic-tac-toe',
  'four-in-a-row',
  'chess',
  'checkers',
  'mill',
  'reversi',
  'gomoku',
  'five-wins',
  'go',
  'ultimate-tic-tac-toe',
  'factor-grid',
  'battleship',
  'four-player-chess',
  'six-player-chess',
  'chinese-checkers',
  'ludo',
  'dominoes',
  'scrabble',
  'color-and-shape',
  'grafschaft',
  'kniffel',
  'maexle',
  'mutscheltag',
  'pairs',
  'low-flight',
] as const;
export type BoardGameId = (typeof BOARD_GAMES)[number];

export function isBoardGame(id: string | null | undefined): id is BoardGameId {
  return (BOARD_GAMES as readonly string[]).includes(id ?? '');
}

/** Alle Online-Spiele (`apps/server/src/games.ts`, geprüft von `tests/xr-katalog.test.ts`), nach Namen sortiert. */
const ALL_GAMES: [id: string, name: string][] = [
  ['five-wins', '5 gewinnt'],
  ['bible-quiz', 'Bibel-Quiz'],
  ['bingo', 'Bingo'],
  ['binokel', 'Binokel'],
  ['button-quiz', 'Button Quiz'],
  ['einer-gegen-alle', 'Einer gegen die Klasse'],
  ['grosser-preis', 'Der große Preis'],
  ['checkers', 'Dame'],
  ['dominoes', 'Domino'],
  ['doppelkopf', 'Doppelkopf'],
  ['drachenspiel', 'Drachenspiel'],
  ['dragon-egg', 'Der Weg zum Drachenei'],
  ['dragon-towers', 'Drachentürme'],
  ['uno', 'Eins!'],
  ['elevens', 'Elf zuerst!'],
  ['duck-rally', 'Enten-Rallye'],
  ['color-and-shape', 'Farbe & Form'],
  ['symbol-match', 'Fix gefunden!'],
  ['whisper-wood', 'Flüsterwald'],
  ['hangman', 'Galgenmännchen'],
  ['go', 'Go'],
  ['gomoku', 'Gomoku'],
  ['grafschaft', 'Grafschaft'],
  ['ligretto', 'Kartenblitz'],
  ['category-sprint', 'Kategorien-Sprint'],
  ['monastery-garden', 'Klostergarten'],
  ['marketplace', 'Marktplatz'],
  ['market-stalls', 'Marktstände'],
  ['mau-mau', 'Mau-Mau'],
  ['maexle', 'Mäxle'],
  ['majority', 'Mehrheitsfrage'],
  ['mill', 'Mühle'],
  ['mole-tunnels', 'Maulwurfsgänge'],
  ['color-sorter', 'Narrenhof'],
  ['ludo', 'Nicht ärgern!'],
  ['fruit-bell', 'Obstglocke'],
  ['pairs', 'Paare finden'],
  ['poker', 'Poker'],
  ['president', 'Präsident'],
  ['quartett', 'Quartett'],
  ['number-wall', 'Rechenmauer'],
  ['reversi', 'Reversi'],
  ['turnip-patch', 'Rübenacker'],
  ['chess', 'Schach'],
  ['schafkopf', 'Schafkopf'],
  ['treasure-ladder', 'Die Schatzleiter'],
  ['team-relay', 'Teamstaffel'],
  ['estimate', 'Schätzmeister'],
  ['table-match', 'Tischpartie'],
  ['battleship', 'Schiffe versenken'],
  ['black-peter', 'Schwarzer Peter'],
  ['skat', 'Skat'],
  ['speed', 'Speed'],
  ['chinese-checkers', 'Sternhalma'],
  ['factor-grid', 'Teiler-Duell'],
  ['tafelrunde', 'Tafelrunde'],
  ['tic-tac-toe', 'Tic-Tac-Toe'],
  ['low-flight', 'Tiefflug'],
  ['tower-climb', 'Turmbau'],
  ['who-has', 'Wer hat …?'],
  ['ultimate-tic-tac-toe', 'Ultimate Tic-Tac-Toe'],
  ['describe-duel', 'Verboten!'],
  ['four-in-a-row', 'Vier in einer Reihe'],
  ['four-player-chess', 'Vierer-Schach'],
  ['six-player-chess', 'Sechser-Schach'],
  ['who-am-i', 'Wer bin ich?'],
  ['knowledge-wheel', 'Wissensrad'],
  ['wolves-sheep', 'Wölfe im Schafspelz'],
  ['word-salad', 'Wort-Salat'],
  ['scrabble', 'Wortgitter'],
  ['kniffel', 'Würfelblock'],
  ['mutscheltag', 'Mutscheltag'],
  ['ten-stages', 'Zehn Stufen'],
  ['timeline', 'Zeitstrahl'],
  ['target-number', 'Zielzahl'],
];

/** Eigener 3D-Tisch: Baukasten (`tables.ts`, auch die Fassungen „Mit Fragen“), Kartentisch oder Brett. */
const in3d = (id: string): boolean => hasTable(id) || (CARD_GAMES as readonly string[]).includes(id) || isBoardGame(id);
/** Dazu je passendem Spiel die Fassung „Mit Fragen“ (`quiz-<id>`, #2216; dieselbe Liste wie auf dem Server). */
const WITH_QUIZ: [id: string, name: string][] = [...ALL_GAMES, ...ALL_GAMES.filter(([id]) => !(id in QUIZ_EXCLUDED)).map(([id, name]): [string, string] => [quizHullId(id), `Quiz: ${name}`])];

/** Auswahl in der Lobby (#358): zuerst die Spiele mit 3D-Tisch, dann die übrigen über das 2D-Fenster. */
export const GAME_CHOICES: { id: string; name: string; board: boolean }[] = [
  ...WITH_QUIZ.filter(([id]) => in3d(id)),
  ...WITH_QUIZ.filter(([id]) => !in3d(id)),
].map(([id, name]) => ({ id, name, board: in3d(id) }));

/** Spiele nur für private Tische (`freeText`, `hostSeat` im Steckbrief; geprüft von `tests/xr-karten.test.ts`). */
export const PRIVATE_GAMES: readonly string[] = ['category-sprint', 'describe-duel', 'grosser-preis'];

/** Auswahl an diesem Tisch: Wo eigene Texte nie gehen (`RoomMessage.noOwnTexts` = `always`), fehlen die Spiele nur für private Tische. */
export const gameChoicesFor = (noOwnTexts: 'public' | 'always' | undefined): typeof GAME_CHOICES => (noOwnTexts === 'always' ? GAME_CHOICES.filter((g) => !PRIVATE_GAMES.includes(baseGameId(g.id))) : GAME_CHOICES);

export function gameName(id: string | null | undefined): string {
  return GAME_CHOICES.find((g) => g.id === id)?.name ?? id ?? '–';
}

export const PHRASE_TEXT: Record<string, string> = {
  hello: 'Hallo!',
  goodGame: 'Gutes Spiel!',
  wellPlayed: 'Gut gespielt!',
  oops: 'Hoppla!',
  thanks: 'Danke!',
  oneMoment: 'Moment bitte …',
  again: 'Nochmal?',
  wow: 'Wow!',
  grr: 'Grr!',
};

export const LEVEL_TEXT: Record<string, string> = { easy: 'leicht', medium: 'mittel', hard: 'schwer' };
