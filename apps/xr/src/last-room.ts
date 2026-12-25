/** Der zuletzt betretene Tisch, für „Weiterspielen“ am Eingang. Nur auf diesem Gerät; öffentliche Tavernen zählen nicht. */
import { parseRoomCode } from '@brett-und-blatt/online';

const KEY = 'brett-und-blatt-xr-letzter-tisch';
let memory: string | null = null;

export function loadLastRoom(): string | null {
  try {
    const stored = localStorage.getItem(KEY);
    return stored ? parseRoomCode(stored) : memory;
  } catch {
    return memory;
  }
}

export function saveLastRoom(code: string): void {
  memory = code;
  try {
    localStorage.setItem(KEY, code);
  } catch {
    // nur bis zum Neuladen
  }
}

export function forgetLastRoom(): void {
  memory = null;
  try {
    localStorage.removeItem(KEY);
  } catch {
    // ohne Speicher nichts zu löschen
  }
}

/** Gibt es den Tisch noch? Ohne Antwort des Servers gilt „ja“, damit ein Funkloch ihn nicht vergisst. */
export async function roomExists(server: string, code: string): Promise<boolean> {
  const known = (await fetch(`${server}/rooms/${encodeURIComponent(code)}`)
    .then((r) => r.json())
    .catch(() => null)) as { exists?: boolean } | null;
  return known?.exists !== false;
}
