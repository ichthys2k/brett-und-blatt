/**
 * Tischbeschreibung (Tisch-Baukasten S3a, #966): Go-Brett mit Linien, Steine auf den Schnittpunkten, die eigene
 * Schale. Setzen = Stein aus der Schale auf einen leuchtenden Punkt. In der Auszählung tippt man Steine an, um
 * ihre Gruppe als tot oder lebend zu markieren (tote Steine leuchten). Passen, Zustimmen, Weiterspielen: Knöpfe.
 */
import type { PieceLook, TableAction, TableObject, TableSpec, Zone } from '@brett-und-blatt/engine';
import { describeMove } from './describe';
import type { GoMove, GoState } from './rules';

const BOARD = 0.42;
const look = (color: 1 | 2): PieceLook => ({ shape: 'stone', turned: 'lens', color: color === 1 ? 'dark' : 'light' });

export function table(view: GoState, moves: readonly GoMove[], seat: number | null): TableSpec {
  const cell = BOARD / view.size;
  const zones: Zone[] = [{ kind: 'grid', id: 'brett', cols: view.size, rows: view.size, cell, plate: [BOARD + cell, BOARD + cell], lines: 'points', color: '#d6a861', lineColor: '#4a3020', finish: {} }];
  const dead = new Set(view.dead ?? []);
  const objects: TableObject[] = view.board.flatMap((c, i) => {
    if (c !== 1 && c !== 2) return [];
    const mark = view.phase === 'scoring' ? (dead.has(i) ? ('win' as const) : undefined) : view.lastMove === i ? ('last' as const) : undefined;
    return [{ id: `stein-${i}`, ...look(c), spot: { zone: 'brett', at: i }, ...(mark ? { mark } : {}) }];
  });
  // Deckel mit den gefangenen Steinen: links die von Schwarz gefangenen weißen, rechts umgekehrt.
  zones.push({ kind: 'supply', id: 'deckel-schwarz', owner: 0, at: [-(BOARD / 2 + 0.1), BOARD / 2 - 0.05], style: 'lid', count: view.captures[0], piece: look(2) });
  zones.push({ kind: 'supply', id: 'deckel-weiss', owner: 1, at: [BOARD / 2 + 0.1, BOARD / 2 - 0.05], style: 'lid', count: view.captures[1], piece: look(1) });
  const actions: TableAction[] = [];
  const buttons: string[] = [];
  if (seat !== null && moves.length > 0) {
    if (moves.some((m) => m.type === 'place')) zones.push({ kind: 'supply', id: 'schale', owner: seat, at: [0, BOARD / 2 + 0.07], style: 'bowl', piece: look(seat === 0 ? 1 : 2) });
    moves.forEach((m, i) => {
      if (m.type === 'place') actions.push({ kind: 'move', path: [{ zone: 'schale', at: 0 }, { zone: 'brett', at: m.point }], move: i });
      else if (m.type === 'toggleDead') actions.push({ kind: 'tap', path: [{ zone: 'brett', at: m.point }], move: i });
      else {
        actions.push({ kind: 'choose', path: [{ zone: 'aktionen', at: buttons.length }], move: i });
        buttons.push(describeMove(view, m));
      }
    });
  }
  if (buttons.length) zones.push({ kind: 'buttons', id: 'aktionen', buttons: buttons.map((label) => ({ label })) });
  const hint = view.phase === 'scoring' ? 'Auszählen: tote Steine antippen, dann zustimmen' : `Gefangen: Schwarz ${view.captures[0]} · Weiß ${view.captures[1]}`;
  return { zones, objects, actions, hint };
}
