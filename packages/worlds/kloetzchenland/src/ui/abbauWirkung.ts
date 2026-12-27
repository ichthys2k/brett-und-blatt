/*
 * Was man beim Abbauen spürt (Etappe 2): Ring mit dem Fortschritt am Ziel (Fadenkreuz-Block oder Finger), kurzer Kamerastoß
 * beim Bruch, Rütteln an Handy, Controller und VR-Controller. Nur DOM und Web-Schnittstellen, ohne three und React.
 */
import { ruettle } from '@brett-und-blatt/welt3d/effekte/light';
import { XR_VIBRATION_STORE } from '@brett-und-blatt/hud/light';

const R = 18;
const LENGTH = 2 * Math.PI * R;
/** Der Ring am Finger muss um die Fingerkuppe herum sichtbar bleiben. */
const FINGER_SCALE = 2.2;

export function calmMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export class AbbauRing {
  private el: SVGSVGElement | null = null;
  private arc: SVGCircleElement | null = null;

  /** `at` in CSS-Pixeln relativ zur linken oberen Ecke von `canvas`; `null` blendet aus. */
  show(canvas: HTMLElement, at: { x: number; y: number } | null, progress: number, finger: boolean): void {
    if (!at || !(progress > 0)) {
      if (this.el) this.el.style.display = 'none';
      return;
    }
    const el = this.el ?? this.build(canvas);
    if (!el) return;
    el.style.display = 'block';
    el.style.transform = `translate(${canvas.offsetLeft + at.x - 22}px, ${canvas.offsetTop + at.y - 22}px) scale(${finger ? FINGER_SCALE : 1})`;
    // Der Fortschritt kommt je Schlag; der Übergang in der Länge eines Takts macht daraus eine gleichmäßige Bewegung.
    this.arc!.style.strokeDashoffset = String(LENGTH * (1 - Math.min(1, progress)));
  }

  private build(canvas: HTMLElement): SVGSVGElement | null {
    const host = canvas.parentElement;
    if (!host) return null;
    const ns = 'http://www.w3.org/2000/svg';
    const el = document.createElementNS(ns, 'svg');
    el.setAttribute('viewBox', '0 0 44 44');
    el.setAttribute('class', 'klz-abbauring');
    el.setAttribute('aria-hidden', 'true');
    for (const cls of ['klz-abbauring-grund', 'klz-abbauring-bogen']) {
      const c = document.createElementNS(ns, 'circle');
      c.setAttribute('cx', '22');
      c.setAttribute('cy', '22');
      c.setAttribute('r', String(R));
      c.setAttribute('class', cls);
      el.appendChild(c);
      this.arc = c;
    }
    this.arc!.style.strokeDasharray = String(LENGTH);
    host.appendChild(el);
    this.el = el;
    return el;
  }

  dispose(): void {
    this.el?.remove();
    this.el = null;
    this.arc = null;
  }
}

/** Winziger Stoß beim Bruch: nur die Zeichenfläche zuckt, die Kamera bleibt, wo sie ist (nie in der Brille). */
export function kameraStoss(canvas: HTMLElement): void {
  if (calmMotion()) return;
  canvas.animate?.([{ transform: 'translateY(4px) scale(1.012)' }, { transform: 'none' }], { duration: 130, easing: 'ease-out' });
}

/** Kurz je Schlag, kräftiger beim Bruch; die Schalter „Vibration“ gelten. */
export function abbauRuetteln(broken: boolean, session: XRSession | null): void {
  if (!session) {
    ruettle(broken ? 'stoss' : 'tipp');
    return;
  }
  try {
    if (localStorage.getItem(XR_VIBRATION_STORE) === 'aus') return;
  } catch {
    /* ohne Speicher gilt der Standard: an */
  }
  for (const source of session.inputSources) {
    if (source.handedness !== 'right') continue;
    const pad = source.gamepad as (Gamepad & { hapticActuators?: { pulse?: (v: number, ms: number) => unknown }[] }) | undefined;
    void pad?.hapticActuators?.[0]?.pulse?.(broken ? 0.7 : 0.25, broken ? 70 : 20);
  }
}
