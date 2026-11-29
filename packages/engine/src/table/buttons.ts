/**
 * Knöpfe für Züge ohne Ort auf dem Tisch (Tisch-Baukasten S6, #969): Alles, was kein Feld, keine Karte und kein Plättchen
 * ist (Weiter, Passen, Antworten, Abstimmen), wird ein Knopf mit dem Zugtext; mehr als acht blättert `tisch3d`.
 */
import type { ButtonsZone, TableAction } from './types';

export function moveButtons<M>(moves: readonly M[], label: (move: M, index: number) => string, options: { skip?: (move: M, index: number) => boolean; id?: string } = {}): { zone: ButtonsZone | null; actions: TableAction[] } {
  const id = options.id ?? 'aktionen';
  const labels: string[] = [];
  const actions: TableAction[] = [];
  moves.forEach((m, i) => {
    if (options.skip?.(m, i)) return;
    actions.push({ kind: 'choose', path: [{ zone: id, at: labels.length }], move: i });
    labels.push(label(m, i));
  });
  return { zone: labels.length ? { kind: 'buttons', id, buttons: labels.map((l) => ({ label: l })) } : null, actions };
}
