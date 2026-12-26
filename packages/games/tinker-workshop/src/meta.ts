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
    'Die 36 Aufträge kommen der Reihe nach: „Start“ bzw. „Weiter“ macht beim nächsten offenen weiter. Nach drei erfolglosen Läufen darfst du einen Auftrag überspringen und später nachholen.',
    'Lege Bahnen von den Quellen zu den Zielen: mit dem Finger ziehen, oder Anfang und Ziel antippen. Werkstätten verarbeiten Zutaten zu neuen Waren.',
    '„Laufen lassen“ rechnet bis zu zehn Spielminuten. Der Auftrag ist geschafft, wenn das Ziel drei Minuten hintereinander erreicht wird.',
    'Kreuzt du eine Bahn, entsteht eine Brücke. Beginnst du mitten auf einer Bahn, entsteht eine Weiche, endest du auf einer, eine Zusammenführung.',
    'Steht am Ende ein Lager, holt der Marktwagen dort regelmäßig ab. Er muss drei Minuten hintereinander voll gewesen sein.',
    'Eine Sortierweiche lässt ihre Ware geradeaus fahren, alles andere biegt ab.',
    'Klappt es nicht, zeigt „Wo ist es eng?“ die engste Stelle. „?“ gibt einen Hinweis in Worten, der Tipp den nächsten Zug.',
    'Abreißen und Zurücknehmen kosten nichts. Je weniger Felder du belegst, desto besser.',
  ],
};
