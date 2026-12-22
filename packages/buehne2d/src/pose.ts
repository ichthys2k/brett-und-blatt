/** Bewegungen als reine Funktion, passend zu den Keyframes in `buehne2d.css`. */
import type { Action, Mood } from './types';

/** Dauer je Bewegung in Millisekunden; `idle` läuft als Schleife. */
export const ACTION_MS: Record<Action, number> = { idle: 3200, act: 550, hit: 450, cheer: 2100 };

/** Abweichungen von der Ruhestellung, in Einheiten der 3D-Figur und Radiant. */
export interface Pose {
  /** Verschiebung der ganzen Figur. */
  x: number;
  y: number;
  /** Neigung der ganzen Figur. */
  roll: number;
  /** Atmen: Faktor für die Höhe. */
  stretch: number;
  headY: number;
  headRoll: number;
  /** Drehung des Arms um die Tiefenachse; positiv hebt ihn nach außen. */
  arm: number;
}

/** Anteil 0…1…0 über die Spanne `from`–`to`. */
const bump = (p: number, from: number, to: number) => (p <= from || p >= to ? 0 : Math.sin(((p - from) / (to - from)) * Math.PI));

/**
 * Stellung zu einem Zeitpunkt. `ms` zählt ab Beginn der Bewegung; nach ihrem Ende bleibt
 * die Ruhebewegung. Müde Figuren atmen langsamer und bewegen sich weniger.
 */
export function figurePose(action: Action, ms: number, mood: Mood = 'normal'): Pose {
  const tired = mood === 'down';
  const wave = (1 - Math.cos((ms / (tired ? 5000 : ACTION_MS.idle)) * Math.PI * 2)) / 2;
  const size = tired ? 0.6 : 1;
  const pose: Pose = {
    x: 0,
    y: 0,
    roll: 0,
    stretch: 1 - 0.015 * wave * size,
    headY: -0.04 * wave * size,
    headRoll: -0.025 * wave * size,
    arm: 0.08 * wave * size,
  };
  if (action === 'idle' || ms < 0 || ms >= ACTION_MS[action]) return pose;
  const p = ms / ACTION_MS[action];
  if (action === 'act') {
    pose.x = 0.45 * bump(p, 0, 0.8);
    pose.y = 0.2 * bump(p, 0, 0.8);
    pose.arm += 0.9 * bump(p, 0, 1);
  } else if (action === 'hit') {
    const fade = 1 - p;
    pose.x = 0.22 * Math.sin(p * Math.PI * 4) * fade;
    pose.roll = -0.09 * Math.sin(p * Math.PI * 4) * fade;
  } else {
    pose.y = 0.35 * Math.abs(Math.sin(p * Math.PI * 3));
  }
  return pose;
}
