import type { GameInfo } from '@brett-und-blatt/engine';

/** Steckbrief der Schatzleiter (#764). Konzept: `docs/spiele/schatzleiter.md`. */
export const meta: GameInfo = {
  id: 'treasure-ladder',
  name: 'Die Schatzleiter',
  description: '15 Fragen, immer schwerer, bis zur Million Goldtaler. Mit Jokern – und der Frage: weiter oder aussteigen?',
  emoji: '🪜',
  players: { min: 1, max: 1 },
  modes: ['solo'],
  patterns: ['hidden'],
  hiddenInformation: true,
  privateViews: false,
  ruleVersion: 1,
  // Kein „Zug zurück“: Wer die Auflösung gesehen hat, könnte sonst eine falsche Antwort zurücknehmen.
  noUndo: true,
  ratedAfter: { ms: 20_000, moves: 3 },
  // Eigener Lernstoff über die Option `lern` (#793).
  learn: { kinds: ['choice'], min: 15 },
  howToPlay: [
    'Beantworte 15 Fragen mit je vier Antworten. Jede Stufe ist mehr Goldtaler wert und etwas schwerer.',
    'Eine falsche Antwort wirft dich auf die letzte Sicherheitsstufe zurück (500 und 16.000 Taler).',
    'Vor jeder Antwort darfst du aussteigen und behältst, was du schon erreicht hast.',
    'Joker, je einmal: Halbe-Halbe nimmt zwei falsche Antworten weg, das Publikum stimmt ab, der Ratgeber sagt seine Meinung.',
    'Risiko-Variante: zusätzlich „Frage tauschen“, dafür nur eine Sicherheitsstufe bei 500 Talern.',
  ],
};
