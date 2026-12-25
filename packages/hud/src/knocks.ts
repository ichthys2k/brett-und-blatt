/*
 * Anklopfende für die VR-Tafel (#2467): In der Brille ist das Antwortfeld der Web-App (DOM) unsichtbar. Die Web-App legt
 * hier ab, wer gerade vor der Tür steht und wie geantwortet wird; `XrHud` (`@brett-und-blatt/hud/xr`) zeigt daraus eine
 * Tafel. Ohne React, three und DOM, damit die Seite es ohne die VR-Teile laden kann.
 */

export interface XrKnocker {
  id: string;
  name: string;
  /** Ein Tisch-Bildschirm, keine Person. */
  display?: true;
}

export interface XrKnocks {
  knocks: readonly XrKnocker[];
  answer: (id: string, ok: boolean) => void;
}

let current: XrKnocks | null = null;
const listeners = new Set<() => void>();

const emit = () => {
  for (const fn of listeners) fn();
};

/** Meldet die Anklopfenden der laufenden Seite; die Rückgabe nimmt genau diese Meldung wieder weg. */
export function publishXrKnocks(next: XrKnocks): () => void {
  current = next;
  emit();
  return () => {
    if (current !== next) return;
    current = null;
    emit();
  };
}

export function xrKnocks(): XrKnocks | null {
  return current;
}

export function subscribeXrKnocks(fn: () => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
