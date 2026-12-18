/*
 * Strahl und direktes Antippen für die VR-Tafeln (HUD H3 #1806, Abschnitt 3.5 und 4.3): je Controller ein Strahl aus der
 * Zielrichtung (`gl.xr.getController(i)`), Auslösen mit dem Abzug bzw. Kneifen (`selectstart`); Tafeln zum Antippen
 * (`direct`) lösen aus, sobald die Spitze der anderen Hand die Fläche berührt. Rückmeldung über die fünf Vibrationsmuster
 * der Taverne (abschaltbar mit demselben Schalter) und über `onFeedback` (Ton der Welt). Nur three, kein @react-three/xr.
 */
import { Group, Matrix4, Raycaster, Vector3, type Mesh, type Object3D, type Vector2, type WebGLRenderer } from 'three';
import { XR_HAPTIC_PATTERNS, XR_HOVER_MIN_GAP_MS, XR_VIBRATION_STORE, type XrHapticKind } from '../light/haptics';

export type XrHand = 'left' | 'right';

/** Ein Ziel: eine Fläche mit Bereichen (Plätzen, Knöpfen); Kennung `null` = daneben. */
export interface XrTarget {
  mesh: Mesh;
  /** Bereich an einer Stelle der Textur (Strahl). */
  regionAtUv: (uv: Vector2) => string | null;
  /** Bereich an einer Stelle im eigenen Raum des Netzes (direktes Antippen); fehlt = nur Strahl. */
  regionAtLocal?: (p: Vector3) => string | null;
  /** Eigenes Gewicht: bei zwei Treffern gewinnt das nähere. */
  onHover: (region: string | null, hand: XrHand) => void;
  onPress: (region: string, hand: XrHand) => void;
}

interface PointerState {
  hand: XrHand;
  hovered: { target: XrTarget; region: string | null } | null;
  hitDistance: number;
  touching: string | null;
}

/** Wie weit der Strahl reicht (m). */
export const XR_RAY_LENGTH = 3.5;
/** Direktes Antippen: so nah (m) an der Fläche löst aus, so weit weg muss die Spitze wieder, bevor es erneut auslöst. */
export const XR_TOUCH_DEPTH = 0.015;
export const XR_TOUCH_REARM = 0.035;

function vibrationOn(): boolean {
  try {
    return globalThis.localStorage?.getItem(XR_VIBRATION_STORE) !== 'aus';
  } catch {
    return true;
  }
}

interface Actuator {
  pulse?: (value: number, duration: number) => unknown;
}

/** Spielt ein Vibrationsmuster auf dem Controller einer Hand (ohne Aktor oder abgeschaltet: nichts). */
export function xrPulse(session: XRSession | null, hand: XrHand | null, kind: XrHapticKind): void {
  if (!session || !vibrationOn()) return;
  for (const source of session.inputSources) {
    if (hand && source.handedness !== hand) continue;
    const pad = source.gamepad as (Gamepad & { hapticActuators?: Actuator[] }) | null | undefined;
    const actuator = pad?.hapticActuators?.[0];
    if (!actuator?.pulse) continue;
    let delay = 0;
    for (const step of XR_HAPTIC_PATTERNS[kind]) {
      const fire = () => {
        try {
          void actuator.pulse!(step.strength, step.ms);
        } catch {
          // ein Gerät ohne Vibration darf nichts kaputt machen
        }
      };
      if (delay === 0) fire();
      else setTimeout(fire, delay);
      delay += step.ms + (step.gap ?? 0);
    }
  }
}

/**
 * Verwaltet Strahlen und Ziele. Die XR-HUD-Wurzel ruft `update` einmal je Bild (vor dem Zeichnen) und hängt die beiden
 * Controller-Gruppen (`controllers`) in die Szene, damit three ihre Lage nachführt.
 */
