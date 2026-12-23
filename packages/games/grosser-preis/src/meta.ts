import type { GameInfo } from '@brett-und-blatt/engine';

/**
 * Steckbrief. Klassische Quizshow mit Tafel aus Kategorien und Punktwerten (Plan: docs/spiele/grosser-preis.md, #2297).
 * Platz 1 ist die Leitung und spielt nicht mit; weitere Plätze gehören reihum zu den Teams.
 */
export const meta: GameInfo = {
  id: 'grosser-preis',
  name: 'Der große Preis',
  description: 'Quizshow für die Klasse: Teams wählen Felder auf der Tafel, die Leitung zeigt Frage und Lösung am Beamer und vergibt die Punkte. Fragen aus jedem Lernpaket oder von eigenen Tafeln.',
  emoji: '💰',
  players: { min: 1, max: 40 },
  modes: ['solo', 'hotseat', 'online'],
  patterns: ['hidden'],
  hiddenInformation: true,
  privateViews: true,
  ruleVersion: 1,
  // „Zug zurück“ nach der Auflösung wäre ein Blick auf die Lösung; Punkte korrigiert die Leitung von Hand.
  noUndo: true,
  // Platz 1 ist die Leitung: Online sitzt dort die Raumleitung (Lösungen nur für sie).
  hostSeat: true,
  // Die Zugliste enthält, was Kinder getippt haben.
  noReplay: true,
  teams: { count: 2, names: ['Team Rot', 'Team Blau', 'Team Grün', 'Team Gelb'], countOption: 'teamCount', when: { option: 'mode', value: 'show' } },
  learn: { kinds: ['choice'], min: 15 },
  howToPlay: [
    'Platz 1 ist die Leitung: Sie bedient das Gerät am Beamer und spielt nicht mit. Zwei bis vier Teams treten an.',
    'Mit Handys: Die Leitung öffnet einen Raum, die Kinder treten über Code oder QR-Code mit ihrem Profil bei und wählen in der Lobby ihr Team. „Am Fernseher zeigen“ bringt Tafel und Frage groß an die Wand, ohne Lösungen.',
    'Das Team, das an der Reihe ist, nennt Kategorie und Punktwert. Die Leitung öffnet das Feld.',
    'Mündlich: „Lösung zeigen“ und die Punkte an ein Team, mehrere (zu gleichen Teilen) oder niemanden geben.',
    'An den Handys: Auswahl, Tippen oder Schätzen. Bei Auswahl und Tippen bekommt jedes Team den Anteil seiner richtigen Antworten; beim Schätzen gewinnt das Team, dessen mittlere Schätzung am nächsten liegt. Die Leitung kann vor „Punkte übernehmen“ alles ändern.',
    'Reihenfolge-Fragen: Drei bis sechs Teile liegen gemischt da. Mündlich sagt das Team die Reihenfolge; an den Handys tippt man die Teile nacheinander an (nochmal antippen nimmt einen wieder heraus) und gibt ab. Richtig ist nur die ganze Reihenfolge.',
    'Buzzer: Je Team zählt der erste Druck. Die Leitung wertet „Richtig“ (volle Punkte) oder „Falsch“ (das Team ist raus, die anderen dürfen weiter buzzern).',
    'Getippte Antworten sieht nur die Leitung; wo es freigeschaltet ist, kann sie einzelne ohne Namen an die Wand bringen. Schätzzahlen darf sie immer zeigen. Falsche Antworten kosten nichts.',
    'Battle Royale (Modus, nur mit Handys ab zwei Mitspielern): Jedes Kind spielt für sich und hat Leben. Die Fragen laufen von selbst; eine falsche oder fehlende Antwort kostet ein Leben. Beim Schätzen verliert nur, wer am weitesten daneben liegt, und wer nicht antwortet. Würden alle Übrigen ihr letztes Leben verlieren, verliert keiner. Wer ausscheidet, schaut weiter zu. Es gewinnt, wer als Letztes übrig ist oder am Ende die meisten Leben hat.',
    'Quizshow: Hinter manchen Feldern steckt ein Joker: Ohne Frage bekommt das Team an der Reihe die Punkte.',
    'Eigene Tafeln: Unter „Eigene Tafeln“ (in der Einrichtung) baut die Lehrkraft Kategorien mit Fragen und Werten von 20 bis 100, teilt sie als Datei oder Code und liest JSON-Kataloge ein. Die Tafeln bleiben auf dem Gerät. Joker-Felder stehen dort, wo man sie setzt.',
    'Bild, Ton und Video: In eigenen Tafeln kann jedes Feld eine Datei bekommen. Sie bleibt auf dem Gerät, auf dem die Tafel liegt, und wird nur dort gezeigt oder abgespielt (Ton und Video erst auf Knopfdruck); die Handys zeigen „Bild/Ton läuft am Gerät der Leitung“. Beim Teilen gehen die Dateien nicht mit. Bei „Stelle im Bild zeigen“ setzt man im Editor eine Markierung, die erst mit der Lösung erscheint; geantwortet wird mündlich oder über den Buzzer. Im Battle Royale fallen Felder mit Dateien weg.',
    'Aktionsfelder: Statt einer Frage kommt ein kleines Spiel für alle Teams (z. B. Pantomime, Montagsmaler, Kopfrechnen), ganz ohne Handys. Die Wand zeigt Titel, Material und Regeln; die Leitung startet den Countdown („Start“, „Pause“, „Neu“), führt mit „+“ und „−“ die Strichliste und gibt danach die Punkte an ein Team, mehrere oder keines. Begriffe dazu öffnet nur die Leitung – am Beamer-Gerät vorher die Wand dunkel schalten oder einfrieren. Sie kommen in eigene Tafeln (auch als eigene Aktion, mit Stoppuhr) oder über die Option „Aktionsfelder“ zufällig dazu; im Battle Royale gibt es keine.',
    'Unter „Korrigieren“ lassen sich Punkte um 10 ändern und das Team an der Reihe wählen. Das Spiel endet, wenn alle Felder gespielt sind oder die Leitung es beendet.',
  ],
};
