/** Der private Raum in der Stadt, in dem sich Freunde beim Bauen sehen. Der Server merkt ihn sich nur im Arbeitsspeicher. */
import { friendWorldAction } from '../../lib/friendWorlds';
import { createRoom, roomExists } from '../../lib/online';
import { inviteFor, rememberInvite } from '../../lib/roomInvite';
import { LOBBY_WORLD_ID } from '../../lib/worlds';

interface Place {
  code: string;
  invite: string;
}

const ask = async (world: string, more: Record<string, unknown> = {}): Promise<Place | null> => ((await friendWorldAction(world, 'meet', more))?.value.room as Place | null | undefined) ?? null;

/** Raumcode; legt den Raum bei Bedarf an. */
export async function meetingRoom(world: string): Promise<string | null> {
  const known = await ask(world);
  if (known && (await roomExists(known.code))) {
    rememberInvite(known.code, known.invite);
    return known.code;
  }
  const code = await createRoom({ isPublic: false, world: true, hub: LOBBY_WORLD_ID, voice: true });
  const place = await ask(world, { room: { code, invite: inviteFor(code) }, instead: known?.code ?? null });
  if (place) rememberInvite(place.code, place.invite);
  return place?.code ?? null;
}
