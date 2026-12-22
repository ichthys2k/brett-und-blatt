import type { GameInfo } from '@brett-und-blatt/engine';

/** Steckbrief. Entwurf (#2184, Etappe E3): nur über `#/neu/dragon-egg` erreichbar, noch nicht online. */
export const meta: GameInfo = {
  id: 'dragon-egg',
  name: 'Der Weg zum Drachenei',
  description: 'Karten-Abenteuer für 1 bis 4: Gemeinsam bringt ihr Grummelige zum Lachen. Ein ganzer Weg bis zum Drachenei.',
  emoji: '🥚',
  players: { min: 1, max: 4 },
  modes: ['solo', 'hotseat', 'online'],
  patterns: ['cooperative', 'simultaneous', 'hidden'],
  hiddenInformation: true,
  // Koop: Die Handkarten aller liegen offen, darum keine Übergabe am Gerät.
  privateViews: false,
  noUndo: true,
  hints: true,
  draft: true,
  ruleVersion: 3,
  howToPlay: [
    'Ihr wandert gemeinsam zum Drachenei: Wählt auf der Wegkarte das nächste Feld. Begegnungen, Märchen, Lagerfeuer, Händlerin, Schatz und Prüfung liegen am Weg, ganz oben wartet der Wächter.',
    'Gegenüber haben Grummel. Ist er weg, lachen sie und ziehen mit. Schafft ihr das bei allen, habt ihr gewonnen.',
    'Die Zettel über den Gegenübern zeigen, was sie als Nächstes tun und wen es trifft.',
    'Jede Karte kostet Tatendrang. Gelassenheit fängt ab, was euch den Mut nimmt, und hält bis zur nächsten Runde.',
    'Alle spielen gleichzeitig. Erst wenn alle fertig sind, handeln die Gegenüber und jede und jeder zieht neue Karten.',
    'Ungenutzter Tatendrang wird zu Honig (höchstens 3). Manche Karten geben Honig aus.',
    'Wer keinen Mut mehr hat, setzt aus. Gewinnen die anderen, geht es mit etwas Mut weiter. Sind alle ohne Mut, endet der Lauf.',
    'Nach einer Begegnung gibt es Knappen und eine neue Karte zur Wahl. Am Lagerfeuer ruht ihr euch aus oder verbessert eine Karte.',
    'Ein Lauf allein wird gespeichert: In der Einrichtung kannst du ihn fortsetzen.',
  ],
};
