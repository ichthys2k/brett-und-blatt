/*
 * Hervorhebung beim Vorlesen: Der Text, der gerade gesprochen wird, bekommt auf dem Bildschirm
 * einen Rahmen mit sanftem Leuchten (CSS-Klasse `bub-spoken`). So sehen auch Kinder, die noch
 * nicht lesen können, welches Element zu dem Ton gehört. Ohne Stilregel bleibt die Seite unverändert.
 *
 * Gesucht wird das innerste sichtbare Element, dessen Text (Leerzeichen zusammengefasst) genau
 * dem gesprochenen Original entspricht. Formeln, die anders gesetzt sind, werden so nicht gefunden;
 * das ist bewusst die einfache Lösung.
 */

export const SPOKEN_CLASS = 'bub-spoken';

function norm(text: string): string {
  return text.replace(/\s+/g, ' ').trim().toLowerCase();
}

/** Entfernt alle Hervorhebungen. */
export function clearSpokenHighlight(): void {
  if (typeof document === 'undefined') return;
  for (const el of document.querySelectorAll(`.${SPOKEN_CLASS}`)) el.classList.remove(SPOKEN_CLASS);
}

/**
 * Hebt die Elemente hervor, deren Text einem der gesprochenen Texte entspricht. Vorherige
 * Hervorhebungen fallen weg. Nur innerste Treffer zählen, damit nicht der ganze Bereich leuchtet.
 */
export function markSpokenHighlight(texts: readonly string[]): void {
  clearSpokenHighlight();
  if (typeof document === 'undefined') return;
  const wanted = new Set(texts.map(norm).filter((t) => t.length > 0));
  if (wanted.size === 0) return;
  for (const el of document.body.querySelectorAll<HTMLElement>('*')) {
    if (el.closest('script, style, [aria-hidden="true"]')) continue;
    const text = norm(el.textContent ?? '');
    if (!wanted.has(text)) continue;
    // Ein Kind mit demselben Text ist der bessere Treffer.
    if (Array.from(el.children).some((child) => norm(child.textContent ?? '') === text)) continue;
    if (el.getClientRects().length === 0) continue;
    el.classList.add(SPOKEN_CLASS);
  }
}
