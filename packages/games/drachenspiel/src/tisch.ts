/**
 * Kampftisch (Tisch-Baukasten S8, #971, Plan `docs/spiele/spiele-3d-und-vr.md` Abschnitt 4): Sockel je Seite,
 * Tiere als Figuren darauf, Helden als Wappenschilde, Mana als Kristalle, eigene Hand, Gegnerhand verdeckt.
 * Nur aus Sicht und erlaubten Zügen gebaut.
 * - Karte ausspielen: Handkarte → freier Sockel (Tier) bzw. → Ziel (Zauber, Kampfschrei); ohne Ziel → „Ausspielen“.
 * - Angreifen: eigenes Tier (oder Held mit Rüstzeug) → Ziel.
 * - Startkarten tauschen: Karten in beliebiger Reihenfolge antippen, dann „Fertig“.
 * - Alles Übrige (Zug beenden, Hauskraft, Wahl, Tauschen, Bau nutzen, Deckwahl) sind Knöpfe mit Zugtext.
 */
import { mathToPlain } from '@brett-und-blatt/engine';
import type { ButtonsZone, CardFace, FigureTrait, Spot, TableAction, TableObject, TableQuestion, TableSpec, Zone } from '@brett-und-blatt/engine';
import { BOARD_LIMIT } from './core/effects';
import { cardDefOf } from './carddefs';
import { describeMove } from './describe';
import { HOUSE_POWERS } from './powers';
import type { DrachenspielMove, DrachenspielView, HiddenPlayerView, Minion } from './types';

const arenaId = (seat: number) => `sockel-${seat}`;
const heroId = (seat: number) => `held-${seat}`;
/** Gemaltes Kartenbild; ohne Bild bleibt es beim Emoji. */
const artKey = (cardId: string) => `drachenspiel:${cardId}`;

function traitsOf(m: Minion): FigureTrait[] {
  const t: FigureTrait[] = [];
  if (m.taunt) t.push('taunt');
  if (m.bubble) t.push('bubble');
  if (m.stealth || m.elusive) t.push('stealth');
  if (m.poisonous) t.push('poison');
  if (m.frozen) t.push('frozen');
  if ((m.dormant ?? 0) > 0) t.push('asleep');
  if (m.building) t.push('building');
  return t;
}

function heroEmoji(p: HiddenPlayerView): string {
  if (p.power && HOUSE_POWERS[p.power]) return HOUSE_POWERS[p.power].emoji;
  return '🛡️';
}

