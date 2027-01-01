/*
 * Reine Teile des Benchmarks (`#/benchmark`): Stationen, Kennzahlen aus Bildzeiten und die Zeilen der Ergebnisseite.
 * Ohne React und DOM, damit es sich testen lässt.
 */
import type { BenchReport, BenchStation, BenchStationResult } from '@brett-und-blatt/online';

export interface Station {
  id: BenchStation;
  title: string;
  /** Adresse in der App, mit `bench=…`. */
  hash: string;
  /** Braucht die 3D-Ansicht: gemessen wird erst, wenn sie zeichnet. */
  threeD: boolean;
  /** Die Seite während der Messung auf und ab rollen. */
  scroll?: true;
}

type Stadt = 'alt' | 'neu';

/*
 * Mutschelbach in beiden Fassungen. Die Adresse nennt die Stadt immer ausdrücklich, damit die Messung nicht davon abhängt,
 * welche gerade ohne Zusatz geladen wird.
 */
const stadt = (id: BenchStation, title: string, welche: Stadt, bench: '1' | 'weit' | 'flug'): Station => ({
  id,
  title,
  hash: `#/welt/mutschelbach?allein=1&bench=${bench}&stadt=${welche}`,
  threeD: true,
});

/** Feste Reihenfolge, damit Läufe vergleichbar sind; die neue Stadt kommt am Ende noch einmal (Wärme). */
export const STATIONS: readonly Station[] = [
  { id: 'bibliothek', title: 'Spieleliste', hash: '#/einzelspieler?bench=1', threeD: false, scroll: true },
  stadt('stadt', 'Alte Stadt', 'alt', '1'),
  stadt('stadt-neu', 'Neue Stadt', 'neu', '1'),
  stadt('weit', 'Alte Stadt von oben', 'alt', 'weit'),
  stadt('weit-neu', 'Neue Stadt von oben', 'neu', 'weit'),
  stadt('flug', 'Greifenflug aus der alten Stadt', 'alt', 'flug'),
  stadt('flug-neu', 'Greifenflug aus der neuen Stadt', 'neu', 'flug'),
  { id: 'fabrik', title: 'Große Fabrik', hash: '#/fabrik-gelaende?fabrik=gross&bench=1', threeD: true },
  { id: 'tisch', title: '3D-Spieltisch', hash: '#/kulissen?bench=1', threeD: true },
  stadt('stadt-neu-warm', 'Neue Stadt, noch einmal', 'neu', '1'),
];

const variants = (id: 'tisch' | 'stadt-neu'): Station[] => {
  const base = STATIONS.find((s) => s.id === id)!;
  return (
    [
      ['klein', 'wenig Bildpunkte'],
      ['flach', 'ohne Licht und Stoffe'],
      ['leer', 'ohne Szene'],
    ] as const
  ).map(([ohne, label]) => ({ ...base, id: `${id}-${ohne}`, title: `${base.title}, ${label}`, hash: `${base.hash}&ohne=${ohne}` }));
};

/** Vergleichsmessung für langsame Geräte: Spieltisch und neue Stadt je einmal ganz und dreimal mit weniger Arbeit. */
export const DIAGNOSIS: readonly Station[] = [STATIONS.find((s) => s.id === 'tisch')!, ...variants('tisch'), STATIONS.find((s) => s.id === 'stadt-neu')!, ...variants('stadt-neu')];

const titleOf = (id: BenchStation) => [...STATIONS, ...DIAGNOSIS].find((s) => s.id === id)!.title;

export const SETTLE_MS = 6000;
export const MEASURE_MS = 20_000;
export const LOAD_LIMIT_MS = 90_000;

export const emptyResult = (id: BenchStation, loadMs = 0): BenchStationResult => ({ id, ok: false, loadMs, fps: 0, p95: 0, worst: 0, frames: 0, calls: 0, triangles: 0, stufe: -1, dpr: 0 });

/** Kennzahlen aus den Abständen zwischen den Bildern (ms). */
export function frameNumbers(times: readonly number[]): Pick<BenchStationResult, 'fps' | 'p95' | 'worst' | 'frames'> {
  const sorted = [...times].sort((a, b) => a - b);
  const total = sorted.reduce((sum, t) => sum + t, 0);
  return {
    fps: total > 0 ? (1000 * sorted.length) / total : 0,
    p95: sorted[Math.max(0, Math.ceil(sorted.length * 0.95) - 1)] ?? 0,
    worst: sorted[sorted.length - 1] ?? 0,
    frames: sorted.length,
  };
}

const RUN_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const runCode = (random: () => number = Math.random): string => Array.from({ length: 4 }, () => RUN_LETTERS[Math.floor(random() * RUN_LETTERS.length)]).join('');

export { titleOf };

const num = (value: number, digits = 0) => value.toLocaleString('de-DE', { maximumFractionDigits: digits, minimumFractionDigits: digits });

export function stationLine(r: BenchStationResult): string {
  if (!r.ok) return 'nicht gestartet';
  const draw = r.calls ? ` · ${num(r.calls)} Aufrufe · ${num(r.triangles / 1000)}k Dreiecke · Stufe ${r.stufe + 1}` : '';
  return `${num(r.fps, 1)} Bilder/s · 95 %: ${num(r.p95)} ms · Laden ${num(r.loadMs / 1000, 1)} s${draw}`;
}

export function reportText(report: BenchReport): string {
  return [
    `Benchmark ${report.run} (${report.version})`,
    `${report.kind}, ${report.browser}${report.model ? `, ${report.model}` : ''}`,
    `${report.gpu || 'Grafik unbekannt'}, ${report.cores} Kerne${report.memory ? `, ${report.memory} GB` : ''}, ${report.view[0]} × ${report.view[1]} @ ${report.dpr}`,
    `Rechnen: groß ${num(report.computeLarge, 2)} ms, wild ${num(report.computeWild, 2)} ms je Spielsekunde`,
    ...report.stations.map((s) => `${titleOf(s.id)}: ${stationLine(s)}`),
    ...(report.hidden ? ['Die App war zwischendurch im Hintergrund.'] : []),
  ].join('\n');
}
