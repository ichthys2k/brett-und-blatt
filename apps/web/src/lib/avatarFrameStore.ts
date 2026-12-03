import { isAvatarFrame, type AvatarFrameId } from '@brett-und-blatt/ui';

/*
 * Wahl des Avatar-Rahmens (#598), ohne schwere Abhängigkeiten, damit `classes.ts` und `online.ts` sie ohne Importkreis
 * nutzen können. Was verdient ist und gezeigt werden darf, meldet `avatarFrame.ts` über `setFrameRules` an; bis dahin
 * (und in Tests) gibt es keinen Rahmen.
 */

export const FRAME_KEY = 'brett-und-blatt:rahmen';

const listeners = new Set<() => void>();

export function onFrameChanged(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function readFrameChoice(): AvatarFrameId | null {
  try {
    const value = window.localStorage.getItem(FRAME_KEY);
    return isAvatarFrame(value) ? value : null;
  } catch {
    return null;
  }
}

/** Speichert die Wahl (null = kein Rahmen). */
export function saveFrame(frame: AvatarFrameId | null): void {
  try {
    if (frame) window.localStorage.setItem(FRAME_KEY, frame);
    else window.localStorage.removeItem(FRAME_KEY);
  } catch {
    // nichts zu tun
  }
  for (const listener of listeners) listener();
}

interface FrameRules {
  /** Der gewählte Rahmen, falls verdient. */
  chosen(): AvatarFrameId | null;
  /** Sind die Belohnungen ausgeblendet? */
  hidden(): boolean;
}
let rules: FrameRules | null = null;

export function setFrameRules(next: FrameRules | null): void {
  rules = next;
}

/** Der gewählte und verdiente Rahmen. */
export const chosenFrame = (): AvatarFrameId | null => rules?.chosen() ?? null;

/** Rahmen für Raum und Klasse: nur, wenn gewählt, verdient und die Belohnungen nicht ausgeblendet sind. */
export function frameForRoom(): AvatarFrameId | undefined {
  return !rules || rules.hidden() ? undefined : (rules.chosen() ?? undefined);
}
