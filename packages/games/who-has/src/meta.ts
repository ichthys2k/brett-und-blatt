import type { GameInfo } from '@brett-und-blatt/engine';

export const meta: GameInfo = {
  id: 'who-has',
  name: 'Wer hat …?',
  description: 'Die Klassenkette: Jede Karte antwortet auf die Frage davor und stellt die nächste. Alle zusammen gegen die Uhr – Ziel ist der eigene Klassenrekord. Mit eigenem Lernstoff.',
  emoji: '🔗',
  players: { min: 8, max: 30 },
  modes: ['solo', 'hotseat', 'online'],
  patterns: ['hidden', 'cooperative'],
  hiddenInformation: true,
  privateViews: true,
  ruleVersion: 1,
  // Zurücknehmen würde verraten, welche Karte passte.
  noUndo: true,
  // Eigener Lernstoff über die Option `lern` (Frage und Antwort als Paare, auch aus Auswahlfragen und Mathe-Vorlagen).
  learn: { kinds: ['pair'], min: 8 },
  howToPlay: [
    'Jedes Kind bekommt eine oder mehrere Karten: „Ich habe …“ ist eine Antwort, darunter steht die nächste Frage „Wer hat …?“.',
    'Oben steht die Frage, die gerade gesucht wird. Wer die passende Antwort auf seiner Karte hat, tippt die Karte an und liest seine Frage laut vor. Dann ist die nächste Karte dran.',
    'Die Kette läuft einmal durch die ganze Klasse. Die gemeinsame Zeit läuft mit; wer die falsche Karte antippt, kostet Strafsekunden.',
    'Spielt gemeinsam um den Klassenrekord: Hört einander zu und lest laut vor. Fehlen Kinder, spielen Bots deren Karten mit.',
  ],
};
