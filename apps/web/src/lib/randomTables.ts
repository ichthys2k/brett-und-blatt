/**
 * Zufallstabellen und Glücksrad (#814). Eine Tabelle ist Text, eine Zeile je Eintrag:
 * - mit Würfelbereichen: `1-3: Goblins`, `4-5: Wolf`, `6: Händler` (gewürfelt wird W = höchste Zahl),
 * - mit Gewichten: `3x Goblins` bzw. `3× Goblins`,
 * - oder schlicht `Goblins` (Gewicht 1).
 * Bereiche und Gewichte nicht mischen. Der Zufall kommt aus `randomInt` (crypto).
 */
import { fieldHtml, fieldText, parseTextFile } from '@brett-und-blatt/engine';
import { randomInt } from './helpers';

export interface TableEntry {
  from: number;
  to: number;
  text: string;
}

export interface ParsedTable {
  entries: TableEntry[];
  /** Würfel für die Tabelle (höchste Zahl). */
  die: number;
  /** Tabelle mit Würfelbereichen (sonst Gewichte). */
  ranged: boolean;
}

export type TableParse = { ok: true; table: ParsedTable } | { ok: false; error: string };

export interface RandomTable {
  id: string;
  name: string;
  text: string;
}

const RANGE_RE = /^(\d+)\s*(?:[-–]\s*(\d+))?\s*[:.)]\s*(.+)$/;
const WEIGHT_RE = /^(\d+)\s*[x×]\s+(.+)$/i;

export const TABLE_LIMITS = { entries: 100, die: 1000, weight: 100 } as const;

export function parseTable(raw: string): TableParse {
  const lines = raw
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
  if (lines.length === 0) return { ok: false, error: 'Die Tabelle ist leer.' };
  if (lines.length > TABLE_LIMITS.entries) return { ok: false, error: `Höchstens ${TABLE_LIMITS.entries} Zeilen.` };
  const ranged = lines.some((l) => RANGE_RE.test(l));
  const entries: TableEntry[] = [];
  if (ranged) {
    for (const line of lines) {
      const m = RANGE_RE.exec(line);
      if (!m) return { ok: false, error: `„${line}“ hat keinen Würfelbereich wie „1-3: …“.` };
      const from = Number(m[1]);
      const to = m[2] ? Number(m[2]) : from;
      if (from < 1 || to < from) return { ok: false, error: `Bereich „${m[1]}${m[2] ? `-${m[2]}` : ''}“ ist ungültig.` };
      if (to > TABLE_LIMITS.die) return { ok: false, error: `Zahlen höchstens bis ${TABLE_LIMITS.die}.` };
      entries.push({ from, to, text: m[3]!.trim() });
    }
    entries.sort((a, b) => a.from - b.from);
    let expect = 1;
    for (const e of entries) {
      if (e.from > expect) return { ok: false, error: `Lücke: ${expect === e.from - 1 ? expect : `${expect}-${e.from - 1}`} fehlt.` };
      if (e.from < expect) return { ok: false, error: `Bereiche überschneiden sich bei ${e.from}.` };
      expect = e.to + 1;
    }
    return { ok: true, table: { entries, die: expect - 1, ranged: true } };
  }
  let next = 1;
  for (const line of lines) {
    const m = WEIGHT_RE.exec(line);
    const weight = m ? Number(m[1]) : 1;
    if (weight < 1 || weight > TABLE_LIMITS.weight) return { ok: false, error: `Gewichte von 1 bis ${TABLE_LIMITS.weight}.` };
    entries.push({ from: next, to: next + weight - 1, text: (m ? m[2]! : line).trim() });
    next += weight;
  }
  return { ok: true, table: { entries, die: next - 1, ranged: false } };
}

export function rollTable(table: ParsedTable, rng?: () => number): { roll: number; entry: TableEntry } {
  const roll = randomInt(1, table.die, rng);
  const entry = table.entries.find((e) => roll >= e.from && roll <= e.to)!;
  return { roll, entry };
}

/** Wahrscheinlichkeit eines Eintrags in Prozent (gerundet). */
export function entryChance(table: ParsedTable, entry: TableEntry): number {
  return Math.round(((entry.to - entry.from + 1) / table.die) * 100);
}

export const TABLE_PRESETS: readonly RandomTable[] = [
  {
    id: 'beute',
    name: '💰 Beute',
    text: '1-5: 2W6 Kupfermünzen\n6-9: 1W10 Silbermünzen\n10-12: Ein Heiltrank\n13-15: Eine Schriftrolle mit unbekannter Schrift\n16-17: Ein Edelstein (50 Gold wert)\n18-19: Ein magischer Ring – was er kann, zeigt sich später\n20: Eine Schatzkarte',
  },
  {
    id: 'wetter',
    name: '🌦️ Wetter',
    text: '1-2: Klarer Himmel, warm\n3: Wolkig und windig\n4: Nieselregen\n5: Dichter Nebel\n6: Gewitter mit Hagel',
  },
  {
    id: 'wald',
    name: '🌲 Begegnung im Wald',
    text: '3x Nichts – nur Vogelgezwitscher\n2x Ein Rudel Wölfe\n2x Eine reisende Händlerin mit Maultier\n1x Räuber hinter umgestürzten Bäumen\n1x Ein verirrtes Kind\n1x Eine Eule, die sprechen kann',
  },
  {
    id: 'taverne',
    name: '🍺 Namen für die Taverne',
    text: 'Zum durstigen Drachen\nDer schiefe Krug\nZur goldenen Gans\nDas fröhliche Fass\nZum schlafenden Riesen\nDie singende Laterne\nZum letzten Heller\nDer tanzende Bär',
  },
];

