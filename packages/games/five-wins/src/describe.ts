/** Zugtexte (#335): Felder heißen wie im sichtbaren Ausschnitt, A1 oben links. */
import { viewWindow, type FiveWinsMove, type FiveWinsState } from './rules';

export const COLOR_NAMES = ['Rot', 'Blau', 'Gelb', 'Grün'];

export function cellName(view: FiveWinsState, x: number, y: number): string {
  const { x0, y0 } = viewWindow(view);
  return `${String.fromCharCode(65 + x - x0)}${y - y0 + 1}`;
}

export function describeMove(view: FiveWinsState, move: FiveWinsMove): string {
  const color = COLOR_NAMES[view.turn] ?? 'Plättchen';
  return move.type === 'place' ? `${color}: auf ${cellName(view, move.x, move.y)} legen` : `${color}: von ${cellName(view, move.fromX, move.fromY)} nach ${cellName(view, move.x, move.y)}`;
}
