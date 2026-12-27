import type { Vec3 } from '@brett-und-blatt/welt3d/light';
import { handDraw, shieldRaised, SwingDetector, type MobStrike, type NightRun } from '../nacht';

/*
 * Eingabe der Nacht (#2230, Etappe 2): Maus gedrückt halten (der Eingabe-Kern meldet Mausklicks erst beim Loslassen) und die
 * Lagen der Hände in VR. Tastatur, Touch und Controller kommen fertig aus `WorldInputManager`.
 */

/** Verbindung zwischen Bühne, Steuerung und Zeichnen, außerhalb von React. */
export interface NightBridge {
  run: NightRun;
  /** Gewählter Gegenstand der Leiste. */
  item: () => string | null;
  /** Meldet einen Treffer an die Führung der Welt (oder wendet ihn an, wenn dieses Gerät rechnet). */
  hit: (strike: MobStrike) => void;
  /** Lagerfeuer in der Nähe? */
  nearFire: (pos: Vec3) => boolean;
  /** Mut oder Hunger haben sich geändert. */
  onVitals: () => void;
  onDown: () => void;
}

/** So lange nach dem Loslassen gilt eine Klick-Meldung des Eingabe-Kerns als schon behandelt (Millisekunden). */
const CLICK_ECHO_MS = 150;

export class NightMouse {
  held = false;
  shield = false;
  private edge = false;
  private upAt = -Infinity;
  /** Dieser Klick galt einem Wesen: sein Loslassen baut nichts ab. */
  swallow = false;
  /** Dieses Drücken hat schon abgebaut: sein Klick beim Loslassen zählt nicht noch einmal. */
  used = false;

  attach(el: HTMLElement): () => void {
    const down = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      if (e.button === 0) {
        this.held = true;
        this.edge = true;
        this.swallow = false;
        this.used = false;
      } else if (e.button === 2) this.shield = true;
    };
    const up = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      if (e.button === 0 && this.held) {
        this.held = false;
        this.upAt = performance.now();
      } else if (e.button === 2) this.shield = false;
    };
    const drop = () => {
      this.held = false;
      this.shield = false;
    };
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', drop);
    window.addEventListener('blur', drop);
    return () => {
      drop();
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', drop);
      window.removeEventListener('blur', drop);
    };
  }

  /** Flanke seit dem letzten Bild. */
  take(): boolean {
    const { edge } = this;
    this.edge = false;
    return edge;
  }

  /** Stammt die Klick-Meldung dieses Bilds von einem gerade losgelassenen Mausknopf? */
  get echo(): boolean {
    return performance.now() - this.upAt < CLICK_ECHO_MS;
  }
}

export interface NightHands {
  swing: boolean;
  shield: boolean;
  draw: number | null;
  /** Bogen: Blick von der Zughand zur Bogenhand und deren Lage; sonst `null`. */
  aim: { from: Vec3; look: Vec3 } | null;
}

/** Liest beide Controller im Bezugsraum der Sitzung (in der Ich-Ansicht dasselbe Maß wie die Welt). */
export class NightHandReader {
  private readonly detector = new SwingDetector();

  read(session: XRSession, frame: XRFrame, space: XRReferenceSpace, dt: number): NightHands {
    const head = frame.getViewerPose(space)?.transform.position;
    const at = (hand: 'left' | 'right'): Vec3 | null => {
      const src = [...session.inputSources].find((s) => s.handedness === hand && s.gripSpace);
      const p = src?.gripSpace ? frame.getPose(src.gripSpace, space)?.transform.position : undefined;
      return p ? [p.x, p.y, p.z] : null;
    };
    const left = at('left');
    const right = at('right');
    const rel = (p: Vec3 | null): Vec3 | null => (p && head ? [p[0] - head.x, p[1] - head.y, p[2] - head.z] : null);
    let aim: NightHands['aim'] = null;
    if (left && right) {
      const d: Vec3 = [left[0] - right[0], left[1] - right[1], left[2] - right[2]];
      const l = Math.hypot(...d);
      if (l > 0.15) aim = { from: left, look: [d[0] / l, d[1] / l, d[2] / l] };
    }
    return { swing: this.detector.feed(rel(right), dt), shield: shieldRaised(rel(left)), draw: handDraw(left, right), aim };
  }
}
