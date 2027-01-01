/**
 * Ergebnisse des Benchmarks (`#/benchmark`): App und Spieleserver nutzen dieselbe Prüfung. Ein Ergebnis enthält nur
 * technische Messwerte und Angaben zum Gerätetyp, nie Namen, Pass oder eine Geräte-Kennung. Was nicht in dieses Format
 * passt, wird verworfen; die wenigen Texte dürfen nur unauffällige Zeichen enthalten.
 */

export const BENCH_BODY_MAX = 8000;
/** So viele Läufe und so lange behält der Server. */
export const BENCH_KEEP = 300;
export const BENCH_KEEP_DAYS = 90;

export const BENCH_STATIONS = ['bibliothek', 'stadt', 'weit', 'flug', 'fabrik', 'tisch', 'stadt-warm',
  // Die neue Stadt Mutschelbach (`stadt=neu`); die Stationen ohne „neu“ messen die alte.
  'stadt-neu', 'weit-neu', 'flug-neu', 'stadt-neu-warm',
  // Vergleichsmessung für langsame Geräte.
  'stadt-neu-klein', 'stadt-neu-flach', 'stadt-neu-leer',
  'stadt-klein', 'stadt-flach', 'stadt-leer', 'tisch-klein', 'tisch-flach', 'tisch-leer'] as const;
export type BenchStation = (typeof BENCH_STATIONS)[number];

export const BENCH_KINDS = ['handy', 'tablet', 'rechner'] as const;

export interface BenchStationResult {
  id: BenchStation;
  /** Ohne Werte, wenn die Station nicht gestartet ist. */
  ok: boolean;
  /** Vom Aufruf bis zum ersten fertigen Bild (ms). */
  loadMs: number;
  fps: number;
  /** 95-%- und längste Bildzeit (ms). */
  p95: number;
  worst: number;
  frames: number;
  /** Zeichenwerte der 3D-Ansicht; 0 ohne 3D, `stufe` −1. */
  calls: number;
  triangles: number;
  stufe: number;
  dpr: number;
}

export interface BenchReport {
  v: 1;
  /** Vier Zeichen je Lauf, zum Wiederfinden; keine Geräte-Kennung. */
  run: string;
  /** Kurzform des Commits. */
  version: string;
  kind: (typeof BENCH_KINDS)[number];
  browser: string;
  model: string;
  gpu: string;
  screen: [number, number];
  view: [number, number];
  dpr: number;
  cores: number;
  /** Arbeitsspeicher laut Browser in GB, 0 = unbekannt. */
  memory: number;
  /** Bildwiederholrate des Bildschirms in Ruhe. */
  refresh: number;
  /** Rechenkern: Millisekunden je Spielsekunde. */
  computeLarge: number;
  computeWild: number;
  /** `true`, wenn die App während der Messung im Hintergrund war. */
  hidden: boolean;
  stations: BenchStationResult[];
}

export const BENCH_RUN = /^[A-HJ-NP-Z2-9]{4}$/;
const VERSION = /^(?:dev|[0-9a-f]{7})$/;

/** Nur Buchstaben, Ziffern und die Zeichen, die in Browser-, Modell- und Grafiknamen vorkommen. */
export const benchText = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.replace(/[^A-Za-z0-9 .,_()/+-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '';

const num = (value: unknown, max: number): number | null => (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max ? Math.round(value * 100) / 100 : null);

const size = (value: unknown): [number, number] | null => {
  if (!Array.isArray(value) || value.length !== 2) return null;
  const w = num(value[0], 20_000);
  const h = num(value[1], 20_000);
  return w === null || h === null ? null : [w, h];
};

const STATION_NUMBERS = { loadMs: 600_000, fps: 1000, p95: 100_000, worst: 100_000, frames: 1_000_000, calls: 1_000_000, triangles: 100_000_000, dpr: 8 } as const;

function station(value: unknown): BenchStationResult | null {
  if (typeof value !== 'object' || value === null) return null;
  const s = value as Record<string, unknown>;
  if (!(BENCH_STATIONS as readonly unknown[]).includes(s.id) || typeof s.ok !== 'boolean') return null;
  const stufe = s.stufe === -1 ? -1 : num(s.stufe, 4);
  const out: Record<string, number> = {};
  for (const [key, max] of Object.entries(STATION_NUMBERS)) {
    const n = num(s[key], max);
    if (n === null) return null;
    out[key] = n;
  }
  if (stufe === null) return null;
  return { id: s.id as BenchStation, ok: s.ok, stufe, ...(out as Record<keyof typeof STATION_NUMBERS, number>) };
}

/** Prüft ein Ergebnis und baut es neu aus den bekannten Feldern zusammen; sonst null. */
export function parseBenchReport(value: unknown): BenchReport | null {
  if (typeof value !== 'object' || value === null) return null;
  const r = value as Record<string, unknown>;
  if (r.v !== 1 || typeof r.run !== 'string' || !BENCH_RUN.test(r.run) || typeof r.version !== 'string' || !VERSION.test(r.version)) return null;
  if (!(BENCH_KINDS as readonly unknown[]).includes(r.kind) || typeof r.hidden !== 'boolean') return null;
  if (!Array.isArray(r.stations) || r.stations.length > BENCH_STATIONS.length) return null;
  const stations = r.stations.map(station);
  const screen = size(r.screen);
  const view = size(r.view);
  const [dpr, cores, memory, refresh, computeLarge, computeWild] = [num(r.dpr, 8), num(r.cores, 1024), num(r.memory, 1024), num(r.refresh, 1000), num(r.computeLarge, 100_000), num(r.computeWild, 100_000)];
  if (!screen || !view || stations.includes(null) || dpr === null || cores === null || memory === null || refresh === null || computeLarge === null || computeWild === null) return null;
  return {
    v: 1,
    run: r.run,
    version: r.version,
    kind: r.kind as BenchReport['kind'],
    browser: benchText(r.browser, 60),
    model: benchText(r.model, 40),
    gpu: benchText(r.gpu, 120),
    screen,
    view,
    dpr,
    cores,
    memory,
    refresh,
    computeLarge,
    computeWild,
    hidden: r.hidden,
    stations: stations as BenchStationResult[],
  };
}
