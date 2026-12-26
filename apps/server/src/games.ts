import { quizEligible, withQuiz, type AnyGameModule } from '@brett-und-blatt/engine';
import { gameModule as battleship } from '@brett-und-blatt/game-battleship';
import { gameModule as bibleQuiz } from '@brett-und-blatt/game-bible-quiz';
import { gameModule as bingo } from '@brett-und-blatt/game-bingo';
import { gameModule as binokel } from '@brett-und-blatt/game-binokel';
import { gameModule as blackPeter } from '@brett-und-blatt/game-black-peter';
import { gameModule as checkers } from '@brett-und-blatt/game-checkers';
import { gameModule as chess } from '@brett-und-blatt/game-chess';
import { gameModule as colorAndShape } from '@brett-und-blatt/game-color-and-shape';
import { gameModule as colorSorter } from '@brett-und-blatt/game-color-sorter';
import { gameModule as dominoes } from '@brett-und-blatt/game-dominoes';
import { gameModule as doppelkopf } from '@brett-und-blatt/game-doppelkopf';
import { gameModule as drachenspiel } from '@brett-und-blatt/game-drachenspiel';
import { gameModule as dragonEgg } from '@brett-und-blatt/game-dragon-egg';
import { gameModule as dragonTowers } from '@brett-und-blatt/game-dragon-towers';
import { gameModule as duckRally } from '@brett-und-blatt/game-duck-rally';
import { gameModule as towerClimb } from '@brett-und-blatt/game-tower-climb';
import { gameModule as whoHas } from '@brett-und-blatt/game-who-has';
import { gameModule as factorGrid } from '@brett-und-blatt/game-factor-grid';
import { gameModule as chineseCheckers } from '@brett-und-blatt/game-chinese-checkers';
import { gameModule as elevens } from '@brett-und-blatt/game-elevens';
import { gameModule as fiveWins } from '@brett-und-blatt/game-five-wins';
import { gameModule as fourInARow } from '@brett-und-blatt/game-four-in-a-row';
import { gameModule as fourPlayerChess } from '@brett-und-blatt/game-four-player-chess';
import { gameModule as sixPlayerChess } from '@brett-und-blatt/game-six-player-chess';
import { gameModule as einerGegenAlle } from '@brett-und-blatt/game-einer-gegen-alle';
import { gameModule as grosserPreis } from '@brett-und-blatt/game-grosser-preis';
import { gameModule as estimate } from '@brett-und-blatt/game-estimate';
import { gameModule as majority } from '@brett-und-blatt/game-majority';
import { gameModule as timeline } from '@brett-und-blatt/game-timeline';
import { gameModule as go } from '@brett-und-blatt/game-go';
import { gameModule as gomoku } from '@brett-und-blatt/game-gomoku';
import { gameModule as grafschaft } from '@brett-und-blatt/game-grafschaft';
import { gameModule as hangman } from '@brett-und-blatt/game-hangman';
import { gameModule as ludo } from '@brett-und-blatt/game-ludo';
import { gameModule as marketStalls } from '@brett-und-blatt/game-market-stalls';
import { gameModule as marketplace } from '@brett-und-blatt/game-marketplace';
import { gameModule as lowFlight } from '@brett-und-blatt/game-low-flight';
import { gameModule as tenStages } from '@brett-und-blatt/game-ten-stages';
import { gameModule as maexle } from '@brett-und-blatt/game-maexle';
import { gameModule as mauMau } from '@brett-und-blatt/game-mau-mau';
import { gameModule as mill } from '@brett-und-blatt/game-mill';
import { gameModule as moleTunnels } from '@brett-und-blatt/game-mole-tunnels';
import { gameModule as numberWall } from '@brett-und-blatt/game-number-wall';
import { gameModule as pairs } from '@brett-und-blatt/game-pairs';
import { gameModule as poker } from '@brett-und-blatt/game-poker';
import { gameModule as quartett } from '@brett-und-blatt/game-quartett';
import { gameModule as reversi } from '@brett-und-blatt/game-reversi';
import { gameModule as schafkopf } from '@brett-und-blatt/game-schafkopf';
import { gameModule as scrabble } from '@brett-und-blatt/game-scrabble';
import { gameModule as skat } from '@brett-und-blatt/game-skat';
import { gameModule as targetNumber } from '@brett-und-blatt/game-target-number';
import { gameModule as tafelrunde } from '@brett-und-blatt/game-tafelrunde';
import { gameModule as ticTacToe } from '@brett-und-blatt/game-tic-tac-toe';
import { gameModule as treasureLadder } from '@brett-und-blatt/game-treasure-ladder';
import { gameModule as turnipPatch } from '@brett-und-blatt/game-turnip-patch';
import { gameModule as whisperWood } from '@brett-und-blatt/game-whisper-wood';
import { gameModule as ultimateTicTacToe } from '@brett-und-blatt/game-ultimate-tic-tac-toe';
import { gameModule as uno } from '@brett-und-blatt/game-uno';
import { gameModule as kniffel } from '@brett-und-blatt/game-kniffel';
import { gameModule as mutscheltag } from '@brett-und-blatt/game-mutscheltag';
import { gameModule as knowledgeWheel } from '@brett-und-blatt/game-knowledge-wheel';
import { gameModule as teamRelay } from '@brett-und-blatt/game-team-relay';
import { gameModule as buttonQuiz } from '@brett-und-blatt/game-button-quiz';
import { gameModule as monasteryGarden } from '@brett-und-blatt/game-monastery-garden';
import { gameModule as symbolMatch } from '@brett-und-blatt/game-symbol-match';
import { gameModule as fruitBell } from '@brett-und-blatt/game-fruit-bell';
import { gameModule as wordSalad } from '@brett-und-blatt/game-word-salad';
import { gameModule as ligretto } from '@brett-und-blatt/game-ligretto';
import { gameModule as speed } from '@brett-und-blatt/game-speed';
import { gameModule as president } from '@brett-und-blatt/game-president';
import { gameModule as categorySprint } from '@brett-und-blatt/game-category-sprint';
import { gameModule as whoAmI } from '@brett-und-blatt/game-who-am-i';
import { gameModule as describeDuel } from '@brett-und-blatt/game-describe-duel';
import { gameModule as wolvesSheep } from '@brett-und-blatt/game-wolves-sheep';
import { gameModule as tableMatch } from '@brett-und-blatt/game-table-match';

