/**
 * Tischbeschreibung (Tisch-Baukasten S6, #969): die eigene Karte als Raster aus Plättchen, markierte Felder in Grün; die
 * zuletzt gezogenen Einträge auf dem Schild. Markieren = Feld antippen (Tupfer); Ziehen und „Bingo!“ sind Knöpfe.
 */
import { moveButtons, type TableAction, type TableObject, type TableSpec, type Zone } from '@brett-und-blatt/engine';
import { callOf, faceOf } from './content';
import { describeMove } from './describe';
import type { BingoMove, BingoState } from './rules';

export function table(view: BingoState, moves: readonly BingoMove[], seat: number | null): TableSpec {
  const n = view.size;
  const cell = Math.min(0.07, 0.4 / n);
  const zones: Zone[] = [];
  const objects: TableObject[] = [];
  const card = seat === null ? undefined : view.cards[seat];
  if (card && card.length > 0) {
    zones.push({ kind: 'grid', id: 'karte', shared: { zone: 'hand' }, cols: n, rows: n, cell, plate: [n * cell + 0.03, n * cell + 0.03], color: '#3f2a18', finish: {} });
    card.forEach((id, i) => {
      const marked = Boolean(view.marks[seat!]?.[i]);
      objects.push({ kind: 'tile', id: `feld-${i}`, spot: { zone: 'karte', at: i }, label: id === null ? '★' : faceOf(view.content, id, view.custom), background: marked ? '#2f7d4a' : '#efe3c8', color: marked ? '#fbf5e6' : '#1d1510' });
    });
  }
  const recent = view.order.slice(0, view.drawn).slice(-3).reverse().map((id) => callOf(view.content, id, view.custom));
  zones.push({ kind: 'sign', id: 'gezogen', lines: recent.length ? [`Gezogen: ${recent[0]}`, ...(recent.length > 1 ? [`davor: ${recent.slice(1).join(' · ')}`] : [])] : ['Noch nichts gezogen'], at: [0, -0.34] });
  const actions: TableAction[] = [];
  if (seat !== null) moves.forEach((m, i) => m.type === 'mark' && actions.push({ kind: 'tap', path: [{ zone: 'karte', at: m.cell }], move: i }));
  const { zone, actions: buttonActions } = seat === null ? { zone: null, actions: [] } : moveButtons(moves, (m) => describeMove(view, m), { skip: (m) => m.type === 'mark' });
  if (zone) zones.push(zone);
  return { zones, objects, actions: [...actions, ...buttonActions], hint: `${view.drawn} von ${view.total} gezogen` };
}
