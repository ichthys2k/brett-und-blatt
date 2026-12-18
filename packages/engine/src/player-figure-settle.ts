import type { FigureBone, FigurePose, FigurePoseBone } from './player-figure-clips';

/*
 * Nachschwingen (#1585, Stufe B): Nach einer einmaligen Bewegung gleitet die Figur nicht stur in die Grundhaltung,
 * sondern schwingt wie an einer gedämpften Feder ein kleines Stück darüber hinaus und klingt aus. Reine Funktion über
 * Posen; noch nicht in die Zeichner eingebaut.
 */

/** Dauer des Nachschwingens in ms; danach ist die Zielpose erreicht. */
export const SETTLE_MS = 350;

/** Überschwingen im ersten Ausschlag, Anteil der Auslenkung. */
const OVERSHOOT = 0.1;

// Gedämpfte Schwingung 1 - e^(-ζωt)(cos ωd t + (ζ/√(1-ζ²)) sin ωd t) mit Überschwingen exp(-πζ/√(1-ζ²)) = OVERSHOOT.
const LN = Math.log(OVERSHOOT);
const ZETA = -LN / Math.sqrt(Math.PI * Math.PI + LN * LN);
const WD_RATIO = Math.sqrt(1 - ZETA * ZETA);
// Hüllkurve auf 1 % bei SETTLE_MS: e^(-ζωt) = 0,01.
const DECAY = Math.log(100) / SETTLE_MS;
const WD = (DECAY / ZETA) * WD_RATIO;

/** Fortschritt von 0 (Anfang) über rund 1,1 (höchster Ausschlag) nach 1; bei `tMs` ≥ `SETTLE_MS` genau 1. */
export function settleProgress(tMs: number): number {
  if (!Number.isFinite(tMs) || tMs <= 0) return 0;
  if (tMs >= SETTLE_MS) return 1;
  const envelope = Math.exp(-DECAY * tMs);
  const value = 1 - envelope * (Math.cos(WD * tMs) + (ZETA / WD_RATIO) * Math.sin(WD * tMs));
  // Kleine Korrektur, damit die Kurve am Ende ohne Sprung bei 1 ankommt.
  const rest = Math.exp(-DECAY * SETTLE_MS);
  return value + (1 - value) * (rest * (tMs / SETTLE_MS) ** 4);
}

const mix = (a: number, b: number, w: number) => a + (b - a) * w;
const REST: FigurePoseBone = { rot: 0, rx: 0, ry: 0, x: 0, y: 0, sx: 1, sy: 1 };

/** Pose `tMs` nach dem Ende einer einmaligen Bewegung: von `from` (letzte Pose) federnd nach `to` (Grundhaltung). */
export function settlePose(from: FigurePose, to: FigurePose, tMs: number): FigurePose {
  const w = settleProgress(tMs);
  const bones: FigurePose['bones'] = {};
  const names = new Set<FigureBone>([...(Object.keys(from.bones) as FigureBone[]), ...(Object.keys(to.bones) as FigureBone[])]);
  for (const bone of names) {
    const a = from.bones[bone] ?? REST;
    const b = to.bones[bone] ?? REST;
    bones[bone] = { rot: mix(a.rot, b.rot, w), rx: mix(a.rx, b.rx, w), ry: mix(a.ry, b.ry, w), x: mix(a.x, b.x, w), y: mix(a.y, b.y, w), sx: mix(a.sx, b.sx, w), sy: mix(a.sy, b.sy, w) };
  }
  const arrived = w >= 1;
  return { phase: to.phase, done: arrived, bones, face: arrived ? to.face : from.face, fx: arrived ? to.fx : from.fx, hold: arrived ? to.hold : from.hold };
}
