import { splitRecords } from '../anki/textfile';
import type { QcBank, QcQuestion, QcRichNode } from '../fragenimport';
import { CSV_HEADER } from './writers';

/*
 * Gegenstück zur CSV-Ausgabe (Refs #1767): Liest die Tabelle „Frage; Richtige Antwort; Falsch 1–3; Erklärung“ als Fragenbank, die der
 * Fragen-Import (`convertQuestionBanks`) wie jede andere umwandelt. Erkannt wird sie an der Kopfzeile.
 */

const text = (value: string): QcRichNode[] => [{ type: 'paragraph', content: [{ type: 'text', text: value }] }];

/** Trennzeichen der Kopfzeile, wenn sie die der CSV-Ausgabe ist (Semikolon, Komma oder Tab), sonst `null`. */
export function csvDelimiter(content: string): string | null {
  const first = content.replace(/^﻿/, '').split(/\r?\n/, 1)[0] ?? '';
  for (const d of [';', ',', '\t']) {
    const cells = first.split(d).map((c) => c.replace(/^"|"$/g, '').trim().toLowerCase());
    if (cells[0] === CSV_HEADER[0]!.toLowerCase() && cells[1] === CSV_HEADER[1]!.toLowerCase()) return d;
  }
  return null;
}

/** Fragenbank aus der CSV-Ausgabe, oder `null`, wenn es nicht diese Tabelle ist. */
export function readQuestionCsv(content: string, fileName: string): QcBank | null {
  const d = csvDelimiter(content);
  if (!d) return null;
  const rows = splitRecords(content.replace(/^﻿/, ''), d).slice(1);
  const questions: QcQuestion[] = [];
  rows.forEach((row, i) => {
    const [question = '', right = '', ...rest] = row.map((c) => c.trim());
    const wrong = rest.slice(0, 3).filter(Boolean);
    const info = rest[3] ?? '';
    const provenance = { number: i + 1, line: i + 2 };
    const explanation = info ? { explanation: text(info) } : {};
    if (!question) return;
    if (/\{\{c\d+::/.test(question) && !right) {
      const parts: QcRichNode[] = [];
      const blanks: { accepted: string[] }[] = [];
      let pos = 0;
      for (const m of question.matchAll(/\{\{c\d+::(.*?)(?:::.*?)?\}\}/g)) {
        parts.push({ type: 'text', text: question.slice(pos, m.index) }, { type: 'blank' });
        blanks.push({ accepted: [m[1]!] });
        pos = m.index! + m[0].length;
      }
      parts.push({ type: 'text', text: question.slice(pos) });
      questions.push({ type: 'fill-in-the-blank', stem: [{ type: 'paragraph', content: parts }], blanks, provenance, ...explanation });
    } else if (wrong.length > 0) {
      questions.push({ type: 'multiple-choice', stem: text(question), choices: [{ content: text(right), correct: true }, ...wrong.map((w) => ({ content: text(w), correct: false }))], provenance, ...explanation });
    } else if (right) {
      questions.push({ type: 'short-answer', stem: text(question), suggestedAnswer: text(right), provenance, ...explanation });
    }
  });
  return { name: fileName.replace(/\.[^.]+$/, ''), provenance: { formatLabel: 'CSV-Tabelle', fileName }, questions };
}
