/**
 * Gemalte Motive auf Karten am 3D-Tisch: Die Tischbeschreibung nennt nur einen Bildschlüssel (`avatar:🐶`,
 * `quartett:tiere/…`), die App sagt, wo das Bild liegt. Ohne three.js, damit die App den Auflöser beim Start setzen kann.
 */
export type TableImageResolver = (key: string) => string | undefined;

let resolver: TableImageResolver | null = null;

export function setTableImageResolver(next: TableImageResolver | null): void {
  resolver = next;
}

interface Entry {
  image: HTMLImageElement;
  ready: boolean;
  waiting: Set<() => void>;
}

const entries = new Map<string, Entry>();

/**
 * Das geladene Bild zu einem Schlüssel. Ist es noch unterwegs, kommt `null` zurück und `onReady` wird gerufen, sobald
 * es da ist. Ohne Auflöser, Bild oder bei einem Ladefehler bleibt es bei `null` (die Karte zeigt dann ihr Zeichen).
 */
export function tableImage(key: string | undefined, onReady?: () => void): HTMLImageElement | null {
  if (!key || typeof Image === 'undefined') return null;
  const url = resolver?.(key);
  if (!url) return null;
  let entry = entries.get(url);
  if (!entry) {
    const image = new Image();
    const created: Entry = { image, ready: false, waiting: new Set() };
    image.onload = () => {
      created.ready = true;
      for (const fn of created.waiting) fn();
      created.waiting.clear();
    };
    image.onerror = () => {
      created.waiting.clear();
      entries.delete(url);
    };
    image.crossOrigin = 'anonymous';
    image.src = url;
    entries.set(url, (entry = created));
  }
  if (entry.ready) return entry.image;
  if (onReady) entry.waiting.add(onReady);
  return null;
}

/**
 * Formeln auf Karten (`\(…\)`, wie in Anki): Gesetzt wird in der App (KaTeX), die Karte bekommt ein fertiges Bild.
 * Liefert `null`, solange noch gesetzt wird, und ruft dann `onReady`.
 */
export type TableFormulaPainter = (text: string, width: number, height: number, color: string, onReady: () => void) => HTMLCanvasElement | null;

let painter: TableFormulaPainter | null = null;

export function setTableFormulaPainter(next: TableFormulaPainter | null): void {
  painter = next;
}

export function tableFormula(text: string, width: number, height: number, color: string, onReady: () => void): HTMLCanvasElement | null {
  return painter ? painter(text, width, height, color, onReady) : null;
}
