/*
 * Gehen in VR (#1974): reine Rechnung für die Ich-Ansicht in der Headset-Sitzung. Frei von three.js, React und DOM.
 * - Einstellungen (Gleiten oder Teleport, Drehen in Schritten oder weich, Komfort-Abdunklung, Ich-Ansicht oder Tisch),
 * - Lage des Spielbereichs: der Kopf sitzt über der Figur, der Bezugsraum wird um sie verschoben und gedreht,
 * - Teleport mit Zielbogen und Auslösen beim Loslassen des Sticks,
 * - Stärke der Komfort-Abdunklung.
 */
import { XR_TELEPORT_AIM_THRESHOLD, type XrMoveMode, type XrTurnMode } from './inputMath';
import type { Vec3 } from './types';

export interface VrLocomotionSettings {
  /** `smooth` gleitet mit dem linken Stick (Standard), `teleport` zielt mit Stick vorn und springt beim Loslassen. */
  move: XrMoveMode;
  /** `snap` dreht in Schritten (Standard), `smooth` weich. */
  turn: XrTurnMode;
  /** Komfort-Abdunklung (Vignette) beim Gleiten und Drehen. */
  vignette: boolean;
  /** `ego`: man läuft als Figur durch die Welt (Standard); `diorama`: Tischmodell. */
  view: 'ego' | 'diorama';
  /** Eigene Arme und Hände an den Controllern zeigen (Ich-Ansicht); die Palette hängt dann am Unterarm. */
  arms: boolean;
}

export const DEFAULT_VR_LOCOMOTION: Readonly<VrLocomotionSettings> = {
  move: 'smooth',
  turn: 'snap',
  vignette: true,
  view: 'ego',
  arms: true,
};

export const VR_LOCOMOTION_KEY = 'brett-und-blatt:welt-vr-gehen';

/** Liest gespeicherte oder fremde Werte; Unbekanntes fällt auf den Standard zurück. */
export function normalizeVrLocomotion(raw: unknown): VrLocomotionSettings {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    move: o.move === 'teleport' ? 'teleport' : 'smooth',
    turn: o.turn === 'smooth' ? 'smooth' : 'snap',
    vignette: o.vignette === false ? false : true,
    view: o.view === 'diorama' ? 'diorama' : 'ego',
    arms: o.arms === false ? false : true,
  };
}

export function parseVrLocomotion(text: string | null | undefined): VrLocomotionSettings {
  if (!text) return { ...DEFAULT_VR_LOCOMOTION };
  try {
    return normalizeVrLocomotion(JSON.parse(text));
  } catch {
    return { ...DEFAULT_VR_LOCOMOTION };
  }
}

export function serializeVrLocomotion(s: VrLocomotionSettings): string {
  return JSON.stringify(normalizeVrLocomotion(s));
}

// ---------------------------------------------------------------------------------------------------------------------
// Lage des Spielbereichs
// ---------------------------------------------------------------------------------------------------------------------

export interface VrRigOffset {
  /** Verschiebung des Bezugsraums (für `XRRigidTransform`). */
  position: Vec3;
  /** Drehung um die Hochachse als Quaternion [x, y, z, w]. */
  orientation: [number, number, number, number];
}

/** Dreht (x, z) um die Hochachse um `a` (gleiche Richtung wie `rotation.y` in three.js). */
export function rotateY(x: number, z: number, a: number): [number, number] {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [x * c + z * s, -x * s + z * c];
}

/**
 * Bezugsraum-Versatz, der den Kopf (im unverschobenen Raum bei `headLocal` = [x, z]) über die Füße der Figur setzt
 * und die Welt um `yaw` dreht. Die Drehung läuft damit um den Kopf, nicht um den Raummittelpunkt. Der Boden des
 * Raums (y = 0, `local-floor`) liegt auf der Fußhöhe der Figur.
 */
export function vrRigOffset(feet: Vec3, headLocal: readonly [number, number], yaw: number): VrRigOffset {
  const y = Number.isFinite(yaw) ? yaw : 0;
  const hx = Number.isFinite(headLocal[0]) ? headLocal[0] : 0;
  const hz = Number.isFinite(headLocal[1]) ? headLocal[1] : 0;
  // T: Welt = R(yaw) * lokal + p, mit p = Füße - R(yaw) * Kopf.
  const [rx, rz] = rotateY(hx, hz, y);
  const p: Vec3 = [feet[0] - rx, feet[1], feet[2] - rz];
  // Der Versatz des Bezugsraums ist die Umkehrung von T.
  const [ix, iz] = rotateY(p[0], p[2], -y);
  const half = -y / 2;
  return { position: [-ix, -p[1], -iz], orientation: [0, Math.sin(half), 0, Math.cos(half)] };
}

