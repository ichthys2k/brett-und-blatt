/** Übersetzt Ereignisse in die Bewegungen der Bühne (`idle` läuft von selbst). */
import type { Actor, EncounterEvent } from './types';

export interface StageAction {
  who: Actor;
  action: 'idle' | 'act' | 'hit' | 'cheer';
}

export function stageActions(event: EncounterEvent, playerCount: number): StageAction[] {
  switch (event.type) {
    case 'card':
    case 'snack':
      return [{ who: { side: 'player', index: event.seat }, action: 'act' }];
    case 'intent':
      return [{ who: { side: 'foe', index: event.foe }, action: 'act' }];
    case 'loss':
      return event.amount > 0 ? [{ who: event.who, action: 'hit' }] : [];
    case 'cheered':
      return [{ who: { side: 'foe', index: event.foe }, action: 'cheer' }];
    case 'end':
      return event.outcome === 'won'
        ? Array.from({ length: playerCount }, (_, index) => ({ who: { side: 'player' as const, index }, action: 'cheer' as const }))
        : [];
    default:
      return [];
  }
}
