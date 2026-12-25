import { mathToSpeech, speechBlocks } from '@brett-und-blatt/engine';

/*
 * Schlüssel der Vorleser-Aufnahmen (#1444): reine Rechnung, gemeinsam für die Web-App (`vorleser.ts`) und die VR-App.
 */

export const VOICE = 'vorleser-kind';

/** Verzeichnis der Aufnahmen: Hash bzw. Sprechtext → Dateikennung. */
export type RecordingIndex = Readonly<Record<string, string>>;

/** Sprechtext wie ihn Manifest und Render-Skript verwenden. */
export function speechText(text: string): string {
  return mathToSpeech(text).replace(/\s+/g, ' ').trim();
}

/** FNV-1a 64-bit als Hex – stabiler Dateischlüssel (muss zum Render-Skript passen). */
function fnv1a64(input: string): string {
  let h = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  for (let i = 0; i < input.length; i++) {
    h ^= BigInt(input.charCodeAt(i));
    h = (h * prime) & 0xffffffffffffffffn;
  }
  return h.toString(16).padStart(16, '0');
}

export function speechHashFromSpoken(spoken: string, voice = VOICE): string {
  return fnv1a64(`${voice}\n${spoken}`);
}

export function speechHash(text: string, voice = VOICE): string {
  return speechHashFromSpoken(speechText(text), voice);
}

/** Dateikennungen der Bausteine eines Textes (Wörter, Zahlgruppen), wenn der Text als Ganzes keine Aufnahme hat. */
function blockIds(files: RecordingIndex, spoken: string): string[] | null {
  const blocks = speechBlocks(spoken);
  if (blocks.length < 2) return null;
  const ids: string[] = [];
  for (const block of blocks) {
    const id = files[speechHashFromSpoken(block)];
    if (!id) return null;
    ids.push(id);
  }
  return ids;
}

/** Kennungen der Aufnahmen für einen Sprechtext: eine Datei für den ganzen Text oder die Bausteine; sonst null. */
export function recordingIdsIn(files: RecordingIndex, spoken: string): string[] | null {
  const id = files[speechHashFromSpoken(spoken)] ?? files[spoken];
  return id ? [id] : blockIds(files, spoken);
}
