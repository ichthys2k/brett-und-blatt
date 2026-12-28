/*
 * Imperativer Eingabe-Verwalter ohne React-State (#1611, W1 #1613):
 * bündelt Tastatur, Maus/PointerLock, Handy-Touch, Gamepad und WebXR in `WorldInput`.
 */
import {
  DEFAULT_STICK_DEADZONE,
  SnapTurner,
  applyDeadzone,
  combineInputSources,
  createInputEdgeState,
  type InputEdgeState,
  type WorldInputSample,
  type XrMoveMode,
  type XrTurnMode,
} from '../light/inputMath';
import { mouseInverted } from './mouseInvert';
import { PinchTracker } from './pinch';
import { EMPTY_GAMEPAD_READING, pollFirstGamepad, type GamepadButtonLike, type GamepadLayout, type GamepadReading } from './GamepadSource';

export interface XRInputSourceLike {
  readonly handedness?: string;
  readonly gamepad?: {
    readonly axes?: readonly number[];
    readonly buttons?: readonly GamepadButtonLike[];
  } | null;
}

export interface XRSessionLike {
  readonly inputSources?: Iterable<XRInputSourceLike> | readonly XRInputSourceLike[];
}

export interface WorldInputManagerOptions {
  turnSpeed?: number;
  lookPitchSpeed?: number;
  deadzone?: number;
  mouseSensitivity?: number;
  reducedMotion?: boolean;
  xrMoveMode?: XrMoveMode;
  xrTurnMode?: XrTurnMode;
  gamepadProvider?: () => GamepadReading;
  /** Gamepad-Knopf für den Aktionsknopf (Standard 2 = X; z. B. 11 = R3 in einer Welt ohne HUD, wenn X schon `primary` ist). Mit HUD bleibt X frei, R3 schaltet dort den Zeiger. */
  gamepadActionButton?: number;
  onResetView?: () => void;
  onToolStep?: (delta: -1 | 1) => void;
  /** Kamerazoom mit Mausrad und zwei Fingern (positiv = hinaus); ist er gesetzt, blättert das Rad nicht mehr durch die Leiste. */
  onZoom?: (steps: number) => void;
  /** Belegung des Controllers (H2 #1805): mit HUD RT/LT benutzen, Sprint auf L3; Steuerkreuz für das HUD. */
  padLayout?: GamepadLayout;
  /**
   * Bietet die Welt gerade eine Kontexthandlung an (Tür, Hinsetzen, Tischspiel … → LT „Benutzen“, #1964)? Dann zählt LT nicht als
   * Sekundär (Setzen); das HUD löst die Handlung aus. Wird je Bild abgefragt.
   */
  padContext?: () => boolean;
  /** Tasten für die Zweithandlung (Standard `KeyR`); Schneegestöber fängt mit `KeyQ` und braucht `R` für „Benutzen“. */
  secondaryKeys?: readonly string[];
  /** Tasten für den Hecht (Standard `KeyX` und `KeyC`); eine Welt mit HUD-Modus auf `C` nimmt nur `KeyX` (H5 #1808). */
  hechtKeys?: readonly string[];
  /** Tasten zum Ducken bzw. Tauchen (Standard `KeyZ`); `KeyY` dazu trifft auch die Taste „Z“ deutscher Tastaturen. */
  crouchKeys?: readonly string[];
  /** Fußleiste aktiv (Strategie-UI): W A S D und Q E gehören dem Tastenraster, bewegt wird nur mit den Pfeiltasten. */
  gridKeys?: boolean;
}

interface KeyboardEventLike {
  code: string;
  repeat?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  target: EventTarget | null;
}

interface PointerEventLike {
  pointerType?: string;
  button: number;
  pointerId: number;
  clientX: number;
  clientY: number;
  movementX: number;
  movementY: number;
}

export interface EventTargetLike {
  addEventListener(type: string, listener: (event: unknown) => void, options?: { passive?: boolean }): void;
  removeEventListener(type: string, listener: (event: unknown) => void): void;
}

