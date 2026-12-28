import { modalOpen, useHudPad } from '@brett-und-blatt/hud';
import { padPointerActive } from '@brett-und-blatt/ui';
import { useEffect, useRef, type RefObject } from 'react';
import type { HudSpec } from '@brett-und-blatt/hud/light';
import type { StratInputActions } from './InputLayer';

/*
 * Controller: Der linke Stick schiebt die Kamera unter einem festen Fadenkreuz in der Mitte, der rechte zoomt. A wählt oder
 * schickt los, X nimmt den Umkreis, Y alle Figuren, RT rückt vor, LT hängt an, das Steuerkreuz wandert durch die Knöpfe.
 */

const DEAD = 0.18;
const axis = (v: number | undefined): number => (Math.abs(v ?? 0) < DEAD ? 0 : (v ?? 0));

/** Kennungen der Aktionen in der `HudSpec` des Spiels. */
export interface StratPadIds {
  ok: string;
  circle: string;
  all: string;
  cancel: string;
  advance: string;
  idle: string;
  group: string;
  up: string;
  down: string;
  left: string;
  right: string;
  map: string;
  phrases?: string;
}

export interface PadControlsProps {
  spec: HudSpec;
  ids: StratPadIds;
  mode: string;
  /** Halbmesser (m) der Kreiswahl. */
  circle: number;
  /** Knöpfe, durch die das Steuerkreuz wandert. */
  selector: string;
  actions: StratInputActions;
  root: RefObject<HTMLElement | null>;
  enabled: boolean;
  onMap: () => void;
  onPhrases?: () => void;
  /** Der Controller wurde benutzt (Fadenkreuz zeigen). */
  onUse: () => void;
}

export function PadControls({ spec, ids: A, mode, circle, selector, actions, root, enabled, onMap, onPhrases, onUse }: PadControlsProps) {
  const latest = useRef({ actions, enabled, onUse });
  latest.current = { actions, enabled, onUse };

  const buttons = (): HTMLElement[] => {
    const el = root.current;
    if (!el) return [];
    const wheel = el.querySelectorAll<HTMLElement>('.hud-phrases button');
    const all = wheel.length > 0 ? wheel : el.querySelectorAll<HTMLElement>(selector);
    return [...all].filter((b) => b.getClientRects().length > 0);
  };
  const focused = (): HTMLElement | null => {
    const at = document.activeElement as HTMLElement | null;
    return at && buttons().includes(at) ? at : null;
  };
  /** Nächster Knopf in einer Richtung; ohne Fokus der erste der Leiste. */
  const step = (dx: number, dy: number) => {
    const list = buttons();
    const at = focused();
    if (!at) return firstButton()?.focus({ preventScroll: true });
    const mid = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    };
    const a = mid(at);
    let best: HTMLElement | null = null;
    let bestScore = Infinity;
    for (const b of list) {
      if (b === at) continue;
      const p = mid(b);
      const along = (p.x - a.x) * dx + (p.y - a.y) * dy;
      const side = Math.abs((p.x - a.x) * dy) + Math.abs((p.y - a.y) * dx);
      if (along < 6) continue;
      const score = along + side * 2.2;
      if (score < bestScore) {
        bestScore = score;
        best = b;
      }
    }
    best?.focus({ preventScroll: true });
  };
  const firstButton = (): HTMLElement | undefined => {
    const list = buttons();
    return list.find((b) => b.closest('.hud-deck-grid')) ?? list[0];
  };
  /** Knopf drücken: Braucht der Befehl ein Ziel, gehört A danach dem Fadenkreuz; wechselt die Seite, geht es dort weiter. */
  const press = (at: HTMLElement) => {
    const page = at.closest('[data-hud-deck]')?.getAttribute('data-hud-deck');
    at.click();
    if (actions.s.targeting) return at.blur();
    window.setTimeout(() => {
      const now = root.current?.querySelector('[data-hud-deck]')?.getAttribute('data-hud-deck');
      if (page && now !== page) firstButton()?.focus({ preventScroll: true });
    }, 60);
  };
  const reticle = (): { x: number; z: number; id: number | null } | null => {
    const api = actions.s.api.current;
    if (!api) return null;
    const { width, height } = api.size();
    const g = api.groundAt(width / 2, height / 2);
    if (!g) return null;
    const hasUnits = actions.s.selectedUnits().length > 0;
    const id = api.actorAt(width / 2, height / 2, (n) => !hasUnits || !actions.s.live.selected.has(n), 18);
    return { x: g[0], z: g[1], id };
  };

  useHudPad({
    spec,
    mode,
    enabled,
    onAction: (id) => {
      onUse();
      const s = actions.s;
      const box = s.api.current?.size();
      if (box) s.pointer = { x: box.width / 2, y: box.height / 2, touch: false };
      switch (id) {
        case A.ok: {
          const at = focused();
          if (at) return press(at);
          const r = reticle();
          if (!r) return;
          if (s.targeting) return actions.target(r.x, r.z, r.id);
          if (r.id !== null && s.isOwnUnit(r.id)) return actions.select([r.id], actions.shift);
          if (s.selectedUnits().length > 0) {
            if (!actions.context(r.id, r.x, r.z) && r.id !== null) actions.select([r.id]);
            return;
          }
          return r.id !== null ? actions.select([r.id]) : actions.clear();
        }
        case A.circle: {
          const r = reticle();
          if (!r) return;
          const near = s.ownUnits().filter((v) => Math.hypot(v.x - r.x, v.z - r.z) <= circle).map((v) => v.id);
          s.api.current?.fx({ kind: 'ring', x: r.x, z: r.z, r: circle, seconds: 0.5, color: '#ffffff' });
          return actions.selectArea(near, actions.shift);
        }
        case A.all:
          return actions.selectFighters();
        case A.cancel: {
          const at = focused();
          if (at) return at.blur();
          return void actions.escape();
        }
        case A.advance: {
          const r = reticle();
          return r ? actions.advanceTo(r.x, r.z, r.id) : undefined;
        }
        case A.idle:
          return actions.nextIdle();
        case A.group:
          return actions.nextGroup();
        case A.up:
          return step(0, -1);
        case A.down:
          return step(0, 1);
        case A.left:
          return step(-1, 0);
        case A.right:
          return step(1, 0);
        case A.map:
          return onMap();
        case A.phrases:
          return onPhrases?.();
        default:
          return undefined;
      }
    },
  });

  useEffect(() => {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return undefined;
    let raf = 0;
    let last = performance.now();
    let held = false;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const pad = [...navigator.getGamepads()].find((p) => p?.connected);
      const cur = latest.current;
      if (!pad || !cur.enabled || modalOpen() || padPointerActive()) return;
      const api = cur.actions.s.api.current;
      if (!api) return;
      const lt = (pad.buttons[6]?.value ?? 0) > 0.4;
      if (lt !== held) {
        held = lt;
        cur.actions.shift = lt;
      }
      const [x, y, zoom] = [axis(pad.axes[0]), axis(pad.axes[1]), axis(pad.axes[3])];
      if (!x && !y && !zoom) return;
      cur.onUse();
      const v = api.camera().dist * 1.05 * dt;
      if (x || y) api.pan(x * v, y * v);
      if (zoom) api.zoom(Math.exp(zoom * dt * 1.6));
      const { width, height } = api.size();
      cur.actions.s.pointer = { x: width / 2, y: height / 2, touch: false };
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return null;
}
