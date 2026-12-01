import type { GameInfo } from '@brett-und-blatt/engine';

/**
 * Steckbrief des Spiels. Eigene Fassung in der Art von „Trivial Pursuit“ – Name, Brett,
 * Kategorien und alle Fragen sind eigen (Plan: docs/spiele/wissensrad.md, #762).
 */
export const meta: GameInfo = {
  id: 'knowledge-wheel',
  name: 'Wissensrad',
  description: 'Würfle über das Rad, beantworte Fragen aus sechs Wissensgebieten (ab 8 Jahren, Klasse 3–7) und sammle an jeder Ecke ein Stück – die Schlussfrage in der Nabe entscheidet.',
  emoji: '🎡',
  players: { min: 1, max: 6 },
  modes: ['solo', 'hotseat', 'online'],
  patterns: ['open'],
  hiddenInformation: true,
  ruleVersion: 1,
  draft: true,
  // Eigener Lernstoff über die Option `lern` (#793).
  learn: { kinds: ['choice'], min: 12 },
  howToPlay: [
    'Würfle und zieh genau so weit in eine Richtung deiner Wahl; an der Nabe und an den Ecken darfst du abbiegen, aber nicht umkehren.',
    'Beantworte die Frage aus der Farbe deines Felds. Richtig: Du würfelst noch einmal. Falsch: Der Nächste ist dran.',
    'Eine richtige Antwort auf einer Ecke bringt dir das Stück dieser Kategorie. „Nochmal würfeln“-Felder haben keine Frage.',
    'Mit allen Stücken musst du die Nabe genau erreichen. Dort wählen die anderen die Kategorie der Schlussfrage – wer sie richtig beantwortet, gewinnt.',
  ],
};
