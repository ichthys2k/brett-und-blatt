/*
 * Direkter Zugriff auf den Gerätespeicher für die Passverwaltung (`passes.ts`). `passGuard.ts` setzt hier die
 * ursprünglichen Funktionen ein, damit der Wechsel selbst nie von der Sperre für veraltete Reiter getroffen wird.
 */
export const rawStorage = {
  get: (key: string): string | null => window.localStorage.getItem(key),
  set: (key: string, value: string): void => window.localStorage.setItem(key, value),
  remove: (key: string): void => window.localStorage.removeItem(key),
};