export class XrPointerHub {
  /** Zielrichtung je Hand (Index 0 links, 1 rechts), jedes Bild aus der Sitzung gelegt (`targetRaySpace`). */
  readonly controllers: Group[] = [new Group(), new Group()];
  private readonly targets = new Set<XrTarget>();
  private readonly states: PointerState[] = [];
  private readonly raycaster = new Raycaster();
  private readonly tmpMatrix = new Matrix4();
  private readonly tip = new Vector3();
  private readonly local = new Vector3();
  private readonly origin = new Vector3();
  private lastHover = 0;
  private boundSession: XRSession | null = null;
  private readonly onSelectStart = (e: XRInputSourceEvent) => {
    const i = e.inputSource.handedness === 'left' ? 0 : e.inputSource.handedness === 'right' ? 1 : -1;
    if (i >= 0) this.press(i);
  };
  /** Strahl liegt auf einer Tafel: die Welt soll den Abzug dieser Hand nicht auswerten. */
  onCapture: ((hand: XrHand, captured: boolean) => void) | null = null;
  onFeedback: ((kind: 'select' | 'error') => void) | null = null;

  constructor(private readonly gl: WebGLRenderer) {
    // Die Hub-Gruppen statt `gl.xr.getController(i)`: die Tafeln hängen erst nach dem Sitzungsstart ein und würden dessen
    // `connected`-Ereignisse verpassen; die Lage kommt deshalb jedes Bild direkt aus der Sitzung.
    this.controllers.forEach((c, i) => {
      c.visible = false;
      c.matrixAutoUpdate = true;
      c.name = i === 0 ? 'strahl-links' : 'strahl-rechts';
      this.states[i] = { hand: i === 0 ? 'left' : 'right', hovered: null, hitDistance: XR_RAY_LENGTH, touching: null };
    });
  }

  private bind(session: XRSession | null): void {
    if (session === this.boundSession) return;
    this.boundSession?.removeEventListener('selectstart', this.onSelectStart);
    this.boundSession = session;
    session?.addEventListener('selectstart', this.onSelectStart);
  }

  /** Lage der Zielrichtung jeder Hand aus dem Bild der Sitzung. */
  private placeControllers(frame: XRFrame | undefined): void {
    const session = this.session();
    const space = this.gl.xr.getReferenceSpace();
    const seen = [false, false];
    if (session && frame && space) {
      for (const source of session.inputSources) {
        const i = source.handedness === 'left' ? 0 : source.handedness === 'right' ? 1 : -1;
        if (i < 0) continue;
        const pose = frame.getPose(source.targetRaySpace, space);
        if (!pose) continue;
        const c = this.controllers[i]!;
        this.tmpMatrix.fromArray(pose.transform.matrix);
        this.tmpMatrix.decompose(c.position, c.quaternion, c.scale);
        c.visible = true;
        seen[i] = true;
      }
    }
    this.controllers.forEach((c, i) => {
      if (!seen[i]) c.visible = false;
    });
  }

  dispose(): void {
    this.bind(null);
    this.targets.clear();
  }

  add(target: XrTarget): () => void {
    this.targets.add(target);
    return () => {
      this.targets.delete(target);
      this.states.forEach((s, i) => {
        if (s.hovered?.target === target) this.release(i);
      });
    };
  }

  /** Hand eines Controllers (nach dem ersten Bild bekannt). */
  handOf(index: number): XrHand | null {
    return this.states[index]?.hand ?? null;
  }

  /** Länge des Strahls bis zum Treffer (für die Linie). */
  rayLength(index: number): number {
    return this.states[index]?.hitDistance ?? XR_RAY_LENGTH;
  }

  /** Bereich unter dem Strahl (für die Messung und Proben). */
  hoveredRegion(index: number): string | null {
    return this.states[index]?.hovered?.region ?? null;
  }

  /** Liegt der Strahl auf einem Bereich? */
  isHovering(index: number): boolean {
    return Boolean(this.states[index]?.hovered?.region);
  }

  private session(): XRSession | null {
    return this.gl.xr.getSession();
  }

  private release(i: number): void {
    const s = this.states[i]!;
    if (s.hovered) {
      s.hovered.target.onHover(null, s.hand);
      this.onCapture?.(s.hand, false);
    }
    s.hovered = null;
  }

  private press(i: number): void {
    const s = this.states[i]!;
    if (!s.hovered) return;
    if (!s.hovered.region) {
      // Auf der Tafel, aber neben allen Knöpfen: kurze Ablehnung statt stiller Wirkung in der Welt.
      xrPulse(this.session(), s.hand, 'error');
      return;
    }
    xrPulse(this.session(), s.hand, 'select');
    this.onFeedback?.('select');
    s.hovered.target.onPress(s.hovered.region, s.hand);
  }

