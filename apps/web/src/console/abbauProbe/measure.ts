/*
 * Auswertung der Abbau-Probe: Bilder je Sekunde über zehn Minuten. Bestanden ist sie, wenn kein Abschnitt von zehn Sekunden
 * unter 30 Bilder je Sekunde fällt. Ohne React, three und DOM.
 */
export const RUN_SECONDS = 600;
export const TARGET_FPS = 30;
/** Spielraum für Geräte, die genau 30 Bilder zeigen und 29,9 melden. */
const TOLERANCE = 0.5;
const WINDOW = 10;

/** Werte einer Sekunde. */
export interface Second {
  fps: number;
  /** Längste Zeit zwischen zwei Bildern in ms. */
  longest: number;
  /** Rechenzeit je Bild (Rutschen, Bagger, Netz) in ms: Mittel und Spitze. */
  compute: number;
  computePeak: number;
  triangles: number;
  drawCalls: number;
}

/** Sammelt Bilder und gibt nach jeder vollen Sekunde einen Wert heraus. */
export class SecondMeter {
  private elapsed = 0;
  private frames = 0;
  private longest = 0;
  private compute = 0;
  private peak = 0;

  add(dt: number, compute: number, triangles: number, drawCalls: number): Second | null {
    this.elapsed += dt;
    this.frames++;
    this.longest = Math.max(this.longest, dt);
    this.compute += compute;
    this.peak = Math.max(this.peak, compute);
    if (this.elapsed < 1000) return null;
    const second = {
      fps: (1000 * this.frames) / this.elapsed, longest: this.longest, compute: this.compute / this.frames, computePeak: this.peak, triangles, drawCalls,
    };
    this.reset();
    return second;
  }

  reset(): void {
    this.elapsed = this.frames = this.longest = this.compute = this.peak = 0;
  }
}

export interface Summary {
  seconds: number;
  average: number;
  /** Schwächster Abschnitt von zehn Sekunden. */
  weakest: number;
  /** Anteil der Sekunden unter dem Ziel. */
  below: number;
  first: number;
  last: number;
  longest: number;
  compute: number;
  computePeak: number;
  triangles: number;
  drawCalls: number;
  passed: boolean;
}

const mean = (values: number[]): number => values.reduce((sum, v) => sum + v, 0) / Math.max(1, values.length);

export function summarize(seconds: readonly Second[], full = RUN_SECONDS): Summary {
  const fps = seconds.map((s) => s.fps);
  let weakest = fps.length ? Infinity : 0;
  for (let i = 0; i < fps.length; i += WINDOW) weakest = Math.min(weakest, mean(fps.slice(i, i + WINDOW)));
  const peak = (pick: (s: Second) => number) => seconds.reduce((max, s) => Math.max(max, pick(s)), 0);
  return {
    seconds: seconds.length,
    average: mean(fps),
    weakest,
    below: fps.filter((v) => v < TARGET_FPS - TOLERANCE).length / Math.max(1, fps.length),
    first: mean(fps.slice(0, 60)),
    last: mean(fps.slice(-60)),
    longest: peak((s) => s.longest),
    compute: mean(seconds.map((s) => s.compute)),
    computePeak: peak((s) => s.computePeak),
    triangles: peak((s) => s.triangles),
    drawCalls: peak((s) => s.drawCalls),
    passed: seconds.length >= full && weakest >= TARGET_FPS - TOLERANCE,
  };
}

export const num = (value: number, digits = 0): string =>
  value.toLocaleString('de-DE', { maximumFractionDigits: digits, minimumFractionDigits: digits });

export function summaryRows(s: Summary): [string, string][] {
  return [
    ['Bilder je Sekunde im Mittel', num(s.average, 1)],
    ['Schwächste 10 Sekunden', num(s.weakest, 1)],
    ['Erste und letzte Minute', `${num(s.first, 1)} und ${num(s.last, 1)}`],
    ['Sekunden unter 30', `${num(s.below * 100, 1)} %`],
    ['Längstes Bild', `${num(s.longest)} ms`],
    ['Rechenzeit je Bild', `${num(s.compute, 1)} ms, höchstens ${num(s.computePeak, 1)} ms`],
    ['Dreiecke', num(s.triangles)],
    ['Zeichenaufrufe', num(s.drawCalls)],
  ];
}

export const verdict = (s: Summary): string =>
  s.passed ? 'Bestanden: 10 Minuten über 30 Bilder je Sekunde.'
    : s.seconds < RUN_SECONDS ? `Abgebrochen nach ${num(s.seconds)} Sekunden, das zählt nicht.`
      : 'Nicht bestanden: Mindestens ein Abschnitt lag unter 30 Bildern je Sekunde.';

export function reportText(device: string, details: readonly string[], surroundings: boolean, s: Summary): string {
  return [
    'Abbau-Probe (A1)', `Gerät: ${device.trim() || 'nicht benannt'}`, ...details, `Umgebung mitgezeichnet: ${surroundings ? 'ja' : 'nein'}`, verdict(s),
    ...summaryRows(s).map(([label, value]) => `${label}: ${value}`),
  ].join('\n');
}
