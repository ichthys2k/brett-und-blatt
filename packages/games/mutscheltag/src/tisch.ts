/**
 * Tischbeschreibung (Tisch-Baukasten S3c, #966): drei Würfel und der Becher zum Würfeln. Beim Wächter liegen die
 * zwei Würfel unter dem Becher (nur der Platz am Zug darf heimlich schauen), „Blasen“ ist ein Knopf. Liegen lassen
 * (Kleine Hausnummer) ist Antippen eines Würfels, Aufhören und Blasen sind Knöpfe mit Zugtext.
 */
import { isChargeMove, type TableAction, type TableSpec, type Zone } from '@brett-und-blatt/engine';
import { describeMove } from './describe';
import { LUISLE_TARGETS, VARIANT_NAMES, type MutschelMove, type MutschelView } from './rules';

export function table(view: MutschelView, moves: readonly MutschelMove[], seat: number | null): TableSpec {
  const zones: Zone[] = [];
  const tick = `${view.round}-${view.turn}-${view.throws}-${view.phase}-${view.progress.join('.')}-${view.strokes.join('.')}`;
  if (view.phase === 'blow') zones.push({ kind: 'dice', id: 'wuerfel', at: [0, 0.03], values: view.hidden ? [...view.hidden] : [null, null], covered: true, ...(view.hidden ? { peek: true } : {}), tick });
  else zones.push({ kind: 'dice', id: 'wuerfel', at: [0, 0.03], values: view.dice ? [...view.dice] : [null, null, null], ...(view.variant === 'house' && view.throws >= 1 && (view.threeThrows || view.extra) ? { held: [...view.held] } : {}), tick });
  zones.push({ kind: 'cup', id: 'becher', at: [0.3, 0.16], label: 'Würfeln' });
  const actions: TableAction[] = [];
  const buttons: string[] = [];
  if (seat !== null)
    moves.forEach((m, i) => {
      // Aufgaben brauchen ihr eigenes Fenster; das gibt es nur in der 2D-Ansicht.
      if (isChargeMove(m)) return;
      if (m.type === 'roll') actions.push({ kind: 'roll', path: [{ zone: 'becher', at: 0 }], move: i });
      else if (m.type === 'toggleHold') actions.push({ kind: 'tap', path: [{ zone: 'wuerfel', at: m.index }], move: i });
      else {
        actions.push({ kind: 'choose', path: [{ zone: 'aktionen', at: buttons.length }], move: i });
        buttons.push(describeMove(view, m));
      }
    });
  if (buttons.length) zones.push({ kind: 'buttons', id: 'aktionen', buttons: buttons.map((label) => ({ label })) });
  const strokes = view.strokes.map((s, i) => `P${i + 1} ${s}`).join(' · ');
  const goal = view.variant === 'luisle' ? ` · Ziel ${LUISLE_TARGETS[view.progress[view.turn] ?? 0]}` : '';
  return { zones, objects: [], actions, hint: `${VARIANT_NAMES[view.variant]} · Runde ${view.round}/${view.rounds}${goal} · Striche ${strokes}` };
}
