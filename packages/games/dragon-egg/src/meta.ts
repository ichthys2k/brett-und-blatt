import type { GameInfo } from '@brett-und-blatt/engine';

/** Steckbrief (#2184): drei Akte, allein, an einem Gerät oder online. */
export const meta: GameInfo = {
  id: 'dragon-egg',
  name: 'Der Weg zum Drachenei',
  description: 'Karten-Abenteuer für 1 bis 4: Gemeinsam bringt ihr Grummelige zum Lachen. Drei Akte bis zum Drachenei.',
  emoji: '🥚',
  players: { min: 1, max: 4 },
  modes: ['solo', 'hotseat', 'online'],
  patterns: ['cooperative', 'simultaneous', 'hidden'],
  hiddenInformation: true,
  // Koop: Die Handkarten aller liegen offen, darum keine Übergabe am Gerät.
  privateViews: false,
  noUndo: true,
  hints: true,
  ruleVersion: 5,
  howToPlay: [
    'Zuerst sucht sich jede und jeder einen Helden aus: Bär, Fuchs, Hase oder Biber. Jeder hat eigene Karten und einen eigenen Vorrat.',
    'Ihr wandert gemeinsam zum Drachenei: Wählt auf der Wegkarte das nächste Feld. Begegnungen, Märchen, Lagerfeuer, Händlerin, Schatz und Prüfung liegen am Weg, ganz oben wartet der Wächter.',
    'Der Lauf hat drei Akte: Eichenhain, Hahnfeld und die Gezeitenbucht. Hinter den ersten beiden Wächtern ruht ihr euch aus, bekommt ein Andenken und eine seltene Karte zur Wahl und geht einen neuen Weg mit neuen Gegenübern.',
    'Gegenüber haben Grummel. Ist er weg, lachen sie und ziehen mit. Schafft ihr das bei allen, habt ihr gewonnen.',
    'Die Zettel über den Gegenübern zeigen, was sie als Nächstes tun und wen es trifft.',
    'Jede Karte kostet Tatendrang. Gelassenheit fängt ab, was euch den Mut nimmt, und hält bis zur nächsten Runde.',
    'Alle spielen gleichzeitig. Erst wenn alle fertig sind, handeln die Gegenüber und jede und jeder zieht neue Karten.',
    'Manche Karten geben den Vorrat aus. Der Bär sammelt Honig aus ungenutztem Tatendrang, der Fuchs Schläue, wenn er Gegenüber kichern lässt, rührt oder ablenkt, der Hase Anlauf mit jeder Karte (nur für diese Runde), der Biber Holz mit jeder Haltung.',
    'Wer keinen Mut mehr hat, setzt aus. Gewinnen die anderen, geht es mit etwas Mut weiter. Sind alle ohne Mut, endet der Lauf.',
    'Nach einer Begegnung gibt es Knappen und eine neue Karte zur Wahl. Am Lagerfeuer ruht ihr euch aus oder verbessert eine Karte.',
    'Im Sammelbuch stehen alle, die du getroffen und zum Lachen gebracht hast, deine Karten und Andenken. Es schaltet nichts frei.',
    'Beim Wochenweg bekommen alle in derselben Kalenderwoche dieselben Wegkarten. Ihr wählt ihn auf diesem Gerät in der Einrichtung; eine Rangliste gibt es nicht.',
    'Ein Lauf allein wird gespeichert: In der Einrichtung kannst du ihn fortsetzen.',
    'Tatendrang „Durch Aufgaben laden“: Jede Runde beginnt mit einem Tatendrang weniger. Bis zu zwei Aufgaben je Runde laden nach, leicht +1, knifflig +2. Falsch kostet nichts, die Aufgabe kommt später wieder. Die Gegenüber sind dabei etwas zäher.',
    'Turm der Eule (Probe für Klasse 5 und 6): Jedes Gegenüber hat für dich eine Grummelzahl. Eine Karte ist eine Rechnung. Nur wenn du das Ergebnis richtig tippst, wirkt sie. Bei 0 zieht das Gegenüber mit.',
    'Im Turm wählt jede Person ihre Klasse. Die Eulenfeder liegt immer bereit und zieht eine kleine Zahl ab. Der Turm wird nicht gespeichert.',
  ],
};
