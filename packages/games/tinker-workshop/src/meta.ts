import type { GameInfo } from '@brett-und-blatt/engine';

export const meta: GameInfo = {
  id: 'tinker-workshop',
  name: 'Tüftelwerkstatt',
  description: 'Kurze Fabrikrätsel: Bahnen legen, Werkstätten setzen und alles laufen lassen.',
  emoji: '⚙️',
  players: { min: 1, max: 1 },
  modes: ['solo'],
  patterns: ['open'],
  hiddenInformation: false,
  draft: true,
  // Zurücknehmen ist ein eigener Zug; das der Plattform nähme die Partie aus der Tageswertung.
  noUndo: true,
  hints: true,
  daily: { seats: 1, better: 'lower', unit: 'Felder' },
  ruleVersion: 1,
  ratedAfter: { ms: 20_000, moves: 3 },
  howToPlay: [
    'Lege Bahnen von den Quellen zu den Zielen. Werkstätten verarbeiten dabei Zutaten zu neuen Waren.',
    '„Laufen lassen“ rechnet bis zu zehn Spielminuten. Der Auftrag ist geschafft, wenn das Ziel drei Minuten hintereinander erreicht wird.',
    'Kreuzen sich zwei Bahnen, braucht es eine Brücke. Eine Weiche teilt eine Bahn in zwei.',
    'Abreißen und Zurücknehmen kosten nichts. Je weniger Felder du belegst, desto besser.',
  ],
};
