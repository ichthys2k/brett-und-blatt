/** Regel- und Zugtexte, aus den Daten erzeugt. */
import { cardDef } from './cards';
import { foeMove, grumbleBase, modified } from './encounter';
import { HEROES } from './heroes';
import { snackDef } from './items';
import { OPPONENTS } from './opponents';
import type { CardDef, Effect, FoeState, Move, StatusId } from './types';

export const STATUS_NAMES: Record<StatusId, string> = { touched: 'gerührt', distracted: 'abgelenkt', giggle: 'Kichern', momentum: 'Schwung', sleepy: 'müde' };
export const TYPE_NAMES: Record<CardDef['type'], string> = { deed: 'Tat', stance: 'Haltung', habit: 'Gewohnheit' };

function effectText(effect: Effect, unit: string): string {
  switch (effect.kind) {
    case 'soothe': {
      const times = effect.times ? `${effect.times}-mal ` : '';
      const honey = effect.perHoney ? ` und ${effect.perHoney} mehr je ${unit}` : '';
      return `${times}−${effect.amount} Grummel${honey}${effect.to === 'foes' ? ' bei allen' : ''}`;
    }
    case 'calm':
      return `+${effect.amount} Gelassenheit${effect.to === 'target' ? ' für die gewählte Person' : effect.to === 'party' ? ' für alle' : ''}`;
    case 'status': {
      const name = STATUS_NAMES[effect.status];
      return `${name} ${effect.amount}${effect.to === 'foes' ? ' bei allen' : effect.to === 'party' ? ' für alle' : ''}`;
    }
    case 'draw':
      return `${effect.to === 'target' ? 'Die gewählte Person zieht' : 'Zieh'} ${effect.count}`;
    case 'energy':
      return `+${effect.amount} Tatendrang${effect.to === 'target' ? ' für die gewählte Person' : ''}`;
    case 'honey':
      return `+${effect.amount} ${unit}`;
    case 'courage':
      return `+${effect.amount} Mut${effect.to === 'target' ? ' für die gewählte Person' : effect.to === 'party' ? ' für alle' : ''}`;
  }
}

/** Regeltext eines Vorrats. */
export function snackText(id: string): string {
  return `${snackDef(id).effects.map((e) => effectText(e, 'Vorrat')).join('. ')}.`;
}

/** Regeltext einer Karte, ohne Kosten an Tatendrang. */
export function cardText(card: CardDef): string {
  const parts: string[] = [];
  const { unit } = HEROES[card.hero].reserve;
  const say = (e: Effect) => effectText(e, unit);
  // „den ganzen Vorrat“ passt zu jeder Einheit (Honig, Schläue, Anlauf, Holz).
  if (card.honey !== undefined) parts.push(card.honey === 'all' ? `Gib alles an ${unit} aus` : `Gib ${card.honey} ${unit} aus`);
  parts.push(...card.effects.map(say));
  if (card.habit) parts.push(`${card.habit.on === 'roundStart' ? 'Zu Beginn' : 'Am Ende'} jeder Runde: ${card.habit.effects.map(say).join(', ')}`);
  if (card.exhaust) parts.push('Einmal je Begegnung');
  return `${parts.join('. ')}.`;
}

/** Name eines Gegenübers; gleiche bekommen eine Nummer. */
export function foeName(foes: readonly Pick<FoeState, 'id'>[], index: number): string {
  const { id } = foes[index]!;
  const name = OPPONENTS[id].name;
  if (foes.filter((f) => f.id === id).length < 2) return name;
  return `${name} ${foes.slice(0, index + 1).filter((f) => f.id === id).length}`;
}

/**
 * Was die Ankündigung bewirkt, z. B. „9 Mut“; der Lärm schon mit Schwung und Ablenkung des Gegenübers,
 * noch ohne die Gelassenheit des Ziels.
 */
export function intentEffects(foe: Pick<FoeState, 'id' | 'intent' | 'loudness'> & Partial<Pick<FoeState, 'statuses'>>): string {
  const move = foeMove(foe);
  const effects = move.effects.map((e) => {
    switch (e.kind) {
      case 'grumble':
        return `${e.times ? `${e.times} × ` : ''}${modified(grumbleBase(foe, e.amount), foe.statuses ?? {}, {})} Mut${e.all ? ' bei allen' : ''}`;
      case 'calm':
        return `${e.amount} Gelassenheit`;
      case 'momentum':
        return `Schwung ${e.amount}`;
      case 'distract':
        return `abgelenkt ${e.amount}${e.all ? ' bei allen' : ''}`;
      case 'tire':
        return `müde ${e.amount}${e.all ? ' bei allen' : ''}`;
    }
  });
  return effects.join(', ');
}

/** Ankündigung eines Gegenübers, z. B. „Langes Nörgeln (9 Mut) → Platz 2“. */
export function intentText(foe: Parameters<typeof intentEffects>[0]): string {
  return `${foeMove(foe).name} (${intentEffects(foe)})${foe.intent.target === null ? '' : ` → Platz ${foe.intent.target + 1}`}`;
}

export interface DescribeSource {
  players: readonly { hand: readonly { uid: number; card: string }[]; snacks: readonly string[]; hero: keyof typeof HEROES }[];
  foes: readonly Pick<FoeState, 'id'>[];
}

export function describeMove(source: DescribeSource, seat: number, move: Move): string {
  if (move.type === 'ready') return 'Fertig';
  let card: { name: string; target: string };
  if (move.type === 'snack') {
    const id = source.players[seat]?.snacks[move.slot];
    if (id === undefined) throw new Error(`Vorratsplatz ${move.slot} ist leer.`);
    card = snackDef(id);
    if (move.target === undefined) return `${card.name} naschen`;
  } else {
    const instance = source.players[seat]?.hand.find((c) => c.uid === move.uid);
    if (!instance) throw new Error(`Karte ${move.uid} ist nicht auf der Hand.`);
    card = cardDef(instance.card);
    if (move.target === undefined) return `${card.name} spielen`;
  }
  if (card.target === 'opponent') return `${card.name} bei ${foeName(source.foes, move.target)}`;
  return `${card.name} für ${move.target === seat ? 'dich' : `Platz ${move.target + 1}`}`;
}
