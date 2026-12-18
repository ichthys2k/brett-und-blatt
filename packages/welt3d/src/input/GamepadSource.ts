/*
 * Gamepad-/Controller-Abfrage für Echtzeit-Welten (#1611, W1 #1613).
 * Kompatibel mit Standard-Mapping (Xbox, PlayStation, Steam Deck, Nintendo Switch).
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
  /** Aktionsknopf (#1762): X, teilt sich die Taste mit `primaryHeld`, das ein Spiel nutzen kann. */
  readonly actionHeld: boolean;
  /** Duck-Taste (#1831): B oder Klick auf den rechten Stick (R3); fehlt bei eigenen Lesern (= `false`). */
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
  /** Knopf für den Aktionsknopf (Standard 2 = X); eine Welt, in der X schon `primaryHeld` ist, legt ihn z. B. auf R3 (11). */
  actionButton = 2,
): GamepadReading {
  if (!pad || !pad.connected) return EMPTY_GAMEPAD_READING;

  const stickX = applyDeadzone(pad.axes[0] ?? 0, deadzone);
  // Stick nach oben ist negativ -> vorwärts (`moveZ`) positiv.
  const stickZ = -applyDeadzone(pad.axes[1] ?? 0, deadzone);

  const dpadX = (isPressed(pad.buttons, 15) ? 1 : 0) - (isPressed(pad.buttons, 14) ? 1 : 0);
  const dpadZ = (isPressed(pad.buttons, 12) ? 1 : 0) - (isPressed(pad.buttons, 13) ? 1 : 0);

  let moveX = Math.max(-1, Math.min(1, stickX + dpadX));
  let moveZ = Math.max(-1, Math.min(1, stickZ + dpadZ));
  const len = Math.hypot(moveX, moveZ);
  if (len > 1) {
    moveX /= len;
    moveZ /= len;
  }

  const lookX = applyDeadzone(pad.axes[2] ?? 0, deadzone);
  const lookY = -applyDeadzone(pad.axes[3] ?? 0, deadzone);

  return {
    connected: true,
    moveX: moveX === 0 ? 0 : moveX,
    moveZ: moveZ === 0 ? 0 : moveZ,
    lookX: lookX === 0 ? 0 : lookX,
    lookY: lookY === 0 ? 0 : lookY,
    jumpHeld: isPressed(pad.buttons, 0), // A
    secondaryHeld: isPressed(pad.buttons, 1), // B
    primaryHeld: isPressed(pad.buttons, 2), // X
    sprintHeld: isPressed(pad.buttons, 3) || isPressed(pad.buttons, 6) || isPressed(pad.buttons, 7) || isPressed(pad.buttons, 10),
    actionHeld: isPressed(pad.buttons, actionButton), // Standard X
    crouchHeld: isPressed(pad.buttons, 1) || isPressed(pad.buttons, 11), // B oder R3
    prevToolHeld: isPressed(pad.buttons, 4), // LB
    nextToolHeld: isPressed(pad.buttons, 5), // RB
  };
}

/** Fragt das erste verbundene Gamepad im Browser ab (sicher ohne `navigator`). */
export function pollFirstGamepad(deadzone = DEFAULT_STICK_DEADZONE, actionButton = 2): GamepadReading {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
    return EMPTY_GAMEPAD_READING;
  }
  const pads = navigator.getGamepads();
  if (!pads) return EMPTY_GAMEPAD_READING;
  for (const pad of pads) {
    if (pad && pad.connected) return readGamepadSnapshot(pad, deadzone, actionButton);
  }
  return EMPTY_GAMEPAD_READING;
}
