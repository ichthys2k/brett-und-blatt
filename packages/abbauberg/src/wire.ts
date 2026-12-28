/**
 * Was zwischen Gerät und Abbauberg hin und her geht (WebSocket, JSON). Gerechnet wird nur auf dem Server: Das Gerät schickt
 * Stiche und bekommt Säulen und seinen Kontostand.
 */
import type { LayerStamp } from '@brett-und-blatt/gelaende';
import type { Tally } from '@brett-und-blatt/werkort';
import { validStroke, type ColumnRow, type SharedMine, type Stroke, type StrokeRefusal } from './mine';

/** Schlüssel eines Kontos, vom Gerät ausgedacht (128 Bit oder mehr). Je Werkort ein eigener, nie derselbe für zwei. */
export const MINE_KEY = /^[0-9a-f]{32,64}$/;
/** Länger ist keine gültige Nachricht. */
export const MINE_MESSAGE_MAX = 400;

export type ToMine = { t: 'hallo'; key: string } | ({ t: 'stich' } & Stroke);

export interface AccountView {
  serial: string;
  seq: number;
  total: Tally;
}

export type FromMine =
  /** Der ganze Berg. Kommt nach `hallo` und wenn er zurückgesetzt wurde. */
  | { t: 'berg'; mine: string; stamp: LayerStamp; ground: number[]; rows: ColumnRow[]; full: number; left: number; growing: number | null; account: AccountView | null }
  | { t: 'boden'; rows: ColumnRow[]; left: number; growing: number | null }
  /** Antwort auf den Stich `seq`. Das Konto steht auch bei einer Ablehnung dabei, damit nie eine Gutschrift hängen bleibt. */
  | { t: 'stich'; seq: number; refused: StrokeRefusal | null; account: AccountView | null };

export function readToMine(text: unknown): ToMine | null {
  if (typeof text !== 'string' || text.length > MINE_MESSAGE_MAX) return null;
  try {
    const m = JSON.parse(text) as Record<string, unknown> | null;
    if (typeof m !== 'object' || m === null) return null;
    if (m.t === 'hallo') return typeof m.key === 'string' && MINE_KEY.test(m.key) ? { t: 'hallo', key: m.key } : null;
    if (m.t !== 'stich' || !validStroke(m)) return null;
    const { seq, i, j, power, room } = m;
    return { t: 'stich', seq, i, j, power, room };
  } catch {
    return null;
  }
}

/** Höhen als Unterschiede zum vorigen Punkt; so ist die Nachricht nur gut halb so lang. */
export function packGround(cm: Int16Array): number[] {
  return Array.from(cm, (h, n) => h - (n > 0 ? cm[n - 1]! : 0));
}

export function unpackGround(steps: readonly number[]): Int16Array {
  let h = 0;
  return Int16Array.from(steps, (step) => (h += step));
}

export function mineMessage(id: string, mine: SharedMine, account: AccountView | null): FromMine {
  return { t: 'berg', mine: id, stamp: mine.stamp, ground: packGround(mine.ground.cm), rows: mine.rows(), full: mine.full, left: mine.left, growing: mine.growing, account };
}
