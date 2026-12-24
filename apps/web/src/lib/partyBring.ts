import type { RoomMessage } from '@brett-und-blatt/online';
import { useEffect } from 'react';
import type { RoomState } from './online';
import { party, usePartyState } from './party';

/*
 * Party geht mit in 3D-Räume (#1879): Legt die Leitung einen privaten Raum an, meldet sie ihn gleich (`party.announce`).
 * Tritt sie mit Code oder Link-Eingabe einem Raum bei, weiß sie erst nach dem Beitritt, ob er privat ist: Der Wunsch wird
 * gemerkt und hier eingelöst. Öffentliche Räume, Dorf, Taverne und Räume einer Klasse meldet niemand.
 */

let wanted: string | null = null;

/** Beim Beitreten per Eingabe: diesen Raum später der Party melden (nur wenn man sie gerade leitet). */
export function wantBringParty(code: string): void {
  wanted = party.leads() ? code : null;
}

/** Ob ein Raum die Party mitnehmen darf: nur ein privater Kreis, in den auch Außenstehende der Klasse dürfen. */
export function mayBringParty(room: Pick<RoomMessage, 'lobby' | 'dorf' | 'tavern' | 'klassendorf' | 'klassenstadt'>): boolean {
  return !room.lobby.isPublic && !room.dorf && !room.tavern && !room.klassendorf && !room.klassenstadt;
}

/** Löst den gemerkten Wunsch ein, sobald man im Raum ist. `world` ist die Kennung der Welt bzw. des 3D-Spiels. */
export function useBringParty(code: string | undefined, roomState: RoomState | null | undefined, world: string): void {
  const leads = usePartyState().status === 'open';
  const room = roomState?.status === 'open' ? roomState.room : null;
  useEffect(() => {
    if (!code || !room || wanted !== code || !leads) return;
    wanted = null;
    if (mayBringParty(room)) party.announce(code, world);
  }, [code, room, world, leads]);
}
