/**
 * Sitzen in der Taverne (VR-Taverne T3, #910) als reine Rechnung: alle Sitzplätze aus dem Raumplan
 * (Stühle und Hocker an den Nebentischen, Sessel am Kamin, je zwei Plätze auf den Bänken) und die
 * Plätze am Spieltisch; wohin man beim Hinsetzen schaut und wie hoch die Augen sind.
 *
 * Am Spieltisch heißt Hinsetzen: diesen Platz in der Lobby nehmen. Der eigene Platz liegt immer vorn
 * (+z, `SEAT_VIEW`); die Szene dreht den Tisch so, dass er dort ist. Aufstehen und Herumlaufen gibt den
 * Platz in einer Partie nicht ab – abgeben geht wie bisher nur in der Lobby.
 */
import { EYE_STANDING, SEAT_VIEW, resolve } from './locomotion';
import { FIRE_POSITION, FURNISHINGS, GAME_TABLE, SIDE_TABLES, chairPosition, type Vec3 } from './world';

export interface SeatSpot {
  id: string;
  kind: 'stuhl' | 'hocker' | 'sessel' | 'bank' | 'spieltisch';
  /** Mitte der Sitzfläche am Boden (x, 0, z). */
  at: Vec3;
  /** Blickrichtung beim Sitzen (Kamera-Drehung, 0 = Blick nach −z). */
  yaw: number;
  /** Höhe der Sitzfläche. */
  height: number;
  /** Platz am Spieltisch (Index in der Lobby bzw. Partie). */
  gameSeat?: number;
}

/** Augen über der Sitzfläche (aufrecht sitzend). */
export const EYE_ABOVE_SEAT = 0.78;

/** Kamera-Drehung, mit der man von `from` auf `to` schaut. */
export const yawTowards = (from: Vec3, to: Vec3): number => Math.atan2(-(to[0] - from[0]), -(to[2] - from[2]));

/** Plätze an den Nebentischen, in den Sesseln und auf den Bänken (fest im Raum). */
export function fixedSeats(): SeatSpot[] {
  const out: SeatSpot[] = [];
  for (const t of SIDE_TABLES) {
    t.chairs.forEach((a, i) => {
      const at = chairPosition(t, a);
      out.push({ id: `${t.id}-${i}`, kind: (t as { stools?: boolean }).stools ? 'hocker' : 'stuhl', at, yaw: yawTowards(at, t.center), height: (t as { stools?: boolean }).stools ? 0.58 : 0.45 });
    });
  }
  FURNISHINGS.forEach((f, i) => {
    if (f.model === 'sessel') {
      // Sessel schaut entlang seiner Drehung (+z des Modells); die Sitzfläche liegt etwas vor der Mitte.
      const fx = Math.sin(f.yaw);
      const fz = Math.cos(f.yaw);
      const at: Vec3 = [f.position[0] + fx * 0.05, 0, f.position[2] + fz * 0.05];
      // Blick aufs Feuer (die Sessel stehen leicht schräg, man schaut trotzdem in die Glut).
      out.push({ id: `sessel-${i}`, kind: 'sessel', at, yaw: yawTowards(at, FIRE_POSITION), height: 0.42 });
    }
    if (f.model.endsWith('bank')) {
      // Zwei Plätze nebeneinander, Blick vom Bankrücken weg (+z des Modells).
      const fx = Math.sin(f.yaw);
      const fz = Math.cos(f.yaw);
      const rx = Math.cos(f.yaw);
      const rz = -Math.sin(f.yaw);
      for (const s of [-0.28, 0.28]) {
        const at: Vec3 = [f.position[0] + rx * s + fx * 0.04, 0, f.position[2] + rz * s + fz * 0.04];
        out.push({ id: `bank-${i}-${s < 0 ? 'l' : 'r'}`, kind: 'bank', at, yaw: Math.atan2(-fx, -fz), height: 0.45 });
      }
    }
  });
  return out;
}

