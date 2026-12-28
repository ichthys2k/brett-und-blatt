import { useEffect, useRef, useState } from 'react';
import { useInputContext, useInputIntent } from './InputContext';
import { nextOptionIndex } from './formControls';
import { applyDeadzone } from './gamepadMapping';
import { OPEN_KEYBOARD_EVENT, PAD_POINTER_ATTR, padPointerSpeed, rangeValueAt } from './padPointer';

const HELP_MS = 6000;
const TEXT_TYPES: ReadonlySet<string> = new Set(['text', 'search', 'number', 'tel', 'email', 'url', 'password']);

const setValue = (el: HTMLInputElement | HTMLSelectElement, value: string) => {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
};

/** Maus-Ereignis an der Zeigerstelle; `pointerId` 1 ist die Maus, so gelingt `setPointerCapture` beim Ziehen. */
function send(el: Element, type: string, x: number, y: number, buttons: number): void {
  const init = { bubbles: true, cancelable: true, composed: true, view: window, clientX: x, clientY: y, button: 0, buttons };
  const Event_ = type.startsWith('pointer') && typeof PointerEvent === 'function' ? PointerEvent : MouseEvent;
  el.dispatchEvent(new Event_(type, { ...init, pointerId: 1, pointerType: 'mouse', isPrimary: true } as PointerEventInit));
}

/** Nächster Vorfahr (oder die Seite), der in Richtung `dy` noch rollen kann. */
function scrollUnder(el: Element | null, dy: number): void {
  for (let node = el; node; node = node.parentElement) {
    const style = getComputedStyle(node);
    if (!/auto|scroll/.test(style.overflowY) || node.scrollHeight <= node.clientHeight) continue;
    const before = node.scrollTop;
    node.scrollTop += dy;
    if (node.scrollTop !== before) return;
  }
  window.scrollBy(0, dy);
}

/**
 * Zeiger für den Controller (C8, ausgebaut fürs Steam Deck): Er erreicht alles, was man sonst mit Maus oder Finger
 * bedient, auch Knöpfe über einer 3D-Welt, an die Steuerkreuz und A nicht herankommen. An und aus mit R3 (rechten Stick
 * drücken) oder im Weltmenü; B beendet ihn. Linker Stick und Steuerkreuz bewegen, A klickt (gehalten: ziehen), rechter
 * Stick rollt. Solange er an ist, steht die Figur still (`PAD_POINTER_ATTR`).
 */
