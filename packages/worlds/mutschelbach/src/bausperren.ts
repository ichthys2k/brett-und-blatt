/*
 * Geschützte Flächen der Baustelle (#2116): Startplatz, Tore, Portale und Spieltische. Dort lassen sich keine festen Teile
 * setzen und das Gelände nicht ändern, damit niemand eingesperrt wird und alles erreichbar bleibt. Als feste Liste, weil
 * der Server die Welt (und damit den Browser-Code) nicht laden soll; `test/bausperren.test.ts` hält sie gleich.
 */
import { KARTEN_SPERREN } from './kartenSperren';
import { GOLFPARK } from './golf/sperre';
import { RUEBENACKER } from './ruebenacker/sperre';
import { TURMPLATZ } from './turm/sperre';
import { schauplatzSperren } from './schauplaetze';

export interface Bausperre {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  name: string;
  /** Auch gemalte Flächen (Wiese, Beet …), Wirkungen und Lebewesen bleiben draußen: Sie wüchsen durch die Spielbahnen. */
  ganz?: boolean;
}

/** Name, Mitte x/z, halbe Breite x/z in Metern. */
export const BAUSPERREN_LISTE: ReadonlyArray<readonly [string, number, number, number, number]> = [
  ['Startplatz', 0, 5.4, 6, 6],
  ['Tübinger Tor', 0, 57.6, 7.2, 6],
  ['Nordtor', 0, -57.6, 7.2, 6],
  ['Gartentor', 57.6, 0, 6, 7.2],
  ['Brettspiel-Tisch 1', -48.3, -31.8, 2.5, 2.5],
  ['Brettspiel-Tisch 2', -42.9, -31.8, 2.5, 2.5],
  ['Brettspiel-Tisch 3', -48.3, -23.4, 2.5, 2.5],
  ['Brettspiel-Tisch 4', -42.9, -23.4, 2.5, 2.5],
  ['Kartenspiel-Tisch 1', -36.7, -31.8, 2.5, 2.5],
  ['Kartenspiel-Tisch 2', -31.3, -31.8, 2.5, 2.5],
  ['Kartenspiel-Tisch 3', -36.7, -23.4, 2.5, 2.5],
  ['Kartenspiel-Tisch 4', -31.3, -23.4, 2.5, 2.5],
  ['Familienspiel-Tisch 1', -25.1, -31.8, 2.5, 2.5],
  ['Familienspiel-Tisch 2', -19.7, -31.8, 2.5, 2.5],
  ['Familienspiel-Tisch 3', -25.1, -23.4, 2.5, 2.5],
  ['Familienspiel-Tisch 4', -19.7, -23.4, 2.5, 2.5],
  ['Schneeball Royale: Arena', 21.6, 27, 2.5, 2.5],
  ['Minigolf', 21.6, 36.6, 2.5, 2.5],
  ['Klötzchenland', 33.6, 45.6, 2.5, 2.5],
  ['Rumpelpfad', 42, 45.6, 2.5, 2.5],
  ['Sammelfieber', 45.6, 36.6, 2.5, 2.5],
  ['Gipfelhüpfer', 45.6, 27, 2.5, 2.5],
  ['Farbenland', 26.4, 18, 2.5, 2.5],
  ['Schneeball-Arena', 40.8, 18, 2.5, 2.5],
  ['Mutschelland 3D', -46.4, 47.6, 2.5, 2.5],
  ['Dorf Mutschelland', -40, 47.6, 2.5, 2.5],
  ['Spielwiese', -33.6, 47.6, 2.5, 2.5],
  ['Bewegungslabor', -27.2, 47.6, 2.5, 2.5],
  ['VR-App', -20.8, 47.6, 2.5, 2.5],
  ['Bibliothek', -22.4, 0, 2.5, 2.5],
  ['Rathaus', -17.2, 0, 7.4, 7.4],
  ['Paare finden', -420, -84, 2.5, 2.5],
  ['Flüsterwald', 170, 361, 2.5, 2.5],
  ['Farbe & Form', 595, -586, 2.5, 2.5],
  ['Marktplatz', 505, 140, 2.5, 2.5],
  ['Die Schatzleiter', -630, -225, 2.5, 2.5],
  ['Narrenhof', -95, -569, 2.5, 2.5],
  ['Grafschaft', 130, -400, 2.5, 2.5],
  ['Schwarzer Peter', -617, 165, 2.5, 2.5],
  ['Klostergarten', -501, 724, 2.5, 2.5],
  ['Mühle', -290, -620, 2.5, 2.5],
  ['Enten-Rallye', 170, -835, 2.5, 2.5],
  ['Figurenzauber', 272, 1052, 2.5, 2.5],
  ['Figurenzauber: Altstadt', -1061.5, -887, 2.5, 2.5],
  ['Figurenzauber: Schule', -536, 27, 2.5, 2.5],
  ['Wissensrad', -395, 160, 2.5, 2.5],
  ['Würfelblock', -89, -447, 2.5, 2.5],
  ['Schach', -68, -771, 2.5, 2.5],
  ['Domino', -280, -552, 2.5, 2.5],
  ['Rübenacker', -336, -427, 2.5, 2.5],
  ['Marktstände', 151, -645, 2.5, 2.5],
  ['Wer hat …?', -650, 503, 2.5, 2.5],
  ['Obstglocke', 770, -177, 2.5, 2.5],
  ['Schönbergturm', 18, 640, 7, 6],
  ['Turniertafel', 5.2, -5.2, 2.5, 2.5],
  ['Schwarzes Brett', -5.2, -5.2, 2.5, 2.5],
  ['Spiegel', 33, -9.4, 2.5, 2.5],
  ['Laden', 45, -9.4, 2.5, 2.5],
];

/** Die Bahnen des Glockenlaufs (`parcours.ts`): Dort gebaute Teile würden die Strecke verstellen. */
export const PARCOURS_SPERREN: typeof BAUSPERREN_LISTE = [
  ['Glockenlauf (Süd)', 34.75, -23, 20.25, 7],
  ['Glockenlauf (Ost)', 52.25, -35, 4.25, 12],
  ['Glockenlauf (Nord)', 36, -49.5, 19.5, 3.5],
  ['Glockenlauf (Wandsprung)', 16.65, -28.5, 2.2, 2],
];

export function bauSperren(): Bausperre[] {
  return [...weltSperren(), ...schauplatzSperren()];
}

/** Die Sperren um das, was schon in der Welt steht. Ohne die Schauplätze, damit die Wegweiser dort bleiben, wo sie sind. */
export function weltSperren(): Bausperre[] {
  return [
    ...[...BAUSPERREN_LISTE, ...PARCOURS_SPERREN].map(([name, x, z, bx, bz]) => ({ x0: x - bx, z0: z - bz, x1: x + bx, z1: z + bz, name })),
    { ...GOLFPARK, name: 'Minigolf-Park', ganz: true },
    { ...TURMPLATZ, name: 'Turmplatz', ganz: true },
    { ...RUEBENACKER, name: 'Rübenhügel', ganz: true },
    ...KARTEN_SPERREN.map((s) => ({ ...s, ganz: true })),
  ];
}
