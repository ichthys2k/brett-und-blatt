import { exportTextFile, learnItemsOf, type AnkiCollection } from '@brett-und-blatt/engine';
import { exportFileBase, exportFormat, questionsForExport, writeQuestionFile, EXPORT_KIND_LABEL, type ExportFormatId, type ExportNote } from '@brett-und-blatt/engine/fragenexport';
import { exportApkg } from './ankiPackage';
import { loadMedia } from './ankiStore';

/*
 * Lernpaket ausgeben (Refs #1767): Bringt eine Quelle (Stapel der eigenen Sammlung oder ein eingelesenes Anki-Paket) in eine Datei im
 * gewünschten Format. Anki-Text und Anki-Paket kommen aus der Sammlung, alle anderen aus den Lerneinträgen (`packages/engine/src/fragenexport/`).
 * fflate (Zippen für Kahoot und QTI) wird erst bei Gebrauch nachgeladen.
 */

export interface ExportSource {
  id: string;
  label: string;
  collection: AnkiCollection;
  /** Nur dieser Stapel samt Unterstapeln. */
  deckId?: number;
  /** Wem die Medien gehören (`meine` oder die Kennung des Pakets). */
  mediaOwner: string;
}

export interface ExportResult {
  bytes: Uint8Array;
  fileName: string;
  mime: string;
  /** Zahl der Fragen bzw. Notizen in der Datei. */
  written: number;
  byKind: { label: string; count: number }[];
  skipped: ExportNote[];
  notices: ExportNote[];
}

/** Nur Zählen, ohne Datei (Vorschau für Anki-Formate). */
export function countNotes(source: ExportSource): number {
  const col = source.collection;
  if (source.deckId === undefined) return col.notes.length;
  const deck = col.decks.find((d) => d.id === source.deckId);
  const inside = new Set(col.decks.filter((d) => d.id === source.deckId || (deck && d.name.startsWith(`${deck.name}::`))).map((d) => d.id));
  return col.notes.filter((n) => inside.has(n.did)).length;
}

export async function buildExport(source: ExportSource, format: ExportFormatId, name: string): Promise<ExportResult> {
  const info = exportFormat(format);
  const base = exportFileBase(name);
  if (format === 'anki-text') {
    const text = exportTextFile(source.collection, { ...(source.deckId === undefined ? {} : { deckId: source.deckId }), guid: true, notetype: true, deck: true, tags: true, html: true });
    const bytes = new TextEncoder().encode(text);
    return { bytes, fileName: `${base}.txt`, mime: info.mime, written: countNotes(source), byKind: [], skipped: [], notices: [] };
  }
  if (format === 'apkg') {
    const media = await loadMedia(source.mediaOwner);
    const bytes = await exportApkg({ collection: source.collection, media, ...(source.deckId === undefined ? {} : { deckId: source.deckId }) }, { scheduling: false, media: true });
    return { bytes, fileName: `${base}.apkg`, mime: info.mime, written: countNotes(source), byKind: [], skipped: [], notices: [] };
  }
  const items = learnItemsOf(source.collection, source.deckId === undefined ? undefined : [source.deckId]);
  const made = questionsForExport(items, { asChoices: !!info.choicesOnly });
  const zip = info.zip ? (await import('fflate')).zipSync : undefined;
  const file = writeQuestionFile(format, made.questions, { name, ...(zip ? { zip: (files) => zip(files) } : {}) });
  const counts = new Map<string, number>();
  for (const q of made.questions) counts.set(q.kind, (counts.get(q.kind) ?? 0) + 1);
  return {
    bytes: file.bytes,
    fileName: file.fileName,
    mime: file.mime,
    written: file.written,
    byKind: [...counts].map(([k, count]) => ({ label: EXPORT_KIND_LABEL[k as keyof typeof EXPORT_KIND_LABEL], count })),
    skipped: [...made.skipped, ...file.skipped],
    notices: [...made.notices, ...file.notices],
  };
}
