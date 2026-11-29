import type { SeatId } from '@brett-und-blatt/engine';

/** Glücksrad (#1039) – folgt. */
export interface WheelSpin {
  player: number;
  field: string;
}

export function WheelShow(_props: { spin: WheelSpin; seatNames: string[]; viewer: SeatId | 'spectator'; reduced: boolean }) {
  return null;
}
