/*
 * Die Bauleiste ganz mit der Tastatur (#2577): Zahlen und Buchstaben drücken den Knopf, der sie zeigt (`data-taste`). E
 * geht ins Menü (auch Tab), dort wandern die Pfeile und Enter drückt. Katalog, Karte und Menü geben die Maus frei (`data-maus-frei`);
 * sind sie zu, fängt die Welt sie ohne Klick wieder. E öffnet das Werkzeugmenü, nie das Weltmenü (`WorldMenu`: nur Esc).
 */
import { collectFocusableCandidates, findNextFocusTarget, topModal } from '@brett-und-blatt/ui';
import { useEffect } from 'react';

type Arrow = 'up' | 'down' | 'left' | 'right';
const ARROWS: Readonly<Record<string, Arrow>> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
/** Die Tastaturbedienung ist im Menü. */
const MENU = 'data-maus-frei';

/** Was auf der Taste steht: Zahlen nach ihrer Lage (auch mit Umschalt), Buchstaben nach ihrer Beschriftung. */
export function keyName(e: Pick<KeyboardEvent, 'code' | 'key' | 'shiftKey'>): string | null {
  const digit = /^(?:Digit|Numpad)(\d)$/.exec(e.code)?.[1];
  if (digit !== undefined) return e.shiftKey ? `⇧${digit}` : digit;
  return !e.shiftKey && /^[a-z]$/i.test(e.key) ? e.key.toUpperCase() : null;
}

const catalogOf = (root: Element): HTMLElement | null => root.querySelector('[data-testid="hill-katalog"]');
const cardOf = (root: Element): HTMLElement | null => root.querySelector('.hfa-karte');
const closerOf = (panel: HTMLElement): HTMLElement | undefined =>
  panel.querySelector<HTMLElement>('.hfa-zu') ?? [...panel.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Schließen');

function leaveMenu(root: Element): void {
  root.removeAttribute(MENU);
  (document.activeElement as HTMLElement | null)?.blur();
}

function enterMenu(root: Element): void {
  root.setAttribute(MENU, '');
  const bar = root.querySelector<HTMLElement>('.hfa-werkzeuge');
  (bar?.querySelector<HTMLElement>('[aria-pressed="true"]') ?? bar?.querySelector<HTMLElement>('button'))?.focus();
}

/** Alles weg, was die Maus frei hält: Menü, Katalog oder Karte. */
export function closePanels(selector: string): void {
  const root = document.querySelector(selector);
  if (!root) return;
  leaveMenu(root);
  const panel = catalogOf(root) ?? cardOf(root);
  if (panel) closerOf(panel)?.click();
}

function move(root: HTMLElement, start: HTMLElement, direction: Arrow): void {
  const from = document.activeElement;
  if (!(from instanceof HTMLElement) || !root.contains(from) || from === root || from.matches('.hill-flaeche')) {
    const first = start.querySelector<HTMLElement>('button[aria-pressed="true"]') ?? start.querySelector<HTMLElement>('button:not([disabled])');
    first?.focus();
    return;
  }
  const { candidates, byId } = collectFocusableCandidates(root);
  const next = findNextFocusTarget(from.getBoundingClientRect(), candidates.filter((c) => byId.get(c.id) !== from && !byId.get(c.id)!.matches('.hill-flaeche')), direction);
  if (next) byId.get(next)?.focus();
}

export function useBuildKeys(selector: string, on = true): void {
  useEffect(() => {
    if (!on) return undefined;
    const key = (e: KeyboardEvent): void => {
      const root = document.querySelector<HTMLElement>(selector);
      if (!root || e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.target as Element | null)?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      // Die Baufläche von oben ist selbst ein Fenster; jedes andere hat eigene Tasten.
      const modal = topModal();
      if (modal && modal !== root) return;
      const catalog = catalogOf(root);
      const card = cardOf(root);
      const menu = root.hasAttribute(MENU);
      const take = (): void => {
        e.preventDefault();
        e.stopPropagation();
      };

      // E geht ins Menü und wieder heraus; vorher legt es Katalog und Karte weg.
      if (e.code === 'KeyE') {
        if (!root.matches('.ezw') || e.repeat) return;
        take();
        if (catalog || card) {
          closerOf((catalog ?? card)!)?.click();
          leaveMenu(root);
        } else if (menu) leaveMenu(root);
        else enterMenu(root);
        return;
      }
      if (e.code === 'Tab') {
        if (!root.matches('.ezw')) return;
        take();
        if (catalog) {
          const groups = [...catalog.querySelectorAll<HTMLElement>('.hfa-gruppen button')];
          const at = groups.findIndex((g) => g.getAttribute('aria-pressed') === 'true');
          groups[(at + (e.shiftKey ? -1 : 1) + groups.length) % groups.length]?.click();
          (document.activeElement as HTMLElement | null)?.blur();
        } else if (menu) leaveMenu(root);
        else enterMenu(root);
        return;
      }
      const arrow = ARROWS[e.code];
      if (arrow) {
        const panel = catalog ?? card ?? (menu ? root : null);
        if (!panel) return;
        take();
        move(root, panel, arrow);
        return;
      }
      if (e.code === 'Escape') {
        const panel = catalog ?? card;
        const more = root.querySelector<HTMLElement>('[data-knopf="mehr"][aria-expanded="true"][data-taste="0"]');
        if (!panel && !more && !menu) return;
        take();
        if (panel) closerOf(panel)?.click();
        else more?.click();
        leaveMenu(root);
        return;
      }
      // Enter drückt den Knopf selbst; die Baufläche und die Welt sollen davon nichts mitbekommen.
      if (e.code === 'Enter' || e.code === 'Space') {
        const at = document.activeElement;
        if ((menu || catalog || card) && at instanceof HTMLButtonElement && root.contains(at)) {
          e.stopPropagation();
          // Ein Werkzeug gewählt: zurück ins Spiel.
          if (at.closest('.hfa-werkzeuge') && at.dataset.knopf !== 'mehr') setTimeout(() => leaveMenu(root));
        }
        return;
      }
      const name = e.repeat ? null : keyName(e);
      if (!name) return;
      // Im Katalog gehören die Zahlen den Häusern.
      const scope = catalog && /\d/.test(name) ? '[data-testid="hill-katalog"] ' : '';
      const button = document.querySelector<HTMLButtonElement>(`${selector} ${scope}[data-taste="${name}"]`);
      if (!button || button.disabled) return;
      take();
      button.click();
      if (button.dataset.knopf !== 'mehr') leaveMenu(root);
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [selector, on]);
}
