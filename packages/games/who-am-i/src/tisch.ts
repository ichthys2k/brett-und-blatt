/**
 * Tischbeschreibung (Tisch-Baukasten S6, #969): Jeder trägt seinen Begriff als Karte über dem Kopf – die der anderen
 * sind offen, die eigene bleibt verdeckt (steht in der Sicht nicht). Fragen, Raten, Passen und Antworten sind Knöpfe.
 */
import { moveButtons, type CardObject, type TableSpec, type Zone } from '@brett-und-blatt/engine';
import { termOf } from './catalog';
import { describeMove } from './describe';
import { packOf, type WhoMove, type WhoState } from './rules';

export function table(view: WhoState, moves: readonly WhoMove[], seat: number | null): TableSpec {
  const zones: Zone[] = [];
  const objects: CardObject[] = [];
  const pack = packOf(view);
  view.terms.forEach((term, s) => {
    if (s === seat) return;
    zones.push({ kind: 'seat-hand', id: `kopf-${s}`, seat: s, count: 1 });
    if (term !== null) objects.push({ kind: 'card', id: `begriff-${s}`, spot: { zone: `kopf-${s}`, at: 0 }, card: term, face: { center: termOf(pack, term)?.name ?? term, corner: '', color: '#1d1510', background: view.solved[s] ? '#d8e8d0' : '#fbf5e6' } });
  });
  const { zone, actions } = seat === null ? { zone: null, actions: [] } : moveButtons(moves.filter((m) => m.type !== 'botWait'), (m) => describeMove(view, m));
  if (zone) zones.push(zone);
  return { zones, objects, actions, seating: { count: view.seats, me: seat }, ...(seat === null ? {} : { hint: view.solved[seat] ? 'Du hast deinen Begriff erraten' : 'Dein Begriff ist verdeckt – frag dich heran' }) };
}
