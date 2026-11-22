import { KnsShelf, KnsTile } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { openRoomSeatsText } from '../components/OpenRooms';
import { t } from '../i18n';
import { crestUrl } from '../lib/crest';
import { loadHidden } from '../lib/hiddenRooms';
import { useActiveLook } from '../lib/look';
import { useOpenRooms, type OpenRoomListing } from '../lib/online';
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
  const [hidden] = useState(loadHidden);
  const visible = sortOpenRooms((rooms ?? []).filter((room) => !(room.tournament && hidden.includes(room.code))));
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