/** Blickrichtung des Kopfes (Weltraum, nach vorn -z) als Gierwinkel im Sinn von `lookYaw`. */
export function yawOfDirection(dir: Vec3): number {
  return Math.atan2(-dir[0], -dir[2]);
}

// ---------------------------------------------------------------------------------------------------------------------
// Teleport
// ---------------------------------------------------------------------------------------------------------------------

export interface TeleportArcConfig {
  speed?: number;
  gravity?: number;
  step?: number;
  maxSteps?: number;
  /** Weiteste erlaubte Strecke (waagerecht) vom Start zum Ziel. */
  maxDistance?: number;
  /** Höhe, die frei sein muss (Kopf). */
  headroom?: number;
  /** Stärkster Neigungswinkel nach unten/oben (rad), damit Blick auf die Füße oder Himmel nicht ausufert. */
  maxPitch?: number;
}

export interface TeleportAim {
  /** Punkte des Bogens vom Kopf bis zum Auftreffen. */
  points: Vec3[];
  /** Zielort (Füße) oder null, wenn dort niemand stehen kann. */
  target: Vec3 | null;
}

const ARC_DEFAULTS = { speed: 7.5, gravity: 9.8, step: 0.04, maxSteps: 60, maxDistance: 14, headroom: 2, maxPitch: 0.6 };

/**
 * Wurfbogen aus Kopfhöhe in Blickrichtung, bis er einen festen Block trifft. Der Zielort steht auf der Oberkante
 * des getroffenen Blocks; er gilt nur, wenn darüber `headroom` frei ist und das Ziel nicht zu weit liegt.
 * `solidAt(x, y, z)` fragt einen ganzzahligen Block ab.
 */
export function teleportArc(
  origin: Vec3,
  dir: Vec3,
  solidAt: (x: number, y: number, z: number) => boolean,
  config: TeleportArcConfig = {},
): TeleportAim {
  const c = { ...ARC_DEFAULTS, ...config };
  let dx = dir[0];
  let dy = dir[1];
  let dz = dir[2];
  const horiz = Math.hypot(dx, dz);
  if (!Number.isFinite(horiz) || horiz < 1e-6) {
    // Blick senkrecht: keine Richtung für den Bogen.
    return { points: [[...origin] as Vec3], target: null };
  }
  const pitch = Math.max(-c.maxPitch, Math.min(c.maxPitch, Math.atan2(dy, horiz)));
  dx /= horiz;
  dz /= horiz;
  dy = Math.tan(pitch);
  const norm = Math.hypot(1, dy);
  const vx = (dx / norm) * c.speed;
  const vy = (dy / norm) * c.speed;
  const vz = (dz / norm) * c.speed;

  const points: Vec3[] = [[origin[0], origin[1], origin[2]]];
  let target: Vec3 | null = null;
  for (let i = 1; i <= c.maxSteps; i += 1) {
    const t = i * c.step;
    const p: Vec3 = [origin[0] + vx * t, origin[1] + vy * t - 0.5 * c.gravity * t * t, origin[2] + vz * t];
    if (solidAt(Math.floor(p[0]), Math.floor(p[1]), Math.floor(p[2]))) {
      const bx = Math.floor(p[0]);
      const bz = Math.floor(p[2]);
      let by = Math.floor(p[1]);
      // Von der Seite getroffen: oben auf dem Block (und seinen Stapel) stehen.
      let guard = 0;
      while (solidAt(bx, by + 1, bz) && guard < 4) {
        by += 1;
        guard += 1;
      }
      const stand: Vec3 = [bx + 0.5, by + 1, bz + 0.5];
      const free = Array.from({ length: Math.ceil(c.headroom) }, (_, k) => !solidAt(bx, by + 1 + k, bz)).every(Boolean);
      const dist = Math.hypot(stand[0] - origin[0], stand[2] - origin[2]);
      points.push([stand[0], stand[1], stand[2]]);
      if (free && dist <= c.maxDistance) target = stand;
      break;
    }
    points.push(p);
    if (p[1] < origin[1] - 40) break;
  }
  return { points, target };
}

