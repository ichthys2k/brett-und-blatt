import type { GameInfo } from '@brett-und-blatt/engine';

export const meta: GameInfo = {
  id: 'five-wins',
  name: '5 gewinnt',
  description: 'Plättchen aneinanderlegen und verschieben, ganz ohne Brett. Wer zuerst fünf eigene in einer Reihe hat, gewinnt.',
  emoji: '🖐️',
  players: { min: 2, max: 4 },
  modes: ['solo', 'hotseat', 'online'],
  patterns: ['open'],
  hiddenInformation: false,
  hints: true,
  takeBack: true,
  series: true,
  ruleVersion: 1,
  howToPlay: [
    'Ihr legt reihum je ein Plättchen eurer Farbe. Es muss mit einer ganzen Kante an einem anderen liegen, eine Ecke reicht nicht.',
    'Sind alle Plättchen gelegt, versetzt ihr in jedem Zug eines eurer eigenen. Dabei darf das Feld nicht in Teile zerfallen.',
    'Wer zuerst fünf eigene Plättchen in einer Reihe hat – waagerecht, senkrecht oder diagonal –, gewinnt.',
    'Die ausgelegte Fläche wird höchstens 11 Felder breit und hoch.',
    'Hat nach 40 Versetzungen je Person niemand fünf in einer Reihe, endet die Partie unentschieden.',
  ],
};