export interface PointerElementLike extends EventTargetLike {
  ownerDocument?: {
    pointerLockElement?: unknown;
    defaultView?: EventTargetLike | null;
  } | null;
  contains?(node: Node | null): boolean;
  setPointerCapture?(pointerId: number): void;
  releasePointerCapture?(pointerId: number): void;
}

/** Hecht-Tasten ohne eigene Wahl der Welt. */
const DEFAULT_HECHT_KEYS: readonly string[] = ['KeyX', 'KeyC'];

/** Größere Einzelbewegungen (Pixel) gelten als Browser-Ausreißer. */
export const MAX_MOVEMENT_JUMP = 600;
/** Mausrad: Weg einer Raste (px) und kürzester Abstand zweier Leistenschritte (ms). */
export const WHEEL_NOTCH = 40;
export const WHEEL_STEP_MS = 90;

function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as { tagName?: string; isContentEditable?: boolean } | null;
  if (!el) return false;
  if (el.isContentEditable) return true;
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT';
}

function xrBtn(buttons: readonly GamepadButtonLike[] | undefined, index: number): boolean {
  const b = buttons?.[index];
  return Boolean(b && (b.pressed || (typeof b.value === 'number' && b.value > 0.35)));
}

/** Drehwinkel je gezogenem CSS-Pixel beim Umsehen mit dem Finger (rad): einmal quer übers Handy ist gut eine halbe Drehung. */
const TOUCH_DRAG_SENSITIVITY = 0.006;

/** Ab diesem Stickausschlag nach vorn oder hinten endet der Dauerlauf. */
const AUTORUN_CANCEL = 0.5;

export class WorldInputManager {
  private readonly keys = new Set<string>();
  private readonly snapTurner = new SnapTurner();
  private edge: InputEdgeState = createInputEdgeState();
  private unbind: (() => void) | null = null;
  private options: Required<Pick<WorldInputManagerOptions, 'deadzone' | 'mouseSensitivity' | 'reducedMotion' | 'xrMoveMode' | 'xrTurnMode'>> &
    Omit<WorldInputManagerOptions, 'deadzone' | 'mouseSensitivity' | 'reducedMotion' | 'xrMoveMode' | 'xrTurnMode'>;

  private pointerState = {
    draggingRight: false,
    downButton: -1,
    downX: 0,
    downY: 0,
    dragDistance: 0,
    yawDelta: 0,
    pitchDelta: 0,
    primaryQueued: false,
    secondaryQueued: false,
  };

  private keyQueued = {
    jump: false,
    primary: false,
    secondary: false,
    action: false,
    emote: null as string | null,
  };

  private touchState = {
    moveX: 0,
    moveZ: 0,
    lookX: 0,
    lookY: 0,
    jumpHeld: false,
    jumpQueued: false,
    primaryHeld: false,
    primaryQueued: false,
    secondaryHeld: false,
    secondaryQueued: false,
    actionHeld: false,
    actionQueued: false,
    sprintHeld: false,
    crouchHeld: false,
  };

  private prevTool = { lb: false, rb: false };
  /** Ein HUD-Fenster ist offen: Tastatur und Controller gehören dem Fenster, die Figur steht. */
  private suspended = false;
  /** Dauerlauf (Num-Taste wie in WoW und PUBG): rennt von selbst vorwärts, auch bei offenem Fenster. */
  private autoRun = false;
  private stickForward = false;
  private xrCapture: { left: boolean; right: boolean } = { left: false, right: false };
  /** Nach einem Fenster: Controller-Tasten zählen erst wieder, wenn alle losgelassen sind. */
  private padLatch = false;
  private wheel = 0;
  private wheelAt = 0;
  private readonly pinch = new PinchTracker();

