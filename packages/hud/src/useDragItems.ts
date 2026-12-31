import { useEffect, useRef, type RefObject } from 'react';
import { playHudSound, type SlotRef } from './light';

/*
 * Ziehen im Behälterfenster (Plan „Inventar und Crafting“, Etappe 2): Der Stapel hängt am Zeiger, das Ziel leuchtet, ein
 * falsches Ziel wackelt. Maus: sofort ab wenigen Pixeln. Finger: kurz halten, dann ziehen; ein Wisch rollt weiter das
 * Fenster. Antippen wie bisher bleibt; die Tastatur und der Controller kommen ohne Ziehen aus.
 */

export type DragTarget = { kind: 'slot'; ref: SlotRef } | { kind: 'hotbar'; index: number };
/** Woher der Stapel kommt: ein Platz eines Behälters oder ein Platz der Leiste. */
export type DragSource = DragTarget;

/** So weit (px) muss die Maus gehen, damit aus einem Klick ein Ziehen wird. */
const MOUSE_SLOP = 6;
/** So lange (ms) muss der Finger ruhen, bevor der Stapel am Finger hängt. */
export const HUD_LIFT_MS = 220;
const TOUCH_SLOP = 10;

function targetAt(root: HTMLElement, x: number, y: number): { el: HTMLElement; target: DragTarget } | null {
  const hit = document.elementFromPoint(x, y);
  if (!(hit instanceof HTMLElement) || !root.contains(hit)) return null;
  const slot = hit.closest<HTMLElement>('[data-hud-slot]');
  if (slot) return { el: slot, target: { kind: 'hotbar', index: Number(slot.dataset.hudSlot) - 1 } };
  const cell = hit.closest<HTMLElement>('[data-hud-cell]');
  if (cell?.dataset.hudContainer) return { el: cell, target: { kind: 'slot', ref: { container: cell.dataset.hudContainer, index: Number(cell.dataset.hudCell) } } };
  // Leere Fläche eines anderen Behälters: Er nimmt den Stapel auf (Zählbeutel ohne Plätze).
  const part = hit.closest<HTMLElement>('[data-hud-part]');
  if (part?.dataset.hudPart) return { el: part, target: { kind: 'slot', ref: { container: part.dataset.hudPart, index: -1 } } };
  return null;
}

/**
 * Lauscht auf dem Fenster (`root`). `onDrop` gibt `false` zurück, wenn das Ziel den Stapel nicht nimmt. Wird ein Platz der
 * Leiste irgendwohin gezogen, wo kein Ziel ist (auch außerhalb des Fensters), heißt das Ziel `null`: aus der Leiste nehmen.
 * Mit `onPull` meldet auch ein Platz eines Behälters, dass er aus dem Fenster gezogen wurde.
 */