/** Plätze am Spieltisch zu den Winkeln der Plätze (wie `seatAngle` in `scene/Seats.tsx`). */
export function gameSeats(angles: { index: number; angle: number }[]): SeatSpot[] {
  return angles.map(({ index, angle }) => {
    const at = chairPosition(GAME_TABLE, angle);
    return { id: `spieltisch-${index}`, kind: 'spieltisch', at, yaw: yawTowards(at, GAME_TABLE.center), height: 0.45, gameSeat: index };
  });
}

/** Ansicht beim Sitzen im Browser: Augen über der Sitzfläche, Blick leicht nach unten. Am eigenen Platz wie bisher. */
export function seatedView(seat: SeatSpot, own = false): { x: number; z: number; eye: number; yaw: number; pitch: number } {
  if (own) return { x: SEAT_VIEW.x, z: SEAT_VIEW.z, eye: SEAT_VIEW.eye, yaw: SEAT_VIEW.yaw, pitch: SEAT_VIEW.pitch };
  return { x: seat.at[0], z: seat.at[2], eye: seat.height + EYE_ABOVE_SEAT, yaw: seat.yaw, pitch: seat.kind === 'sessel' ? -0.12 : -0.3 };
}

/** Ein Ort zum Stehen mit Blick (Browser: Kamera, Brille: Standpunkt). */
export interface StandView {
  x: number;
  z: number;
  eye: number;
  yaw: number;
  pitch: number;
}

/**
 * Zuschauerplatz (#1122): Wer in einer laufenden Partie keinen Platz hat, steht hinter dem Tisch
 * zwischen zwei Plätzen statt im Stuhl eines Spielers. `k` verteilt mehrere Zuschauer auf die
 * Lücken; sind alle Lücken belegt, stehen weitere eine Reihe weiter hinten. Gerechnet im eigenen
 * Tischsystem (Platz 0 vorn, wie `seatAngle` ohne eigenen Platz).
 */
export function spectatorView(count: number, k = 0): StandView {
  const gaps = Math.max(1, count);
  const angle = ((2 * (k % gaps) + 1) * Math.PI) / gaps;
  const seatRadius = SEAT_VIEW.z - GAME_TABLE.center[2];
  const radius = seatRadius + 0.35 + Math.floor(k / gaps) * 0.45;
  const [cx, , cz] = GAME_TABLE.center;
  const [x, z] = resolve(cx + Math.sin(angle) * radius, cz + Math.cos(angle) * radius);
  const dist = Math.hypot(x - cx, z - cz);
  return { x, z, eye: EYE_STANDING, yaw: yawTowards([x, 0, z], GAME_TABLE.center), pitch: Math.atan2(GAME_TABLE.center[1] + 0.05 - EYE_STANDING, Math.max(0.3, dist - 0.1)) };
}

/** Nächster Platz zu einem Punkt (höchstens `max` Meter entfernt), z. B. für „in echt hinsetzen“ in der Brille. */
export function nearestSeat(seats: SeatSpot[], x: number, z: number, max = 0.45): SeatSpot | null {
  let best: SeatSpot | null = null;
  let bestD = max;
  for (const s of seats) {
    const d = Math.hypot(s.at[0] - x, s.at[2] - z);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

/**
 * Was ein Klick auf einen Platz am Spieltisch bewirkt (Lobby über `takeSeat`/`leaveSeat`).
 * `mine` ist der eigene Platz oder −1, `free` ob der angeklickte Platz frei ist, `playing` ob eine Partie läuft.
 */
export function gameSeatAction(target: number, mine: number, free: boolean, playing: boolean): 'home' | 'take' | 'switch' | 'taken' | 'locked' {
  if (target === mine) return 'home';
  if (playing) return 'locked';
  if (!free) return 'taken';
  return mine >= 0 ? 'switch' : 'take';
}
