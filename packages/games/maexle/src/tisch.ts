/**
 * Tischbeschreibung (Tisch-Baukasten S3c, #966): zwei Würfel unter dem Becher. Wer gewürfelt hat, sieht sie;
 * bei allen anderen steht der Becher umgedreht darüber. Würfeln über den Becher; Ansagen, Glauben, Anzweifeln
 * und blind Weitergeben sind Knöpfe mit Zugtext.
 */
import type { TableAction, TableSpec, Zone } from '@brett-und-blatt/engine';
import { describeMove } from './describe';
import type { MaexleMove, MaexleState } from './rules';

const name = (v: number) => (v === 21 ? 'Mäxle' : Math.floor(v / 10) === v % 10 ? `Pasch ${v % 10}` : String(v));

export function table(view: MaexleState, moves: readonly MaexleMove[], seat: number | null): TableSpec {
  const zones: Zone[] = [];
  if (view.dice || view.rolledBy !== null) zones.push({ kind: 'dice', id: 'wuerfel', at: [0, 0.03], values: view.dice ? [...view.dice] : [null, null], covered: !view.dice, ...(view.dice ? { peek: true } : {}), tick: `${view.round}-${view.history.length}-${view.rolledBy}` });
  zones.push({ kind: 'cup', id: 'becher', at: [0.3, 0.16] });
  const actions: TableAction[] = [];
  const buttons: string[] = [];
  if (seat !== null)
    moves.forEach((m, i) => {
      if (m.type === 'roll') actions.push({ kind: 'roll', path: [{ zone: 'becher', at: 0 }], move: i });
      else {
        actions.push({ kind: 'choose', path: [{ zone: 'aktionen', at: buttons.length }], move: i });
        buttons.push(describeMove(view, m));
      }
    });
  if (buttons.length) zones.push({ kind: 'buttons', id: 'aktionen', buttons: buttons.map((label) => ({ label })) });
  const last = view.history[view.history.length - 1];
  // Die Ansage steht groß hinter dem Tisch, sie ist das, worüber man entscheidet.
  zones.push({ kind: 'sign', id: 'ansage', lines: last ? ['Angesagt', name(last.value)] : ['Noch nichts angesagt'] });
  return { zones, objects: [], actions, hint: last ? `Angesagt: ${name(last.value)}` : 'Noch nichts angesagt' };
}
