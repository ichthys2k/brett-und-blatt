/** Platzhalter für `unpdf` (siehe `vite.config.ts`): PDF-Dateien liest der Fragen-Import nicht (#1767). */
const nein = (): never => {
  throw new Error('PDF wird nicht unterstützt.');
};
export const getDocumentProxy = nein;
export const getResolvedPDFJS = nein;
export const extractText = nein;
