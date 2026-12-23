import type { GameInfo } from '@brett-und-blatt/engine';

/** Steckbrief des Spiels; die Plattform liest ihn für das Menü, ohne das ganze Spiel zu laden. */
export const meta: GameInfo = {
  id: 'tafelrunde',
  name: 'Tafelrunde',
  description:
    'Sammle Figuren aus Schach, Karten, Würfeln, Enten und Bauklötzen, bilde Bündnisse und stell sie auf. Den Schneeball-Wettstreit tragen sie allein aus – wer zuletzt noch Mut hat, gewinnt.',
  emoji: '🏰',
  players: { min: 2, max: 8 },
  modes: ['solo', 'hotseat', 'online'],
  patterns: ['hidden', 'simultaneous'],
  hiddenInformation: true,
  hints: true,
  noUndo: true,
  ruleVersion: 1,
  ranking: true,
  // Eigener Lernstoff (Option `lern`): je Runde eine Auswahlfrage, richtig gibt eine Mutschel.
  learn: { kinds: ['choice'], min: 8 },
  howToPlay: [
    'Wähle zuerst einen Spielleiter. Jeder hat eine eigene Kraft, die die ganze Partie gilt.',
    'In jeder Runde planen alle gleichzeitig: Kaufe im Laden Figuren und stell sie auf dein Feld. Deine Stufe bestimmt, wie viele aufs Feld dürfen.',
    'Drei gleiche Figuren werden von selbst zu einer mit 2 Sternen, drei davon zu einer mit 3 Sternen.',
    'Jede Figur gehört zu einer Spielart und einer Zunft. Ab 2 und ab 4 Figuren einer Gruppe auf dem Feld hilft dir ihr Bündnis; gleiche Figuren zählen nur einmal.',
    'Dann werfen die Figuren von allein mit Schneebällen. Wer keine Trockenheit mehr hat, ist nass und setzt aus. Die Seite, die trocken bleibt, gewinnt.',
    'Wer verliert, büßt Mut ein – mehr in späteren Runden und je mehr Gegner trocken blieben. Bei 0 Mut scheidest du aus.',
    'Jede Runde gibt es Mutscheln, dazu 1 extra je 10 gesparte (höchstens 5) und etwas für Siege und Serien. Damit kaufst du Figuren, neue Läden oder Erfahrung für die nächste Stufe.',
    'Die ersten drei Runden gehen gegen Schneefiguren: Wer gewinnt, bekommt eine Ausrüstung.',
    'Vor Runde 6, 12, 18 und so weiter kommt das Karussell: In der Mitte liegen Figuren mit je einer Ausrüstung. Wer am wenigsten Mut hat, nimmt zuerst.',
    'Vor Runde 4, 9 und 15 wählt jeder eine von drei Verstärkungen. Sie gilt den Rest der Partie.',
    'Mit Lernstoff (wählbar beim Anlegen) gibt es beim Planen je Runde eine Frage: Richtig bringt 1 Mutschel, falsch kostet nichts.',
    'Wer als Letzter übrig ist, gewinnt.',
    'Kurzmodus (beim Anlegen wählbar, etwa 10 Minuten): eine Spielart und die Gaukler fehlen (20 statt 30 Figuren), alle starten mit 50 Mut, verlieren schneller, bekommen mehr Mutscheln und Erfahrung. Karussell vor Runde 4, 8, 12, Verstärkungen vor 3, 7, 11, nur zwei Runden gegen Schneefiguren.',
    'Rangliste: Jede normale Partie ab Runde 4 gibt Punkte – so viele, wie am Tisch sitzen, weniger dein Platz plus 1. Zu acht bekommt der Sieger 8, der Letzte 1. Kurzpartien zählen nicht.',
  ],
};