export function SoftCursor() {
  const ctx = useInputContext();
  const active = ctx?.cursorActive ?? false;
  const [pos, setPos] = useState({ x: 200, y: 200 });
  const posRef = useRef(pos);
  // Die Erklärung steht nur kurz da: Danach verdeckt sie nichts mehr.
  const [help, setHelp] = useState(false);
  useEffect(() => {
    setHelp(active);
    if (!active) return;
    const timer = setTimeout(() => setHelp(false), HELP_MS);
    return () => clearTimeout(timer);
  }, [active]);

  useEffect(() => {
    if (!active || typeof window === 'undefined' || typeof navigator.getGamepads !== 'function') return;
    const html = document.documentElement;
    html.setAttribute(PAD_POINTER_ATTR, '');
    if (document.pointerLockElement) document.exitPointerLock();
    posRef.current = { x: Math.round(window.innerWidth / 2), y: Math.round(window.innerHeight / 2) };
    setPos(posRef.current);

    let raf = 0;
    let last = performance.now();
    let hover: Element | null = null;
    let pressed: Element | null = null;
    // Eine beim Einschalten schon gehaltene Taste (A im Weltmenü) ist kein neuer Klick.
    let beforeA = true;

    const under = () => document.elementFromPoint(posRef.current.x, posRef.current.y);

    const release = () => {
      const target = pressed;
      pressed = null;
      if (!target) return;
      const { x, y } = posRef.current;
      send(target, 'pointerup', x, y, 0);
      send(target, 'mouseup', x, y, 0);
      const now = under();
      if (!now || !(target === now || target.contains(now) || now.contains(target))) return;
      if (target instanceof HTMLSelectElement) {
        const disabled = [...target.options].map((o) => o.disabled);
        const next = target.options[nextOptionIndex(target.selectedIndex, disabled)];
        if (next) setValue(target, next.value);
        return;
      }
      if (target instanceof HTMLInputElement && target.type === 'range') {
        const box = target.getBoundingClientRect();
        setValue(target, String(rangeValueAt({ min: Number(target.min || 0), max: Number(target.max || 100), step: Number(target.step || 1) }, (x - box.left) / box.width)));
        return;
      }
      send(target, 'click', x, y, 0);
      if (target instanceof HTMLTextAreaElement || (target instanceof HTMLInputElement && TEXT_TYPES.has(target.type))) {
        target.focus();
        ctx?.setCursorActive(false);
        window.dispatchEvent(new CustomEvent(OPEN_KEYBOARD_EVENT, { detail: target }));
      }
    };

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const pad = [...navigator.getGamepads()].find((p) => p?.connected);
      if (!pad) return;
      const dead = ctx?.settings.deadzone ?? 0.25;
      const down = (i: number) => (pad.buttons[i]?.pressed ? 1 : 0);
      const speed = padPointerSpeed(
        applyDeadzone(pad.axes[0] ?? 0, dead) + 0.6 * (down(15) - down(14)),
        applyDeadzone(pad.axes[1] ?? 0, dead) + 0.6 * (down(13) - down(12)),
      );
      if (speed.dx || speed.dy) {
        posRef.current = {
          x: Math.max(2, Math.min(window.innerWidth - 2, posRef.current.x + speed.dx * dt)),
          y: Math.max(2, Math.min(window.innerHeight - 2, posRef.current.y + speed.dy * dt)),
        };
        setPos(posRef.current);
      }
      const el = under();
      const { x, y } = posRef.current;
      if (el !== hover) {
        hover = el;
        if (el) send(el, 'mouseover', x, y, pressed ? 1 : 0);
      }
      const moveTarget = pressed ?? el;
      if (moveTarget && (speed.dx || speed.dy)) {
        send(moveTarget, 'pointermove', x, y, pressed ? 1 : 0);
        send(moveTarget, 'mousemove', x, y, pressed ? 1 : 0);
      }
      const scroll = applyDeadzone(pad.axes[3] ?? 0, dead);
      if (scroll) scrollUnder(el, scroll * 900 * dt);

      const a = Boolean(pad.buttons[0]?.pressed);
      if (a && !beforeA && el) {
        pressed = el.closest('button, a[href], input, select, textarea, label, summary, [role="button"]') ?? el;
        send(pressed, 'pointerdown', x, y, 1);
        send(pressed, 'mousedown', x, y, 1);
      } else if (!a && beforeA) release();
      beforeA = a;
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      html.removeAttribute(PAD_POINTER_ATTR);
      // Mitten im Ziehen beendet: loslassen, ohne zu klicken.
      if (pressed) send(pressed, 'pointercancel', posRef.current.x, posRef.current.y, 0);
    };
    // Nur an und aus zählen; `ctx` wechselt bei jeder Ansage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  useInputIntent((intent) => {
    if (!active) return false;
    if (intent === 'cancel') {
      ctx?.setCursorActive(false);
      return true;
    }
    // Start beendet den Zeiger und öffnet das Menü wie gewohnt.
    if (intent === 'menu') ctx?.setCursorActive(false);
    return false;
  }, 40);

  if (!active) return null;

  return (
    <>
      <div className="bub-soft-cursor" style={{ transform: `translate3d(${pos.x}px, ${pos.y}px, 0)` }} aria-hidden="true" />
      {help && (
        <p className="bub-soft-cursor-help" role="status">
          Zeiger: Stick bewegen · A klicken · rechter Stick rollen · B beenden
        </p>
      )}
    </>
  );
}