  constructor(options: WorldInputManagerOptions = {}) {
    this.options = {
      deadzone: options.deadzone ?? DEFAULT_STICK_DEADZONE,
      mouseSensitivity: options.mouseSensitivity ?? 0.004,
      reducedMotion: options.reducedMotion ?? false,
      xrMoveMode: options.xrMoveMode ?? 'teleport',
      xrTurnMode: options.xrTurnMode ?? 'snap',
      ...(options.turnSpeed !== undefined ? { turnSpeed: options.turnSpeed } : {}),
      ...(options.lookPitchSpeed !== undefined ? { lookPitchSpeed: options.lookPitchSpeed } : {}),
      ...(options.gamepadProvider !== undefined ? { gamepadProvider: options.gamepadProvider } : {}),
      ...(options.onResetView !== undefined ? { onResetView: options.onResetView } : {}),
      ...(options.onToolStep !== undefined ? { onToolStep: options.onToolStep } : {}),
      ...(options.onZoom !== undefined ? { onZoom: options.onZoom } : {}),
      ...(options.padLayout !== undefined ? { padLayout: options.padLayout } : {}),
      ...(options.padContext !== undefined ? { padContext: options.padContext } : {}),
      ...(options.hechtKeys !== undefined ? { hechtKeys: options.hechtKeys } : {}),
      ...(options.crouchKeys !== undefined ? { crouchKeys: options.crouchKeys } : {}),
    };
  }

  private hechtKeys(): readonly string[] {
    return this.options.hechtKeys ?? DEFAULT_HECHT_KEYS;
  }

