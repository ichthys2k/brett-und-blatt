/*
 * Tafel als Code zum Kopieren (#2297): die JSON-Ausgabe, mit gzip gepackt und als Base64url hinter `1t~`. Nichts geht an einen Server.
 */
import { BOARD_FILE_MAX, BoardImportError } from '../../../../packages/games/grosser-preis/src/boards';

export const BOARD_CODE_PREFIX = '1t~';
/** Längere Eingaben werden gar nicht erst entpackt. */
const CODE_MAX = 200_000;

export async function boardToCode(json: string): Promise<string> {
  const stream = new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return BOARD_CODE_PREFIX + btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Eingefügter Text: ein Code oder direkt JSON. Gibt den JSON-Text zurück; das Entpacken bricht bei Übergröße ab. */
export async function codeToJson(input: string): Promise<string> {
  const text = input.trim();
  if (text.startsWith('{')) return text;
  const code = text.replace(/\s+/g, '');
  if (!code.startsWith(BOARD_CODE_PREFIX) || code.length > CODE_MAX) throw new BoardImportError('Das ist weder ein Tafel-Code (beginnt mit „1t~“) noch JSON.');
  try {
    const binary = atob(code.slice(BOARD_CODE_PREFIX.length).replace(/-/g, '+').replace(/_/g, '/'));
    const stream = new Blob([Uint8Array.from(binary, (c) => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'));
    const reader = stream.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > BOARD_FILE_MAX) {
        void reader.cancel();
        throw new BoardImportError('Der Code ist zu groß.');
      }
      chunks.push(value);
    }
    return new TextDecoder().decode(await new Blob(chunks as BlobPart[]).arrayBuffer());
  } catch (error) {
    if (error instanceof BoardImportError) throw error;
    throw new BoardImportError('Der Code ist unvollständig oder beschädigt.');
  }
}
