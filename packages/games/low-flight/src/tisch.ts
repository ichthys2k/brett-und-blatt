/**
 * Tischbeschreibung (Tisch-Baukasten S3f, #966): das eigene Raster vorn, die der anderen an ihren Plätzen; in der
 * Mitte Nachziehstapel, Ablage und die gezogene Karte. Aufdecken, Tauschen und Umdrehen = eigenes Feld antippen
 * (bei mehreren Möglichkeiten folgt die Wahl als Knopf); ziehen = Stapel, Ablage nehmen = Ablage antippen. Alles
 * Übrige (Ablegen, Fertig, Aktionen) sind Knöpfe.
 */
import { routeActions, type Route, type TableAction, type TableObject, type TableSpec, type Zone } from '@brett-und-blatt/engine';
import { describeMove } from './describe';
import type { LowFlightMove, LowFlightView } from './rules';

const COLORS: [(v: number) => boolean, string][] = [
  [(v) => v < 0, '#3a6fb0'],
  [(v) => v === 0, '#7fb7d9'],
  [(v) => v <= 4, '#2f7d4a'],
  [(v) => v <= 8, '#d9a400'],
];
const tone = (value: number): string => COLORS.find(([f]) => f(value))?.[1] ?? '#b3261e';

export function table(view: LowFlightView, moves: readonly LowFlightMove[], seat: number | null): TableSpec {
  const me = seat ?? 0;
  const count = view.players.length;
  const zones: Zone[] = [];
  const objects: TableObject[] = [];
  view.players.forEach((p, s) => {
    const own = s === seat;
    const cell = own ? 0.05 : 0.03;
    const a = (2 * Math.PI * ((s - me + count) % count)) / count;
    const at: [number, number] = own ? [0, 0.3] : [Math.sin(a) * 0.3, Math.cos(a) * 0.3];
    zones.push({ kind: 'grid', id: `raster-${s}`, cols: view.cols, rows: view.rows, cell: cell * 1.08, plate: [0, 0], at });
    p.grid.forEach((c, i) => {
      const open = Boolean(c?.open) && c?.value !== null && c?.value !== undefined;
      objects.push({ kind: 'tile', id: `feld-${s}-${i}-${open ? c!.value : 'v'}`, spot: { zone: `raster-${s}`, at: i }, label: open ? String(c!.value) : '', background: open ? tone(c!.value!) : '#7a1f1a', color: '#fbf5e6' });
    });
  });
  // Mitte: Nachziehstapel, Ablage, gezogene Karte.
  const top = view.discard[view.discard.length - 1];
  zones.push({ kind: 'points', id: 'mitte', takeLabel: 'Ziehen', points: [[-0.07, -0.02], [0.03, -0.02], [0.14, 0.0]], lines: [], plate: [0, 0], cell: 0.06 });
  objects.push({ kind: 'tile', id: 'stapel', spot: { zone: 'mitte', at: 0 }, label: '', background: '#7a1f1a' });
  if (top !== undefined) objects.push({ kind: 'tile', id: `ablage-${top}`, spot: { zone: 'mitte', at: 1 }, label: String(top), background: tone(top), color: '#fbf5e6' });
  if (view.drawn) objects.push({ kind: 'tile', id: `gezogen-${view.drawn.value}`, spot: { zone: 'mitte', at: 2 }, label: String(view.drawn.value), background: tone(view.drawn.value), color: '#fbf5e6', mark: 'last' });
  const routes: Route[] = [];
  const actions: TableAction[] = [];
  const buttons: string[] = [];
  if (seat !== null)
    moves.forEach((m, i) => {
      if (m.type === 'reveal' || m.type === 'swap' || m.type === 'flip') routes.push({ path: [{ zone: `raster-${seat}`, at: m.slot }], move: i, label: describeMove(view, m) });
      else if (m.type === 'draw') actions.push({ kind: 'take', path: [{ zone: 'mitte', at: 0 }], move: i });
      else if (m.type === 'takeDiscard') actions.push({ kind: 'take', path: [{ zone: 'mitte', at: 1 }], move: i });
      else {
        actions.push({ kind: 'choose', path: [{ zone: 'aktionen', at: buttons.length }], move: i });
        buttons.push(describeMove(view, m));
      }
    });
  const { actions: moveActions, choices } = routeActions(routes, 'tap');
  if (choices) zones.push(choices);
  if (buttons.length) zones.push({ kind: 'buttons', id: 'aktionen', buttons: buttons.map((label) => ({ label })) });
  return { zones, objects, actions: [...moveActions, ...actions], hint: view.players.map((p, s) => `P${s + 1} ${p.total}`).join(' · ') };
}
