/*
 * Laufen in VR für alle Welten (#2063): die Zustandsmaschine hinter der Ich-Ansicht in der Headset-Sitzung, vorher fest
 * in der Bühne von Klötzchenland verdrahtet. Frei von three.js, React und DOM; Kopf, Hand und Bezugsraum reicht die
 * Bühne herein (`useWorldVrWalk` in `xr/`). Eine Bühne ruft je Bild zweimal auf:
 *   `begin` vor der Bewegung der Figur (Drehung, Teleport, Abdunklung, Blickrichtung für die Bewegung),
 *   `end` nach ihr (Kopf über die neuen Füße setzen).
 */
import {
  IDLE_TELEPORT,
  decayVrPulse,
  rotateY,
  stepTeleport,
  teleportArc,
  teleportAimFrom,
  vrComfortLevel,
  vrRigOffset,
  yawOfDirection,
  type TeleportAim,
  type TeleportState,
  type VrAimRay,
  type VrLocomotionSettings,
  type VrRigOffset,
} from './vrLocomotion';
import type { Vec3 } from './types';

/** Was die Welt über den Weg der Figur sagt. */
export interface VrWalkBeginInput {
  /** Ich-Ansicht gewünscht (Einstellung und Kamera der Bühne). */
  active: boolean;
  /** Läuft eine Sitzung (nur dann wirkt etwas)? */
  session: boolean;
  settings: Pick<VrLocomotionSettings, 'move' | 'turn' | 'vignette'>;
  dt: number;
  /** Aus `WorldInputManager.sample`. */
  sample: { lookYaw: number; lookDeltaX: number; comfortVignette: number; teleportAiming: boolean };
  /** Zusätzlicher Körperwinkel der Bühne (Stöße, Dreher), 0 wenn es keinen gibt. */
  manualYaw?: number;
  /** Fußstelle der Figur vor diesem Bild. */
  feet: Vec3;
  /** Teleport ist hier erlaubt (nicht sitzend, nicht mitten im Lauf einer Wertung ...). */
  canTeleport: boolean;
  /** Fester Block an der ganzzahligen Stelle; ohne Funktion gibt es keinen Teleport. */
  solidAt?: (x: number, y: number, z: number) => boolean;
  /** Zeigehand (Controller) im unverschobenen Raum; fehlt sie, zielt der Bogen vom Kopf. */
  aimHand?: VrAimRay | null;
  reducedMotion: boolean;
}

export interface VrWalkBeginResult {
  /** Ich-Ansicht läuft in diesem Bild. */
  inEgo: boolean;
  /** Körperwinkel (Eingabe + Versatz der Bühne). */
  rigYaw: number;
  /** Blickwinkel, in dem „vorwärts“ gilt: Körper plus Kopfdrehung in der Sitzung. */
  viewYaw: number;
  /** Stärke der Komfort-Abdunklung 0..1; `null`, wenn die Ich-Ansicht nicht läuft (dann rechnet die Bühne selbst). */
  comfort: number | null;
  /** Springe dorthin (Füße), sonst `null`. */
  teleportTo: Vec3 | null;
  /** Zielbogen zum Zeichnen (oder `null`). */
  aim: TeleportAim | null;
}

export class VrWalk {
  teleport: TeleportState = { ...IDLE_TELEPORT };
  aim: TeleportAim | null = null;
  private pulse = 0;
  private prevYaw: number | null = null;
  private head: VrAimRay | null = null;
  private rigYaw = 0;

  /** Letzte Kopflage im unverschobenen Raum (für Blickrichtung der Bewegung). */
  get lastHead(): VrAimRay | null {
    return this.head;
  }

  reset(): void {
    this.teleport = { ...IDLE_TELEPORT };
    this.aim = null;
    this.pulse = 0;
    this.prevYaw = null;
    this.head = null;
    this.rigYaw = 0;
  }

