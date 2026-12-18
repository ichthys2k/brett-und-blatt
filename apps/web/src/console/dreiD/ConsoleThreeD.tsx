import { KnsEmpty, KnsGrid, KnsPage, KnsSection, KnsTile } from '@brett-und-blatt/ui';
import { GAME_SERVER, useOpenRooms } from '../../lib/online';
import { threeDGames } from '../../lib/dreiD';
import { ConsoleFrame } from '../ConsoleFrame';
import { openRoomHref, sortOpenRooms } from '../openRooms';

/**
 * Brezelbach 3D: alle Spiele der 3D-Engine an einer Stelle, darunter die offenen Online-Runden. Wer in einer
 * Runde mitspielen will, tippt sie an; neue Runden eröffnet man im jeweiligen Spiel („Raum eröffnen“).
 */
export function ConsoleThreeD() {
  const games = threeDGames();
  const rooms = useOpenRooms();
  const open = sortOpenRooms((rooms ?? []).filter((room) => room.hub));
  return (
    <ConsoleFrame tab="library">
      <KnsPage title="Brezelbach 3D" subtitle="Alle Spiele in der 3D-Engine: allein, zu mehreren an einem Gerät oder online.">
        <KnsSection title="Spiele">
          <KnsGrid>
            {games.map((game, index) => (
              <li key={game.id}>
                <KnsTile
                  href={game.href}
                  variant="link"
                  art={game.symbol}
                  title={game.name}
                  meta={game.meta}
                  data-kns-id={`3d:${game.id}`}
                  data-kns-autofocus={index === 0 ? '' : undefined}
                  aria-label={`${game.name}. ${game.meta}`}
                />
              </li>
            ))}
          </KnsGrid>
        </KnsSection>
        {GAME_SERVER && (
          <KnsSection title="Offene Runden" hint="Tippe eine Runde an, um mitzuspielen.">
            {open.length === 0 ? (
              <KnsEmpty icon="🧊" title="Gerade keine offene Runde" text="Öffne ein Spiel und eröffne dort einen Online-Raum; er erscheint hier und in der Liste offener Runden." />
            ) : (
              <KnsGrid>
                {open.map((room) => (
                  <li key={room.code}>
                    <KnsTile
                      href={openRoomHref(room)}
                      art={room.gameEmoji}
                      title={room.gameName}
                      meta={`${room.hostAvatar} ${room.hostName} · ${room.filledSeats} dabei`}
                      badge="🟢"
                      data-kns-id={`room:${room.code}`}
                      aria-label={`${room.gameName}, ${room.hostName}, ${room.filledSeats} dabei: Mitspielen`}
                    />
                  </li>
                ))}
              </KnsGrid>
            )}
          </KnsSection>
        )}
      </KnsPage>
    </ConsoleFrame>
  );
}
