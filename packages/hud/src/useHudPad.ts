import { useInputIntent, type InputIntent } from '@brett-und-blatt/ui';
import { useEffect, useRef } from 'react';
import { PAD_INPUTS, bindingsFor, type ActionId, type HudSpec } from './light';

/*
 * Controller im Spiel (H2 #1805, Abschnitt 4.2): Die Tasten des Gamepads lösen die Aktionen aus der Belegung des Modus
 * aus (Y Beutel, Steuerkreuz bei `dpad: 'hud'` …). Aktionen mit `worldInput` (Benutzen, Sekundär, Springen) bleiben bei
 * `WorldInputManager`. Solange kein Fenster offen ist, hält der Wächter die Absichten der Plattform von der Seite fern:
 * B verlässt die Welt nicht, LB/RB wechseln keine Reiter, A drückt keinen Knopf hinter der Bühne. Start bleibt frei
 * (Schnellzugriff). Ist ein Fenster offen, bedient die Plattform es wie jedes Konsolen-Fenster.
 */

export interface HudPadOptions {
  spec: HudSpec;
  mode: string;
  onAction: (action: ActionId) => void;
  /** Aus, solange ein HUD-Fenster offen ist. */
  enabled?: boolean;
}

/** Ein sichtbares Fenster (`aria-modal`) liegt über der Welt. */
export function modalOpen(): boolean {
  if (typeof document === 'undefined') return false;
  return [...document.querySelectorAll<HTMLElement>('[aria-modal="true"]')].some((el) => el.getClientRects().length > 0);
}

/** Absichten, die in der Welt nichts auf der Seite auslösen dürfen. */
const GUARDED: ReadonlySet<InputIntent> = new Set(['up', 'down', 'left', 'right', 'confirm', 'cancel', 'secondary', 'inspect', 'zonePrev', 'zoneNext', 'scrollUp', 'scrollDown']);

export function useHudPad({ spec, mode, onAction, enabled = true }: HudPadOptions): void {
  const latest = useRef({ spec, mode, onAction, enabled });
  latest.current = { spec, mode, onAction, enabled };

  useInputIntent((intent) => GUARDED.has(intent) && !modalOpen(), 20);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return undefined;
    let frame = 0;
    let before: boolean[] = [];
    const tick = () => {
      frame = requestAnimationFrame(tick);
      const pad = [...navigator.getGamepads()].find((p) => p && p.connected);
      if (!pad) {
        before = [];
        return;
      }
      const now = PAD_INPUTS.map((_, i) => {
        const b = pad.buttons[i];
        return Boolean(b && (b.pressed || b.value > 0.5));
      });
      const cur = latest.current;
      if (cur.enabled && !modalOpen()) {
        const actions = new Map(cur.spec.actions.map((a) => [a.id, a]));
        const bindings = bindingsFor(cur.spec, cur.mode, 'gamepad');
        now.forEach((down, i) => {
          if (!down || before[i]) return;
          const binding = bindings.find((x) => x.input === PAD_INPUTS[i] && (x.gesture ?? 'press') === 'press' && !actions.get(x.action)?.worldInput);
          if (binding) cur.onAction(binding.action);
        });
      }
      before = now;
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);
}
