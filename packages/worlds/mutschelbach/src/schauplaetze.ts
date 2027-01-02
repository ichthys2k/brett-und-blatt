/*
 * Die Spiel-Schauplätze in Mutschelbach: je ein Quadrat, das für den künftigen Spieltisch oder die Kulisse frei bleibt
 * (nicht bauen, nicht graben). Reine Daten ohne Browser und ohne Importe, damit auch der Spieleserver sie laden kann;
 * `test/schauplaetze.test.ts` prüft Lage und Spiele. Die Plätze gelten für die neue Landschaft. Um jeden Platz wird nicht gebaut,
 * gegraben oder gefällt: Baustelle (`bausperren.ts`), Graben (`abbau.ts`) und Fabrik (`fabrik-gelaende/src/hill.ts`).
 */

import { STADT_NEU } from './stadtNeu/an';
import { ALTE_STADTPLAETZE, STADT_PLAETZE } from './stadtNeu/spielPlaetze';
export interface Schauplatz {
  id: string;
  name: string;
  /** Mitte in Weltmetern (x nach Osten, z nach Süden). */
  x: number;
  z: number;
  /** Halbe Seite des gesperrten Quadrats (Meter). */
  halb: number;
  /** Kennungen der Spiele aus `packages/games`. */
  spiele: readonly string[];
}

const s = (id: string, name: string, x: number, z: number, halb: number, ...spiele: string[]): Schauplatz => ({ id, name, x, z, halb, spiele });

