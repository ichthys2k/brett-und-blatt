/*
 * Spielstand-Übernahme aus dem eigenständigen Emoji Clicker (#847): Der alte Clicker gibt seinen Stand als Export-Code
 * aus (Base64 von JSON mit u. a. `lifetimeEmojis`, `creationDate`, `version`, `gameVersion`). Brezelbach liest ihn nur
 * lokal ein und schreibt ein einmaliges Startguthaben gut. Die Gebäude und Verbesserungen des alten Spiels haben keine
 * Entsprechung und werden nicht übernommen – nur die Lebensleistung (`lifetimeEmojis`), sublinear umgerechnet.
 */

/** Größtes Startguthaben (Brezeln): reicht für einen Vorsprung, nicht um das Spiel zu überspringen. */
export const IMPORT_CAP = 1e12;

/** Der Export-Code darf höchstens so lang sein (Zeichen), damit nichts Absurdes eingelesen wird. */
export const IMPORT_MAX_CHARS = 200_000;

export interface ImportPreview {
  /** Kennung des Spielstands (`creationDate` des alten Clickers): derselbe Stand zählt nur einmal je Pass. */
  id: string;
  /** Lebensleistung im alten Clicker. */
  lifetime: number;
  /** Startguthaben in Brezeln. */
  amount: number;
}

/** Startguthaben aus der Lebensleistung: 10^(log10(x) / 4), höchstens `IMPORT_CAP`; unter 1 nichts. */
export function importAmount(lifetime: number): number {
  if (!Number.isFinite(lifetime) || lifetime < 1) return 0;
  return Math.min(IMPORT_CAP, Math.floor(10 ** (Math.log10(lifetime) / 4)));
}

function decode(code: string): string | null {
  const clean = code.replace(/^[\s"'`]+|[\s"'`]+$/g, '').replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  if (clean.length === 0 || clean.length > IMPORT_MAX_CHARS || !/^[A-Za-z0-9+/]+=*$/.test(clean)) return null;
  try {
    const binary = globalThis.atob(clean.padEnd(Math.ceil(clean.length / 4) * 4, '='));
    return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
  } catch {
    return null;
  }
}

/** Liest einen Export-Code. Nie wirft die Funktion; Fehler kommen als Text für die Anzeige. */
export function parseEmojiClickerSave(code: string): ImportPreview | { error: string } {
  const text = decode(code);
  if (text === null) return { error: 'Das sieht nicht wie ein Spielstand aus. Kopiere den ganzen Export-Code aus dem alten Emoji Clicker.' };
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { error: 'Der Spielstand ist beschädigt und lässt sich nicht lesen.' };
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return { error: 'Das ist kein Spielstand des Emoji Clickers.' };
  const save = data as Record<string, unknown>;
  const lifetime = save.lifetimeEmojis;
  if (typeof lifetime !== 'number' || !Number.isFinite(lifetime) || lifetime < 0) return { error: 'Das ist kein Spielstand des Emoji Clickers.' };
  const stamp = typeof save.creationDate === 'number' ? save.creationDate : typeof save.startTime === 'number' ? save.startTime : NaN;
  if (!Number.isFinite(stamp) || stamp <= 0) return { error: 'Dem Spielstand fehlt seine Kennung.' };
  const amount = importAmount(lifetime);
  if (amount < 1) return { error: 'In diesem Spielstand steckt noch nichts, das sich übernehmen ließe.' };
  return { id: `ec:${Math.floor(stamp)}`, lifetime, amount };
}