/** Glücksrad: Drehung (Grad, im Uhrzeigersinn), damit Feld `index` von `count` unter dem Zeiger oben landet. */
export function wheelRotation(previous: number, index: number, count: number, turns = 5, jitter = 0): number {
  const seg = 360 / count;
  // Mitte des Feldes, leicht verschoben (jitter in −0,5 … 0,5 einer Feldbreite, mit Rand).
  const target = 360 - (index + 0.5 + Math.max(-0.38, Math.min(0.38, jitter))) * seg;
  const base = previous - (((previous % 360) + 360) % 360);
  let next = base + turns * 360 + target;
  if (next - previous < turns * 360 * 0.8) next += 360;
  return next;
}

/** Welches Feld zeigt bei Drehung `rotation` nach oben? (Gegenprobe für Tests.) */
export function wheelIndexAt(rotation: number, count: number): number {
  const seg = 360 / count;
  const r = (((-rotation % 360) + 360) % 360);
  return Math.floor(r / seg) % count;
}

// ---------------------------------------------------------------- Anki-Text Export / Import (#814, #1138)

const BUB_TABLE_META = /^#bub tabelle:(.*)$/;

/** Schreibt eine Zufallstabelle als Anki-Textdatei (`#separator:tab`, `#html:true`). */
export function exportTableAsAnkiText(table: RandomTable): string {
  const parsed = parseTable(table.text);
  if (!parsed.ok) throw new Error(parsed.error);
  const slug =
    table.id
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-|-$/g, '') || 'tabelle';
  const deckName = table.name.replace(/[\t\r\n]+/g, ' ').trim() || 'Zufallstabelle';
  const meta = JSON.stringify({ id: table.id, name: deckName, ranged: parsed.table.ranged });
  const header = [
    '#separator:tab',
    '#html:true',
    '#notetype:Einfach',
    `#deck:Zufallstabellen::${deckName}`,
    '#columns:guid\tVorderseite\tRückseite',
    '#guid column:1',
    `#bub tabelle:${meta}`,
  ];
  const rows = parsed.table.entries.map((entry, idx) => {
    const guid = `bub:zufallstabelle:${slug}:${idx + 1}`;
    const front = parsed.table.ranged
      ? entry.from === entry.to
        ? `${entry.from}`
        : `${entry.from}-${entry.to}`
      : `${entry.to - entry.from + 1}x`;
    const back = fieldHtml(entry.text).replace(/\t/g, ' ');
    return `${guid}\t${front}\t${back}`;
  });
  return `${[...header, ...rows].join('\n')}\n`;
}

/** Liest eine Zufallstabelle aus einer Anki-Textdatei (`#separator:tab`, `#html:true`). */
export function importTableFromAnkiText(raw: string): { ok: true; table: RandomTable } | { ok: false; error: string } {
  let meta: { id?: string; name?: string; ranged?: boolean } = {};
  for (const line of raw.split(/\r?\n/)) {
    if (!line.startsWith('#')) break;
    const m = BUB_TABLE_META.exec(line);
    if (!m) continue;
    try {
      const parsedMeta = JSON.parse(m[1]!) as { id?: unknown; name?: unknown; ranged?: unknown };
      meta = {
        id: typeof parsedMeta.id === 'string' && parsedMeta.id.trim() ? parsedMeta.id.trim() : undefined,
        name: typeof parsedMeta.name === 'string' && parsedMeta.name.trim() ? parsedMeta.name.trim() : undefined,
        ranged: typeof parsedMeta.ranged === 'boolean' ? parsedMeta.ranged : undefined,
      };
    } catch {
      return { ok: false, error: 'Kopfzeile #bub tabelle ist kein gültiges JSON.' };
    }
  }

  let file: ReturnType<typeof parseTextFile>;
  try {
    file = parseTextFile(raw);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Anki-Text konnte nicht gelesen werden.' };
  }
  if (file.rows.length === 0) return { ok: false, error: 'Die Datei enthält keine Einträge.' };

  const special = new Set([file.headers.guidColumn, file.headers.deckColumn, file.headers.tagsColumn].filter((n): n is number => !!n));
  const fieldCols: number[] = [];
  for (let c = 1; c <= file.columnCount; c++) {
    if (!special.has(c)) fieldCols.push(c - 1);
  }
  if (fieldCols.length === 0) return { ok: false, error: 'Keine Feldspalten gefunden.' };

  const lines: string[] = [];
  for (const row of file.rows) {
    const col0 = fieldText(row[fieldCols[0]!] ?? '').replace(/\s+/g, ' ').trim();
    const col1 = fieldCols.length >= 2 ? fieldText(row[fieldCols[1]!] ?? '').replace(/\s+/g, ' ').trim() : '';
    if (fieldCols.length >= 2 && col1) {
      if (meta.ranged === true || (meta.ranged === undefined && /^\d+(?:\s*[-–]\s*\d+)?$/.test(col0))) {
        lines.push(`${col0}: ${col1}`);
      } else {
        const wm = /^(\d+)\s*[x×]?$/i.exec(col0);
        const w = wm ? Number(wm[1]) : 1;
        lines.push(w > 1 ? `${w}x ${col1}` : col1);
      }
    } else if (col0) {
      lines.push(col0);
    }
  }

  const text = lines.join('\n');
  const check = parseTable(text);
  if (!check.ok) return { ok: false, error: check.error };

  const deckLeaf = file.headers.deck?.split('::').pop()?.trim();
  const name = (meta.name ?? deckLeaf ?? 'Importierte Tabelle').slice(0, 40);
  const id = meta.id ?? `imp-${Date.now().toString(36)}`;
  return { ok: true, table: { id, name, text } };
}