export function table(view: DrachenspielView, moves: readonly DrachenspielMove[], seat: number | null): TableSpec {
  const me = seat === 0 || seat === 1 ? seat : null;
  const own = me ?? 0;
  const zones: Zone[] = [];
  const objects: TableObject[] = [];
  const minionSpot = new Map<string, Spot>();

  for (const p of view.players) {
    zones.push({ kind: 'arena', id: arenaId(p.seat), seat: p.seat, slots: BOARD_LIMIT, mat: 'drachenspiel-tisch:arena' });
    p.board.forEach((m, i) => {
      const spot = { zone: arenaId(p.seat), at: i };
      minionSpot.set(m.id, spot);
      objects.push({ kind: 'figure', id: `tier-${m.id}`, spot, emoji: m.emoji, image: artKey(m.cardId), ...(cardDefOf(view, m.cardId) ? { cost: cardDefOf(view, m.cardId)!.cost } : {}), name: m.name, attack: m.attack, health: m.health, maxHealth: m.maxHealth, traits: traitsOf(m) });
    });
    const attack = (p.gear?.attack ?? 0) + p.heroAttackBonus;
    zones.push({ kind: 'hero', id: heroId(p.seat), seat: p.seat, emoji: heroEmoji(p), ...(p.deckTheme && p.deckTheme !== 'mixed' ? { image: `drachenspiel-champ:${p.deckTheme}` } : {}), health: p.health, maxHealth: p.maxHealth, ...(p.armor > 0 ? { armor: p.armor } : {}), ...(attack > 0 ? { attack } : {}) });
    zones.push({ kind: 'mana', id: `mana-${p.seat}`, seat: p.seat, mana: p.mana, max: p.maxMana });
    // Nachziehstapel am rechten Rand des eigenen bzw. linken des gegnerischen Platzes.
    zones.push({ kind: 'stock', id: `deck-${p.seat}`, count: p.deckCount, at: p.seat === own ? [0.36, 0.16] : [-0.36, -0.16] });
    if (p.seat !== me) zones.push({ kind: 'seat-hand', id: `hand-${p.seat}`, seat: p.seat, count: p.handCount });
  }
  const mine = me === null ? null : view.players[me];
  if (mine?.hand) {
    zones.push({ kind: 'hand', id: 'hand', owner: own });
    mine.hand.forEach((card, i) => {
      const def = cardDefOf(view, card.defId);
      const face: CardFace = {
        center: def?.emoji ?? '❔',
        corner: `${def?.cost ?? '?'}`,
        color: '#1d1510',
        background: def?.isSpell ? '#dfe9f7' : '#fbf5e6',
        ...(def ? { caption: def.name, image: artKey(def.id) } : {}),
        ...(def && 'text' in def && def.text ? { text: String(def.text) } : {}),
      };
      objects.push({ kind: 'card', id: `karte-${card.uid}`, spot: { zone: 'hand', at: i }, face, card: card.uid });
    });
  }

  // Handlungen
  const actions: TableAction[] = [];
  const buttons: ButtonsZone = { kind: 'buttons', id: 'aktionen', buttons: [] };
  const button = (label: string, move: number) => {
    actions.push({ kind: 'choose', path: [{ zone: 'aktionen', at: buttons.buttons.length }], move });
    buttons.buttons.push({ label });
  };
  const label = (m: DrachenspielMove) => describeMove(view, m);
  let needsPlayButton = false;
  let mulligan = false;
  let bell = false;
  const targetSpot = (t: { kind: 'minion'; id: string } | { kind: 'hero' }): Spot | null => (t.kind === 'hero' ? { zone: heroId(1 - own), at: 0 } : (minionSpot.get(t.id) ?? null));
  if (me !== null) {
    moves.forEach((move, i) => {
      switch (move.type) {
        case 'mulligan':
          mulligan = true;
          actions.push({ kind: 'choose', path: [...[...move.discardIndices].sort((a, b) => a - b).map((at) => ({ zone: 'hand', at })), { zone: 'tauschen', at: 0 }], move: i });
          return;
        case 'playCard': {
          const from: Spot = { zone: 'hand', at: move.handIndex };
          const card = mine?.hand?.[move.handIndex];
          const def = card ? cardDefOf(view, card.defId) : undefined;
          if (move.target) {
            const to = targetSpot(move.target);
            if (to) return void actions.push({ kind: 'play-card', path: [from, to], move: i });
          } else if (def && !def.isSpell && !def.trap && !def.quest && mine!.board.length < BOARD_LIMIT) {
            return void actions.push({ kind: 'play-card', path: [from, { zone: arenaId(me), at: mine!.board.length }], move: i });
          } else {
            needsPlayButton = true;
            return void actions.push({ kind: 'play-card', path: [from, { zone: 'ausspielen', at: 0 }], move: i });
          }
          break;
        }
        case 'attack': {
          const from = minionSpot.get(move.attackerId);
          const to = targetSpot(move.target);
          if (from && to) return void actions.push({ kind: 'attack', path: [from, to], move: i });
          break;
        }
        case 'heroAttack': {
          const to = targetSpot(move.target);
          if (to) return void actions.push({ kind: 'attack', path: [{ zone: heroId(me), at: 0 }, to], move: i });
          break;
        }
        case 'endTurn':
          bell = true;
          return void actions.push({ kind: 'tap', path: [{ zone: 'glocke', at: 0 }], move: i });
        default:
          break;
      }
      button(label(move), i);
    });
  }
  if (bell) zones.push({ kind: 'bell', id: 'glocke', at: [0.3, 0], label: 'Zug beenden' });
  if (needsPlayButton) zones.push({ kind: 'buttons', id: 'ausspielen', buttons: [{ label: 'Ausspielen' }] });
  if (mulligan) zones.push({ kind: 'buttons', id: 'tauschen', buttons: [{ label: 'Fertig (gewählte tauschen)' }] });
  if (buttons.buttons.length) zones.push(buttons);

  // Lernmodus (#2075): Die Frage steht über dem Tisch, die Antworten sind die Knöpfe.
  const learn = view.learn;
  const asked = me !== null && learn?.earning && view.activeSeat === me ? learn.current : null;
  const typed = asked && learn!.typed && moves.some((m) => m.type === 'learnTyped');
  const question: TableQuestion | undefined = asked
    ? { text: asked.question, ...(asked.image ? { image: asked.image } : {}), ...(typed ? { typed: { type: 'learnTyped', ...(asked.tool ? { tool: asked.tool } : {}), ...(asked.form ? { form: asked.form } : {}), ...(asked.hint ? { hint: asked.hint } : {}), ...(asked.signs ? { signs: true } : {}), ...(asked.numeric ? { numeric: true } : {}) } } : {}) }
    : undefined;
  // Rückmeldung zur letzten Aufgabe, solange man am Zug ist (wie das Band in der flachen Ansicht).
  const last = me !== null && view.activeSeat === me ? learn?.last : null;
  const feedback = last ? (last.right ? '✓ Richtig: ein Knappe mehr.' : `✗ Falsch – richtig war „${mathToPlain(last.question.options[last.question.correct] ?? '?')}“.`) : null;
  const enemy = view.players[1 - own]!;
  const status = view.phase === 'mulligan' ? 'Startkarten: zum Tauschen antippen, dann „Fertig“' : `Deck ${mine?.deckCount ?? '–'} · Gegner: ${enemy.handCount} Karten, Deck ${enemy.deckCount}`;
  const hint = feedback ? `${feedback} · ${status}` : status;
  return { zones, objects, actions, seating: { count: 2, me }, ...(mulligan ? { unordered: ['hand'] } : {}), ...(question ? { question } : {}), hint };
}