  begin(i: VrWalkBeginInput): VrWalkBeginResult {
    const inEgo = i.active && i.session;
    let snapYaw = 0;
    if (inEgo) {
      if (this.prevYaw !== null && i.sample.lookDeltaX !== 0 && i.settings.turn === 'snap') snapYaw = i.sample.lookDeltaX;
      this.prevYaw = i.sample.lookYaw;
    } else {
      this.prevYaw = null;
    }
    const rigYaw = i.sample.lookYaw + (i.manualYaw ?? 0);
    const head = this.head;
    const viewYaw = inEgo && head ? rigYaw + yawOfDirection(head.dir) : rigYaw;

    let teleported = false;
    let teleportTo: Vec3 | null = null;
    if (inEgo && i.settings.move === 'teleport' && i.canTeleport && i.solidAt) {
      let aim: TeleportAim | null = null;
      if (i.sample.teleportAiming && head) {
        const from = teleportAimFrom(i.feet, head, i.aimHand, this.rigYaw);
        aim = teleportArc(from.origin, from.dir, i.solidAt);
      }
      const stepped = stepTeleport(this.teleport, i.sample.teleportAiming, aim?.target ?? null);
      this.teleport = stepped.state;
      this.aim = aim;
      if (stepped.commit) {
        teleportTo = stepped.commit;
        teleported = true;
      }
    } else {
      this.teleport = { ...IDLE_TELEPORT };
      this.aim = null;
    }

    let comfort: number | null = null;
    if (inEgo) {
      this.pulse = decayVrPulse(this.pulse, i.dt);
      const c = vrComfortLevel(
        { settings: i.settings, inputLevel: i.sample.comfortVignette, snapYaw, teleported, reducedMotion: i.reducedMotion },
        this.pulse,
      );
      this.pulse = c.pulse;
      comfort = c.level;
    }
    return { inEgo, rigYaw, viewYaw, comfort, teleportTo, aim: this.aim };
  }

  /**
   * Nach der Bewegung: Versatz des Bezugsraums, der den Kopf über die neuen Füße setzt. `head` ist die Kopflage dieses
   * Bildes (null, solange keine gemeldet wird). `apply` setzt den Versatz und meldet, ob er wirkte.
   */
  end(i: { active: boolean; session: boolean; feet: Vec3; rigYaw: number; head: VrAimRay | null; eyeY?: number }, apply: (offset: VrRigOffset) => boolean): void {
    if (i.active && i.session) {
      if (i.head) {
        this.head = i.head;
        // `eyeY` (Reiten, Sitzen): die Augen liegen auf dieser Höhe, egal ob man wirklich sitzt oder steht.
        const feet: Vec3 = i.eyeY === undefined ? i.feet : [i.feet[0], i.eyeY - i.head.pos[1], i.feet[2]];
        const off = vrRigOffset(feet, [i.head.pos[0], i.head.pos[2]], i.rigYaw);
        if (apply(off)) this.rigYaw = i.rigYaw;
      }
    } else {
      this.head = null;
      this.rigYaw = 0;
    }
  }

  /** Blickrichtung (Welt) für Hinweise: Kopfrichtung um den Bezugsraum gedreht. */
  headDirWorld(): Vec3 | null {
    if (!this.head) return null;
    const [dx, dz] = rotateY(this.head.dir[0], this.head.dir[2], this.rigYaw);
    return [dx, this.head.dir[1], dz];
  }
}

/**
 * Bewegung der Figur aus der Stickeingabe in Weltrichtung für Welten mit eigener Physik: Vorwärts folgt dem Blick
 * (`viewYaw`, wie `lookYaw` in der Ich-Ansicht). Rückgabe `x`, `z` auf Weltachsen, auf Länge 1 gekappt.
 */
export function vrMoveWorld(move: readonly [number, number], viewYaw: number): { x: number; z: number } {
  const right = Number.isFinite(move[0]) ? move[0] : 0;
  const forward = Number.isFinite(move[1]) ? move[1] : 0;
  const c = Math.cos(viewYaw);
  const s = Math.sin(viewYaw);
  let x = right * c - forward * s;
  let z = -right * s - forward * c;
  const len = Math.hypot(x, z);
  if (len > 1) {
    x /= len;
    z /= len;
  }
  return { x: x === 0 ? 0 : x, z: z === 0 ? 0 : z };
}
