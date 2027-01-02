import type { GameInfo } from '@brett-und-blatt/engine';

export const meta: GameInfo = {
  id: 'table-match',
  name: 'Tischpartie',
  description: 'Ihr spielt am echten Tisch und haltet hier fest, wer gewonnen hat. Oder die Münze entscheidet. Mit Würfeln, Sanduhr und Punktezettel, wenn ihr wollt.',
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
    'Fehlt euch etwas am Tisch? Beim Einrichten lassen sich Würfel, Sanduhr und Punktezettel dazuholen. Alle sehen denselben Wurf, dieselbe Uhr und dieselben Punkte.',
    'Punktezettel: Tippt je Runde die Punkte jedes Platzes ein. „Als Sieger vorschlagen“ nimmt, wer vorn liegt; auch dann müssen alle zustimmen.',
    'Wer nicht spielen möchte, schenkt den Sieg. Zu zweit gewinnt sofort die andere Person, zu mehreren scheidet ihr aus.',
  ],
};