export function useDragItems(root: RefObject<HTMLElement | null>, onDrop: (from: DragSource, to: DragTarget | null) => boolean, onPull?: (from: SlotRef) => boolean): void {
  const drop = useRef(onDrop);
  drop.current = onDrop;
  const pull = useRef(onPull);
  pull.current = onPull;
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let source: HTMLElement | null = null;
    let ghost: HTMLElement | null = null;
    let over: HTMLElement | null = null;
    let pointer = -1;
    let start = { x: 0, y: 0 };
    let lifted = false;
    let timer: number | null = null;

    const mark = (next: HTMLElement | null) => {
      if (over === next) return;
      over?.removeAttribute('data-hud-over');
      next?.setAttribute('data-hud-over', '');
      over = next;
    };
    const place = (x: number, y: number) => {
      if (ghost) ghost.style.transform = `translate(${x}px, ${y}px) translate(-50%, -60%) rotate(-6deg)`;
    };
    const lift = (x: number, y: number) => {
      if (!source || lifted) return;
      lifted = true;
      ghost = document.createElement('div');
      ghost.className = 'hud-ghost';
      ghost.setAttribute('aria-hidden', 'true');
      const icon = source.querySelector('.hud-icon');
      if (icon) ghost.append(icon.cloneNode(true));
      const count = source.querySelector('.hud-cell-count, .hud-slot-count');
      if (count) ghost.append(count.cloneNode(true));
      el.append(ghost);
      source.setAttribute('data-hud-lifted', '');
      place(x, y);
      playHudSound('lift');
    };
    const end = () => {
      if (timer !== null) window.clearTimeout(timer);
      timer = null;
      mark(null);
      ghost?.remove();
      ghost = null;
      source?.removeAttribute('data-hud-lifted');
      source = null;
      pointer = -1;
      lifted = false;
    };

    const down = (event: PointerEvent) => {
      if (event.button !== 0 || source) return;
      const cell = (event.target as HTMLElement).closest<HTMLElement>('[data-hud-cell][data-item], [data-hud-slot][data-item]');
      if (!cell) return;
      source = cell;
      pointer = event.pointerId;
      start = { x: event.clientX, y: event.clientY };
      if (event.pointerType !== 'mouse') timer = window.setTimeout(() => lift(start.x, start.y), HUD_LIFT_MS);
    };
    const move = (event: PointerEvent) => {
      if (!source || event.pointerId !== pointer) return;
      const far = Math.hypot(event.clientX - start.x, event.clientY - start.y);
      if (!lifted) {
        if (event.pointerType === 'mouse') {
          if (far < MOUSE_SLOP) return;
          lift(event.clientX, event.clientY);
        } else {
          // Vor dem Anheben bewegt heißt wischen.
          if (far > TOUCH_SLOP) end();
          return;
        }
      }
      event.preventDefault();
      place(event.clientX, event.clientY);
      mark(targetAt(el, event.clientX, event.clientY)?.el ?? null);
    };
    const up = (event: PointerEvent) => {
      if (!source || event.pointerId !== pointer) return;
      const moved = lifted && Math.hypot(event.clientX - start.x, event.clientY - start.y) >= MOUSE_SLOP;
      if (moved) {
        const from: DragSource = source.dataset.hudSlot
          ? { kind: 'hotbar', index: Number(source.dataset.hudSlot) - 1 }
          : { kind: 'slot', ref: { container: source.dataset.hudContainer!, index: Number(source.dataset.hudCell) } };
        const hit = targetAt(el, event.clientX, event.clientY);
        // Außerhalb heißt: neben dem Fenster losgelassen, nicht auf einer Lücke darin und nicht neben dem Browser.
        const under = document.elementFromPoint(event.clientX, event.clientY);
        const out = from.kind === 'slot' && pull.current !== undefined && under !== null && !under.closest('[data-hud-window]');
        if (hit?.el !== source && (hit || from.kind === 'hotbar' || out)) {
          if (!(out && from.kind === 'slot' ? pull.current!(from.ref) : drop.current(from, hit?.target ?? null))) {
            const bad = source;
            bad.setAttribute('data-hud-shake', '');
            window.setTimeout(() => bad.removeAttribute('data-hud-shake'), 400);
            playHudSound('denied');
          }
        }
        // Der Klick, der dem Loslassen folgt, darf nichts aufnehmen.
        const swallow = (click: Event) => {
          click.stopPropagation();
          click.preventDefault();
        };
        el.addEventListener('click', swallow, { capture: true, once: true });
        window.setTimeout(() => el.removeEventListener('click', swallow, { capture: true }), 0);
      }
      end();
    };
    // Solange der Stapel am Finger hängt, rollt das Fenster nicht mit.
    const touchMove = (event: TouchEvent) => {
      if (lifted && event.cancelable) event.preventDefault();
    };

    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', end);
    el.addEventListener('touchmove', touchMove, { passive: false });
    return () => {
      end();
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', end);
      el.removeEventListener('touchmove', touchMove);
    };
  }, [root]);
}
