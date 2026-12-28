import { modalOpen, useHudPad } from '@brett-und-blatt/hud';
import { padPointerActive } from '@brett-und-blatt/ui';
import { useEffect, useRef } from 'react';

import { ARENA_ACTIONS as A, ARENA_HUD } from '../hud';
import type { ArenaSession } from './session';

/* Tastatur und Controller. Zeiger und Finger bedient `StageLayer`, die Daumenknöpfe das HUD. */

export interface ArenaKeys {
  /** B: am Ofen die Bude, sonst der Heimweg. */
  shopOrHome: () => void;
  shop: () => void;
  phrases: () => void;
  closePhrases: () => boolean;
  phrasesOpen: () => boolean;
  board: () => void;
  toggleFollow: () => void;
  /** A: Der nächste Linksklick rückt vor. */
  armAdvance: (on: boolean) => void;
  used: (device: 'maus' | 'pad') => void;
}

const SLOT_KEYS: Readonly<Record<string, number>> = { KeyQ: 0, KeyW: 1, KeyE: 2, KeyR: 3 };
const PAN: Readonly<Record<string, readonly [number, number]>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

const typing = (t: EventTarget | null): boolean => {
  const el = t as HTMLElement | null;
  return Boolean(el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable));
};

export function useArenaKeys(session: ArenaSession, keys: ArenaKeys, enabled: boolean): void {
  const latest = useRef({ keys, enabled });
  latest.current = { keys, enabled };
  useEffect(() => {
    const held = new Set<string>();
    const pan = () => {
      session.pan.x = 0;
      session.pan.z = 0;
      for (const code of held) {
        const p = PAN[code];
        if (p) {
          session.pan.x += p[0];
          session.pan.z += p[1];
        }
      }
    };
    const down = (e: KeyboardEvent) => {
      const { keys: k, enabled: on } = latest.current;
      if (!on || e.defaultPrevented || typing(e.target) || modalOpen() || e.ctrlKey || e.metaKey) return;
      const slot = SLOT_KEYS[e.code];
      const letter = e.key.toLowerCase();
      const eat = () => {
        e.preventDefault();
        k.used('maus');
      };
      if (slot !== undefined) {
        eat();
        if (e.repeat) return;
        if (e.shiftKey) session.level(slot);
        else if (!session.settings.aimHelp) session.cast(slot, session.pointerGround());
        else if (session.startAim(slot, 'taste')) held.add(e.code);
        return;
      }
      if (PAN[e.code]) {
        eat();
        held.add(e.code);
        pan();
        return;
      }
      if (e.code === 'Escape') {
        if (session.aiming) {
          e.preventDefault();
          e.stopPropagation();
          session.cancelAim();
        }
        return;
      }
      if (e.repeat) {
        if (e.code === 'Space' || e.code === 'Tab') e.preventDefault();
        return;
      }
      if (e.code === 'Space') {
        eat();
        session.focusOwn();
      } else if (e.code === 'Tab') {
        eat();
        k.board();
      } else if (letter === 'b') {
        eat();
        k.shopOrHome();
      } else if (letter === 's' || letter === 'd') {
        eat();
        session.stop();
      } else if (letter === 'a') {
        eat();
        k.armAdvance(true);
      } else if (letter === 'y') {
        eat();
        k.toggleFollow();
      } else if (letter === 'g') {
        eat();
        k.phrases();
      }
    };
    const up = (e: KeyboardEvent) => {
      const slot = SLOT_KEYS[e.code];
      if (!held.delete(e.code)) return;
      if (slot === undefined) pan();
      else if (session.aiming?.source === 'taste' && session.aiming.slot === slot) session.release();
    };
    const blur = () => {
      held.clear();
      pan();
      session.cancelAim();
      session.setStick(0, 0);
    };
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
      session.pan.x = 0;
      session.pan.z = 0;
    };
  }, [session]);
}

const DEAD = 0.2;
/** Tastennummern: X, Y, B, RB. */
const PAD_SLOTS = [2, 3, 1, 5] as const;

export function useArenaPad(session: ArenaSession, keys: ArenaKeys, enabled: boolean): void {
  const latest = useRef({ keys, enabled });
  latest.current = { keys, enabled };

  /** Zurufe mit dem Steuerkreuz: weiter, zurück, drücken. */
  const wheel = (step: number | 'ok') => {
    const list = [...document.querySelectorAll<HTMLButtonElement>('.hud-phrases-ping, .hud-phrases-phrase')];
    if (!list.length) return;
    const at = list.indexOf(document.activeElement as HTMLButtonElement);
    if (step === 'ok') list[Math.max(0, at)]!.click();
    else list[(at + step + list.length) % list.length]!.focus();
  };

  useHudPad({
    spec: ARENA_HUD,
    mode: 'spielen',
    enabled,
    onAction: (id) => {
      const k = latest.current.keys;
      k.used('pad');
      if (k.phrasesOpen()) {
        if (id === A.throw) wheel('ok');
        else if (id === A.phrases || id === A.board) wheel(1);
        else if (id === A.shop || id === A.recall) wheel(-1);
        else if (id === A.e) k.closePhrases();
        return;
      }
      if (id === A.throw) session.throwNearest();
      else if (id === A.shop) k.shop();
      else if (id === A.phrases) k.phrases();
      else if (id === A.recall) session.recall();
      else if (id === A.board) k.board();
      else if (id === A.camera) k.toggleFollow();
    },
  });

  useEffect(() => {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return undefined;
    let raf = 0;
    let before: boolean[] = [];
    let moved = false;
    const run = () => {
      raf = requestAnimationFrame(run);
      const pad = [...navigator.getGamepads()].find((p) => p?.connected);
      if (!pad) return;
      const on = latest.current.enabled && !modalOpen() && !padPointerActive();
      const axis = (i: number) => (Math.abs(pad.axes[i] ?? 0) < DEAD ? 0 : (pad.axes[i] ?? 0));
      const now = pad.buttons.map((b) => b.pressed || b.value > 0.5);
      if (on && !latest.current.keys.phrasesOpen()) {
        const x = axis(0);
        const z = axis(1);
        if (x || z) {
          moved = true;
          latest.current.keys.used('pad');
          session.setStick(x, z);
        } else if (moved) {
          moved = false;
          session.setStick(0, 0);
        }
        const [ax, az] = [axis(2), axis(3)];
        PAD_SLOTS.forEach((button, slot) => {
          if (now[button] && !before[button]) {
            latest.current.keys.used('pad');
            if (now[4]) session.level(slot);
            else session.startAim(slot, 'pad');
          } else if (!now[button] && before[button] && session.aiming?.source === 'pad' && session.aiming.slot === slot) {
            // Ohne rechten Stick sucht sich die Fähigkeit selbst ein Ziel.
            if (ax || az) session.release();
            else {
              session.cancelAim();
              session.cast(slot, null);
            }
          }
        });
        if (session.aiming?.source === 'pad' && (ax || az)) {
          const len = Math.hypot(ax, az);
          session.moveAim(ax / len, az / len, Math.min(1, len));
        }
        if (now[7] && !before[7]) session.throwNearest();
      } else if (moved) {
        moved = false;
        session.setStick(0, 0);
      }
      before = now;
    };
    raf = requestAnimationFrame(run);
    return () => cancelAnimationFrame(raf);
  }, [session]);
}
