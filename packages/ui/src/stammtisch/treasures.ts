/**
 * Lieblingsstücke des Märchenstammtischs (#1069, F3): Wer eine Figur aus der Partie wirft, gewinnt ihr Stück für das
 * Album-Kapitel „Märchenstammtisch“ (Entscheidung Cornelius, 1.12.2026: erst nur Album, Kartenrücken & Co. später).
 * Bilder unter `treasures/mst-stueck-<figur>.webp`; fehlt eines, zeigt das Album das Emoji.
 */
export interface Treasure {
  /** Kennung im Album, stabil über Versionen. */
  id: string;
  figure: string;
  name: string;
  emoji: string;
  /** Ein Satz für die Ansage und das Album. */
  text: string;
}

export const ALBUM_CHAPTER_STAMMTISCH = 'maerchenstammtisch';

export const TREASURES: readonly Treasure[] = [
  { id: 'kanonenkugel', figure: 'muenchhausen', name: 'Die Kanonenkugel', emoji: '💣', text: 'Münchhausens Kanonenkugel. Angeblich ist er darauf geritten.' },
  { id: 'kaeppchen', figure: 'rotkaeppchen', name: 'Das rote Käppchen', emoji: '🧣', text: 'Rotkäppchens rotes Käppchen, frisch aus Großmutters Nähkorb.' },
  { id: 'haube', figure: 'wolf', name: 'Großmutters Haube', emoji: '👒', text: 'Die Spitzenhaube, die der Wolf „geschenkt bekommen“ hat.' },
  { id: 'spinnrad', figure: 'rumpelstilzchen', name: 'Das Spinnrad', emoji: '🧶', text: 'Rumpelstilzchens Spinnrad. Stroh liegt schon bereit.' },
  { id: 'spiess', figure: 'schulz', name: 'Der Spieß der Sieben', emoji: '🔱', text: 'Der lange Spieß, an dem sich alle sieben Schwaben festhalten.' },
  { id: 'ruderboot', figure: 'seehas', name: 'Das Ruderboot', emoji: '🛶', text: 'Das kleine Ruderboot des Seehasen vom Bodensee.' },
  { id: 'spiegel', figure: 'eulenspiegel', name: 'Eule und Spiegel', emoji: '🦉', text: 'Eulenspiegels Eule mit dem Handspiegel. Sie zwinkert manchmal.' },
  { id: 'federbett', figure: 'frauholle', name: 'Das Federbett', emoji: '🛏️', text: 'Frau Holles Federbett. Wer es schüttelt, lässt es schneien.' },
  { id: 'stiefel', figure: 'kater', name: 'Die Stiefel', emoji: '👢', text: 'Die Stiefel des Katers, auf Hochglanz poliert.' },
  { id: 'vertrag', figure: 'mephisto', name: 'Der Vertrag', emoji: '📜', text: 'Mephistos Vertrag – zum Glück ohne Unterschrift.' },
  { id: 'rechenbuch', figure: 'faust', name: 'Das Buch der Wahrscheinlichkeit', emoji: '📖', text: 'Fausts dickes Buch voller Rechnungen. Seite 7 ist eselsohrig.' },
];

export const treasureOf = (figure: string): Treasure | undefined => TREASURES.find((t) => t.figure === figure);
