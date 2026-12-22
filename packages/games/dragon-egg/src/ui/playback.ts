/** Zieht den Anzeigestand der Begegnung Ereignis für Ereignis nach und sagt, was gerade geschieht (rein, testbar). */
import { cardDef, foeMove, foeName, OPPONENTS, snackDef, STATUS_NAMES, type EncounterEvent, type EncounterView } from '@brett-und-blatt/abenteuer';

/** Wie lange ein Ereignis zu sehen ist; 0 wird ohne Pause übernommen. */
export function eventDuration(event: EncounterEvent): number {
  switch (event.type) {
    case 'card':
    case 'snack':
      return 320;
    case 'loss':
      return 420;
    case 'calm':
    case 'courage':
      return 260;
    case 'status':
      return 220;
    case 'intent':
      return 600;
    case 'cheered':
      return 800;
    case 'out':
      return 700;
    case 'round':
      return 250;
    case 'end':
      return 1800;
    case 'ready':
    // Ereignisse des Laufs (Wege, Beute) spielt die Bühne nicht ab.
    default:
      return 0;
  }
}

export function applyEvent(shown: EncounterView, event: EncounterEvent, view: EncounterView): EncounterView {
  const next = structuredClone(shown);
  const unit = 'who' in event ? (event.who.side === 'foe' ? next.foes[event.who.index] : next.players[event.who.index]) : undefined;
  switch (event.type) {
    case 'loss': {
      if (!unit) break;
      unit.calm = Math.max(0, unit.calm - event.blocked);
      if ('grummel' in unit) unit.grummel = Math.max(0, unit.grummel - event.amount);
      else unit.courage = Math.max(0, unit.courage - event.amount);
      break;
    }
    case 'calm':
      if (unit) unit.calm += event.amount;
      break;
    case 'courage': {
      const player = next.players[event.seat];
      if (!player) break;
      player.courage = Math.min(player.maxCourage, player.courage + event.amount);
      if (player.courage > 0) player.out = false;
      break;
    }
    case 'status':
      if (unit) unit.statuses[event.status] = (unit.statuses[event.status] ?? 0) + event.amount;
      break;
    case 'intent': {
      // Gelassenheit der Gegenüber hält nur bis zu ihrem nächsten Zug.
      const foe = next.foes[event.foe];
      if (foe) foe.calm = 0;
      break;
    }
    case 'cheered': {
      const foe = next.foes[event.foe];
      if (foe) Object.assign(foe, { grummel: 0, calm: 0, statuses: {} });
      break;
    }
    case 'out': {
      const player = next.players[event.seat];
      if (player) Object.assign(player, { out: true, calm: 0, statuses: {} });
      break;
    }
    case 'round':
      // Ab hier gelten die neuen Ankündigungen.
      next.round = event.round;
      view.foes.forEach((foe, i) => {
        const shownFoe = next.foes[i];
        if (shownFoe) Object.assign(shownFoe, { intent: { ...foe.intent }, statuses: { ...foe.statuses } });
      });
      view.players.forEach((player, i) => {
        const shownPlayer = next.players[i];
        if (shownPlayer) Object.assign(shownPlayer, { calm: player.calm, statuses: { ...player.statuses }, ready: false });
      });
      break;
    case 'ready': {
      const player = next.players[event.seat];
      if (player) player.ready = true;
      break;
    }
    case 'end':
      next.outcome = event.outcome;
      break;
    case 'snack': {
      const snacks = next.players[event.seat]?.snacks;
      const at = snacks?.indexOf(event.snack) ?? -1;
      if (at >= 0) snacks!.splice(at, 1);
      break;
    }
    case 'card':
      break;
  }
  return next;
}

/** Ein Satz zum Ereignis, für die Zeile unter der Bühne und den Bildschirmleser. */
export function eventText(event: EncounterEvent, view: EncounterView, name: (seat: number) => string): string {
  const who = (side: 'player' | 'foe', index: number) => (side === 'foe' ? foeName(view.foes, index) : name(index));
  switch (event.type) {
    case 'card':
      return `${name(event.seat)} spielt ${cardDef(event.card).name}.`;
    case 'snack':
      return `${name(event.seat)} nascht ${snackDef(event.snack).name}.`;
    case 'intent': {
      const move = OPPONENTS[view.foes[event.foe]!.id].moves.find((m) => m.id === event.move) ?? foeMove(view.foes[event.foe]!);
      return `${foeName(view.foes, event.foe)}: ${move.name}.`;
    }
    case 'loss': {
      const what = event.who.side === 'foe' ? 'Grummel' : 'Mut';
      return event.amount > 0
        ? `${who(event.who.side, event.who.index)}: −${event.amount} ${what}${event.blocked > 0 ? `, ${event.blocked} abgefangen` : ''}.`
        : `${who(event.who.side, event.who.index)}: alles abgefangen.`;
    }
    case 'calm':
      return `${who(event.who.side, event.who.index)}: +${event.amount} Gelassenheit.`;
    case 'courage':
      return `${name(event.seat)}: +${event.amount} Mut.`;
    case 'status':
      return `${who(event.who.side, event.who.index)}: ${STATUS_NAMES[event.status]} ${event.amount}.`;
    case 'cheered':
      return `${foeName(view.foes, event.foe)} lacht und zieht mit.`;
    case 'out':
      return `${name(event.seat)} hat keinen Mut mehr und setzt aus.`;
    case 'ready':
      return `${name(event.seat)} ist fertig.`;
    case 'round':
      return `Runde ${event.round}.`;
    case 'end':
      return event.outcome === 'won' ? 'Alle lachen und ziehen mit. Geschafft!' : 'Der Mut ist aufgebraucht. Der Lauf endet hier.';
  }
}
