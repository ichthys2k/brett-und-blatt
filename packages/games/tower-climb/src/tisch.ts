/**
 * Tischbeschreibung (Tisch-Baukasten, #963): Ein Schild mit Turmstand und eigener Frage, darunter die Knöpfe – Stufenwahl
 * oder Antworten – und für die Spielleitung im Hochwasser „anhalten“ und „anheben“. Die Lösung steht nie in der Sicht.
 */
import type { TableAction, TableSpec, Zone } from '@brett-und-blatt/engine';
import { isTextImage, mathToPlain } from '@brett-und-blatt/engine';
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
  if (me?.question) lines.push(mathToPlain(me.question.prompt), ...(isTextImage(me.question.image) ? [me.question.image!] : []));
  const zones: Zone[] = [{ kind: 'sign', id: 'schild', lines, at: [0, -0.12] }];
  const actions: TableAction[] = [];
  if (moves.length > 0) {
    zones.push({ kind: 'buttons', id: 'knoepfe', buttons: moves.map((m) => ({ label: buttonLabel(view, m, seat) })) });
    moves.forEach((_, i) => actions.push({ kind: 'choose', path: [{ zone: 'knoepfe', at: i }], move: i }));
  }
  return { zones, objects: [], actions, seating: { count: view.seats, me: seat } };
}
