/** Der private Raum in der Stadt, in dem sich die Gruppe beim Bauen sieht. Der Server merkt ihn sich nur, solange jemand baut. */
import { useEffect, useState } from 'react';
import { createRoom, roomExists } from '../../lib/online';
import { inviteFor, rememberInvite } from '../../lib/roomInvite';
import { groupAction } from '../../lib/workGroups';
import { LOBBY_WORLD_ID } from '../../lib/worlds';

interface Place {
  code: string;
  invite: string;
}

/** Danach geht es ohne die Figuren der anderen los; gemeinsam bauen kann man trotzdem. */
const WAIT_MS = 8_000;

const ask = async (group: string, more: Record<string, unknown> = {}): Promise<Place | null> => ((await groupAction(group, 'meet', more))?.value.room as Place | null | undefined) ?? null;

export async function meetingRoom(group: string): Promise<string | null> {
  const known = await ask(group);
  if (known && (await roomExists(known.code))) {
    rememberInvite(known.code, known.invite);
    return known.code;
  }
  const code = await createRoom({ isPublic: false, world: true, hub: LOBBY_WORLD_ID, voice: true });
  const place = await ask(group, { room: { code, invite: inviteFor(code) }, instead: known?.code ?? null });
  if (place) rememberInvite(place.code, place.invite);
  return place?.code ?? null;
}

/** `wait`: Der Server wird noch gefragt. `null`: ohne die anderen. */
export function useMeetingRoom(group: string): string | 'wait' | null {
  const [room, setRoom] = useState<string | 'wait' | null>('wait');
  useEffect(() => {
    // Wer zuerst antwortet, gilt: Ein Raum, der erst später käme, setzte die Welt noch einmal neu auf.
    const settle = (next: string | null) => setRoom((now) => (now === 'wait' ? next : now));
    const timer = window.setTimeout(() => settle(null), WAIT_MS);
    meetingRoom(group).then(settle, () => settle(null));
    return () => window.clearTimeout(timer);
  }, [group]);
  return room;
}
