/*
 * Mathe-Spiele im Lernen-Hub (#1131): je Thema der Klassen 5–7 die passenden Spiele mit Voreinstellungen. Diese Spiele erzeugen ihre
 * Aufgaben selbst und brauchen keinen Stapel. Die Voreinstellungen gehen als Optionen in die Einrichtung (`paths.setup`); jede Option
 * muss es im Spiel geben (`apps/web/test/mathTopics.test.ts`).
 */

export interface MathGamePreset {
  gameId: string;
  /** Kurz, was das Spiel bei diesem Thema übt. */
  label: string;
  options: Readonly<Record<string, string>>;
}

export interface MathTopic {
  id: string;
  name: string;
  /** Klassenstufen, in denen das Thema meist vorkommt. */
  grades: string;
  games: readonly MathGamePreset[];
}

export const MATH_TOPICS: readonly MathTopic[] = [
  {
    id: 'grundrechenarten',
    name: 'Grundrechenarten und Kopfrechnen',
    grades: '5',
    games: [
      { gameId: 'duck-rally', label: 'Wettrennen mit +, −, ·, :', options: { topic: 'basic', difficulty: 'medium' } },
      { gameId: 'number-wall', label: 'Rechenmauer mit natürlichen Zahlen', options: { numbers: 'natural' } },
      { gameId: 'target-number', label: 'Zielzahl bis 100', options: { mode: 'target100', ops: 'all' } },
    ],
  },
  {
    id: 'teilbarkeit',
    name: 'Teiler, Vielfache und Primzahlen',
    grades: '5–6',
    games: [
      { gameId: 'factor-grid', label: 'Teiler-Duell (Steuereintreiber)', options: { variant: 'taxman', gridSize: '30' } },
      { gameId: 'factor-grid', label: 'Teiler & Vielfache als Kette', options: { variant: 'chain', gridSize: '30' } },
      { gameId: 'duck-rally', label: 'Prozente und Primzahlen', options: { topic: 'percentPrime', difficulty: 'easy' } },
    ],
  },
  {
    id: 'brueche',
    name: 'Brüche: vergleichen und ordnen',
    grades: '6',
    games: [{ gameId: 'timeline', label: 'Zahlenstrahl: Zahlen der Größe nach ordnen', options: { pack: 'zahlen' } }],
  },
  {
    id: 'bruchrechnen',
    name: 'Rechnen mit Brüchen',
    grades: '6',
    games: [
      { gameId: 'duck-rally', label: 'Bruchrechnen leicht (gleiche Nenner)', options: { topic: 'fractions', difficulty: 'easy' } },
      { gameId: 'duck-rally', label: 'Bruchrechnen mit Hauptnenner', options: { topic: 'fractions', difficulty: 'medium' } },
    ],
  },
  {
    id: 'dezimalzahlen',
    name: 'Dezimalzahlen und Prozente',
    grades: '6',
    games: [
      { gameId: 'number-wall', label: 'Rechenmauer mit Dezimalzahlen', options: { numbers: 'decimals' } },
      { gameId: 'timeline', label: 'Zahlenstrahl: Bruch, Dezimalzahl, Prozent', options: { pack: 'zahlen' } },
      { gameId: 'duck-rally', label: 'Prozente und Primzahlen', options: { topic: 'percentPrime', difficulty: 'medium' } },
    ],
  },
  {
    id: 'einmaleins',
    name: 'Einmaleins und Teilen',
    grades: '5',
    games: [
      { gameId: 'duck-rally', label: 'Einmaleins und Teilen', options: { topic: 'mulDiv', difficulty: 'easy' } },
      { gameId: 'number-wall', label: 'Einmaleins-Mauer', options: { numbers: 'products' } },
      { gameId: 'target-number', label: 'Klassisch 24', options: { mode: 'classic24', ops: 'all' } },
    ],
  },
  {
    id: 'daten',
    name: 'Daten, Häufigkeit und Diagramme',
    grades: '6',
    games: [{ gameId: 'majority', label: 'Mehrheitsfrage mit Klassendaten (Strichliste, Tabelle, Diagramm)', options: { pack: 'schule' } }],
  },
  {
    id: 'rationale-zahlen',
    name: 'Negative und rationale Zahlen',
    grades: '6–7',
    games: [
      { gameId: 'number-wall', label: 'Rechenmauer mit Minuszahlen', options: { numbers: 'integers' } },
      { gameId: 'timeline', label: 'Zahlenstrahl mit negativen Zahlen', options: { pack: 'zahlen' } },
    ],
  },
  {
    id: 'gleichungen',
    name: 'Gleichungen und Terme',
    grades: '7',
    games: [
      { gameId: 'duck-rally', label: 'Gleichungen: x bestimmen', options: { topic: 'algebra', difficulty: 'medium' } },
      { gameId: 'target-number', label: 'Große Zielzahl bis 500', options: { mode: 'target500', ops: 'all' } },
    ],
  },
];

/** Das offizielle Paket, an dessen Vorlagen die Mathe-Spiele ihren Lernstand melden. */
export const MATH_ARTS_PACK = 'mathe/aufgabenarten';
