/**
 * Tischbeschreibung (Tisch-Baukasten S3c, #966): fünf Würfel, der Becher zum Würfeln. Würfel antippen hält ihn
 * (gehaltene stehen höher); Eintragen in den Block über Knöpfe mit Zugtext (Kategorie und Punkte).
 */
import { isChargeMove, type TableAction, type TableSpec, type Zone } from '@brett-und-blatt/engine';
import { describeMove } from './describe';
import type { KniffelMove, KniffelView } from './rules';

export function table(view: KniffelView, moves: readonly KniffelMove[], seat: number | null): TableSpec {
  const zones: Zone[] = [
    { kind: 'dice', id: 'wuerfel', at: [0, 0.02], values: view.dice ? [...view.dice.values] : [null, null, null, null, null], held: view.dice ? [...view.dice.held] : undefined, tick: `${view.turn}-${view.rollsLeft}` },
    { kind: 'cup', id: 'becher', at: [0.32, 0.16], label: `Würfeln (noch ${view.rollsLeft})` },
  ];
  const actions: TableAction[] = [];
  const buttons: string[] = [];
  if (seat !== null)
    moves.forEach((m, i) => {
      // Aufgaben brauchen ihr eigenes Fenster; das gibt es nur in der 2D-Ansicht.
      if (isChargeMove(m)) return;
      if (m.type === 'roll') actions.push({ kind: 'roll', path: [{ zone: 'becher', at: 0 }], move: i });
      else if (m.type === 'hold' || m.type === 'unhold' || m.type === 'toggleHold') actions.push({ kind: 'tap', path: [{ zone: 'wuerfel', at: m.index }], move: i });
      else {
        actions.push({ kind: 'choose', path: [{ zone: 'aktionen', at: buttons.length }], move: i });
        buttons.push(describeMove(view, m));
      }
    });
  if (buttons.length) zones.push({ kind: 'buttons', id: 'aktionen', buttons: buttons.map((label) => ({ label })) });
  const totals = view.sheets.map((s, i) => `P${i + 1} ${s.total}`).join(' · ');
  return { zones, objects: [], actions, hint: `Noch ${view.rollsLeft} Würfe · ${totals}` };
}
