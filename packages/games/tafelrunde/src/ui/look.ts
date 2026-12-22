/*
 * Darstellungsdaten der Figuren, ohne React: Farben, Form je Spielart und Kopfschmuck je Zunft. Die 2D-Oberfläche
 * zeichnet daraus SVG; eine spätere 3D-Fassung kann dieselben Angaben verwenden, um denselben Film zu zeigen.
 */
import { FIGURES, type FigureKind, type Guild, type Species } from '../data';

export interface Tone {
  fill: string;
  shade: string;
  line: string;
}
export const SPECIES_TONE: Readonly<Record<Species, Tone>> = {
  chess: { fill: '#ecd6a8', shade: '#cfae72', line: '#5a3d1c' },
  cards: { fill: '#fdf8ea', shade: '#e6dabc', line: '#4a3b2a' },
  dice: { fill: '#c9b6ee', shade: '#a28ad6', line: '#3c2b66' },
  ducks: { fill: '#fbd04f', shade: '#e6ab27', line: '#6b4708' },
  blocks: { fill: '#e79a62', shade: '#c4713d', line: '#5b2c10' },
};
export const GUILD_COLOR: Readonly<Record<Guild, string>> = {
  baker: '#d98a2b',
  tanner: '#8d5a35',
  weaver: '#b9457f',
  fisher: '#2f78ad',
  orchard: '#4e8f36',
  juggler: '#7a4bc0',
};
/** Rahmenfarbe je Kostenstufe (1–5). */
export const COST_COLOR = ['#8b929b', '#3f9a5b', '#2f7fd0', '#9452c8', '#d89214'] as const;
/** Farbe je Platz; unterscheidbar in hell und dunkel, weiße Schrift bleibt lesbar. */
export const SEAT_COLOR = ['#c0392b', '#2165b0', '#2e7d4f', '#8e44ad', '#b35c00', '#00787a', '#ad3f73', '#5d6670'] as const;
export const SEAT_NAME = ['Ziegelrot', 'Blau', 'Grün', 'Lila', 'Orange', 'Türkis', 'Beere', 'Schiefer'] as const;
/** Sockel im Wettstreit: unten die eigene Seite, oben die andere. */
export const TEAM_COLOR = ['#1f8a72', '#d0582f'] as const;

export interface FigureLook {
  id: FigureKind;
  species: Species | null;
  guild: Guild | null;
  cost: number;
}
export function figureLook(id: FigureKind): FigureLook {
  const def = FIGURES[id];
  return { id, species: def.species, guild: def.guild, cost: def.cost };
}
