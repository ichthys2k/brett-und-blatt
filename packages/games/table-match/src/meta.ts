import type { GameInfo } from '@brett-und-blatt/engine';

export const meta: GameInfo = {
  id: 'table-match',
  name: 'Tischpartie',
  description: 'Ihr spielt am echten Tisch und haltet hier fest, wer gewonnen hat. Oder die Münze entscheidet. Mit Würfeln, Sanduhr, Punktezettel und weiteren Helfern, wenn ihr wollt.',
  emoji: '🪑',
  players: { min: 2, max: 8 },
  modes: ['hotseat', 'online'],
  patterns: ['simultaneous'],
  hiddenInformation: false,
  noUndo: true,
  ruleVersion: 1,
  ratedAfter: { ms: 600_000, moves: 4 },
  howToPlay: [
    'Spielt am echten Tisch, was ihr wollt.',
    'Danach tippt jemand an, wer gewonnen hat (oder Unentschieden). Alle anderen müssen zustimmen.',
    'Statt zu spielen, könnt ihr auch gemeinsam die Münze werfen: Dann entscheidet der Zufall.',
    'Fehlt euch etwas am Tisch? Beim Einrichten lassen sich Würfel, Sanduhr, Punktezettel, Lebenspunkte, Münze, Startspieler, Glücksrad und Reihenfolge einzeln dazuholen. Alle sehen dasselbe.',
    'Punktezettel: Tippt je Runde die Punkte jedes Platzes ein. „Als Sieger vorschlagen“ nimmt, wer vorn liegt; auch dann müssen alle zustimmen.',
    'Lebenspunkte: Jeder Platz beginnt mit dem gewählten Startwert; ±1 und ±5. Bei 0 wird der Platz markiert, scheidet hier aber nicht aus.',
    'Glücksrad: feste Felder (Zahlen, Farben, Buchstaben, Ratespiel-Aufgaben oder Wetter). Reihenfolge: „Weiter“ gibt den nächsten Platz dran und zählt die Runden.',
    'Wer nicht spielen möchte, schenkt den Sieg. Zu zweit gewinnt sofort die andere Person, zu mehreren scheidet ihr aus.',
  ],
};