  /** Ein Schritt je Bild: Strahlen gegen die sichtbaren Ziele, direktes Antippen mit der Spitze jeder Hand. */
  update(frame: XRFrame | undefined): void {
    this.bind(this.session());
    this.placeControllers(frame);
    const visibleTargets = [...this.targets].filter((t) => isShown(t.mesh));
    this.controllers.forEach((controller, i) => {
      const s = this.states[i]!;
      if (!controller.visible) {
        this.release(i);
        s.hitDistance = XR_RAY_LENGTH;
        return;
      }
      controller.updateMatrixWorld(true);
      this.tmpMatrix.identity().extractRotation(controller.matrixWorld);
      this.raycaster.ray.origin.setFromMatrixPosition(controller.matrixWorld);
      this.raycaster.ray.direction.set(0, 0, -1).applyMatrix4(this.tmpMatrix).normalize();
      this.raycaster.far = XR_RAY_LENGTH;
      let best: { target: XrTarget; region: string | null; distance: number } | null = null;
      for (const target of visibleTargets) {
        const hit = this.raycaster.intersectObject(target.mesh, false)[0];
        if (!hit || (best && hit.distance >= best.distance)) continue;
        best = { target, region: hit.uv ? target.regionAtUv(hit.uv) : null, distance: hit.distance };
      }
      s.hitDistance = best ? best.distance : XR_RAY_LENGTH;
      const prev = s.hovered;
      if (!best) {
        if (prev) this.release(i);
      } else if (!prev || prev.target !== best.target || prev.region !== best.region) {
        if (prev && prev.target !== best.target) prev.target.onHover(null, s.hand);
        s.hovered = { target: best.target, region: best.region };
        best.target.onHover(best.region, s.hand);
        if (!prev) this.onCapture?.(s.hand, true);
        const now = performance.now();
        if (best.region && now - this.lastHover >= XR_HOVER_MIN_GAP_MS) {
          this.lastHover = now;
          xrPulse(this.session(), s.hand, 'hover');
        }
      }
      // Direktes Antippen: Spitze des Controllers (bzw. Zeigefinger) an einer Tafel zum Antippen.
      const tipPos = this.tipOf(i, controller, frame);
      let touched: { target: XrTarget; region: string } | null = null;
      let near = false;
      for (const target of visibleTargets) {
        if (!target.regionAtLocal) continue;
        this.local.copy(tipPos);
        target.mesh.worldToLocal(this.local);
        if (Math.abs(this.local.z) < XR_TOUCH_REARM) near = true;
        if (Math.abs(this.local.z) > XR_TOUCH_DEPTH) continue;
        const region = target.regionAtLocal(this.local);
        if (region) touched = { target, region };
      }
      if (touched && s.touching !== touched.region) {
        s.touching = touched.region;
        xrPulse(this.session(), s.hand, 'select');
        this.onFeedback?.('select');
        touched.target.onPress(touched.region, s.hand);
      } else if (!near) s.touching = null;
    });
  }

  private tipOf(i: number, controller: Group, frame: XRFrame | undefined): Vector3 {
    // Handtracking: Spitze des Zeigefingers; sonst ein Punkt 4 cm vor dem Controller.
    const session = this.session();
    const source = session ? [...session.inputSources].find((x) => x.handedness === this.states[i]!.hand) : undefined;
    const space = this.gl.xr.getReferenceSpace();
    if (source?.hand && frame && space) {
      const joint = source.hand.get('index-finger-tip');
      const pose = joint ? frame.getJointPose?.(joint, space) : undefined;
      if (pose) return this.tip.set(pose.transform.position.x, pose.transform.position.y, pose.transform.position.z);
    }
    this.tmpMatrix.identity().extractRotation(controller.matrixWorld);
    return this.tip.set(0, 0, -0.04).applyMatrix4(this.tmpMatrix).add(this.origin.setFromMatrixPosition(controller.matrixWorld));
  }
}

function isShown(obj: Object3D): boolean {
  for (let o: Object3D | null = obj; o; o = o.parent) if (!o.visible) return false;
  return true;
}
