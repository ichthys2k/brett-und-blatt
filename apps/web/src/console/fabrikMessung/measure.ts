/*
 * Reine Auswertung der Messseite `#/fabrik-messung` (Etappe K4, #2577): Ziele je Gerät, Kennzahlen aus Bildzeiten,
 * Rechenmessung und der Text zum Kopieren. Ohne React, three und DOM, damit es sich testen lässt.
 */
import { TICKS_PER_SECOND, advanceFactory, type Factory } from '@brett-und-blatt/fabrik';

export type DeviceClass = 'phone' | 'tablet' | 'desktop';
export const DEVICE_NAMES: Record<DeviceClass, string> = { phone: 'Handy', tablet: 'Schul-iPad', desktop: 'Rechner' };

export interface Targets {
  fps: number;
  p95: number;
  compute: number;
  block: number;
  drawCalls: number;
  triangles: number;
}

/** Messziele aus dem Gesamtplan, Abschnitt „Große Fabriken: Leistung, Grenzen, Messziele“. */
export const TARGETS: Record<DeviceClass, Targets> = {
  phone: { fps: 30, p95: 40, compute: 5, block: 8, drawCalls: 80, triangles: 100_000 },
  tablet: { fps: 30, p95: 40, compute: 3, block: 8, drawCalls: 80, triangles: 100_000 },
  desktop: { fps: 60, p95: 20, compute: 1, block: 4, drawCalls: 100, triangles: 150_000 },
};

export function deviceClass(touchPoints: number, coarse: boolean, shortSide: number): DeviceClass {
  if (!coarse && touchPoints < 2) return 'desktop';
  return shortSide >= 700 ? 'tablet' : 'phone';
}

export interface FrameStats {
  fps: number;
  p95: number;
  drawCalls: number;
  triangles: number;
  frames: number;
}

export interface ComputeStats {
  /** Millisekunden je Spielsekunde. */
  perSecond: number;
  /** Längster nicht unterbrechbarer Block: ein Takt aller Werkorte, bei „wild“ samt Umbau. */
  block: number;
}

export function frameStats(times: readonly number[], drawCalls: number, triangles: number): FrameStats {
  const sorted = [...times].sort((a, b) => a - b);
  const total = sorted.reduce((sum, t) => sum + t, 0);
  return {
    fps: total > 0 ? (1000 * sorted.length) / total : 0,
    p95: sorted[Math.max(0, Math.ceil(sorted.length * 0.95) - 1)] ?? 0,
    drawCalls,
    triangles,
    frames: sorted.length,
  };
}

/** Lässt die Fabrik ohne Messung anlaufen, damit die Bahnen gefüllt sind. */
export function warmUp(factory: Factory, seconds: number): void {
  advanceFactory(factory, factory.sites[0]!.tick + seconds * TICKS_PER_SECOND);
}

/** Rechnet `seconds` Spielsekunden Takt für Takt und misst jeden Takt. `edit` baut einmal je Spielsekunde um. */
export function measureCompute(factory: Factory, seconds: number, edit?: () => void, now: () => number = () => performance.now()): ComputeStats {
  const start = factory.sites[0]!.tick;
  let block = 0;
  const begin = now();
  for (let i = 1; i <= seconds * TICKS_PER_SECOND; i++) {
    const before = now();
    if (edit && i % TICKS_PER_SECOND === 1) edit();
    advanceFactory(factory, start + i);
    block = Math.max(block, now() - before);
  }
  return { perSecond: (now() - begin) / seconds, block };
}

export interface Row {
  label: string;
  target: string;
  actual: string;
  ok: boolean;
}

export interface Group {
  title: string;
  rows: Row[];
}

const num = (value: number, digits = 0) => value.toLocaleString('de-DE', { maximumFractionDigits: digits, minimumFractionDigits: digits });

export function computeRows(stats: ComputeStats, t: Targets): Row[] {
  return [
    { label: 'Rechnen je Spielsekunde', target: `≤ ${num(t.compute)} ms`, actual: `${num(stats.perSecond, 2)} ms`, ok: stats.perSecond <= t.compute },
    { label: 'Längster Rechenblock', target: `≤ ${num(t.block)} ms`, actual: `${num(stats.block, 1)} ms`, ok: stats.block <= t.block },
  ];
}

export function frameRows(stats: FrameStats, t: Targets): Row[] {
  // 5 % Spielraum: Bei 60 Hz meldet der Browser oft 59,9 Bilder und 16,7 bis 16,8 ms.
  return [
    { label: 'Bilder je Sekunde', target: `≥ ${t.fps}`, actual: num(stats.fps, 1), ok: stats.fps >= t.fps * 0.95 },
    { label: '95-%-Bildzeit', target: `≤ ${t.p95} ms`, actual: `${num(stats.p95, 1)} ms`, ok: stats.p95 <= t.p95 * 1.05 },
    { label: 'Zeichenaufrufe', target: `≤ ${t.drawCalls}`, actual: num(stats.drawCalls), ok: stats.drawCalls <= t.drawCalls },
    { label: 'Dreiecke', target: `≤ ${num(t.triangles)}`, actual: num(stats.triangles), ok: stats.triangles <= t.triangles },
  ];
}

/** Browser und System ohne Versionsdetails und Gerätemodell. */
export function shortAgent(ua: string): string {
  const system = /iPad/.test(ua) ? 'iPadOS' : /iPhone/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /CrOS/.test(ua) ? 'ChromeOS'
    : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'unbekannt';
  const found = /(Edg|SamsungBrowser|Firefox|FxiOS|CriOS|HeadlessChrome|Chrome)\/(\d+)/.exec(ua) ?? /(Version)\/(\d+).*Safari/.exec(ua);
  const browser = found ? `${found[1] === 'Version' ? 'Safari' : found[1]} ${found[2]}` : 'unbekannter Browser';
  return `${system}, ${browser}`;
}

export function reportText(device: string[], target: DeviceClass, groups: readonly Group[]): string {
  return [
    'Fabrik-Messung (K4)',
    ...device,
    `Ziele für: ${DEVICE_NAMES[target]}`,
    ...groups.flatMap((g) => ['', g.title, ...g.rows.map((r) => `${r.label}: ${r.actual} (Ziel ${r.target}) ${r.ok ? 'ok' : 'verfehlt'}`)]),
  ].join('\n');
}
