import { DOC_LIMITS, draftDocument, htmlElements, markdownElements, pdfElements, type Draft, type DocElement, type PdfPiece } from '@brett-und-blatt/engine';
import { unzipSync, zipSync } from 'fflate';

/*
 * Word-, Markdown-, Text- und PDF-Dateien im Browser als Entwurf lesen (Lehrerwerkstatt Etappe 3, #2247). Nichts wird hochgeladen.
 * mammoth und pdf.js kommen erst beim ersten Einlesen (eigene Stücke, nicht in der Startschale). Die Zerlegung steht in der Engine
 * (`anki/docImport.ts`).
 */

export const DOCUMENT_ACCEPT = '.docx,.pdf,.md,.markdown,.txt,application/pdf,text/plain,text/markdown,application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export const DOCUMENT_LIMITS = { fileBytes: 10_000_000, textBytes: 1_000_000, xmlBytes: 12_000_000, pages: 30 } as const;

/** Meldung für die Oberfläche. */
export class DocumentError extends Error {}

const megabytes = (n: number) => `${n / 1_000_000} MB`;

export function decodeText(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    // Ältere Textdateien unter Windows.
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/**
 * Schützt vor winzigen Dateien, die riesig auseinandergehen: Nur die Textteile werden entpackt, höchstens so groß wie im
 * Verzeichnis angegeben, und daraus entsteht ein neues Archiv für den Leser. Bilder bleiben leer (sie werden nie gelesen).
 */
export function checkDocx(bytes: Uint8Array): Uint8Array {
  let xml = 0;
  let document = false;
  let clean: Record<string, Uint8Array> = {};
  const other: string[] = [];
  try {
    clean = unzipSync(bytes, {
      filter: (file) => {
        if (file.name === 'word/document.xml') document = true;
        if (!/\.(xml|rels)$/i.test(file.name)) {
          other.push(file.name);
          return false;
        }
        xml += file.originalSize;
        return xml <= DOCUMENT_LIMITS.xmlBytes;
      },
    });
  } catch {
    throw new DocumentError('Das ist keine lesbare Word-Datei (.docx).');
  }
  if (!document) throw new DocumentError('Das ist keine lesbare Word-Datei (.docx).');
  if (xml > DOCUMENT_LIMITS.xmlBytes) throw new DocumentError('Die Word-Datei ist zu umfangreich. Teile sie in kleinere Dokumente.');
  for (const name of other) clean[name] = new Uint8Array(0);
  return zipSync(clean, { level: 0 });
}

async function docxElements(buffer: ArrayBuffer): Promise<DocElement[]> {
  const checked = checkDocx(new Uint8Array(buffer));
  const module = await import('mammoth');
  const mammoth = module.default ?? module;
  const { value } = await mammoth.convertToHtml(
    { arrayBuffer: checked.slice().buffer },
    {
      // Bilder werden nur gezählt, nie gelesen; verlinkte Dateien bleiben aus (Voreinstellung).
      convertImage: mammoth.images.imgElement(() => Promise.resolve({ src: '' })),
      styleMap: ["p[style-name='Title'] => h1:fresh", "p[style-name='Titel'] => h1:fresh"],
    },
  );
  return htmlElements(value);
}

async function pdfFileElements(buffer: ArrayBuffer): Promise<{ elements: DocElement[]; more: boolean }> {
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  // Nur Text: keine Schriften, kein WebAssembly, keine Formulare, nie `eval` (pdf.js 6 nutzt es ohnehin nicht mehr).
  const options = { data: new Uint8Array(buffer), isEvalSupported: false, enableXfa: false, disableFontFace: true, useWasm: false, useWorkerFetch: false };
  const task = pdfjs.getDocument(options);
  try {
    const pdf = await task.promise;
    const pages: PdfPiece[][] = [];
    let chars = 0;
    for (let no = 1; no <= Math.min(pdf.numPages, DOCUMENT_LIMITS.pages) && chars < DOC_LIMITS.chars; no++) {
      const page = await pdf.getPage(no);
      const content = await page.getTextContent();
      const pieces: PdfPiece[] = [];
      for (const item of content.items) {
        if (!('str' in item) || chars >= DOC_LIMITS.chars) continue;
        chars += item.str.length;
        pieces.push({ str: item.str, x: Number(item.transform[4]), y: Number(item.transform[5]), width: item.width, height: item.height || Math.abs(Number(item.transform[3])) });
      }
      pages.push(pieces);
    }
    return { elements: pdfElements(pages), more: pdf.numPages > DOCUMENT_LIMITS.pages };
  } finally {
    void task.destroy();
  }
}

/** Liest eine Datei als Entwurf. Wirft `DocumentError` mit einer Meldung für die Oberfläche. */
export async function readDocument(file: File): Promise<Draft> {
  const type = /\.(docx|pdf|md|markdown|txt)$/i.exec(file.name)?.[1]?.toLowerCase();
  if (!type) throw new DocumentError(/\.(doc|odt|pages)$/i.test(file.name) ? 'Dieses Format geht noch nicht. Speichere das Dokument als .docx oder PDF.' : 'Lesen lassen sich .docx, .pdf, .md und .txt.');
  const text = type !== 'docx' && type !== 'pdf';
  const max = text ? DOCUMENT_LIMITS.textBytes : DOCUMENT_LIMITS.fileBytes;
  if (file.size > max) throw new DocumentError(`Die Datei ist größer als ${megabytes(max)}.`);
  let elements: DocElement[];
  let more = false;
  try {
    const buffer = await file.arrayBuffer();
    if (type === 'docx') elements = await docxElements(buffer);
    else if (type === 'pdf') ({ elements, more } = await pdfFileElements(buffer));
    else elements = markdownElements(decodeText(new Uint8Array(buffer)));
  } catch (error) {
    if (error instanceof DocumentError) throw error;
    if ((error as Error | null)?.name === 'PasswordException') throw new DocumentError('Das PDF ist mit einem Kennwort geschützt.');
    throw new DocumentError('Die Datei ließ sich nicht lesen. Ist sie beschädigt, oder fehlt beim ersten Mal die Internetverbindung?');
  }
  const draft = draftDocument(elements);
  if (!draft.parts.length) throw new DocumentError(type === 'pdf' ? 'In diesem PDF steht kein Text – vermutlich ist es eingescannt. Texterkennung gibt es noch nicht.' : 'In der Datei steht kein Text, der sich übernehmen lässt.');
  return { ...draft, truncated: draft.truncated || more };
}
