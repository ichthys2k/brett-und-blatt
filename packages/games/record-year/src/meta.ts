import type { GameInfo } from '@brett-und-blatt/engine';

export const meta: GameInfo = {
  id: 'record-year',
  name: 'Plattenjahr',
  description: 'Lieder aus der eigenen Spotify-Playlist hören und aufs gemeinsame Zeitband legen. Nur über den Direktlink.',
  emoji: '💿',
  players: { min: 1, max: 8 },
  modes: ['solo', 'hotseat'],
  patterns: ['simultaneous'],
  hiddenInformation: true,
  privateViews: true,
  ruleVersion: 1,
  // Unverlinkt (#759): Musik kommt aus dem Spotify-Konto des Gastgebers, das Spiel wird nicht angeboten.
  unlisted: true,
  // Die Musik ist das Spiel: Die Playlist der Plattform schweigt, die Oberfläche spielt Spotify.
  ownMusic: true,
  // „Zug zurück“ nach der Auflösung wäre ein Blick auf die Lösung.
  noUndo: true,
  howToPlay: [
    'Ein Lied läuft. Alle legen es verdeckt in eine Lücke des Zeitbands – davor, dazwischen oder dahinter.',
    'Stimmt die Lücke, gibt es 2 Punkte, bei einer Lücke von höchstens 10 Jahren 1 Punkt mehr.',
    'Wer dazu Titel oder Interpret richtig eintippt, bekommt noch 1 Punkt. Das Lied kommt danach aufs Band.',
  ],
};
