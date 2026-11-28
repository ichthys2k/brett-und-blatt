/**
 * Hände und Gesten (VR-Taverne T5, #912) als reine Rechnung:
 * - Fingerstellung aus den Controller-Tasten (wie in VRChat): Abzug beugt den Zeigefinger, die
 *   Griff-Taste Mittel-, Ring- und kleinen Finger, ein Daumen auf Stick oder Tasten den Daumen.
 *   So entstehen Zeigen (Griff ohne Abzug), Faust, Daumen hoch (Faust ohne Daumen auf den Tasten).
 * - Daumen hoch mit Controller als Reaktion 👍 (kurz halten, Sperrzeit wie beim Handtracking).
 * - Welche Bewegung ein Avatar zu einer Reaktion spielt.
 * Beugewerte 0 (gestreckt) … 9 (eingerollt), Reihenfolge Daumen, Zeige-, Mittel-, Ring-, kleiner Finger.
 */
export interface ControllerInput {
  /** Abzug 0…1 */
  trigger: number;
  /** Griff-Taste 0…1 */
  grip: number;
  /** Daumen liegt auf Stick oder Tasten (berührt). */
  thumbDown: boolean;
}

const curl = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 9);

export function fingersFromController(c: ControllerInput): number[] {
  // Mit gelöster Griff-Taste sind die Finger leicht gebeugt (entspannte Hand), nicht steif gestreckt.
  const rest = 0.2;
  const grip = Math.max(rest, c.grip);
  return [c.thumbDown ? 7 : 0, curl(Math.max(rest, c.trigger)), curl(grip), curl(grip), curl(grip)];
}

/** Ist die Fingerstellung „Daumen hoch“ (Faust, Daumen gestreckt)? */
export const isThumbsUp = (f: number[]): boolean => f[0]! <= 2 && f.slice(1).every((v) => v >= 7);

/** Daumen hoch mit Controller: halten ≥ 500 ms löst 👍 aus, dann 5 s Sperrzeit (wie `GestureTracker`). */
export class ControllerThumbs {
  private since: number | null = null;
  private lastFired = -Infinity;
  feed(now: number, thumbsUp: boolean): boolean {
    if (!thumbsUp) {
      this.since = null;
      return false;
    }
    this.since ??= now;
    if (now - this.since >= 500 && now - this.lastFired >= 5000) {
      this.lastFired = now;
      this.since = null;
      return true;
    }
    return false;
  }
}

/** Gesten im Gestenrad (Rechner, Handy) – alle aus der erlaubten Reaktionsliste des Servers. */
export const WHEEL = [
  { emoji: '👋', label: 'Winken' },
  { emoji: '👍', label: 'Daumen hoch' },
  { emoji: '👏', label: 'Klatschen' },
  { emoji: '🎉', label: 'Jubeln' },
  { emoji: '🤔', label: 'Nachdenken' },
  { emoji: '😂', label: 'Lachen' },
] as const;

/** Bewegung des Avatars zu einer Reaktion (Namen der Bewegungen in den Figuren); ohne Eintrag nur das Emoji. */
export const EMOTE_CLIP: Partial<Record<string, string>> = {
  '👍': 'emote-yes',
  '❤️': 'emote-yes',
  '🎉': 'pick-up',
  '👋': 'interact-right',
  '👏': 'interact-left',
  '🤨': 'emote-no',
  '😱': 'emote-no',
};
