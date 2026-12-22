/**
 * Tischbeschreibung (Tisch-Baukasten, #963): Ein Schild mit Turmstand und eigener Frage, darunter die Knöpfe – Stufenwahl
 * oder Antworten – und für die Spielleitung im Hochwasser „anhalten“ und „anheben“. Die Lösung steht nie in der Sicht.
 */
import type { TableAction, TableSpec, Zone } from '@brett-und-blatt/engine';
import { mathToPlain, moveButtons, signImageLines, typedEntry, tableQuestion } from '@brett-und-blatt/engine';
import { towerFloors, type TowerMove, type TowerState } from './rules';

const LABELS = { 1: '🪨 Stufe 1', 2: '🧱 Stufe 2', 3: '✨ Stufe 3' } as const;

function buttonLabel(view: TowerState, move: TowerMove, seat: number | null): string {
  switch (move.type) {
    case 'pick':
      return LABELS[move.stage];
    case 'answer':
      return mathToPlain(view.climbers[seat ?? 0]?.question?.choices[move.index] ?? `Antwort ${move.index + 1}`);
    case 'pause':
      return '⏸ Wasser anhalten';
    case 'surge':
      return '🌊 Wasser anheben';
    default:
      return 'Weiter';
  }
}

export function table(view: TowerState, moves: readonly TowerMove[], seat: number | null): TableSpec {
  const me = seat === null ? undefined : view.climbers[seat];
  const lines: string[] = [];
  if (view.flood) lines.push(`Turm: ${towerFloors(view.flood)} Stockwerke`);
  else if (me) lines.push(`Höhe: ${me.height} · Lager: ${me.camp}`);
  if (me?.question) lines.push(mathToPlain(me.question.prompt), ...signImageLines(me.question.image));
  const zones: Zone[] = [{ kind: 'sign', id: 'schild', lines, at: [0, -0.12] }];
  const actions: TableAction[] = [];
  const typed = typedEntry(moves, 'typed', me?.question?.prompt ?? 'Antwort');
  const buttons = moveButtons(moves, (m) => buttonLabel(view, m, seat), { id: 'knoepfe', skip: (m) => m.type === 'typed' });
  if (typed.zone) zones.push(typed.zone);
  if (buttons.zone) zones.push(buttons.zone);
  actions.push(...typed.actions, ...buttons.actions);
  return { zones, objects: [], actions, ...(me?.question ? tableQuestion(me.question.prompt, me.question, moves, 'typed') : {}), seating: { count: view.seats, me: seat } };
}
