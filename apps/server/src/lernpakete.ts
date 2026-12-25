import { createOfficialLearn } from '@brett-und-blatt/online';

/*
 * Mitgelieferter Lernstoff an öffentlichen Tischen: Der Server liest Themenverzeichnis und Pakete bei Bedarf von der Web-App
 * (`INHALTE_URL`, Ordner `inhalte/`); für das Worker-Bundle wären die Dateien zu groß. Ein Speicher je Adresse, gemeinsam für alle
 * Räume dieser Instanz.
 */

/** Rückfall, wenn `INHALTE_URL` fehlt. */
const DEFAULT_BASE = 'https://spiele.lipponer.de/inhalte/';
const LOAD_TIMEOUT_MS = 8000;

const readers = new Map<string, ReturnType<typeof createOfficialLearn>>();

export function officialLearnFor(base: string = DEFAULT_BASE): ReturnType<typeof createOfficialLearn> {
  let reader = readers.get(base);
  if (!reader) {
    reader = createOfficialLearn({
      now: () => Date.now(),
      load: async (file) => {
        // Nur Dateien dieser Adresse: Umleitungen gelten als Fehler.
        const response = await fetch(new URL(file, base), { redirect: 'manual', signal: AbortSignal.timeout(LOAD_TIMEOUT_MS) });
        if (response.status !== 200) throw new Error(`Lernpaket ${file}: Status ${response.status}`);
        return response.text();
      },
    });
    readers.set(base, reader);
  }
  return reader;
}
