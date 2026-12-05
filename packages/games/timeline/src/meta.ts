import type { GameInfo } from '@brett-und-blatt/engine';

export const meta: GameInfo = {
  id: 'timeline',
  name: 'Zeitstrahl',
  description: 'Ereignisse und biblische Geschichten in die richtige Reihenfolge bringen, alle gleichzeitig. Mit Spielart Zeitband: ein gemeinsames Band für die ganze Klasse.',
  emoji: '⏳',
  players: { min: 1, max: 30 },
  modes: ['solo', 'hotseat', 'online'],
  patterns: ['simultaneous'],
  hiddenInformation: true,
  privateViews: true,
  ruleVersion: 1,
  // „Zug zurück“ nach der Auflösung wäre ein Blick auf die Lösung.
  noUndo: true,
  // Eigener Lernstoff über die Option `lern` (#793).
  learn: { kinds: ['event'], min: 5 },
  howToPlay: [
    'Alle bekommen dieselben Ereignisse durcheinander und ordnen sie gleichzeitig.',
    'Das Früheste kommt nach oben. Mit den Pfeilen verschiebst du einen Eintrag, dann gibst du ab.',
    'Jeder Eintrag am richtigen Platz gibt 2 Punkte, die ganz richtige Reihenfolge 4 Punkte extra.',
    'Spielart Zeitband: Alle legen dieselbe neue Karte gleichzeitig und verdeckt in eine Lücke des gemeinsamen Bands. Danach rastet sie an ihrem Platz ein.',
    'Eine enge Lücke (bis 10 Jahre) gibt bis zu 4 Punkte, eine mittlere 3, eine weite 2, die Nachbarlücke 1. Nach und nach gehen Hinweise auf, wer früher festlegt, bekommt mehr.',
  ],
};
