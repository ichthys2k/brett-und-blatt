import type { GameInfo } from '@brett-und-blatt/engine';

/**
 * Steckbrief. Klassenspiel nach einer Idee aus der Lehrerwelt (Einer gegen alle): eigene Regeln, eigener Code,
 * keine fremden Inhalte (Plan: docs/spiele/einer-gegen-alle.md, #1768).
 */
export const meta: GameInfo = {
  id: 'einer-gegen-alle',
  name: 'Einer gegen die Klasse',
  description: 'Ein Kind am Beamer spielt gegen alle Handys der Klasse: Erst antwortet die Klasse verdeckt, dann der Herausforderer – mit zwei Jokern. Fragen aus jedem Lernpaket.',
  emoji: '🎯',
  players: { min: 2, max: 40 },
  modes: ['solo', 'hotseat', 'online'],
  patterns: ['simultaneous', 'hidden'],
  hiddenInformation: true,
  privateViews: true,
  ruleVersion: 1,
  // „Zug zurück“ nach der Auflösung wäre ein Blick auf die Lösung.
  noUndo: true,
  // Fragen mit vier Antworten aus dem Lernen-Hub; ohne eigenen Stoff kommen sie aus dem Kompendium.
  learn: { kinds: ['choice'], min: 12 },
  howToPlay: [
    'Platz 1 ist der Herausforderer, alle anderen sind die Klasse. Jede Runde gibt es eine Frage mit vier Antworten.',
    'Zuerst antwortet die Klasse gleichzeitig und verdeckt. Dann antwortet der Herausforderer und sieht dabei nicht, was die Klasse gewählt hat.',
    'Klasse: Jede richtige Antwort bringt 1 Punkt in den gemeinsamen Topf. Wer in der Runde davor falsch lag, ist in der Aufholrunde: Seine richtige Antwort zählt doppelt.',
    'Herausforderer: Richtig bringt so viele Punkte, wie die Klasse Kinder hat, plus 1 für jede falsche Klassenantwort. Falsch gibt 0 Punkte.',
    'Joker (je einmal): „Klasse fragen“ zeigt, wie sich die Klasse verteilt, „50:50“ streicht zwei falsche Antworten. Joker kosten Punkte: Jeder halbiert die Grundpunkte (die Klassengröße), die der Herausforderer bei einer richtigen Antwort bekommt.',
    'Nach der Auflösung zeigt eine Grafik, wie die Klasse geantwortet hat – ohne Namen. Wer nach allen Runden mehr Punkte hat, Klasse oder Herausforderer, gewinnt.',
  ],
};
