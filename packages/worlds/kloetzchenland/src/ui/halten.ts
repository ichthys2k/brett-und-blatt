/*
 * Halten zum Abbauen und Setzen: Die Maus liefert das Halten selbst (`NightMouse.held`, der Eingabe-Kern meldet Klicks erst beim
 * Loslassen), hier kommen der Finger direkt auf dem Block und das wiederholte Setzen dazu. Ohne three und React.
 */

/** So lange muss der Finger ruhig liegen, bis er abbaut (Millisekunden); kürzer ist ein Tipp. */
export const FINGER_HOLD_MS = 250;
/** Bewegt er sich vorher weiter, ist es Umsehen (CSS-Pixel). */
export const FINGER_HOLD_PX = 12;
/** Gehaltene rechte Maustaste setzt so oft (Sekunden). */
export const PLACE_REPEAT = 0.25;

export class FingerHold {
  private finger: { id: number; x0: number; y0: number; x: number; y: number; at: number; holding: boolean } | null = null;

  down(id: number, x: number, y: number, now: number): void {
    // Ein zweiter Finger auf dem Bild ist eine Geste (Zoomen), kein Abbauen.
    this.finger = this.finger ? null : { id, x0: x, y0: y, x, y, at: now, holding: false };
  }

  move(id: number, x: number, y: number, now: number): void {
    const f = this.finger;
    if (!f || f.id !== id) return;
    f.x = x;
    f.y = y;
    // Nach dem Beginn darf der Finger wandern: Er baut dann ab, was unter ihm liegt.
    if (!f.holding && now - f.at < FINGER_HOLD_MS && Math.hypot(x - f.x0, y - f.y0) > FINGER_HOLD_PX) this.finger = null;
  }

  up(id: number): void {
    if (this.finger?.id === id) this.finger = null;
  }

  clear(): void {
    this.finger = null;
  }

  /** Stelle des haltenden Fingers in CSS-Pixeln, sobald er lange genug liegt; sonst `null`. */
  at(now: number): { x: number; y: number } | null {
    const f = this.finger;
    if (!f) return null;
    if (!f.holding) {
      if (now - f.at < FINGER_HOLD_MS) return null;
      f.holding = true;
    }
    return { x: f.x, y: f.y };
  }

  /** Lauscht auf Finger über der Spielfläche (`canvas` und die Wischfläche darüber). */
  attach(win: Window, canvas: Element): () => void {
    const onScene = (t: EventTarget | null) => t === canvas || (t instanceof Element && t.classList.contains('w3d-touch-swipe'));
    const down = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' && onScene(e.target)) this.down(e.pointerId, e.clientX, e.clientY, performance.now());
    };
    const move = (e: PointerEvent) => this.move(e.pointerId, e.clientX, e.clientY, performance.now());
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

export interface PlaceRepeat {
  /** Sekunden bis zum nächsten Setzen. */
  wait: number;
  /** Während dieses Drückens wurde schon gesetzt: das Loslassen setzt nicht noch einmal. */
  placed: boolean;
}

export const idlePlaceRepeat = (): PlaceRepeat => ({ wait: PLACE_REPEAT, placed: false });

/** Ein Bild gehaltener rechter Taste; `true` = jetzt setzen. */
export function stepPlaceRepeat(r: PlaceRepeat, held: boolean, dt: number): boolean {
  if (!held) {
    r.wait = PLACE_REPEAT;
    return false;
  }
  r.wait -= dt;
  if (r.wait > 0) return false;
  r.wait = PLACE_REPEAT;
  r.placed = true;
  return true;
}
