/**
 * Tischbeschreibung (Tisch-Baukasten S6, #969): Die eigene Rollenkarte liegt offen in der Hand, die der anderen verdeckt vor
 * ihnen (offen nur, was die Sicht erlaubt, etwa die Wölfe untereinander). Eine Person wählen, wählen lassen oder abstimmen
 * heißt auf ihre Karte zeigen; alles Übrige (Weiter, Linsen, Hirtenruf, Karten tauschen) sind Knöpfe.
 */
import { moveButtons, type CardObject, type TableAction, type TableSpec, type Zone } from '@brett-und-blatt/engine';
import { describeMove } from './describe';
import type { Role, WolvesSheepMove, WolvesSheepState } from './rules';

const NAME: Record<Role, string> = { wolf: 'Wolf', examiner: 'Prüfer', sheep: 'Schaf', shepherd: 'Hirte', hound: 'Hütehund', binder: 'Bandstifter', lamb: 'Lamm', stray: 'Zugelaufenes Schaf', narrator: 'Erzähler' };
const SYMBOL: Record<Role, string> = { wolf: '🐺', examiner: '🔍', sheep: '🐑', shepherd: '🧑‍🌾', hound: '🐕', binder: '🧶', lamb: '🐏', stray: '🐐', narrator: '📖' };
const POINTING = new Set(['tap', 'elect', 'vote', 'shoot']);

const face = (role: Role) => ({ center: SYMBOL[role], corner: NAME[role], color: '#1d1510', background: role === 'wolf' ? '#e6c8c0' : '#fbf5e6' });

export function table(view: WolvesSheepState, moves: readonly WolvesSheepMove[], seat: number | null): TableSpec {
  const zones: Zone[] = [];
  const objects: CardObject[] = [];
  view.roles.forEach((role, s) => {
    if (view.alive[s] === false) return;
    if (s === seat) {
      zones.push({ kind: 'hand', id: 'hand', owner: s });
      if (role) objects.push({ kind: 'card', id: `rolle-${s}`, spot: { zone: 'hand', at: 0 }, face: face(role) });
      return;
    }
    zones.push({ kind: 'seat-hand', id: `person-${s}`, seat: s, count: 1 });
    if (role) objects.push({ kind: 'card', id: `rolle-${s}`, spot: { zone: `person-${s}`, at: 0 }, face: face(role) });
  });
  const pointing = new Set<string>();
  const actions: TableAction[] = [];
  const asButton: number[] = [];
  moves.forEach((m, i) => {
    const target = (m as { target?: number | null }).target;
    if (seat !== null && POINTING.has(m.type) && typeof target === 'number' && target !== seat && zones.some((z) => z.kind === 'seat-hand' && z.id === `person-${target}`) && !pointing.has(`${m.type}:${target}`) && !pointing.has(`*:${target}`)) {
      pointing.add(`*:${target}`);
      actions.push({ kind: 'point', path: [{ zone: `person-${target}`, at: 0 }], move: i });
    } else asButton.push(i);
  });
  const { zone, actions: buttonActions } = seat === null ? { zone: null, actions: [] } : moveButtons(moves, (m) => describeMove(view, m), { skip: (_m, i) => !asButton.includes(i) });
  if (zone) zones.push(zone);
  return { zones, objects, actions: [...actions, ...buttonActions], seating: { count: view.seats, me: seat }, hint: view.phase };
}
