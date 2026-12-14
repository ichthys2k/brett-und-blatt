import type { GameInfo } from '@brett-und-blatt/engine';

export const meta: GameInfo = {
  id: 'button-quiz',
  name: 'Button Quiz',
  description: 'Fragen aus dem Lernstoff, ein Buzzer für jeden: Wer zuerst drückt, darf antworten. Richtig gibt Punkte, falsch kostet Punkte.',
  emoji: '🔔',
  players: { min: 2, max: 8 },
  modes: ['solo', 'hotseat', 'online'],
  patterns: ['simultaneous', 'hidden'],
  // Die richtige Antwort steht erst bei der Auflösung in der Sicht; alle sehen sonst dasselbe.
  hiddenInformation: true,
  privateViews: false,
  ruleVersion: 1,
  // „Zug zurück“ nach der Auflösung wäre ein Blick auf die Lösung.
  noUndo: true,
  // Fragen mit vier Antworten aus dem Lernen-Hub; ohne eigenen Stoff kommen sie aus dem Kompendium.
  learn: { kinds: ['choice'], min: 12 },
  howToPlay: [
    'Eine Frage mit vier Antworten erscheint für alle. Wer die Antwort weiß, drückt so schnell wie möglich auf den Buzzer.',
    'Wer zuerst drückt, darf antworten und wählt eine der Antworten. Dafür bleibt nur wenig Zeit.',
    'Richtig: Du bekommst Pluspunkte. Falsch (oder zu langsam): Du verlierst Punkte, die falsche Antwort scheidet aus, und die anderen dürfen noch einmal buzzern. Wer schon falsch lag, ist bei dieser Frage raus.',
    'Drückt niemand rechtzeitig, zeigt das Spiel die Lösung, und es gibt keine Punkte.',
    'Nach der Frage steht die Lösung mit Erklärung. Wer nach allen Fragen die meisten Punkte hat, gewinnt.',
    'Am selben Gerät hat jeder Mitspieler seinen eigenen Buzzer-Knopf. Computerspieler drücken nach unterschiedlich langer Bedenkzeit.',
  ],
};
