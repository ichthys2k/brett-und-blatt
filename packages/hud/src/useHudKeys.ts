import { useEffect, useRef } from 'react';
import { bindingsFor, type ActionId, type HudSpec } from './light';

/*
 * Tasten des HUD im Spiel (Abschnitt 4.2): Ziffern 1–9 wählen einen Platz der Leiste (bzw. rufen Kontrollgruppen, Umschalt +
 * Ziffer belegt sie, H5), die übrigen Tasten lösen die Aktionen
 * aus der Belegung des aktuellen Modus aus (`B` Beutel, `C` Modus …). Aktionen mit `worldInput` (Benutzen, Setzen,
 * Springen) bleiben bei `WorldInputManager`. Nichts passiert in Eingabefeldern, mit Strg/Alt/Meta oder bei offenem Fenster.
 */

export interface HudKeyOptions {
  spec: HudSpec;
  mode: string;
  /** Ziffer gedrückt: Platz `index` (0-basiert) wählen. */
  onSlot?: (index: number) => void;
  /** Umschalt + Ziffer (Kontrollgruppe belegen, H5 #1808): Platz `index` (0-basiert). */
  onStoreSlot?: (index: number) => void;
  onAction: (action: ActionId) => void;
  /** Aus, solange ein Fenster offen ist (das Fenster hat eigene Tasten). */
  enabled?: boolean;
}

function typing(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return Boolean(el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)));
}

export function useHudKeys({ spec, mode, onSlot, onStoreSlot, onAction, enabled = true }: HudKeyOptions): void {
  const latest = useRef({ spec, mode, onSlot, onStoreSlot, onAction, enabled });
  latest.current = { spec, mode, onSlot, onStoreSlot, onAction, enabled };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const cur = latest.current;
      if (!cur.enabled || event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey || typing(event.target)) return;
      // Ein offenes Fenster (Dialog, Großansicht) hat Vorrang.
      if (document.querySelector('[aria-modal="true"]')) return;
      const digit = /^Digit([1-9])$/.exec(event.code);
      if (digit && cur.onSlot && !event.shiftKey) {
        cur.onSlot(Number(digit[1]) - 1);
        return;
      }
      if (digit && cur.onStoreSlot && event.shiftKey) {
        cur.onStoreSlot(Number(digit[1]) - 1);
        return;
      }
      const actions = new Map(cur.spec.actions.map((a) => [a.id, a]));
      const binding = bindingsFor(cur.spec, cur.mode, 'keyboard').find((b) => b.input === `key:${event.code}` && (b.gesture ?? 'press') === 'press' && !actions.get(b.action)?.worldInput);
      if (!binding) return;
      cur.onAction(binding.action);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
