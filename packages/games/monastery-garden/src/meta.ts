import type { GameInfo } from '@brett-und-blatt/engine';

/** Steckbrief des Klostergartens (#1015, Konzept `docs/spiele/klostergarten.md`). */
export const meta: GameInfo = {
  id: 'monastery-garden',
  name: 'Klostergarten',
  description:
    'Legespiel im Klostergarten: Säe zur richtigen Jahreszeit, pflanze gute Nachbarn und ziehe Kreuzungen – wie Gregor Mendel im Klostergarten. Die Pflanzen landen im Album deines Hofs in Mutschelbach.',
  emoji: '🌱',
  players: { min: 1, max: 4 },
  modes: ['solo', 'hotseat', 'online'],
  patterns: ['open'],
  hiddenInformation: true,
  privateViews: false,
  hints: true,
  ruleVersion: 1,
  daily: { seats: 1, better: 'higher', unit: 'Punkte', ignore: ['helper'] },
  ratedAfter: { ms: 60_000, moves: 6 },
  howToPlay: [
    'Ein Gartenjahr hat drei Jahreszeiten: Frühling, Sommer, Herbst. In jeder legst du sechs Beet-Plättchen aus dem Saatgutmarkt in deinen Garten (5 × 5 Felder, in der Mitte der Brunnen).',
    'Säe zur richtigen Zeit: Was in seiner Saatzeit gelegt wird, wächst an (grünes Zeichen) und bringt in seiner Erntezeit Punkte. Außerhalb der Saatzeit bleibt eine Pflanze kümmerlich und bringt keine Ernte.',
    'Kreuzen: Einmal je Jahreszeit darfst du vor dem Legen auf ein freies Feld eine Kreuzung setzen, an das zwei verschiedene angewachsene Grundpflanzen grenzen. Die Kreuzung erbt den Wuchs vom einen und die Gabe vom anderen Elternteil.',
    'Gute Nachbarn: Honigblume neben Frucht, Weizen in Reihen und alles am Brunnen bringen Punkte; Kürbis neben Kürbis und Salzkraut im Schatten der Apfelbäume kosten welche.',
    'Wer einen Klosterauftrag zuerst erfüllt, bekommt 5 Punkte, später 2. Nach der Herbsternte zählen Nachbarn, neue Kreuzungen und junge Apfelbäume. Die meisten Punkte gewinnen.',
  ],
};