  /** Verbindet Canvas/Szene und Fenster-Tastaturereignisse ohne React-Neurendern. */
  attach(element: PointerElementLike, win?: EventTargetLike | null): () => void {
    this.detach();
    const targetWindow: EventTargetLike | null =
      win ?? element.ownerDocument?.defaultView ?? (typeof window !== 'undefined' ? (window as unknown as EventTargetLike) : null);

    const onKeyDown = (ev: unknown) => {
      const e = ev as KeyboardEventLike;
      // Vor allen Sperren: Num tippt nichts und soll den Lauf auch bei offenem Fenster oder Chat beenden können.
      if (e.code === 'NumLock') {
        if (!e.repeat) this.autoRun = !this.autoRun;
        return;
      }
      if (this.suspended || isTypingTarget(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      this.keys.add(e.code);
      if (!e.repeat) {
        const grid = this.options.gridKeys === true;
        if (e.code === 'ArrowUp' || e.code === 'ArrowDown' || (!grid && (e.code === 'KeyW' || e.code === 'KeyS'))) this.autoRun = false;
        if (e.code === 'Space') this.keyQueued.jump = true;
        else if (e.code === 'KeyF' || e.code === 'Enter') this.keyQueued.primary = true;
        else if ((this.options.secondaryKeys ?? ['KeyR']).includes(e.code)) this.keyQueued.secondary = true;
        else if (this.hechtKeys().includes(e.code)) this.keyQueued.action = true;
        else if (e.code === 'Backspace') this.options.onResetView?.();
      }
    };

    const onKeyUp = (ev: unknown) => {
      const e = ev as KeyboardEventLike;
      this.keys.delete(e.code);
    };

    const onBlur = () => {
      this.keys.clear();
      this.pointerState.draggingRight = false;
      this.pointerState.downButton = -1;
      // Nach App-Wechsel oder Systemgeste kommt kein „losgelassen“ mehr: Die Figur bleibt stehen.
      const touch = this.touchState;
      touch.moveX = touch.moveZ = touch.lookX = touch.lookY = 0;
      touch.jumpHeld = touch.primaryHeld = touch.secondaryHeld = touch.actionHeld = touch.sprintHeld = touch.crouchHeld = false;
    };

    // Die Maus fängt immer die Zeichenfläche; viele Welten hängen die Eingaben aber an die Bühne darum herum.
    const mausGefangen = (): boolean => {
      const lock = element.ownerDocument?.pointerLockElement;
      return Boolean(lock && (lock === element || element.contains?.(lock as Node)));
    };

    const onPointerDown = (ev: unknown) => {
      const e = ev as PointerEventLike;
      if (e.pointerType === 'touch') {
        this.pinch.down(e.pointerId, e.clientX, e.clientY);
        if (this.pinch.active) {
          this.pointerState.dragDistance = Infinity;
          return;
        }
      }
      this.pointerState.downButton = e.button;
      this.pointerState.downX = e.clientX;
      this.pointerState.downY = e.clientY;
      this.pointerState.dragDistance = 0;
      if (e.button === 2) {
        this.pointerState.draggingRight = true;
        // Bei gefangener Maus wirft der Browser hier einen Fehler, und nötig ist es dann nicht.
        if (!mausGefangen()) element.setPointerCapture?.(e.pointerId);
      }
    };

    const onPointerMove = (ev: unknown) => {
      const e = ev as PointerEventLike;
      if (e.pointerType === 'touch' && this.pinch.active) {
        this.zoom(this.pinch.move(e.pointerId, e.clientX, e.clientY));
        return;
      }
      const locked = mausGefangen();
      if (!this.pointerState.draggingRight && !locked) {
        if (this.pointerState.downButton >= 0) {
          this.pointerState.dragDistance = Math.max(
            this.pointerState.dragDistance,
            Math.hypot(e.clientX - this.pointerState.downX, e.clientY - this.pointerState.downY),
          );
        }
        return;
      }
      // Manche Browser melden beim Einrasten des Maus-Fangs einen riesigen Sprung: verwerfen.
      if (Math.abs(e.movementX) > MAX_MOVEMENT_JUMP || Math.abs(e.movementY) > MAX_MOVEMENT_JUMP) return;
      this.pointerState.dragDistance += Math.hypot(e.movementX, e.movementY);
      const s = this.options.mouseSensitivity;
      this.pointerState.yawDelta -= e.movementX * s;
      this.pointerState.pitchDelta -= e.movementY * s * (mouseInverted() ? -1 : 1);
    };

    const onPointerUp = (ev: unknown) => {
      const e = ev as PointerEventLike;
      if (e.pointerType === 'touch') this.pinch.up(e.pointerId);
      // Gefangen ist Bewegen Umsehen, kein Ziehen: Ein Klick zählt auch mitten im Schwenk.
      const wasDragged = !mausGefangen() && this.pointerState.dragDistance > 6;
      // Ohne gesehenes Drücken kein Klick (der Klick, der die Maus fängt, wird davor abgefangen).
      const gedrueckt = this.pointerState.downButton === e.button;
      if (e.button === 0 && gedrueckt && !wasDragged) {
        this.pointerState.primaryQueued = true;
      } else if (e.button === 2 && gedrueckt && !wasDragged) {
        this.pointerState.secondaryQueued = true;
      }
      if (e.button === 2) {
        this.pointerState.draggingRight = false;
        element.releasePointerCapture?.(e.pointerId);
      }
      this.pointerState.downButton = -1;
    };

    const onContextMenu = (ev: unknown) => {
      (ev as Event).preventDefault();
    };

    // Mausrad blättert durch die Schnellleiste (nur, wenn die Welt `onToolStep` nutzt): Rasten sammeln, höchstens ein
    // Schritt je WHEEL_STEP_MS, damit Touchpads nicht durch alle Plätze rasen.
    const onWheel = (ev: unknown) => {
      if (!this.options.onToolStep && !this.options.onZoom) return;
      const e = ev as WheelEvent;
      e.preventDefault();
      const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
      if (this.options.onZoom) {
        // Eine Rastung (100 px) ist ein Schritt; Touchpads liefern kleine Werte, ihr Zusammendrücken meldet sich mit Strg.
        this.zoom(Math.max(-3, Math.min(3, (delta / 100) * (e.ctrlKey ? 5 : 1))));
        return;
      }
      if (!this.options.onToolStep) return;
      const now = Date.now();
      // Was innerhalb der Sperrzeit kommt, verfällt (sonst springt die Leiste nach einem Schwung nach).
      if (now - this.wheelAt < WHEEL_STEP_MS) return;
      this.wheel += delta;
      if (Math.abs(this.wheel) < WHEEL_NOTCH) return;
      this.options.onToolStep(this.wheel > 0 ? 1 : -1);
      this.wheel = 0;
      this.wheelAt = now;
    };

    targetWindow?.addEventListener('keydown', onKeyDown);
    targetWindow?.addEventListener('keyup', onKeyUp);
    targetWindow?.addEventListener('blur', onBlur);
    element.addEventListener('pointerdown', onPointerDown);
    element.addEventListener('pointermove', onPointerMove);
    element.addEventListener('pointerup', onPointerUp);
    element.addEventListener('pointercancel', onPointerUp);
    element.addEventListener('contextmenu', onContextMenu);
    element.addEventListener('wheel', onWheel, { passive: false });

    this.unbind = () => {
      targetWindow?.removeEventListener('keydown', onKeyDown);
      targetWindow?.removeEventListener('keyup', onKeyUp);
      targetWindow?.removeEventListener('blur', onBlur);
      element.removeEventListener('pointerdown', onPointerDown);
      element.removeEventListener('pointermove', onPointerMove);
      element.removeEventListener('pointerup', onPointerUp);
      element.removeEventListener('pointercancel', onPointerUp);
      element.removeEventListener('contextmenu', onContextMenu);
      element.removeEventListener('wheel', onWheel);
    };

    return () => this.detach();
  }

  detach(): void {
    this.unbind?.();
    this.unbind = null;
    this.keys.clear();
    this.autoRun = false;
    this.pinch.clear();
    this.pointerState.draggingRight = false;
    this.pointerState.downButton = -1;
  }

  isAutoRunning(): boolean {
    return this.autoRun;
  }

  /** Beendet den Dauerlauf, z. B. beim Hinsetzen, Abheben oder Ausscheiden. */
  stopAutoRun(): void {
    this.autoRun = false;
  }

  /** Zoomschritte aus Mausrad oder zwei Fingern an die Welt weiterreichen. */
  zoom(steps: number): void {
    if (steps !== 0 && !this.suspended) this.options.onZoom?.(steps);
  }

  setTouchMove(x: number, z: number): void {
    this.touchState.moveX = Number.isFinite(x) ? x : 0;
    this.touchState.moveZ = Number.isFinite(z) ? z : 0;
  }

  setTouchLook(x: number, y: number): void {
    this.touchState.lookX = Number.isFinite(x) ? x : 0;
    this.touchState.lookY = Number.isFinite(y) ? y : 0;
  }

  /** Umsehen durch Ziehen mit dem Finger (CSS-Pixel): dreht wie die gefangene Maus genau so weit, wie der Finger wandert. */
  dragLook(dx: number, dy: number): void {
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
    this.pointerState.yawDelta -= dx * TOUCH_DRAG_SENSITIVITY;
    this.pointerState.pitchDelta -= dy * TOUCH_DRAG_SENSITIVITY;
  }

  setTouchButton(button: 'jump' | 'primary' | 'secondary' | 'action' | 'sprint' | 'crouch', pressed: boolean): void {
    if (button === 'jump') {
      if (pressed && !this.touchState.jumpHeld) this.touchState.jumpQueued = true;
      this.touchState.jumpHeld = pressed;
    } else if (button === 'primary') {
      if (pressed && !this.touchState.primaryHeld) this.touchState.primaryQueued = true;
      this.touchState.primaryHeld = pressed;
    } else if (button === 'secondary') {
      if (pressed && !this.touchState.secondaryHeld) this.touchState.secondaryQueued = true;
      this.touchState.secondaryHeld = pressed;
    } else if (button === 'action') {
      if (pressed && !this.touchState.actionHeld) this.touchState.actionQueued = true;
      this.touchState.actionHeld = pressed;
    } else if (button === 'sprint') {
      this.touchState.sprintHeld = pressed;
    } else if (button === 'crouch') {
      this.touchState.crouchHeld = pressed;
    }
  }

  /**
   * Strahl einer Hand liegt auf einer HUD-Tafel (H3 #1806): ihr Abzug wählt dort und baut nicht zugleich in der Welt ab.
   * Bleibt gesetzt, bis die Tafel den Strahl wieder freigibt.
   */
  setXrCapture(hand: 'left' | 'right', captured: boolean): void {
    this.xrCapture[hand] = captured;
  }

  /**
   * Hält die Figur an, solange ein HUD-Fenster offen ist (H2 #1805): Tastatur und Controller bedienen dann das Fenster
   * (A nimmt auf statt zu springen, B schließt statt zu setzen). Gedrückte Tasten werden vergessen.
   */
  setSuspended(suspended: boolean): void {
    if (this.suspended === suspended) return;
    this.suspended = suspended;
    // Nach dem Schließen zählt eine noch gehaltene Taste (B schloss das Fenster) nicht als neuer Druck.
    this.padLatch = !suspended;
    this.keys.clear();
    this.keyQueued = { jump: false, primary: false, secondary: false, action: false, emote: null };
  }

  isSuspended(): boolean {
    return this.suspended;
  }

  triggerEmote(emote: string | null): void {
    this.keyQueued.emote = emote;
  }

  /** Blick neu ausrichten (Start und Neustart); der Dauerlauf endet dabei. */
  setLookAngles(yaw: number, pitch = this.edge.lookPitch): void {
    this.autoRun = false;
    this.edge = createInputEdgeState(yaw, pitch);
  }

  /**
   * Vergisst die aufgelaufene Neigung des Blicks. Sie begrenzt `lookDelta[1]`; Welten, die die Neigung selbst führen
   * (eigene Kamera, fliegbarer Drache), rufen das nach jedem `sample`, sonst bleibt die Maus am Anschlag hängen.
   */
  recenterPitch(): void {
    this.edge = { ...this.edge, lookPitch: 0 };
  }

  setConfig(patch: Partial<WorldInputManagerOptions>): void {
    this.options = { ...this.options, ...patch };
  }

  reset(): void {
    this.keys.clear();
    this.autoRun = false;
    this.snapTurner.reset();
    this.pointerState.draggingRight = false;
    this.pointerState.downButton = -1;
    this.pointerState.yawDelta = 0;
    this.pointerState.pitchDelta = 0;
    this.pointerState.primaryQueued = false;
    this.pointerState.secondaryQueued = false;
    this.keyQueued = { jump: false, primary: false, secondary: false, action: false, emote: null };
    this.touchState = {
      moveX: 0,
      moveZ: 0,
      lookX: 0,
      lookY: 0,
      jumpHeld: false,
      jumpQueued: false,
      primaryHeld: false,
      primaryQueued: false,
      secondaryHeld: false,
      secondaryQueued: false,
      actionHeld: false,
      actionQueued: false,
      sprintHeld: false,
      crouchHeld: false,
    };
  }

  /** Tastatureingaben direkt abfragen und mit Maus, Touch, Gamepad & WebXR verrechnen. */
  sample(dt: number, xrSession?: XRSessionLike | null): WorldInputSample {
    const k = this.keys;
    const grid = this.options.gridKeys === true;
    const kbMoveX = (!grid && k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (!grid && k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    const kbMoveZ = (!grid && k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (!grid && k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    // Umsehen ohne Maus mit Komma und Punkt wie im Welt-Editor; Q und E bleiben frei für Beutel und Handlungen.
    const kbTurnYaw = grid ? 0 : (k.has('Comma') ? 1 : 0) - (k.has('Period') ? 1 : 0);

    let pad = this.suspended
      ? EMPTY_GAMEPAD_READING
      : this.options.gamepadProvider
        ? this.options.gamepadProvider()
        : pollFirstGamepad(this.options.deadzone, this.options.padContext && this.options.padContext() ? { ...this.options.padLayout, ltContext: true } : this.options.padLayout, this.options.gamepadActionButton);
    // Controller-Zeiger der Konsole (`ui/input/padPointer`): Sticks und Tasten gehören ihm, die Figur steht.
    if (typeof document !== 'undefined' && document.documentElement?.hasAttribute('data-pad-zeiger')) {
      pad = EMPTY_GAMEPAD_READING;
      this.padLatch = true;
    } else if (this.padLatch) {
      const anyHeld = pad.crouchHeld || pad.jumpHeld || pad.primaryHeld || pad.secondaryHeld || pad.actionHeld || pad.prevToolHeld || pad.nextToolHeld;
      if (anyHeld) pad = { ...pad, crouchHeld: false, jumpHeld: false, primaryHeld: false, secondaryHeld: false, actionHeld: false, prevToolHeld: false, nextToolHeld: false };
      else this.padLatch = false;
    }

    if (pad.prevToolHeld && !this.prevTool.lb) this.options.onToolStep?.(-1);
    if (pad.nextToolHeld && !this.prevTool.rb) this.options.onToolStep?.(1);
    this.prevTool = { lb: pad.prevToolHeld, rb: pad.nextToolHeld };

    let xrData:
      | {
          move: readonly [number, number];
          turnX: number;
          jumpHeld: boolean;
          primaryHeld: boolean;
          secondaryHeld: boolean;
          sprintHeld: boolean;
          actionHeld: boolean;
          xrMoveMode: XrMoveMode;
          xrTurnMode: XrTurnMode;
          snapTurner: SnapTurner;
        }
      | undefined;

    if (xrSession?.inputSources) {
      let xrMoveX = 0;
      let xrMoveY = 0;
      let xrTurnX = 0;
      let xrJump = false;
      let xrPrimary = false;
      let xrSecondary = false;
      let xrSprint = false;
      let xrAction = false;
      const dead = this.options.deadzone;
      // Mit HUD (H3 #1806): Griff rechts = Hecht, X links gehört dem HUD (Modus), Y links dem Beutel; der Abzug einer Hand,
      // deren Strahl gerade auf einer HUD-Tafel liegt, wirkt nicht in der Welt (`setXrCapture`).
      const hud = Boolean(this.options.padLayout?.hud);

      for (const src of xrSession.inputSources) {
        // Offenes HUD-Fenster: die Figur ruht wie bei Tastatur und Controller.
        if (this.suspended) continue;
        const axes = src.gamepad?.axes;
        const buttons = src.gamepad?.buttons;
        if (src.handedness === 'left') {
          if (axes && axes.length >= 4) {
            xrMoveX = applyDeadzone(axes[2] ?? 0, dead);
            xrMoveY = applyDeadzone(axes[3] ?? 0, dead);
          }
          if (xrBtn(buttons, 1)) xrSprint = true;
          if (!hud && xrBtn(buttons, 4)) xrSecondary = true;
        } else if (src.handedness === 'right') {
          if (axes && axes.length >= 3) {
            xrTurnX = applyDeadzone(axes[2] ?? 0, dead);
          }
          if (xrBtn(buttons, 0) && !this.xrCapture.right) xrPrimary = true;
          if (xrBtn(buttons, 4)) xrJump = true;
          if (xrBtn(buttons, 5)) xrSecondary = true;
          if (hud && xrBtn(buttons, 1)) xrAction = true;
        }
      }

      xrData = {
        move: [xrMoveX, xrMoveY],
        turnX: xrTurnX,
        jumpHeld: xrJump,
        primaryHeld: xrPrimary,
        secondaryHeld: xrSecondary,
        sprintHeld: xrSprint,
        actionHeld: xrAction,
        xrMoveMode: this.options.xrMoveMode,
        xrTurnMode: this.options.xrTurnMode,
        snapTurner: this.snapTurner,
      };
    }

    // Stick neu nach vorn oder hinten (Touch, Controller, VR) beendet den Dauerlauf. `moveY` der VR zeigt nach unten.
    const stickForward = Math.max(Math.abs(this.touchState.moveZ), pad.connected ? Math.abs(pad.moveZ) : 0, Math.abs(xrData?.move[1] ?? 0)) > AUTORUN_CANCEL;
    if (stickForward && !this.stickForward) this.autoRun = false;
    this.stickForward = stickForward;

    const result = combineInputSources(
      {
        keyboard: {
          moveX: kbMoveX,
          moveZ: this.autoRun ? 1 : kbMoveZ,
          turnYaw: kbTurnYaw,
          jumpHeld: k.has('Space'),
          jumpQueued: this.keyQueued.jump,
          primaryHeld: k.has('KeyF') || k.has('Enter'),
          primaryQueued: this.keyQueued.primary,
          secondaryHeld: (this.options.secondaryKeys ?? ['KeyR']).some((code) => k.has(code)),
          secondaryQueued: this.keyQueued.secondary,
          sprintHeld: this.autoRun || k.has('ShiftLeft') || k.has('ShiftRight'),
          actionHeld: this.hechtKeys().some((code) => k.has(code)),
          actionQueued: this.keyQueued.action,
          crouchHeld: (this.options.crouchKeys ?? ['KeyZ']).some((code) => k.has(code)),
          emote: this.keyQueued.emote,
        },
        pointer: {
          lookDeltaYaw: this.pointerState.yawDelta,
          lookDeltaPitch: this.pointerState.pitchDelta,
          primaryQueued: this.pointerState.primaryQueued,
          secondaryQueued: this.pointerState.secondaryQueued,
        },
        touch: {
          move: [this.touchState.moveX, this.touchState.moveZ],
          look: [this.touchState.lookX, this.touchState.lookY],
          jumpHeld: this.touchState.jumpHeld,
          jumpQueued: this.touchState.jumpQueued,
          primaryHeld: this.touchState.primaryHeld,
          primaryQueued: this.touchState.primaryQueued,
          secondaryHeld: this.touchState.secondaryHeld,
          secondaryQueued: this.touchState.secondaryQueued,
          actionHeld: this.touchState.actionHeld,
          actionQueued: this.touchState.actionQueued,
          sprintHeld: this.touchState.sprintHeld,
          crouchHeld: this.touchState.crouchHeld,
        },
        gamepad: pad.connected
          ? {
              moveX: pad.moveX,
              moveZ: pad.moveZ,
              lookX: pad.lookX,
              lookY: pad.lookY,
              jumpHeld: pad.jumpHeld,
              primaryHeld: pad.primaryHeld,
              secondaryHeld: pad.secondaryHeld,
              sprintHeld: pad.sprintHeld,
              actionHeld: pad.actionHeld,
              crouchHeld: pad.crouchHeld ?? false,
            }
          : undefined,
        xr: xrData,
      },
      this.edge,
      dt,
      {
        ...(this.options.turnSpeed !== undefined ? { turnSpeed: this.options.turnSpeed } : {}),
        ...(this.options.lookPitchSpeed !== undefined ? { lookPitchSpeed: this.options.lookPitchSpeed } : {}),
        reducedMotion: this.options.reducedMotion,
      },
    );

    this.edge = result.edge;
    this.pointerState.yawDelta = 0;
    this.pointerState.pitchDelta = 0;
    this.pointerState.primaryQueued = false;
    this.pointerState.secondaryQueued = false;
    this.keyQueued = { jump: false, primary: false, secondary: false, action: false, emote: null };
    this.touchState.jumpQueued = false;
    this.touchState.actionQueued = false;
    this.touchState.primaryQueued = false;
    this.touchState.secondaryQueued = false;

    return result;
  }
}