const ALLE: readonly Schauplatz[] = [
  // Ortschaften der Ortsportale (`orte.ts`): Platz der Ortschaft, halbe Seite = Platz + 20 m, wo keine Bahntrasse oder Wasser im Weg ist.
  s('betzingen', 'Betzingen', -420, -70, 33, 'pairs'),
  s('pfullingen', 'Pfullingen', 170, 375, 33, 'whisper-wood'),
  s('metzingen', 'Metzingen', 595, -572, 26, 'color-and-shape'),
  s('eningen', 'Eningen', 505, 150, 29, 'marketplace'),
  s('wannweil', 'Wannweil', -630, -215, 29, 'treasure-ladder'),
  s('rommelsbach', 'Rommelsbach', -95, -559, 22, 'color-sorter'),
  s('sondelfingen', 'Sondelfingen', 121, -399, 13, 'grafschaft'),
  s('ohmenhausen', 'Ohmenhausen', -617, 175, 29, 'black-peter'),
  s('goenningen', 'Gönningen', -501, 734, 28, 'monastery-garden'),
  s('altenburg', 'Altenburg', -290, -610, 29, 'mill'),
  s('mittelstadt', 'Mittelstadt', 170, -825, 29, 'duck-rally'),
  s('hohbuch', 'Hohbuch', -395, 170, 29, 'knowledge-wheel'),
  s('orschelhagen', 'Orschel-Hagen', -89, -440, 26, 'kniffel'),
  s('oferdingen', 'Oferdingen', -68, -764, 24, 'chess'),
  s('sickenhausen', 'Sickenhausen', -280, -545, 26, 'dominoes'),
  s('degerschlacht', 'Degerschlacht', -336, -420, 26, 'turnip-patch'),
  s('reicheneck', 'Reicheneck', 151, -638, 26, 'market-stalls'),
  s('bronnweiler', 'Bronnweiler', -650, 510, 26, 'who-has'),
  s('glems', 'Glems', 770, -170, 26, 'fruit-bell'),
  // Stadt innerhalb der Mauern: kleine Flächen an heutigen Stellen, ohne Rand.
  s('marktplatz', 'Marktplatz', 0, 0, 8, 'mutscheltag', 'grosser-preis', 'einer-gegen-alle'),
  s('kirchplatz', STADT_NEU ? 'Kirchplatz am Glockenturm' : 'Kirchplatz vor der Marienkirche', 17, -37, 6, 'bible-quiz'),
  s('rathaus', 'Rathaus', -17.2, 0, 7, 'majority'),
  s('bibliothek', 'Bibliothek (Lesegarten)', -9.6, 33.6, 6, 'word-salad', 'scrabble'),
  s('schulhof', 'Schulhof', -44, 8, 7, 'number-wall', 'factor-grid', 'team-relay'),
  s('wirtshaus', 'Wirtshaus', -8, -33, 6, 'skat', 'schafkopf', 'binokel', 'table-match'),
  s('gartenwiese', 'Wiese am Gartentor', 50, -19, 6, 'tic-tac-toe', 'mole-tunnels'),
  // Alb, Donau und Neckar.
  s('achalm', 'Achalm', 420, -35, 30, 'dragon-towers'),
  s('georgenberg', 'Georgenberg', -80, 450, 18, 'low-flight'),
  s('hohenurach', 'Uracher Wasserfall und Hohenurach', 1028, 75, 35, 'tafelrunde'),
  s('schaeferei', 'Schäferei am Albtrauf', -350, 870, 30, 'wolves-sheep'),
  s('hohenzollern', 'Burg Hohenzollern', -810, 627, 35, 'four-player-chess'),
  s('nebelhoehle', 'Nebelhöhle', 472, 1146, 25, 'symbol-match'),
  s('ulm', 'Ulmer Münster', 1010, 1710, 35, 'tower-climb'),
  // Sigmaringen liegt beiderseits der Donau: der Tisch am Nordufer, gegenüber am Südufer das Schloss.
  s('sigmaringen', 'Schloss Sigmaringen', -620, 1722, 29, 'president'),
  s('sigmaringen-gegenueber', 'Schlossfelsen Sigmaringen', -620, 1832, 29),
  s('heuneburg', 'Keltenstadt Heuneburg', 141, 1728, 35, 'ludo'),
  s('hochalbhuette', 'Hütte in der Hochalb', -1350, 1800, 20, 'doppelkopf', 'speed'),
  s('sonnensteine', 'Sonnensteine', -237, 133, 14, 'reversi'),
  // Tübingen und Ammertal.
  // Neckarfront: Tisch am Westufer, die Häuser gegenüber direkt am Fluss.
  s('neckarfront', 'Neckarfront', -1170, -836, 15, 'describe-duel'),
  s('neckarfront-gegenueber', 'Häuser am Neckar', -1099, -836, 15),
  s('hohentuebingen', 'Schloss Hohentübingen', -1124, -1004, 20, 'timeline'),
  s('roseck', 'Schloss Roseck', -1432, -1545, 22, 'quartett'),
  s('festwiese-entringen', 'Festwiese Entringen', -1565, -1722, 18, 'bingo', 'ten-stages'),
  s('poltringen', 'Wasserschloss Poltringen', -1777, -1706, 18, 'elevens'),
  s('kraeheneck', 'Ruine Kräheneck', -1883, -1890, 18, 'drachenspiel'),
  // Bodensee und Schwarzwaldrand.
  s('bodenseehafen', 'Hafen von Friedrichshafen', 360, 3152, 30, 'battleship', 'hangman'),
  // Die Pfahlbauten stehen südlich davon im Bodensee.
  s('pfahlbauten', 'Pfahlbauten', -661, 3070, 26, 'mau-mau'),
  s('blumeninsel', 'Blumeninsel', -364, 3054, 14, 'ligretto'),
  s('uhrmacherhof', 'Uhrmacherhof an der Westschlucht', -2146, -270, 25, 'target-number'),
  // Ferne Länder.
  s('pyramiden', 'Pyramiden und Sphinx', 1395, -265, 35, 'solitaire', 'who-am-i'),
  s('karawanserei', 'Karawanserei', 1462, -160, 35, 'maexle', 'poker'),
  s('versunkene-stadt', 'Versunkene Stadt am Sandsturm', 2748, -360, 35, 'dragon-egg'),
  s('gross-simbabwe', 'Groß-Simbabwe', 120, 2150, 35, 'checkers'),
  s('wasserloch-ausguck', 'Ausguck am Wasserloch', -134, 2086, 18, 'estimate'),
  s('maya-pyramide', 'Maya-Pyramide', 245, -1812, 35, 'ultimate-tic-tac-toe'),
  s('dschungeltempel', 'Dschungeltempel', -155, -1292, 35, 'five-wins'),
  s('baumdorf', 'Baumdorf', 108, -1535, 35, 'uno'),
  s('forscherlager', 'Forscherlager', 16, -1340, 30, 'button-quiz'),
  s('teehaus', 'Teehaus in den Bambusbergen', -1410, -336, 30, 'go', 'gomoku'),
  s('pagode', 'Pagode', -1787, -450, 35, 'chinese-checkers'),
  s('nebelschlucht', 'Nebelschlucht an der Hängebrücke', -1438, -122, 25, 'four-in-a-row'),
  s('wolkenstadt', 'Wolkenstadt an den Tafelbergen', -900, -2594, 35, 'six-player-chess', 'category-sprint'),
];

/**
 * In der neuen Stadt weichen die Plätze der alten Stadt denen in den sieben Vierteln
 * (`stadtNeu/spielPlaetze.ts`); das Wirtshaus behält seinen Skattisch.
 */
export const schauplaetze = (neu: boolean): readonly Schauplatz[] =>
  neu ? [...ALLE.filter((p) => !ALTE_STADTPLAETZE.includes(p.id)).map((p) => (p.id === 'wirtshaus' ? { ...p, spiele: ['skat'] } : p)), ...STADT_PLAETZE] : ALLE;

export const SCHAUPLAETZE: readonly Schauplatz[] = schauplaetze(STADT_NEU);

export function schauplatzSperren(): { x0: number; z0: number; x1: number; z1: number; name: string; ganz: true }[] {
  return SCHAUPLAETZE.map((p) => ({ x0: p.x - p.halb, z0: p.z - p.halb, x1: p.x + p.halb, z1: p.z + p.halb, name: p.name, ganz: true }));
}

/** Liegt `(x, z)` auf einem Schauplatz? */
export const aufSchauplatz = (x: number, z: number): boolean => SCHAUPLAETZE.some((p) => Math.abs(x - p.x) < p.halb && Math.abs(z - p.z) < p.halb);
