/*
 * Tag und Nacht für Klötzchenland (#1689): reine Funktionen ohne three, React und DOM.
 * Die Tageszeit hängt nur von der gemeinsamen Uhr ab (UTC-Millisekunden), damit alle im Raum
 * denselben Himmel sehen, ohne dass dafür Nachrichten nötig sind. Standardmäßig aus; `?tag=1`.
 */

/** Ein ganzer Tag dauert 6 Minuten. */
export const DAY_LENGTH_MS = 6 * 60 * 1000;

/** Tageszeit 0..1: 0 = Mitternacht, 0,25 = Sonnenaufgang, 0,5 = Mittag, 0,75 = Sonnenuntergang. */
export function dayPhase(nowMs: number, offsetMs = 0, lengthMs = DAY_LENGTH_MS): number {
  const t = (nowMs + offsetMs) % lengthMs;
  return (t < 0 ? t + lengthMs : t) / lengthMs;
}

export interface SkyState {
  /** Himmels- und Nebelfarbe `#rrggbb`. */
  sky: string;
  /** Helligkeit 0..1 für Licht und Blöcke (Nacht bleibt lesbar: nie unter 0,28). */
  daylight: number;
  ambient: number;
  sun: number;
  night: boolean;
}

type Key = readonly [phase: number, rgb: readonly [number, number, number], daylight: number];

const KEYS: readonly Key[] = [
  [0, [0x16, 0x1d, 0x3d], 0.28],
  [0.2, [0x1c, 0x24, 0x4a], 0.3],
  [0.27, [0xf0, 0x9a, 0x6a], 0.7],
  [0.35, [0xcd, 0xe9, 0xfb], 1],
  [0.65, [0xcd, 0xe9, 0xfb], 1],
  [0.73, [0xf0, 0x8a, 0x5a], 0.7],
  [0.8, [0x1c, 0x24, 0x4a], 0.32],
  [1, [0x16, 0x1d, 0x3d], 0.28],
];

function hex(rgb: readonly number[]): string {
  return `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
}

/** Himmel, Nebel und Licht zu einer Tageszeit; stetig, auch über Mitternacht. */
export function skyAt(phase: number): SkyState {
  const p = ((phase % 1) + 1) % 1;
  let i = 0;
  while (i < KEYS.length - 2 && p >= KEYS[i + 1]![0]) i += 1;
  const a = KEYS[i]!;
  const b = KEYS[i + 1]!;
  const span = b[0] - a[0];
  const k = span > 0 ? (p - a[0]) / span : 0;
  const rgb = a[1].map((v, n) => v + (b[1][n]! - v) * k);
  const daylight = a[2] + (b[2] - a[2]) * k;
  return {
    sky: hex(rgb),
    daylight,
    ambient: 0.3 + 0.45 * daylight,
    sun: 1.15 * Math.max(0, (daylight - 0.3) / 0.7),
    night: daylight < 0.45,
  };
}

/** Name der Tageszeit für Anzeige und Vorlesen. */
export function dayPartName(phase: number): string {
  const p = ((phase % 1) + 1) % 1;
  if (p < 0.2 || p >= 0.8) return 'Nacht';
  if (p < 0.35) return 'Morgen';
  if (p < 0.65) return 'Tag';
  return 'Abend';
}

/** Tag-Nacht ist standardmäßig aus; an mit `?tag=1` (Adresse oder Hash) oder gespeichert `1` unter `brett-und-blatt:tag`. */
export const DAY_NIGHT_SWITCH_KEY = 'brett-und-blatt:tag';

export function dayNightEnabled(loc: { search: string; hash: string } | undefined, stored?: string | null): boolean {
  const pick = (s: string): string | null => {
    const i = s.indexOf('?');
    return i < 0 ? null : new URLSearchParams(s.slice(i)).get('tag');
  };
  const v = (loc ? (pick(loc.search) ?? pick(loc.hash)) : null) ?? stored ?? null;
  return v === '1' || v === 'an';
}

/** So oft schickt die Raumleitung die Tageszeit (Millisekunden); Nachzügler bekommen sie sofort. */
export const DAY_SYNC_INTERVAL_MS = 15_000;

/**
 * Die gemeinsame Tageszeit eines Raums (#1714): Die Raumleitung sendet ihre Phase, alle anderen folgen ihr
 * über einen Versatz zur eigenen Uhr (so läuft der Himmel zwischen zwei Nachrichten von allein weiter, auch
 * bei falsch gehender Uhr). Ohne Nachricht (Solo, noch nichts gehört) gilt die Uhr wie bisher. Wird jemand
 * neue Raumleitung, behält er den Versatz und läuft nahtlos weiter.
 */
export class DaySync {
  private offsetMs = 0;
  private lengthMs = DAY_LENGTH_MS;
  /** Hat dieses Gerät schon eine Zeit von der Raumleitung bekommen? */
  synced = false;

  phase(nowMs: number): number {
    return dayPhase(nowMs, this.offsetMs, this.lengthMs);
  }

  /** Andere Tageslänge (Überlebensmodus, #2230) ohne Sprung am Himmel: die Phase bleibt, nur ihr Tempo ändert sich. */
  setLength(lengthMs: number, nowMs: number): void {
    if (lengthMs === this.lengthMs || !(lengthMs > 0)) return;
    const phase = this.phase(nowMs);
    this.lengthMs = lengthMs;
    this.offsetMs = phase * lengthMs - (nowMs % lengthMs);
  }

  /** Nimmt die Phase der Raumleitung (0..1) an; ungültige Werte werden ignoriert. */
  receive(phase: unknown, nowMs: number): boolean {
    if (!isDayPhase(phase)) return false;
    this.offsetMs = phase * this.lengthMs - (nowMs % this.lengthMs);
    this.synced = true;
    return true;
  }
}

export function isDayPhase(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1;
}
