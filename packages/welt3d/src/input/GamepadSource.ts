/*
 * Gamepad-/Controller-Abfrage für Echtzeit-Welten (#1611, W1 #1613).
 * Kompatibel mit Standard-Mapping (Xbox, PlayStation, Steam Deck, Nintendo Switch).
 * Mit HUD (H2 #1805, `GamepadLayout.hud`, einheitliche Belegung #1964): RT ist die Haupthandlung (primär), LT sekundär (Setzen; mit
 * `ltContext` zählt LT nicht, solange die Welt gerade etwas zu benutzen anbietet), B ist nur noch Ducken, Sprint liegt auf L3; Y bleibt
 * frei für den Beutel, X gehört allein dem Hecht (Aktionsknopf, #1762/#1822). Ohne HUD wie bisher (X benutzt und hechtet, Y, LT, RT, L3 sprinten). `dpad: 'hud'` lässt das Steuerkreuz die Figur nicht bewegen.
 */
import { DEFAULT_STICK_DEADZONE, applyDeadzone } from '../light/inputMath';

export interface GamepadButtonLike {
  readonly pressed: boolean;
  readonly value?: number;
}

export interface GamepadLike {
  readonly connected: boolean;
  readonly axes: readonly number[];
  readonly buttons: readonly GamepadButtonLike[];
}

export interface GamepadReading {
  readonly connected: boolean;
  readonly moveX: number;
  readonly moveZ: number;
  readonly lookX: number;
  readonly lookY: number;
  readonly jumpHeld: boolean;
  readonly primaryHeld: boolean;
  readonly secondaryHeld: boolean;
  readonly sprintHeld: boolean;
  /** Aktionsknopf (#1762): X; ohne HUD teilt er sich die Taste mit `primaryHeld`, mit HUD nicht (Benutzen liegt dann auf RT). */
  readonly actionHeld: boolean;
  /** Duck-Taste (#1831): B (R3 gehört der Konsole); fehlt bei eigenen Lesern (= `false`). */
  readonly crouchHeld?: boolean;
  readonly prevToolHeld: boolean;
  readonly nextToolHeld: boolean;
}

export const EMPTY_GAMEPAD_READING: GamepadReading = {
  connected: false,
  moveX: 0,
  moveZ: 0,
  lookX: 0,
  lookY: 0,
  jumpHeld: false,
  primaryHeld: false,
  secondaryHeld: false,
  sprintHeld: false,
  actionHeld: false,
  crouchHeld: false,
  prevToolHeld: false,
  nextToolHeld: false,
};

/** Belegung je Welt: mit HUD und ob das Steuerkreuz die Figur bewegt (`HudMode.dpad`). */
export interface GamepadLayout {
  hud?: boolean;
  dpad?: 'move' | 'hud';
  /**
   * Die Welt hat gerade eine Kontexthandlung („Benutzen“, LT; #1964): LT löst dann nur sie aus (über das HUD) und setzt nicht.
   * Die Bühne setzt das je Bild über `WorldInputManagerOptions.padContext`.
   */
  ltContext?: boolean;
}

function isPressed(buttons: readonly GamepadButtonLike[] | undefined, index: number, analogThreshold = 0.35): boolean {
  const btn = buttons?.[index];
  if (!btn) return false;
  if (btn.pressed) return true;
  return typeof btn.value === 'number' && btn.value > analogThreshold;
}

/** Liest einen angeschlossenen Controller nach W3C-Standard-Gamepad-Belegung aus. */
export function readGamepadSnapshot(
  pad: GamepadLike | null | undefined,
  deadzone = DEFAULT_STICK_DEADZONE,
  layout: GamepadLayout = {},
  /** Knopf für den Aktionsknopf (Standard 2 = X, #1824); eine Welt ohne HUD, in der X schon `primaryHeld` ist, kann ihn z. B. auf R3 (11) legen. */
  actionButton = 2,
): GamepadReading {
  if (!pad || !pad.connected) return EMPTY_GAMEPAD_READING;

  const stickX = applyDeadzone(pad.axes[0] ?? 0, deadzone);
  // Stick nach oben ist negativ -> vorwärts (`moveZ`) positiv.
  const stickZ = -applyDeadzone(pad.axes[1] ?? 0, deadzone);

  const dpadMoves = layout.dpad !== 'hud';
  const dpadX = dpadMoves ? (isPressed(pad.buttons, 15) ? 1 : 0) - (isPressed(pad.buttons, 14) ? 1 : 0) : 0;
  const dpadZ = dpadMoves ? (isPressed(pad.buttons, 12) ? 1 : 0) - (isPressed(pad.buttons, 13) ? 1 : 0) : 0;

  let moveX = Math.max(-1, Math.min(1, stickX + dpadX));
  let moveZ = Math.max(-1, Math.min(1, stickZ + dpadZ));
  const len = Math.hypot(moveX, moveZ);
  if (len > 1) {
    moveX /= len;
    moveZ /= len;
  }

  const lookX = applyDeadzone(pad.axes[2] ?? 0, deadzone);
  const lookY = -applyDeadzone(pad.axes[3] ?? 0, deadzone);

  const hud = layout.hud === true;
  return {
    connected: true,
    moveX: moveX === 0 ? 0 : moveX,
    moveZ: moveZ === 0 ? 0 : moveZ,
    lookX: lookX === 0 ? 0 : lookX,
    lookY: lookY === 0 ? 0 : lookY,
    jumpHeld: isPressed(pad.buttons, 0), // A
    secondaryHeld: hud ? isPressed(pad.buttons, 6) && layout.ltContext !== true : isPressed(pad.buttons, 1), // mit HUD LT (B ist Ducken), sonst B
    primaryHeld: hud ? isPressed(pad.buttons, 7) : isPressed(pad.buttons, 2), // mit HUD RT, sonst X
    sprintHeld: hud ? isPressed(pad.buttons, 10) : isPressed(pad.buttons, 3) || isPressed(pad.buttons, 6) || isPressed(pad.buttons, 7) || isPressed(pad.buttons, 10),
    actionHeld: isPressed(pad.buttons, actionButton), // Standard X
    crouchHeld: isPressed(pad.buttons, 1), // B = Ducken (R3 gehört seit H2 dem Zeiger der Konsole)
    prevToolHeld: isPressed(pad.buttons, 4), // LB
    nextToolHeld: isPressed(pad.buttons, 5), // RB
  };
}

/** Fragt das erste verbundene Gamepad im Browser ab (sicher ohne `navigator`). */
export function pollFirstGamepad(deadzone = DEFAULT_STICK_DEADZONE, layout: GamepadLayout = {}, actionButton = 2): GamepadReading {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
    return EMPTY_GAMEPAD_READING;
  }
  // Der Controller-Zeiger der Konsole ist an: Sticks und Tasten gehören ihm (`ui/input/padPointer`).
  if (typeof document !== 'undefined' && document.documentElement?.hasAttribute('data-pad-zeiger')) return EMPTY_GAMEPAD_READING;
  const pads = navigator.getGamepads();
  if (!pads) return EMPTY_GAMEPAD_READING;
  for (const pad of pads) {
    if (pad && pad.connected) return readGamepadSnapshot(pad, deadzone, layout, actionButton);
  }
  return EMPTY_GAMEPAD_READING;
}
