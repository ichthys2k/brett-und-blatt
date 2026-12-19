import { csvDelimiter } from '@brett-und-blatt/engine/fragenexport';

/*
 * Lernpaket einlesen (Refs #1767): Erkennt aus Name und Anfang der Datei, welchen Weg sie nimmt. Billig und ohne Bibliothek; die
 * feine Unterscheidung der Fragenformate (Kahoot, Blooket, Moodle …) macht danach `readQuestionImport`.
 */

export type ImportRoute = 'apkg' | 'text' | 'questions';

/** Formate, die man von Hand wählen kann (sonst „auto“). `format` ist die Kennung der Bibliothek. */
export interface ImportFormatChoice {
  id: string;
  label: string;
  hint: string;
  route: ImportRoute;
  format?: string;
}

export const IMPORT_FORMATS: readonly ImportFormatChoice[] = [
  { id: 'anki-apkg', label: 'Anki-Paket', hint: '.apkg, .colpkg', route: 'apkg' },
  { id: 'anki-text', label: 'Anki-Text oder CSV', hint: '.txt, .csv, .tsv, .h5p; auch eingefügter Text', route: 'text' },
  { id: 'aiken', label: 'Aiken (Moodle)', hint: '.txt', route: 'questions', format: 'aiken' },
  { id: 'blooket', label: 'Blooket', hint: '.csv, .xlsx', route: 'questions', format: 'blooket' },
  { id: 'kahoot', label: 'Kahoot', hint: '.xlsx, .csv', route: 'questions', format: 'kahoot' },
  { id: 'gift', label: 'Moodle GIFT', hint: '.gift, .txt', route: 'questions', format: 'gift' },
  { id: 'moodle-xml', label: 'Moodle XML', hint: '.xml', route: 'questions', format: 'moodle-xml' },
  { id: 'qti', label: 'QTI (Canvas, Brightspace, Blackboard)', hint: '.zip, .imscc, .xml', route: 'questions' },
  { id: 'quizlet', label: 'Quizlet', hint: '.txt, Begriff und Definition', route: 'questions', format: 'quizlet' },
  { id: 'respondus', label: 'Respondus', hint: '.txt, .csv', route: 'questions' },
  { id: 'csv', label: 'CSV-Tabelle aus „Lernpaket ausgeben“', hint: '.csv', route: 'questions' },
];

const ANKI_HEADER = /^#(separator|html|notetype|deck|columns|guid column|notetype column|deck column|tags column|tags):/i;

/** Wohin eine Datei gehört; Fragenformate unterscheidet erst die Bibliothek. */
export function detectRoute(name: string, bytes: Uint8Array): ImportRoute {
  if (/\.(apkg|colpkg)$/i.test(name)) return 'apkg';
  if (/\.h5p$/i.test(name)) return 'text';
  const zipped = bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (zipped) return 'questions';
  const head = new TextDecoder().decode(bytes.subarray(0, 4096));
  const lines = head.replace(/^﻿/, '').split(/\r?\n/).slice(0, 12);
  if (lines.some((l) => ANKI_HEADER.test(l))) return 'text';
  if (csvDelimiter(head)) return 'questions';
  return 'questions';
}

/** Ist es Text, den die Bibliothek nicht erkannt hat, aber als Tabelle (Anki-Text/CSV) lesbar wäre? */
export const isTableName = (name: string): boolean => /\.(txt|csv|tsv|text)$/i.test(name);
