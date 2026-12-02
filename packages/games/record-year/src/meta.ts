import type { GameInfo } from '@brett-und-blatt/engine';

export const meta: GameInfo = {
  id: 'record-year',
  name: 'Plattenjahr',
  description: 'Lieder aus der eigenen Spotify-Playlist hören und in die eigene Zeitreihe legen. Nur über den Direktlink.',
  emoji: '💿',
  players: { min: 1, max: 8 },
  modes: ['solo', 'hotseat'],
  patterns: ['hidden', 'cooperative'],
  hiddenInformation: true,
  // Alle sehen dasselbe: kein Übergabe-Bildschirm, mehrere Menschen rufen am selben Gerät.
  privateViews: false,
  ruleVersion: 2,
  teams: { count: 2, names: ['Team 1', 'Team 2'], when: { option: 'mode', value: 'teams' } },
  // Unverlinkt (#759): Musik kommt aus dem Spotify-Konto des Gastgebers, das Spiel wird nicht angeboten.
  unlisted: true,
  // Die Musik ist das Spiel: Die Playlist der Plattform schweigt, die Oberfläche spielt Spotify.
  ownMusic: true,
  // „Zug zurück“ nach der Auflösung wäre ein Blick auf die Lösung.
  noUndo: true,
  howToPlay: [
    'Jede Person (oder jedes Team) beginnt mit einem Lied in der eigenen Reihe und mit Marken. Reihum läuft ein neues Lied.',
    'Wer dran ist, legt es in eine Lücke der eigenen Reihe. Stimmt die Stelle, bleibt das Lied liegen, sonst kommt es weg.',
    'Vor dem Aufdecken dürfen die anderen für 1 Marke „Dazwischen!“ rufen und eine andere Lücke wählen. Liegt nur ihre Lücke richtig, bekommen sie das Lied.',
    'Wer dran ist, sagt Titel und Interpret laut. Bestätigen die anderen das, gibt es 1 Marke (höchstens 5).',
    'Marken: 1 zum Überspringen eines Lieds, 3 für ein Lied ohne Raten. Wer zuerst die Zielzahl in der Reihe hat, gewinnt.',
    'Profi: Ein Lied zählt nur mit richtig gesagtem Titel und Interpreten, Experte auch mit genauem Jahr. Marken gibt es dann nicht dazu.',
  ],
};
