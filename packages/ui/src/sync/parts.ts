import { openBytes, sealBytes, type VaultKeys } from './crypto';

/**
 * Große Pass-Blöcke in Teilen (#2467). Der Server nimmt je Kennung höchstens 64 KiB an. Passt ein Bereich nicht mehr in seinen
 * einen Block, verteilt ihn der Browser verdichtet auf Teilblöcke mit eigenen Kennungen; der bisherige Block nennt dann nur noch
 * ihre Zahl. Eine App-Fassung, die keine Teile kennt, kommt an deren Kennungen nicht heran und kann sie deshalb nie überschreiben.
 *
 * Ein Eintrag (eine Karte, eine Notiz …) gehört nach seinem Schlüssel zu genau einem Teil. Reicht der Platz nicht, verdoppelt sich
 * die Zahl der Teile: Was bisher in Teil i lag, liegt danach in Teil i oder i + alte Zahl. Zusammengeführt wird immer der ganze
 * Stand, nie ein einzelner Teil.
 */

/** Ein Stand als Einträge mit eindeutigem Schlüssel. Was vor dem ersten `/` steht, bestimmt den Teil. */
export type PartEntries = Record<string, unknown>;

export interface BlockParts<T> {
  toEntries(value: T): PartEntries;
  /** Der Rohstand aus allen Einträgen; er läuft danach durch `sanitize` des Blocks. */
  fromEntries(entries: PartEntries): unknown;
}

/** Schutz vor einer Endlosschleife, wenn ein einzelner Eintrag für sich zu groß ist; mehr als jeder Gerätespeicher füllt. */
export const PARTS_MAX = 1024;

/** Teil eines Schlüssels bei `count` Teilen (Zweierpotenz). */
export function partOf(key: string, count: number): number {
  const end = key.indexOf('/');
  const text = end < 0 ? key : key.slice(0, end);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  h ^= h >>> 15;
  return (h >>> 0) & (count - 1);
}

/** Verteilt die Einträge auf `count` Teile, je Teil als Text in fester Reihenfolge (damit sich zwei Stände vergleichen lassen). */
export function splitEntries(entries: PartEntries, count: number): string[] {
  const buckets = Array.from({ length: count }, () => [] as [string, unknown][]);
  for (const key of Object.keys(entries).sort()) buckets[partOf(key, count)]!.push([key, entries[key]]);
  return buckets.map((bucket) => JSON.stringify(bucket));
}

/**
 * Alle Einträge aus den Texten der Teile. Während eines Umzugs kann ein Schlüssel in zwei Teilen in verschiedenem Stand liegen;
 * dann gibt es zwei Fassungen, die der Block selbst zusammenführt.
 */
export function joinEntries(texts: readonly string[]): PartEntries[] {
  const first = new Map<string, unknown>();
  const last = new Map<string, unknown>();
  let differs = false;
  for (const text of texts) {
    for (const [key, value] of JSON.parse(text) as [string, unknown][]) {
      if (!first.has(key)) first.set(key, value);
      else if (JSON.stringify(first.get(key)) !== JSON.stringify(value)) differs = true;
      last.set(key, value);
    }
  }
  return differs ? [Object.fromEntries(first), Object.fromEntries(last)] : [Object.fromEntries(first)];
}

/** Inhalt eines Teils: Zahl der Teile beim Schreiben und die Einträge als Text. */
export interface PartContent {
  count: number;
  text: string;
}

export async function sealPart(keys: VaultKeys, part: PartContent): Promise<string> {
  const { deflateSync, strToU8 } = await import('fflate');
  return sealBytes(keys, deflateSync(strToU8(`${part.count}\n${part.text}`), { level: 6 }));
}

export async function openPart(keys: VaultKeys, data: string): Promise<PartContent> {
  const { inflateSync, strFromU8 } = await import('fflate');
  const plain = strFromU8(inflateSync(await openBytes(keys, data)));
  const end = plain.indexOf('\n');
  const count = Number(plain.slice(0, end));
  if (end < 1 || !Number.isInteger(count) || count < 0 || count > PARTS_MAX || (count & (count - 1)) !== 0) throw new Error('Teil unlesbar');
  return { count, text: plain.slice(end + 1) };
}
