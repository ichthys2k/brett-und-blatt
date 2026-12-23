import type { GameInfo } from '@brett-und-blatt/engine';

/**
 * Steckbrief. Klassische Quizshow mit Tafel aus Kategorien und Punktwerten (Plan: docs/spiele/grosser-preis.md, #2297).
 * Platz 1 ist die Leitung und spielt nicht mit; weitere Plätze gehören reihum zu den Teams.
 */
export const meta: GameInfo = {
  id: 'grosser-preis',
  name: 'Der große Preis',
  description: 'Quizshow für die Klasse: Teams wählen Felder auf der Tafel, die Leitung zeigt Frage und Lösung am Beamer und vergibt die Punkte. Fragen aus jedem Lernpaket.',
  emoji: '💰',
  players: { min: 1, max: 40 },
  modes: ['solo', 'hotseat', 'online'],
  patterns: ['hidden'],
  hiddenInformation: true,
  privateViews: true,
  ruleVersion: 1,
  // „Zug zurück“ nach der Auflösung wäre ein Blick auf die Lösung; Punkte korrigiert die Leitung von Hand.
  noUndo: true,
  learn: { kinds: ['choice'], min: 15 },
  howToPlay: [
    'Platz 1 ist die Leitung: Sie bedient das Gerät am Beamer und spielt nicht mit. Die Klasse bildet zwei bis vier Teams und antwortet mündlich.',
    'Das Team, das an der Reihe ist, nennt Kategorie und Punktwert. Die Leitung öffnet das Feld, die Frage erscheint groß.',
    'Nach der Antwort tippt die Leitung „Lösung zeigen“ und gibt die Punkte an ein Team, teilt sie auf mehrere auf (gleich viel für jedes) oder gibt sie niemandem. Falsche Antworten kosten nichts.',
    'Danach ist das nächste Team dran. „Abbrechen“ schließt ein Feld, ohne dass die Reihe weitergeht; das Feld bleibt offen.',
    'Hinter manchen Feldern steckt ein Joker: Ohne Frage bekommt das Team an der Reihe die Punkte.',
    'Unter „Korrigieren“ lassen sich Punkte um 10 ändern und das Team an der Reihe wählen. Das Spiel endet, wenn alle Felder gespielt sind oder die Leitung es beendet.',
  ],
};
