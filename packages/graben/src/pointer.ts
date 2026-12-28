/**
 * Halten mit Maus und Finger. Tasten, Daumenknöpfe und Controller meldet der Eingabe-Kern der Welt schon als gehalten, die Maus
 * dort erst beim Loslassen und den ruhenden Finger gar nicht.
 *
 * Bei gefangener Maus gilt jeder Druck sofort und zielt in die Bildmitte. Sonst muss Maus oder Finger erst kurz ruhen, denn
 * Ziehen dreht die Kamera, und der Klick, der die Maus fängt, soll nichts tun.
 */
export const REST_MS = 250;
/** Weiter bewegt ist es Umsehen (CSS-Pixel). */
export const REST_PX = 12;

export interface PointerHold {
  kind: 'dig' | 'dump';
  /** Stelle im Fenster in CSS-Pixeln; `null` = Bildmitte (gefangene Maus). */
  at: { x: number; y: number } | null;
}

interface Press {
  id: number;
  kind: PointerHold['kind'];
  locked: boolean;
  x0: number;
  y0: number;
  x: number;
  y: number;
  since: number;
  holding: boolean;
}

export class DigPointer {
  private press: Press | null = null;

  down(e: { id: number; button: number; mouse: boolean; locked: boolean; x: number; y: number }, now: number): void {
    if (e.button !== 0 && e.button !== 2) return;
    // Ein zweiter Finger ist eine Geste, eine zweite Maustaste löst die erste ab.
    if (this.press && !e.mouse) return this.clear();
    this.press = { id: e.id, kind: e.button === 2 ? 'dump' : 'dig', locked: e.locked, x0: e.x, y0: e.y, x: e.x, y: e.y, since: now, holding: e.locked };
  }

  move(id: number, x: number, y: number, now: number): void {
    const p = this.press;
    if (!p || p.id !== id || p.locked) return;
    p.x = x;
    p.y = y;
    // Hat das Graben begonnen, darf der Finger wandern.
    if (!p.holding && now - p.since < REST_MS && Math.hypot(x - p.x0, y - p.y0) > REST_PX) this.press = null;
  }

  up(id: number): void {
    if (this.press?.id === id) this.press = null;
  }

  clear(): void {
    this.press = null;
  }

  held(now: number): PointerHold | null {
    const p = this.press;
    if (!p) return null;
    p.holding ||= now - p.since >= REST_MS;
    return p.holding ? { kind: p.kind, at: p.locked ? null : { x: p.x, y: p.y } } : null;
  }

  /** `onScene`: Liegt der Druck auf der Spielfläche und nicht auf einem Knopf? */
  attach(win: Window, onScene: (target: EventTarget | null) => boolean): () => void {
    const isMouse = (e: PointerEvent) => e.pointerType === 'mouse';
    const down = (e: PointerEvent) => {
      if (onScene(e.target)) this.down({ id: e.pointerId, button: e.button, mouse: isMouse(e), locked: isMouse(e) && win.document.pointerLockElement !== null, x: e.clientX, y: e.clientY }, e.timeStamp);
    };
    const move = (e: PointerEvent) => {
      // Ist schon eine Maustaste unten, melden sich weitere als Bewegung mit `button`. Auf `buttons` allein ist kein Verlass: Bei
      // gefangener Maus steht es in manchen Bewegungen auf 0, obwohl die Taste unten ist.
      if (isMouse(e) && (e.button === 0 || e.button === 2)) {
        if ((e.buttons & (e.button === 2 ? 2 : 1)) !== 0) return down(e);
        if (this.press?.kind === (e.button === 2 ? 'dump' : 'dig')) this.clear();
        return;
      }
      this.move(e.pointerId, e.clientX, e.clientY, e.timeStamp);
    };
    const up = (e: PointerEvent) => this.up(e.pointerId);
    const drop = () => this.clear();
    win.addEventListener('pointerdown', down, true);
    win.addEventListener('pointermove', move, true);
    win.addEventListener('pointerup', up, true);
    win.addEventListener('pointercancel', up, true);
    win.addEventListener('blur', drop);
    return () => {
      drop();
      win.removeEventListener('pointerdown', down, true);
      win.removeEventListener('pointermove', move, true);
      win.removeEventListener('pointerup', up, true);
      win.removeEventListener('pointercancel', up, true);
      win.removeEventListener('blur', drop);
    };
  }
}
