import type { GameInfo } from '@brett-und-blatt/engine';

/**
 * Steckbrief des Spiels. Die Plattform liest ihn für das Menü, ohne das ganze
 * Spiel zu laden – deshalb steht er in einer eigenen, kleinen Datei.
 */
export const meta: GameInfo = {
  id: 'whisper-wood',
  name: 'Flüsterwald',
  description: 'Würfel- und Merkspiel: Die Königin hat 13 Dinge im Wald verloren. Schau heimlich unter die Bäume, merk dir, was wo liegt, und melde es als Erste oder Erster im Schloss.',
  emoji: '🌳',
  players: { min: 2, max: 6 },
  modes: ['solo', 'hotseat', 'online'],
  patterns: ['hidden'],
  hiddenInformation: true,
  privateViews: true,
  hints: false,
  noUndo: true,
  ruleVersion: 1,
  // Eigener Lernstoff über die Option `lern` (#1138).
  learn: { kinds: ['term', 'pair'], min: 13 },
  howToPlay: [
    'Unter den 13 Bäumen liegen die verlorenen Dinge der Königin. Die oberste Wunschkarte am Schloss zeigt, was gerade gesucht wird.',
    'Würfle mit zwei Würfeln und zieh für jeden Würfel getrennt – jeder Teilzug genau so weit und ohne umzukehren. Fremde Figuren zählen mit.',
    'Endet ein Teilzug auf einem Baumfeld, schaust du heimlich unter den Baum. Merk es dir gut – das Bild verschwindet gleich wieder. Ehrensache: nicht mitschreiben!',
    'Endet ein Teilzug auf einer fremden Figur, muss sie zurück ins Dorf.',
    'Bei einem Pasch darfst du statt zu ziehen zaubern: zum Schlosstor, zu einem beliebigen Baum oder die Wunschkarte unter den Stapel.',
    'Erreichst du das Schlosstor mit genauer Augenzahl, nennst du den Baum mit dem gesuchten Ding. Richtig: Die Karte gehört dir. Falsch: zurück ins Dorf.',
    'Wirbelwind: Nach jeder gewonnenen Karte tauschen zwei Bäume den Platz – pass auf, welche! Wer zuerst drei Karten hat, gewinnt.',
  ],
};
