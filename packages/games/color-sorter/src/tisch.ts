/**
 * Tischbeschreibung (Tisch-Baukasten S9, #972, „Narrenbühne“): die eigene Hand als Karten – beliebig viele in beliebiger
 * Reihenfolge wählen (`unordered`), dann „Ausspielen“ oder „Abwerfen“; die Narren (Mods) stehen als Plättchen auf einem
 * Brett, der Stand (Level, Marken, Hände, Abwürfe) auf dem Schild. Alles Übrige – Laden, Päckchen, Sortieren, Weiter –
 * sind Knöpfe mit Zugtext (mehr als acht blättern). Der Tisch hängt nur an Sicht und Zügen.
 */
import { moveButtons, type CardFace, type CardObject, type TableAction, type TableObject, type TableSpec, type Zone } from '@brett-und-blatt/engine';
import { COLOR_INFO, rankName } from './cards';
import { describeMove } from './describe';
import { BOSSES } from './content';
import { MODS } from './mods';
import type { Card, SorterMove, SorterState } from './types';

const TONES: Record<string, string> = { red: '#b3261e', yellow: '#b8860b', green: '#2e7d32', blue: '#1e5bb8', purple: '#7b2fa8', orange: '#d9731a', teal: '#0d8478', pink: '#c2347a' };

function face(card: Card): CardFace {
  const info = COLOR_INFO[card.color];
  return { center: card.enh === 'granite' ? '🪨' : info.emoji, corner: rankName(card.rank), color: TONES[card.color] ?? '#1d1510', background: '#fbf5e6' };
}

export function table(view: SorterState, moves: readonly SorterMove[], seat: number | null): TableSpec {
  const run = seat === null ? undefined : view.runs[seat];
  const zones: Zone[] = [];
  const objects: (CardObject | TableObject)[] = [];
  if (run) {
    zones.push({ kind: 'hand', id: 'hand', owner: seat! });
    run.hand.forEach((c, i) => objects.push({ kind: 'card', id: `karte-${c.id}`, spot: { zone: 'hand', at: i }, face: face(c), card: String(c.id) }));
    // Narren auf einem Brett vor der Mitte, links nach rechts in Reihenfolge.
    if (run.mods.length) {
      const step = 0.07;
      zones.push({ kind: 'points', id: 'narren', points: run.mods.map((_, i): [number, number] => [(i - (run.mods.length - 1) / 2) * step, -0.1]), lines: [], plate: [0, 0], cell: 0.06 });
      run.mods.forEach((m, i) => objects.push({ kind: 'tile', id: `narr-${m.uid}`, spot: { zone: 'narren', at: i }, label: MODS[m.key]?.emoji ?? '🃏', ...(MODS[m.key] ? { description: `${MODS[m.key]!.name}: ${MODS[m.key]!.text}` } : {}), background: '#efe3c8' }));
    }
    // Lachmeter: Punkte der Runde gegen das Ziel; der Boss der Runde steht als Plättchen daneben.
    if (run.current) {
      zones.push({ kind: 'meter', id: 'lachmeter', at: [0, -0.2], value: run.current.score, max: run.current.target, label: `Lachmeter ${run.current.score} von ${run.current.target}` });
      const boss = run.current.boss ? BOSSES[run.current.boss] : undefined;
      if (boss) {
        zones.push({ kind: 'points', id: 'boss', points: [[0.28, -0.2]], lines: [], plate: [0, 0], cell: 0.07 });
        objects.push({ kind: 'tile', id: `boss-${boss.key}`, spot: { zone: 'boss', at: 0 }, label: boss.emoji, description: `Boss ${boss.name}: ${boss.text}`, background: '#e8c3b3' });
      }
    }
    zones.push({ kind: 'sign', id: 'stand', lines: [`Level ${run.level} · Runde ${run.round + 1} · ${run.tokens} Marken`, `Hände ${run.hands} · Abwürfe ${run.discards}`], at: [0, -0.32] });
  }
  const actions: TableAction[] = [];
  const asButton = new Set<number>();
  const market = run?.shop ? run.shop.offers : null;
  const marketMoves = new Map<number, number>();
  let confirm = false;
  let discard = false;
  if (seat !== null)
    moves.forEach((m, i) => {
      if ((m.type === 'play' || m.type === 'discard') && m.cards.length > 0 && m.cards.every((c) => c >= 0 && c < (run?.hand.length ?? 0))) {
        const at = [...m.cards].sort((a, b) => a - b).map((c) => ({ zone: 'hand', at: c }));
        if (m.type === 'play') confirm = true;
        else discard = true;
        actions.push({ kind: 'play-card', path: [...at, { zone: m.type === 'play' ? 'ausspielen' : 'abwerfen', at: 0 }], move: i });
      } else if (m.type === 'buy' && market?.[m.index]) {
        marketMoves.set(m.index, i);
      } else if (m.type !== 'moveCard') asButton.add(i);
    });
  // Bühne und Korb: gewählte Karten auf die Bühne legen (ausspielen) oder in den Korb werfen (abwerfen).
  // Hofmarkt: Angebote liegen als Plättchen am Stand; Antippen kauft (Preis in der Ecke).
  if (market && marketMoves.size > 0) {
    zones.push({ kind: 'points', id: 'markt', points: market.map((_, i): [number, number] => [(i - (market.length - 1) / 2) * 0.09, 0.2]), lines: [], plate: [0, 0], cell: 0.08 });
    market.forEach((offer, i) => {
      if (!offer) return;
      const move = marketMoves.get(i);
      const label = offer.type === 'mod' ? (MODS[offer.key]?.emoji ?? '🃏') : offer.type === 'consumable' ? '🔮' : '🃏';
      const text = move !== undefined ? describeMove(view, moves[move]!) : label;
      objects.push({ kind: 'tile', id: `markt-${i}`, spot: { zone: 'markt', at: i }, label, points: offer.price, description: text, background: '#fff3d0' });
      if (move !== undefined) actions.push({ kind: 'tap', path: [{ zone: 'markt', at: i }], move });
    });
  }
  if (confirm) {
    zones.push({ kind: 'supply', id: 'buehne-flaeche', owner: seat!, at: [0, 0.05], style: 'lid', count: 0, color: '#2f5d3a', piece: { shape: 'disc', color: 'light' } });
    zones.push({ kind: 'points', id: 'ausspielen', points: [[0, 0.05]], lines: [], plate: [0, 0], cell: 0.1 });
  }
  if (discard) {
    zones.push({ kind: 'supply', id: 'korb-flaeche', owner: seat!, at: [0.38, 0.12], style: 'lid', count: 0, color: '#8a5a2b', piece: { shape: 'disc', color: 'light' } });
    zones.push({ kind: 'points', id: 'abwerfen', points: [[0.38, 0.12]], lines: [], plate: [0, 0], cell: 0.1 });
  }
  const { zone, actions: buttonActions } = seat === null ? { zone: null, actions: [] } : moveButtons(moves, (m) => describeMove(view, m), { skip: (_m, i) => !asButton.has(i) });
  if (zone) zones.push(zone);
  return { zones, objects: objects as TableObject[], actions: [...actions, ...buttonActions], unordered: ['hand'], seating: { count: Math.max(1, view.runs.length), me: seat }, hint: run ? (confirm || discard ? `Karten wählen: auf die grüne Bühne legen${discard ? ' oder in den Korb werfen' : ''}` : `Phase: ${run.phase}`) : undefined };
}
