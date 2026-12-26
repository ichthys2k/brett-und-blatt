import type { GameInfo } from '@brett-und-blatt/engine';

export const meta: GameInfo = {
  id: 'table-match',
  name: 'Tischpartie',
  description: 'Ihr spielt am echten Tisch und haltet hier fest, wer gewonnen hat. Oder die Münze entscheidet.',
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
    'Wer nicht spielen möchte, schenkt den Sieg. Zu zweit gewinnt sofort die andere Person, zu mehreren scheidet ihr aus.',
  ],
};
