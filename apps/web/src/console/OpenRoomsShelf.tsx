import { KnsShelf, KnsTile } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { openRoomSeatsText } from '../components/OpenRooms';
import { t } from '../i18n';
import { crestUrl } from '../lib/crest';
import { loadHidden } from '../lib/hiddenRooms';
import { useActiveLook } from '../lib/look';
import { useMyRooms, type MyRoom } from '../lib/myRooms';
import { useOpenRooms, type OpenRoomListing } from '../lib/online';
import { paths } from '../lib/router';
import { useTileScene } from './GameTile';
import { openRoomHref, sortOpenRooms } from './openRooms';

/** Was A auf der Kachel tut. */
function roomAction(room: OpenRoomListing): string {
  return room.tournament ? t('home.openGames.signUp') : room.running ? t('join.watch') : t('home.openGames.join');
}

function RoomTile({ room }: { room: OpenRoomListing }) {
  const tavern = useActiveLook() === 'tavern';
  const scene = useTileScene(room.gameId);
  const crest = tavern ? crestUrl(room.gameId) : undefined;
  const seats = openRoomSeatsText(room);
  return (
    <KnsTile
      href={openRoomHref(room)}
      image={scene}
      art={crest ? <img src={crest} alt="" loading="lazy" decoding="async" /> : room.gameEmoji}
      title={room.gameName}
      meta={`${room.hostAvatar} ${room.hostName} · ${seats}`}
      badge={room.tournament ? '🏆' : room.running ? '👀' : '🟢'}
      data-kns-id={`room:${room.code}`}
      aria-label={`${room.gameName}, ${room.hostName}, ${seats}: ${roomAction(room)}`}
    />
  );
}

/**
 * Offene Online-Runden auf der Startseite (#679): dieselbe Liste wie unter Online → Spielen, als Regal zwischen
 * „Zuletzt gespielt“ und „Lieblingsspiele“. Ohne Spieleserver oder ohne offene Runde entfällt das Regal;
 * ausgeblendete Turnier-Ausschreibungen bleiben ausgeblendet.
 */
export function OpenRoomsShelf() {
  const rooms = useOpenRooms();
  const mine = useMyRooms();
  const [hidden] = useState(loadHidden);
  // Eigene Räume stehen schon in „Meine Partien“ (#687).
  const own = new Set(mine.map((room) => room.code));
  const visible = sortOpenRooms((rooms ?? []).filter((room) => !own.has(room.code) && !(room.tournament && hidden.includes(room.code))));
  if (visible.length === 0) return null;
  return (
    <KnsShelf title={t('console.shelf.openRooms')} subtitle={t('console.shelf.openRoomsHint')}>
      {visible.map((room) => (
        <li key={room.code}>
          <RoomTile room={room} />
        </li>
      ))}
    </KnsShelf>
  );
}

function MyRoomTile({ room }: { room: MyRoom }) {
  const tavern = useActiveLook() === 'tavern';
  const scene = useTileScene(room.gameId ?? '');
  const crest = tavern && room.gameId ? crestUrl(room.gameId) : undefined;
  const state = room.phase === 'playing' ? t('console.myRooms.playing') : t('console.myRooms.lobby');
  const meta = room.correspondence ? `${state} · ${t('console.myRooms.correspondence')}` : state;
  return (
    <KnsTile
      href={paths.room(room.code)}
      image={room.gameId ? scene : undefined}
      art={crest ? <img src={crest} alt="" loading="lazy" decoding="async" /> : room.emoji}
      title={room.name}
      meta={meta}
      badge={room.phase === 'playing' ? '🎲' : '⏳'}
      data-kns-id={`mine:${room.code}`}
      aria-label={`${room.name}, ${meta}: ${t('console.myRooms.back')}`}
    />
  );
}

/**
 * Meine laufenden Partien (#687): Online-Räume, in denen man selbst sitzt, über den offenen Runden. Die Liste
 * führt `lib/myRooms.ts` auf dem Gerät; ist ein Raum inzwischen weg, meldet ihn die Raumseite und er fällt heraus.
 */
export function MyRoomsShelf() {
  const rooms = useMyRooms();
  if (rooms.length === 0) return null;
  return (
    <KnsShelf title={t('console.shelf.myRooms')} subtitle={t('console.shelf.myRoomsHint')}>
      {rooms.map((room) => (
        <li key={room.code}>
          <MyRoomTile room={room} />
        </li>
      ))}
    </KnsShelf>
  );
}