export interface TeleportState {
  aiming: boolean;
  /** Letztes gültiges Ziel während des Zielens. */
  target: Vec3 | null;
}

export const IDLE_TELEPORT: Readonly<TeleportState> = { aiming: false, target: null };

/**
 * Zielen und Auslösen: solange `aiming` gilt, merkt sich der Zustand das letzte gültige Ziel; sobald der Stick
 * losgelassen wird (aiming endet), springt die Figur dorthin. `commit` ist dann das Ziel, sonst null.
 */
export function stepTeleport(prev: TeleportState, aiming: boolean, target: Vec3 | null): { state: TeleportState; commit: Vec3 | null } {
  if (aiming) {
    return { state: { aiming: true, target: target ?? null }, commit: null };
  }
  if (prev.aiming && prev.target) {
    return { state: { aiming: false, target: null }, commit: prev.target };
  }
  return { state: { aiming: false, target: null }, commit: null };
}

/** Stick vorn gedrückt genug, um zu zielen (gleiche Schwelle wie `combineInputSources`). */
export function isTeleportAim(stickY: number): boolean {
  return Number.isFinite(stickY) && stickY < XR_TELEPORT_AIM_THRESHOLD;
}

// ---------------------------------------------------------------------------------------------------------------------
// Komfort
// ---------------------------------------------------------------------------------------------------------------------

export interface VrComfortInput {
  settings: Pick<VrLocomotionSettings, 'vignette'>;
  /** `comfortVignette` aus `combineInputSources` (Gleiten und weiches Drehen). */
  inputLevel: number;
  /** Winkel, um den sich die Ansicht in diesem Bild in Schritten gedreht hat. */
  snapYaw: number;
  /** Teleport wurde in diesem Bild ausgelöst. */
  teleported: boolean;
  reducedMotion: boolean;
}

/** Stoßstärke einer Schritt-Drehung oder eines Teleports (klingt über die Glättung der Kamera ab). */
export const VR_SNAP_PULSE = 0.7;

/** Neue Stärke der Abdunklung (0..1) für dieses Bild; `pulse` ist der abklingende Stoß von Schritt-Drehung und Teleport. */
export function vrComfortLevel(input: VrComfortInput, pulse: number): { level: number; pulse: number } {
  if (!input.settings.vignette || input.reducedMotion) return { level: 0, pulse: 0 };
  let p = Math.max(0, pulse);
  if (Math.abs(input.snapYaw) > 1e-4 || input.teleported) p = Math.max(p, VR_SNAP_PULSE);
  const level = Math.max(Math.min(1, Math.max(0, input.inputLevel)) * 0.6, p);
  return { level: Math.min(1, level), pulse: p };
}

/** Lässt den Stoß abklingen (`seconds` Sekunden Bildzeit). */
export function decayVrPulse(pulse: number, seconds: number): number {
  return Math.max(0, pulse - Math.max(0, seconds) * 2.4);
}

// ---------------------------------------------------------------------------------------------------------------------
// Zielbogen von der Hand
// ---------------------------------------------------------------------------------------------------------------------

/** Zeigestrahl einer Hand (oder des Kopfes) im unverschobenen Bezugsraum der Sitzung (Boden = 0). */
export interface VrAimRay {
  pos: Vec3;
  /** Zeigerichtung (nach vorn), nicht unbedingt normiert. */
  dir: Vec3;
}

function finiteVec(v: readonly number[] | undefined): v is Vec3 {
  return Boolean(v) && v!.length === 3 && v!.every((n) => Number.isFinite(n));
}

/**
 * Ursprung und Richtung des Teleport-Zielbogens in Weltkoordinaten. Der Bogen geht von der Zeigehand aus (Controller-
 * Pose); fehlt sie oder ist sie unbrauchbar (Handtracking ohne Strahl, Controller aus, Zeigen senkrecht), gilt der Kopf.
 * `feet` ist die Fußstelle der Figur (der Kopf steht darüber), `head` der Kopf und `hand` die Hand im unverschobenen
 * Raum, `rigYaw` die Drehung des Bezugsraums (`vrRigOffset`). Der Versatz Hand minus Kopf wird wie der Raum gedreht.
 */
