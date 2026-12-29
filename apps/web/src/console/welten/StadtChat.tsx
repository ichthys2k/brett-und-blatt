import type { ClientMessage } from '@brett-und-blatt/online';
import { lazy, Suspense } from 'react';
import type { RoomConnection, RoomState } from '../../lib/online';

/*
 * Klassenchat über der Stadt (Refs Klassenstadt): Die Mutschelbach-Bühne hat keinen eigenen Chat; die Web-App legt den
 * Klassenchat aus Klötzchenland (feste Bausteine, in der Klassenstadt mit Schalter `klassenstadt-freitext` auch Freitext)
 * als Fenster darüber. Nur in privaten Räumen mit Raumcode, nie in öffentlichen Instanzen; die Regeln prüft der Server.
 */
const KlassenChat = lazy(() => import('../../../../../packages/worlds/kloetzchenland/src/ui/KlassenChat').then((m) => ({ default: m.KlassenChat })));

export function StadtChat({ state, connection, hidden }: { state: RoomState | null; connection: RoomConnection | null; hidden: ReadonlySet<string> }) {
  const room = state?.room;
  if (!connection || !room || room.lobby.isPublic !== false || room.tavern === true || room.dorf === true) return null;
  const you = state.you ?? '';
  const send = (p: Record<string, unknown>) => connection.send({ type: 'worldEvent', payload: JSON.stringify({ k: 'e', s: 1, p: { type: 'chat', ...p, by: you } }) } satisfies ClientMessage);
  // Mit dem Finger liegt unten links der Laufknopf.
  const place = window.matchMedia('(pointer: coarse)').matches ? { top: '50%', bottom: 'auto' } : undefined;
  return (
    <Suspense fallback={null}>
      <KlassenChat
        {...(room.klassenstadt ? {} : { title: 'Chat' })}
        {...(place ? { buttonStyle: place } : {})}
        entries={state.classChat ?? []}
        own={state.you}
        isHost={room.hostId === state.you || state.classLead === true}
        quiet={room.klassenstadt?.quiet === true}
        hidden={hidden}
        onSend={(id, sym) => send({ id, ...(sym ? { sym } : {}) })}
        freitext={room.freitext === true}
        onSendText={(txt) => send({ txt })}
      />
    </Suspense>
  );
}
