/** Liest eine Serverantwort als JSON; bei unlesbarem Text (Proxy-Fehlerseite, anderes Protokoll) `null` statt einer Ausnahme (WEB-K-6). */
export function parseServerMessage<T>(text: string): T | null {
  try {
    const value: unknown = JSON.parse(text);
    return value && typeof value === 'object' ? (value as T) : null;
  } catch {
    return null;
  }
}
