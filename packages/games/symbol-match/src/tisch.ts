/**
 * Tischbeschreibung (Tisch-Baukasten S5b, #968): die Karte, mit der verglichen wird (Mitte; bei „Heißer Kartoffel“ die
 * eigene oberste), als Kreis aus Symbolplättchen; ringsum die obersten Karten der Plätze. Zeigen = das gemeinsame
 * Symbol antippen; bei mehreren Zielen (Geschenk, Heiße Kartoffel) vorher die Karte des Platzes wählen.
 *
 * Auch ein falsches Symbol ist ein gültiger Zug (es kostet nur die Sperre), steht aber nicht in `legalMoves`: Die
 * Handlungen tragen deshalb `set` (freie Wahl, siehe `TableAction.set`) und der Tisch setzt `secretMoves`, weil die
 * Zugtexte das richtige Symbol nennen würden.
 */
import type { CardObject, TableAction, TableObject, TableSpec, Zone } from '@brett-und-blatt/engine';
import { buildCards, symbolText } from './deck';
import { learnText } from './rules';
import type { SymbolMatchMove, SymbolMatchView } from './rules';

const circle = (n: number, radius: number): [number, number][] => Array.from({ length: n }, (_, i): [number, number] => [Math.sin((2 * Math.PI * i) / n) * radius, -Math.cos((2 * Math.PI * i) / n) * radius]);

export function table(view: SymbolMatchView, moves: readonly SymbolMatchMove[], seat: number | null): TableSpec {
  const { order, symbols: set, mode } = view.options;
  const cards = buildCards(order);
  const text = (sym: number, card: number) => learnText(view.learn, order, sym, card) ?? symbolText(set, sym, card);
  const count = view.players.length;
  const me = seat ?? 0;
  const zones: Zone[] = [];
  const objects: TableObject[] = [];
  const claims = moves.flatMap((m, i) => (m.type === 'claim' ? [{ m, i }] : []));
  const source = mode === 'hotPotato' ? (seat === null ? null : (view.players[seat]?.top ?? null)) : view.center;
  const targets = [...new Set(claims.map((c) => c.m.target))];
  // Die Karte, mit der verglichen wird: ein Plättchen je Symbol, im Kreis.
  const symbolsOfSource = source === null ? [] : (cards[source] ?? []);
  if (source !== null) {
    zones.push({ kind: 'points', id: 'karte', points: circle(symbolsOfSource.length, 0.085), lines: [], plate: [0, 0], cell: 0.05 });
    symbolsOfSource.forEach((sym, i) => objects.push({ kind: 'tile', id: `symbol-${source}-${sym}`, spot: { zone: 'karte', at: i }, label: text(sym, source), background: '#fbf5e6' }));
  }
  // Ringsum die obersten Karten aller Plätze (zum Vergleichen), kleiner und nicht antippbar.
  view.players.forEach((p, s) => {
    if (p.top === null || (mode === 'hotPotato' && s === seat)) return;
    const a = (2 * Math.PI * ((s - me + count) % count)) / count;
    const at: [number, number] = [Math.sin(a) * 0.3, Math.cos(a) * 0.3];
    const symbolsOnCard = cards[p.top] ?? [];
    zones.push({ kind: 'points', id: `stapel-${s}`, points: circle(symbolsOnCard.length, 0.045).map(([x, z]): [number, number] => [x + at[0], z + at[1]]), lines: [], plate: [0, 0], cell: 0.03 });
    symbolsOnCard.forEach((sym, i) => objects.push({ kind: 'tile', id: `stapel-${s}-${p.top}-${sym}`, spot: { zone: `stapel-${s}`, at: i }, label: text(sym, p.top!), background: '#efe3c8' }));
  });
  // Mehrere Ziele: zuerst den Platz wählen.
  const aim = targets.length > 1;
  if (aim)
    for (const t of targets) {
      const a = (2 * Math.PI * ((t - me + count) % count)) / count;
      zones.push({ kind: 'pile', id: `ziel-${t}`, at: [Math.sin(a) * 0.4, Math.cos(a) * 0.4], count: view.players[t]?.count ?? 0 });
      const card: CardObject = { kind: 'card', id: `ziel-${t}`, spot: { zone: `ziel-${t}`, at: 0 }, face: { center: '👆', corner: String(t + 1), color: '#1d1510', background: '#fbf5e6' } };
      objects.push(card);
    }
  const actions: TableAction[] = [];
  if (seat !== null && source !== null)
    for (const { m, i } of claims)
      symbolsOfSource.forEach((sym, k) => {
        const path = aim ? [{ zone: `ziel-${m.target}`, at: 0 }, { zone: 'karte', at: k }] : [{ zone: 'karte', at: k }];
        actions.push({ kind: 'point', path, move: i, set: { field: 'symbol', value: sym } });
      });
  return { zones, objects, actions, secretMoves: true, seating: { count, me: seat }, hint: view.options.mode === 'hotPotato' ? 'Zeig das gemeinsame Symbol deiner Karte mit der eines anderen' : 'Zeig das Symbol, das auf beiden Karten ist' };
}
