import { convertQuestionBanks, type QuestionImportConversion } from '@brett-und-blatt/engine';
import { csvDelimiter, readQuestionCsv } from '@brett-und-blatt/engine/fragenexport';

/*
 * Fragen-Import (#1767): Liest Fragenbanken aus Kahoot, Blooket, Quizlet, Moodle, QTI (Canvas, Brightspace, Blackboard), Respondus u. a.
 * mit `@teacherdotdev/question-commons` (Apache-2.0) und wandelt sie mit `convertQuestionBanks` (Engine) in Anki-Text um. Alles im
 * Browser; die Bibliothek (samt jszip) wird erst beim ersten Gebrauch nachgeladen (eigener Chunk „fragenimport“, nicht im Vorab-Speicher
 * der PWA). PDF (Google Forms) ist abgeschaltet: `unpdf` ist in `vite.config.ts` durch einen Platzhalter ersetzt.
 */

/** Größte erlaubte Datei. */
export const QUESTION_FILE_MAX = 20 * 1024 * 1024;
export const QUESTION_FILE_LIMIT_TEXT = `${QUESTION_FILE_MAX / 1024 / 1024} MB`;
/** Dateiendungen für die Dateiauswahl (ohne PDF). */
export const QUESTION_FILE_ACCEPT = '.csv,.tsv,.xlsx,.txt,.text,.xml,.gift,.aiken,.zip,.imscc,.qti,.dat,.docx,.md';

export interface QuestionImportReading extends QuestionImportConversion {
  /** Name des Formats, als das die Datei gelesen wurde (deutsch, z. B. „Kahoot-Tabelle“). */
  formatLabel: string;
  fileName: string;
  /** Dieselbe Datei unter einem anderen Paketnamen umwandeln (der Name steckt in den Stapelnamen). */
  convert: (name: string) => QuestionImportConversion;
}

export class QuestionImportError extends Error {}

const FORMAT_NAME: Record<string, string> = {
  kahoot: 'Kahoot-Tabelle',
  blooket: 'Blooket-Tabelle',
  quizlet: 'Quizlet-Export',
  gift: 'Moodle GIFT',
  aiken: 'Moodle Aiken',
  'moodle-xml': 'Moodle XML',
  'qti-xml': 'QTI-Datei',
  'qti-package': 'QTI-Paket (Canvas, Brightspace, Blackboard)',
  'respondus-csv': 'Respondus CSV',
  respondus: 'Respondus-Text',
  'd2l-csv': 'Brightspace-CSV',
  'class-gauntlet': 'Class-Gauntlet-Tabelle',
  'bb-package': 'Blackboard-Paket',
  'bb-xml': 'Blackboard-Pool',
  'bb-tsv': 'Blackboard-Upload-Datei',
  'bb-generator': 'Blackboard-Text',
  text2qti: 'text2qti',
  anki: 'Anki-Export',
};

const WORDING: Record<string, string> = {
  'not-recognized': 'Dieses Dateiformat konnte nicht erkannt werden. Unterstützt sind Kahoot, Blooket, Quizlet, Moodle (XML, GIFT, Aiken), QTI-Pakete (Canvas, Brightspace, Blackboard) und Respondus.',
  'no-questions': 'In der Datei wurden keine Fragen gefunden.',
  'unsafe-archive': 'Die ZIP-Datei sieht unsicher aus (zu groß oder mit ungewöhnlichen Pfaden) und wurde nicht geöffnet.',
};

/** Liest eine Fragen-Datei und wandelt sie um. Wirft `QuestionImportError` mit einer Meldung für die Oberfläche. */
export async function readQuestionImport(file: { name: string; bytes: Uint8Array }, options: { format?: string } = {}): Promise<QuestionImportReading> {
  if (file.bytes.length > QUESTION_FILE_MAX) throw new QuestionImportError(`Die Datei ist größer als ${QUESTION_FILE_LIMIT_TEXT}.`);
  const base = file.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim();
  // Die CSV-Tabelle aus „Lernpaket ausgeben“ braucht die Bibliothek nicht.
  if (!options.format && /\.(csv|txt)$/i.test(file.name) && file.bytes[0] !== 0x50) {
    const content = new TextDecoder().decode(file.bytes);
    if (csvDelimiter(content)) {
      const bank = readQuestionCsv(content, file.name)!;
      const convert = (name: string | undefined) => convertQuestionBanks([bank], [], name, { shortAnswerAsPairs: true });
      return { ...convert(base || undefined), formatLabel: 'CSV-Tabelle', fileName: file.name, convert };
    }
  }
  const lib = await import('@teacherdotdev/question-commons');
  let reading;
  try {
    try {
      reading = await lib.readQuestionFile(file, options.format ? ({ format: options.format } as never) : undefined);
    } catch (error) {
      // Quizlet-Exporte sehen aus wie jede Zwei-Spalten-Datei und werden nur auf Wunsch gelesen: als Letztes versuchen.
      if (!(error instanceof lib.QuestionFileError) || error.code !== 'not-recognized' || !/\.(txt|tsv|csv)$/i.test(file.name)) throw error;
      reading = await lib.readQuestionFile(file, { format: 'quizlet' });
    }
  } catch (error) {
    if (error instanceof lib.QuestionFileError) throw new QuestionImportError(WORDING[error.code] ?? error.message);
    throw new QuestionImportError('Die Datei konnte nicht gelesen werden. Sie ist vermutlich beschädigt.');
  }
  const convert = (name: string | undefined) => convertQuestionBanks(reading.banks, reading.issues, name, { shortAnswerAsPairs: reading.format === 'quizlet' });
  return { ...convert(base || undefined), formatLabel: FORMAT_NAME[reading.format] ?? reading.format, fileName: file.name, convert };
}
