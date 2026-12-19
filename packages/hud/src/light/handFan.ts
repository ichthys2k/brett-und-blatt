/*
 * Fächer an der Haltehand (HUD H3 #1806, Entscheidung 6): reine Rechnung, die vorher in `apps/xr/src/hand-fan.ts`
 * stand (Kartenfächer der Taverne, #384). Die Taverne nutzt sie von hier; die Leiste der Welten (`HandBar` unter
 * `@brett-und-blatt/hud/xr`) ebenso. Ohne three, React und DOM, damit sie sich ohne Brille testen lässt.
 */

/** Der Fächer hängt an der Hand, wenn gewählt, Controller da und die Hand über der Tischplatte angehoben ist. */
export function fanAttached(selected: 'hand' | 'table', active: boolean, handY: number, tableTop: number, lift = 0.15): boolean {
  return selected === 'hand' && active && handY > tableTop + lift;
}

/** Drehung um die Hochachse, damit die Vorderseiten (+z) zum Kopf zeigen. */
export function fanYaw(hand: [number, number], head: [number, number]): number {
  return Math.atan2(head[0] - hand[0], head[1] - hand[1]);
}

/** Kosinus zwischen der Richtung „aus der Handfläche heraus“ und der Richtung von der Hand zum Kopf. */
export function facingDot(hand: readonly [number, number, number], up: readonly [number, number, number], head: readonly [number, number, number]): number {
  const to = [head[0] - hand[0], head[1] - hand[1], head[2] - hand[2]] as const;
  const length = Math.hypot(...to) || 1;
  const upLength = Math.hypot(...up) || 1;
  return (to[0] * up[0] + to[1] * up[1] + to[2] * up[2]) / (length * upLength);
}

/**
 * Normale der Handfläche aus Handgelenk, Zeigefinger- und Kleinfinger-Grundgelenk (Handtracking), zeigt aus der
 * Handfläche heraus (wie `palmNormal` der Taverne).
 */
export function palmNormal(wrist: readonly [number, number, number], indexBase: readonly [number, number, number], pinkyBase: readonly [number, number, number], hand: 'left' | 'right'): [number, number, number] {
  const a = [indexBase[0] - wrist[0], indexBase[1] - wrist[1], indexBase[2] - wrist[2]] as const;
  const b = [pinkyBase[0] - wrist[0], pinkyBase[1] - wrist[1], pinkyBase[2] - wrist[2]] as const;
  const c: [number, number, number] = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const sign = hand === 'right' ? 1 : -1;
  return [c[0] * sign, c[1] * sign, c[2] * sign];
}

/** Hand gilt als angehoben, wenn sie höchstens so weit (m) unter dem Kopf ist. */
export const HAND_LIFT_BELOW_HEAD = 0.65;

/** Lage eines Platzes im Fächer: Mitte (m, in der Fächerebene) und Drehung (rad, um die Blickachse). */
export interface FanSlot {
  x: number;
  y: number;
  angle: number;
}

/**
 * Plätze auf einem flachen Bogen um einen Mittelpunkt unterhalb der Leiste (wie ein Kartenfächer): Platzbreite `size`,
 * Abstand `gap` (Bogenlänge zwischen zwei Plätzen), Radius `radius`. Die Mitte des Bogens liegt bei (0, 0).
 * Mit `radius = Infinity` liegen die Plätze in einer geraden Reihe.
 */
export function fanSlots(count: number, size: number, gap: number, radius = 0.26): FanSlot[] {
  const n = Math.max(0, Math.floor(count));
  const pitch = size + gap;
  const out: FanSlot[] = [];
  for (let i = 0; i < n; i += 1) {
    const s = (i - (n - 1) / 2) * pitch;
    if (!Number.isFinite(radius)) {
      out.push({ x: s, y: 0, angle: 0 });
      continue;
    }
    const a = s / radius;
    out.push({ x: Math.sin(a) * radius, y: (Math.cos(a) - 1) * radius, angle: -a });
  }
  return out;
}

/** Schwellen der Handflächen-Geste: Kosinus zum Öffnen (streng) und Offenhalten (locker), kurze Haltezeit. */
export interface PalmGesture {
  openDot: number;
  keepDot: number;
  /** So lange (ms) muss die Hand zugewandt sein, bevor die Leiste erscheint (schützt vor zufälligem Aufblitzen). */
  holdMs: number;
  /** So lange (ms) darf sie kurz wegdrehen, ohne dass die Leiste verschwindet. */
  graceMs: number;
}

/** Lockerer als das Handgelenk-Menü der Taverne (0,85 und 700 ms): die Leiste wird oft gebraucht. */
export const HAND_BAR_GESTURE: PalmGesture = { openDot: 0.55, keepDot: 0.3, holdMs: 250, graceMs: 350 };