export function teleportAimFrom(
  feet: Vec3,
  head: VrAimRay,
  hand: VrAimRay | null | undefined,
  rigYaw: number,
): { origin: Vec3; dir: Vec3; source: 'hand' | 'head' } {
  const useHand = Boolean(hand) && finiteVec(hand!.pos) && finiteVec(hand!.dir) && Math.hypot(hand!.dir[0], hand!.dir[2]) > 1e-3;
  const src = useHand ? hand! : head;
  const [ox, oz] = rotateY(src.pos[0] - head.pos[0], src.pos[2] - head.pos[2], rigYaw);
  const [dx, dz] = rotateY(src.dir[0], src.dir[2], rigYaw);
  return {
    origin: [feet[0] + ox, feet[1] + src.pos[1], feet[2] + oz],
    dir: [dx, src.dir[1], dz],
    source: useHand ? 'hand' : 'head',
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Schalter in den Welt-Einstellungen
// ---------------------------------------------------------------------------------------------------------------------

export interface VrToggleItem {
  id: string;
  label: string;
  hint: string;
  checked: boolean;
  onToggle: (on: boolean) => void;
}

export interface VrToggleOptions {
  /** Teleport gibt es in dieser Welt nicht (z. B. Läufe mit Zeitnahme): der Schalter entfällt. */
  noTeleport?: boolean;
  /** Der Schalter „Ich-Ansicht“ entfällt (die Welt hat nur die Ich-Ansicht). */
  noView?: boolean;
  /** Es gibt eine Palette am Unterarm (HUD in VR); sonst sagt der Hinweis nur „Arme und Hände“. */
  palette?: boolean;
}

/**
 * Die Schalter für das Laufen in VR als Daten für die Weltmenüs aller Welten (gleiche Texte überall). Die Einstellungen
 * sind je Gerät gemeinsam (`VR_LOCOMOTION_KEY`).
 */
export function vrLocomotionToggles(
  s: VrLocomotionSettings,
  set: (patch: Partial<VrLocomotionSettings>) => void,
  opts: VrToggleOptions = {},
): VrToggleItem[] {
  const items: VrToggleItem[] = [];
  if (!opts.noView) {
    items.push({
      id: 'vr-ego',
      label: 'VR: durch die Welt laufen',
      hint: 'Im Headset als Figur durch die Welt gehen: linker Stick gleitet, rechter Stick dreht in Schritten. Aus: das Tischmodell von oben.',
      checked: s.view === 'ego',
      onToggle: (on) => set({ view: on ? 'ego' : 'diorama' }),
    });
  }
  if (s.view === 'ego' || opts.noView) {
    items.push({
      id: 'vr-arme',
      label: 'VR: Arme zeigen',
      hint: opts.palette === false
        ? 'Du siehst deine Arme und Hände an den Controllern.'
        : 'Du siehst deine Arme und Hände an den Controllern, die Leiste mit den Plätzen hängt am Unterarm. Die Hand dafür stellt „Linkshänder“ im Menü der Oberfläche ein.',
      checked: s.arms,
      onToggle: (on) => set({ arms: on }),
    });
    if (!opts.noTeleport) {
      items.push({
        id: 'vr-teleport',
        label: 'VR: Teleportieren statt Gleiten',
        hint: 'Linken Stick nach vorn halten zeigt einen Zielbogen aus der linken Hand, Loslassen setzt dich dorthin. Aus: Gleiten (Standard).',
        checked: s.move === 'teleport',
        onToggle: (on) => set({ move: on ? 'teleport' : 'smooth' }),
      });
    }
    items.push(
      {
        id: 'vr-weich',
        label: 'VR: Weich drehen',
        hint: 'Rechter Stick dreht gleichmäßig statt in 30°-Schritten. Aus: Schritte (Standard, schonender für den Magen).',
        checked: s.turn === 'smooth',
        onToggle: (on) => set({ turn: on ? 'smooth' : 'snap' }),
      },
      {
        id: 'vr-abdunkeln',
        label: 'VR: Komfort-Abdunklung',
        hint: 'Die Ränder werden beim Gleiten, Drehen und Teleportieren kurz dunkel. Bei reduzierter Bewegung immer aus.',
        checked: s.vignette,
        onToggle: (on) => set({ vignette: on }),
      },
    );
  }
  return items;
}
