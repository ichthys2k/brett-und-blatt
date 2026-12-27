/**
 * Tischbeschreibung (Tisch-Baukasten S3f, #966): links das eigene Meer mit der Flotte und den Schüssen des Gegners,
 * rechts das Meer des Gegners mit den eigenen Schüssen und den versenkten Schiffen. Schießen = Kugel aus der Schale
 * auf ein Feld des gegnerischen Meers legen (Antippen genügt). Die Flotte aufstellen: Knopf.
 */
import type { PieceLook, TableAction, TableObject, TableSpec, Zone } from '@brett-und-blatt/engine';
import { describeMove } from './describe';
import { FLEETS, SIZE, type BattleshipMove, type BattleshipState } from './rules';

const CELL = 0.024;
const SEA = SIZE * CELL;
const SHIP: PieceLook = { shape: 'checker', color: 'grey' };
const SUNK: PieceLook = { shape: 'checker', color: 'dark' };

export function table(view: BattleshipState, moves: readonly BattleshipMove[], seat: number | null): TableSpec {
  const me = seat ?? 0;
  const other = me === 0 ? 1 : 0;
  const left = -SEA / 2 - 0.02;
  const right = SEA / 2 + 0.02;
  const sea = (id: string, x: number): Zone => ({ kind: 'grid', id, shared: { zone: `meer-${id === 'meine' ? me : other}` }, cols: SIZE, rows: SIZE, cell: CELL, plate: [SEA + 0.01, SEA + 0.01], at: [x, 0], color: '#2c5a7a', lines: true, lineColor: '#9cc3dd', finish: { felt: true } });
  const zones: Zone[] = [sea('meine', left), sea('gegner', right)];
  const objects: TableObject[] = [];
  for (const [k, ship] of (view.fleets[me] ?? []).entries()) for (const i of ship.cells) objects.push({ id: `schiff-${k}-${i}`, ...(ship.sunk ? SUNK : SHIP), spot: { zone: 'meine', at: i } });
  for (const [k, ship] of (view.fleets[other] ?? []).entries()) if (ship.sunk) for (const i of ship.cells) objects.push({ id: `versenkt-${k}-${i}`, ...SUNK, spot: { zone: 'gegner', at: i } });
  const peg = (id: string, zone: string, s: { cell: number; result: string }): TableObject => ({ id, shape: 'peg', color: s.result === 'water' ? 'light' : 'red', spot: { zone, at: s.cell } });
  (view.shots[other] ?? []).forEach((s, k) => objects.push(peg(`auf-mich-${k}`, 'meine', s)));
  (view.shots[me] ?? []).forEach((s, k) => objects.push(peg(`von-mir-${k}`, 'gegner', s)));
  const actions: TableAction[] = [];
  const buttons: string[] = [];
  if (seat !== null && moves.some((m) => m.type === 'shoot')) zones.push({ kind: 'supply', id: 'kugel', owner: seat, at: [right, SEA / 2 + 0.07], style: 'bowl', piece: { shape: 'marble', color: 'dark' } });
  if (seat !== null)
    moves.forEach((m, i) => {
      if (m.type === 'shoot') actions.push({ kind: 'move', path: [{ zone: 'kugel', at: 0 }, { zone: 'gegner', at: m.cell }], move: i });
      else {
        actions.push({ kind: 'choose', path: [{ zone: 'aktionen', at: buttons.length }], move: i });
        buttons.push(describeMove(view, m));
      }
    });
  // Flotte selbst aufstellen: das Beispiel (zufällige Flotte) bleibt als Knopf, die Eingabe füllt dieselbe Zugart.
  const place = moves.findIndex((m) => m.type === 'placeFleet');
  if (seat !== null && place >= 0) {
    zones.push({ kind: 'entry', id: 'flotte', mode: 'fleet', prompt: 'Flotte aufstellen', size: SIZE, lengths: [...FLEETS[view.fleetKind]], noTouch: view.noTouch });
    actions.push({ kind: 'enter', path: [{ zone: 'flotte', at: 0 }], move: place, set: { field: 'ships', value: [] } });
  }
  if (buttons.length) zones.push({ kind: 'buttons', id: 'aktionen', buttons: buttons.map((label) => ({ label })) });
  return { zones, objects, actions, hint: 'Links deine Flotte, rechts das Meer des Gegners' };
}
