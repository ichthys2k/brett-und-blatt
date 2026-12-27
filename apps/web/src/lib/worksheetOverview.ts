import { classifyLearnItem, mathToPlain, worksheetItemBase, type LearnItem, type LearnKind, type Worksheet, type WorksheetBlock } from '@brett-und-blatt/engine';
import type { LearnSource, LearnTopic } from '@brett-und-blatt/ui';

/*
 * Daten des Werkstatt-Überblicks (#2247): Herkunft der Stoffe, Volltextsuche über die Aufgaben, Benutzung auf Blättern und die Liste der
 * Blätter nach Unterrichtsreihe. Reine Logik; die Seiten stehen in `console/learn/Worksheet*.tsx`.
 */

const lower = (text: string): string => text.toLocaleLowerCase('de');
const words = (query: string): string[] => lower(query).split(/\s+/).filter(Boolean);

// ---------------------------------------------------------------- Herkunft

export type Origin = 'official' | 'own' | 'class';
export const ORIGIN_LABELS: Readonly<Record<Origin, string>> = { official: 'Offiziell', own: 'Eigene', class: 'Klasse' };

/** `classPacks`: Kennungen der Pakete auf diesem Gerät, die aus einer Klasse stammen (bzw. dort liegen). */
export function originOf(source: Pick<LearnSource, 'key'>, classPacks: ReadonlySet<string>): Origin {
  if (source.key.startsWith('bub:')) return 'official';
  return source.key.startsWith('apkg:') && classPacks.has(source.key.slice(5)) ? 'class' : 'own';
}

// ---------------------------------------------------------------- Volltextsuche

const texts = new WeakMap<LearnItem, string>();

/** Alles Lesbare eines Eintrags in Kleinschrift: Frage, Antworten, Lückentext, Erklärung …, ohne Formel-Schreibweise. */
export function itemSearchText(item: LearnItem): string {
  let text = texts.get(item);
  if (text === undefined) {
    const v = item as unknown as Record<string, unknown>;
    const parts = ['prompt', 'question', 'correct', 'wrong', 'text', 'title', 'a', 'b', 'term', 'explanation', 'hints', 'info', 'unit', 'value']
      .flatMap((key) => [v[key]].flat())
      .filter((p): p is string | number => typeof p === 'string' || typeof p === 'number')
      .map((p) => mathToPlain(String(p).replace(/\{\{c\d+::(.*?)(::.*?)?\}\}/g, '$1')));
    text = lower(parts.join(' '));
    texts.set(item, text);
  }
  return text;
}

export interface Hit {
  topic: LearnTopic;
  item: LearnItem;
}

/** Einträge aller Themen, die jedes Suchwort enthalten, auf Wunsch nur eine Lernart. Ohne Suchwort alle. */
export function searchItems(topics: readonly LearnTopic[], query: string, kind: LearnKind | '' = ''): Hit[] {
  const needles = words(query);
  const out: Hit[] = [];
  for (const topic of topics) {
    for (const part of topic.parts) {
      for (const item of part.items) {
        if (kind && item.kind !== kind) continue;
        if (needles.length && !needles.every((n) => itemSearchText(item).includes(n))) continue;
        out.push({ topic, item });
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------- Benutzung auf Blättern

/** Eintrag (ohne `#…`) → Blätter, auf denen er steht. */
export function sheetUsage(sheets: readonly Worksheet[]): Map<string, Worksheet[]> {
  const out = new Map<string, Worksheet[]>();
  for (const sheet of sheets) {
    for (const block of sheet.blocks) {
      if (block.type !== 'exercise') continue;
      for (const item of block.items) {
        const base = worksheetItemBase(item.id);
        const list = out.get(base);
        if (!list) out.set(base, [sheet]);
        else if (!list.includes(sheet)) list.push(sheet);
      }
    }
  }
  return out;
}

export function sheetsOfItems(items: readonly LearnItem[], usage: ReadonlyMap<string, readonly Worksheet[]>): Worksheet[] {
  const out = new Set<Worksheet>();
  if (usage.size) for (const item of items) for (const sheet of usage.get(worksheetItemBase(item.id)) ?? []) out.add(sheet);
  return [...out];
}

export const sheetsOfTopic = (topic: Pick<LearnTopic, 'parts'>, usage: ReadonlyMap<string, readonly Worksheet[]>): Worksheet[] =>
  sheetsOfItems(topic.parts.flatMap((p) => p.items), usage);

/**
 * Blätter, die ein Thema benutzen, ohne dessen Pakete zu laden: Jeder Eintrag auf einem Blatt nennt Stapel und Schlagwörter,
 * daraus folgt sein Thema. Der Stoff auf dem Gerät wird zusätzlich über die Kennungen gefunden.
 */
export function sheetsOfSummary(topic: Pick<LearnTopic, 'parts' | 'subject' | 'grade' | 'topic'>, sheets: readonly Worksheet[], usage: ReadonlyMap<string, readonly Worksheet[]>): Worksheet[] {
  const out = new Set(sheetsOfTopic(topic, usage));
  const official = topic.parts.find((p) => p.source.key.startsWith('bub:'));
  if (official && usage.size) {
    const name = topic.topic.toLocaleLowerCase('de');
    for (const sheet of sheets) {
      const used = sheet.blocks.some(
        (block) =>
          block.type === 'exercise' &&
          block.items.some((item) => {
            const info = classifyLearnItem(item, official.source.key);
            return info.subject === topic.subject && info.grade === topic.grade && info.topic.toLocaleLowerCase('de') === name;
          }),
      );
      if (used) out.add(sheet);
    }
  }
  return [...out];
}

// ---------------------------------------------------------------- Blätter nach Reihe

function blockText(block: WorksheetBlock): string {
  switch (block.type) {
    case 'heading':
    case 'text':
      return mathToPlain(block.text);
    case 'note':
      return mathToPlain(`${block.title} ${block.text}`);
    case 'exercise':
      return `${mathToPlain(block.prompt)} ${block.items.map(itemSearchText).join(' ')}`;
    default:
      return '';
  }
}

/** Jedes Suchwort steht in Titel, Fach, Klasse, Reihe oder im Inhalt. */
export function findSheets(sheets: readonly Worksheet[], query: string): Worksheet[] {
  const needles = words(query);
  if (!needles.length) return [...sheets];
  return sheets.filter((sheet) => {
    const text = lower([sheet.title, sheet.subject, sheet.grade && `Klasse ${sheet.grade}`, sheet.series, sheet.intro, ...sheet.blocks.map(blockText)].filter(Boolean).join(' '));
    return needles.every((n) => text.includes(n));
  });
}

export const seriesOf = (sheets: readonly Worksheet[]): string[] => [...new Set(sheets.map((s) => s.series?.trim() ?? '').filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de', { numeric: true }));

/** Gruppen je Reihe nach Name, Blätter ohne Reihe zuletzt (`series: ''`); innerhalb bleibt die Reihenfolge der Eingabe. */
export function groupBySeries(sheets: readonly Worksheet[]): { series: string; sheets: Worksheet[] }[] {
  const groups = [...seriesOf(sheets), ''].map((series) => ({ series, sheets: sheets.filter((s) => (s.series?.trim() ?? '') === series) }));
  return groups.filter((g) => g.sheets.length > 0);
}