/**
 * Die Spiele, die online angeboten werden: alle für mehrere Personen. Ein neues
 * Mehrspieler-Spiel muss hier (und in package.json) eingetragen werden – ein Test
 * im Server-Paket erinnert daran. Entwürfe (`draft` im Steckbrief) bleiben draußen.
 */
const games: AnyGameModule[] = [battleship, bibleQuiz, binokel, bingo, blackPeter, categorySprint, checkers, chess, chineseCheckers, colorAndShape, colorSorter, describeDuel, dominoes, doppelkopf, drachenspiel, dragonEgg, dragonTowers, duckRally, elevens, estimate, factorGrid, fiveWins, fourInARow, fourPlayerChess, sixPlayerChess, fruitBell, go, gomoku, grafschaft, hangman, ludo, ligretto, lowFlight, maexle, majority, marketStalls, marketplace, mauMau, mill, moleTunnels, numberWall, pairs, poker, president, quartett, reversi, schafkopf, scrabble, skat, speed, symbolMatch, targetNumber, tafelrunde, tenStages, ticTacToe, timeline, towerClimb, treasureLadder, turnipPatch, ultimateTicTacToe, uno, whisperWood, wolvesSheep, wordSalad, whoAmI, kniffel, knowledgeWheel, monasteryGarden, teamRelay, whoHas, buttonQuiz, einerGegenAlle, grosserPreis, mutscheltag, tableMatch];

/** Die Spiele und zu jedem passenden die Fassung „Mit Fragen“ (`quiz-<id>`, #2216): dieselben Regeln in der Quiz-Hülle. */
export const onlineGames: AnyGameModule[] = [...games, ...games.filter((module) => quizEligible(module.info)).map((module) => withQuiz(module) as AnyGameModule)];