export interface PalmGestureState {
  since: number | null;
  lostAt: number | null;
  open: boolean;
}

export const newPalmGesture = (): PalmGestureState => ({ since: null, lostAt: null, open: false });

/**
 * Ein Schritt je Bild: `dot` aus `facingDot` (null = Haltehand nicht verfolgt), `lifted` = Hand angehoben. Liefert, ob
 * die Handleiste sichtbar ist. Nichts klebt am Handgelenk: Ohne Geste bleibt die Leiste weg (Abschnitt 3.5).
 */
export function stepPalmGesture(state: PalmGestureState, dot: number | null, lifted: boolean, now: number, g: PalmGesture = HAND_BAR_GESTURE): boolean {
  if (dot === null) {
    Object.assign(state, newPalmGesture());
    return false;
  }
  if (!state.open) {
    if (lifted && dot >= g.openDot) {
      state.since ??= now;
      if (now - state.since >= g.holdMs) {
        state.open = true;
        state.lostAt = null;
      }
    } else state.since = null;
    return state.open;
  }
  if (lifted && dot >= g.keepDot) state.lostAt = null;
  else {
    state.lostAt ??= now;
    if (now - state.lostAt >= g.graceMs) Object.assign(state, newPalmGesture());
  }
  return state.open;
}

// ---------------------------------------------------------------------------------------------------------------------
// Palette am Unterarm (Welten in VR): die Leiste schwebt knapp über dem Unterarm der Haltehand und folgt ihm.
// ---------------------------------------------------------------------------------------------------------------------

/** Unterarm einer Hand im Raum der Szene: Ellbogen und Handgelenk (die Welt rechnet sie aus dem Controller). */
export interface ForearmAnchor {
  elbow: readonly [number, number, number];
  wrist: readonly [number, number, number];
}

/** Lage der Palette am Unterarm: Mitte und drei Einheitsachsen (x entlang des Arms, y quer, z zum Kopf). */
export interface ForearmPanelFrame {
  position: [number, number, number];
  x: [number, number, number];
  y: [number, number, number];
  z: [number, number, number];
}

/** Wie weit (m) die Palette über dem Unterarm schwebt. */
export const FOREARM_HOVER = 0.075;
/** Anteil der Strecke Ellbogen–Handgelenk, an dem die Mitte der Palette sitzt (näher am Handgelenk). */
export const FOREARM_ALONG = 0.55;

const v3 = {
  sub: (a: readonly number[], b: readonly number[]): [number, number, number] => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!],
  dot: (a: readonly number[], b: readonly number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!,
  cross: (a: readonly number[], b: readonly number[]): [number, number, number] => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!],
  norm: (a: readonly number[], fb: [number, number, number]): [number, number, number] => {
    const l = Math.hypot(a[0]!, a[1]!, a[2]!);
    return l > 1e-9 ? [a[0]! / l, a[1]! / l, a[2]! / l] : fb;
  },
};

/**
 * Lage der Palette am Unterarm: die Leiste liest sich von links nach rechts entlang des Arms (die Richtung, die aus
 * Sicht des Kopfes nach rechts zeigt), steht senkrecht zur Blickrichtung zum Kopf und schwebt `hover` über dem Arm.
 * So hängt sie am Arm, ohne je kopffest zu sein: sie bewegt sich nur mit dem Unterarm.
 */
export function forearmPanelFrame(anchor: ForearmAnchor, head: readonly [number, number, number], hover = FOREARM_HOVER): ForearmPanelFrame {
  const arm = v3.sub(anchor.wrist, anchor.elbow);
  const center: [number, number, number] = [anchor.elbow[0] + arm[0] * FOREARM_ALONG, anchor.elbow[1] + arm[1] * FOREARM_ALONG, anchor.elbow[2] + arm[2] * FOREARM_ALONG];
  const toHead = v3.sub(head, center);
  let x = v3.norm(arm, [1, 0, 0]);
  // Rechts aus Sicht des Betrachters: Blickrichtung (= -toHead) × oben.
  const right = v3.cross([-toHead[0], -toHead[1], -toHead[2]], [0, 1, 0]);
  if (v3.dot(x, right) < 0) x = [-x[0], -x[1], -x[2]];
  // Zum Kopf zeigen, aber rechtwinklig zum Arm.
  const k = v3.dot(toHead, x);
  const z = v3.norm([toHead[0] - x[0] * k, toHead[1] - x[1] * k, toHead[2] - x[2] * k], [0, 1, 0]);
  const y = v3.cross(z, x);
  return { position: [center[0] + z[0] * hover, center[1] + z[1] * hover, center[2] + z[2] * hover], x, y, z };
}
