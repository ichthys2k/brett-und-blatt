/**
 * Tischbeschreibung (Tisch-Baukasten S5, #968): vor jedem Platz sein offener Stapel (oberste Karte mit den Früchten)
 * und der verdeckte Stapel, in der Mitte die Glocke. Läuten = Glocke antippen; wer zuerst kommt, entscheidet der
 * Server nach Eingang (Entscheidung 28.11.2026), es gibt keinen Latenz-Ausgleich.
 */
import type { CardFace, CardObject, TableAction, TableSpec, Zone } from '@brett-und-blatt/engine';
import { FRUITS, face, type FruitBellMove, type FruitBellView } from './rules';

const cardFace = (card: number): CardFace => {
  const f = face(card);
  const fruit = FRUITS[f.fruit]!;
  return { center: fruit.emoji.repeat(f.count), corner: String(f.count), color: '#1d1510', background: '#fbf5e6' };
};

export function table(view: FruitBellView, moves: readonly FruitBellMove[], seat: number | null): TableSpec {
  const count = view.players.length;
  const me = seat ?? 0;
  const zones: Zone[] = [{ kind: 'bell', id: 'glocke', at: [0, 0], label: 'Glocke' }];
  const objects: CardObject[] = [];
  view.players.forEach((p, s) => {
    const a = (2 * Math.PI * ((s - me + count) % count)) / count;
    const r = s === seat ? 0.2 : 0.22;
    zones.push({ kind: 'pile', id: `offen-${s}`, at: [Math.sin(a) * r, Math.cos(a) * r], count: p.up });
    if (p.top !== null) objects.push({ kind: 'card', id: `offen-${s}-${p.top}`, spot: { zone: `offen-${s}`, at: 0 }, face: cardFace(p.top), card: String(p.top) });
    zones.push({ kind: 'stock', id: `verdeckt-${s}`, at: [Math.sin(a) * (r + 0.1), Math.cos(a) * (r + 0.1)], count: p.down });
  });
  const actions: TableAction[] = [];
  if (seat !== null) moves.forEach((m, i) => m.type === 'ring' && actions.push({ kind: 'tap', path: [{ zone: 'glocke', at: 0 }], move: i }));
  return { zones, objects, actions, seating: { count, me: seat }, hint: `Ziel: ${view.target}` };
}
