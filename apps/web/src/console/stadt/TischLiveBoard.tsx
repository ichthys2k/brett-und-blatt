import { useEffect, useRef, useState } from 'react';
import { GameTable } from '../../screens/Play';
import { seatMember } from '../../lib/seatIdentity';
import type { RoomState } from '../../lib/online';

/** Bühnengröße, für die die Spiele ihre Tische auslegen (wie beim Tisch-Bildschirm, `Display.tsx`). */
const STAGE_W = 1280;
const STAGE_H = 720;

/**
 * Das Brett einer laufenden Partie, klein oder groß, nur zum Ansehen: Die Spiel-Oberfläche denkt, sie hätte
 * 1280 × 720, und wird auf die Breite des Platzes herunterskaliert. `inert` hält alle Eingaben fern.
 */
export default function TischLiveBoard({ state, maxHeight }: { state: RoomState; maxHeight?: number }) {
  const host = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const room = state.room;
  const game = state.game;
  if (!room || !game) return null;
  const { session, loaded } = game;
  const byHeight = maxHeight ? (maxHeight / STAGE_H) * STAGE_W : Infinity;
  const shown = Math.max(0, Math.min(width, byHeight));
  const scale = shown / STAGE_W;
  const seatMembers = room.lobby.seats.map((seat) => seatMember(seat, room.members));
  return (
    <div ref={host} className="tischlive-host" style={{ width: '100%', display: 'flex', justifyContent: 'center' }}>
      <div className="tischlive-frame" style={{ width: shown, height: STAGE_H * scale, overflow: 'hidden', borderRadius: 10, background: 'rgba(0,0,0,.25)' }} aria-hidden="true">
        <div className="tischlive-stage" {...{ inert: true }} style={{ width: STAGE_W, height: STAGE_H, transform: `scale(${scale})`, transformOrigin: '0 0', pointerEvents: 'none' }}>
          <GameTable
            key={session.id}
            session={session}
            game={loaded}
            online={{
              yourSeat: null,
              isHost: false,
              display: true,
              onLobby: () => undefined,
              onLeave: () => undefined,
              avatars: seatMembers.map((m) => m?.avatar ?? null),
              crests: seatMembers.map((m) => m?.crest ?? null),
            }}
          />
        </div>
      </div>
    </div>
  );
}
