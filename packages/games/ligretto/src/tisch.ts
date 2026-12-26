/**
 * Tischbeschreibung (Tisch-Baukasten S5, #968): in der Mitte die Stapel (Farbe, aufsteigend ab der 1), davor das
 * eigene Blatt: Kartenblitz-Stapel, offene Reihe, Talon und verdeckte Hand. Spielen = Karte aus Stapel, Reihe oder
 * Talon auf einen Mittelstapel legen (oder auf „Neuer Stapel“); umdrehen = Hand antippen. „Komme nicht weiter“ und
 * „Bereit“ sind Knöpfe. Alle spielen gleichzeitig, der Server entscheidet nach Eingang.
 */
import type { CardFace, CardObject, TableAction, TableSpec, Zone } from '@brett-und-blatt/engine';
import { describeMove } from './describe';
import type { Card, LigrettoMove, LigrettoView, Suit } from './rules';

const SUIT: Record<Suit, string> = { red: '#c62828', yellow: '#d9a400', green: '#2e7d32', blue: '#1e5bb8' };
const face = (c: Card): CardFace => ({ center: String(c.value), corner: String(c.value), color: '#fbf5e6', background: SUIT[c.suit] });

export function table(view: LigrettoView, moves: readonly LigrettoMove[], seat: number | null): TableSpec {
  const zones: Zone[] = [];
  const objects: CardObject[] = [];
  // Mitte: ein Stapel je Eintrag, die oberste Karte zeigt den Stand.
  zones.push({ kind: 'row', id: 'mitte', at: [-((Math.max(view.center.length, 1) - 1) * 0.072) / 2, -0.12] });
  view.center.forEach((pile, i) => {
    const top = pile.cards[pile.cards.length - 1];
    if (top) objects.push({ kind: 'card', id: `mitte-${pile.id}-${top.id}`, spot: { zone: 'mitte', at: i }, face: face(top), card: top.id });
  });
  const mine = seat === null ? undefined : view.players[seat];
  if (mine) {
    zones.push({ kind: 'pile', id: 'blitz', shared: { zone: 'hand' }, at: [-0.2, 0.2], count: mine.ligrettoCount });
    if (mine.ligrettoTop) objects.push({ kind: 'card', id: `blitz-${mine.ligrettoTop.id}`, spot: { zone: 'blitz', at: 0 }, face: face(mine.ligrettoTop), card: mine.ligrettoTop.id });
    zones.push({ kind: 'row', id: 'reihe', shared: { zone: 'hand' }, at: [-0.1, 0.2] });
    mine.row.forEach((c, i) => c && objects.push({ kind: 'card', id: `reihe-${i}-${c.id}`, spot: { zone: 'reihe', at: i }, face: face(c), card: c.id }));
    zones.push({ kind: 'pile', id: 'talon', shared: { zone: 'hand' }, at: [0.2, 0.2], count: mine.talonCount });
    if (mine.talonTop) objects.push({ kind: 'card', id: `talon-${mine.talonTop.id}`, spot: { zone: 'talon', at: 0 }, face: face(mine.talonTop), card: mine.talonTop.id });
    zones.push({ kind: 'stock', id: 'hand', takeLabel: 'Aufdecken', shared: { zone: 'hand' }, at: [0.28, 0.2], count: mine.handCount });
  }
  const actions: TableAction[] = [];
  const buttons: string[] = [];
  let neu = false;
  if (seat !== null)
    moves.forEach((m, i) => {
      if (m.type === 'play') {
        const from = m.source.from === 'ligretto' ? { zone: 'blitz', at: 0 } : m.source.from === 'talon' ? { zone: 'talon', at: 0 } : { zone: 'reihe', at: m.source.slot };
        const index = m.pile === null ? -1 : view.center.findIndex((p) => p.id === m.pile);
        if (m.pile === null) neu = true;
        return void actions.push({ kind: 'play-card', path: [from, index < 0 ? { zone: 'neu', at: 0 } : { zone: 'mitte', at: index }], move: i });
      }
      if (m.type === 'flip') return void actions.push({ kind: 'take', path: [{ zone: 'hand', at: 0 }], move: i });
      actions.push({ kind: 'choose', path: [{ zone: 'aktionen', at: buttons.length }], move: i });
      buttons.push(describeMove(view, m));
    });
  if (neu) zones.push({ kind: 'buttons', id: 'neu', buttons: [{ label: 'Neuer Stapel' }] });
  if (buttons.length) zones.push({ kind: 'buttons', id: 'aktionen', buttons: buttons.map((label) => ({ label })) });
  // Spielstände aller Plätze als Schild hinter den Stapeln (Summe der gespielten Runden).
  const totals = view.scores.map((rounds, i) => `${i === seat ? 'Du' : `Platz ${i + 1}`}: ${rounds.reduce((x, y) => x + y, 0)}`);
  if (view.scores.some((r) => r.length > 0)) zones.push({ kind: 'sign', id: 'staende', lines: [totals.join(' · ')], at: [0, -0.42] });
  return { zones, objects, actions, seating: { count: view.players.length, me: seat }, hint: `Runde ${view.round}` };
}
