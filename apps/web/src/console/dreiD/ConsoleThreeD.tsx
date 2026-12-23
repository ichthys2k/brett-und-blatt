import { KnsEmpty, KnsGrid, KnsPage, KnsSection, KnsTile } from '@brett-und-blatt/ui';
import { GAME_SERVER, useOpenRooms } from '../../lib/online';
import { threeDExperiments, threeDGames, threeDMain, type ThreeDGame } from '../../lib/dreiD';
import { LOBBY_WORLD_ID } from '../../lib/worlds';
import { useGameShots } from '../../lib/gameShots';
import { useTileClip } from '../GameTile';
import { ConsoleFrame } from '../ConsoleFrame';
import { openRoomHref, sortOpenRooms } from '../openRooms';

/**
 * Kachel einer 3D-Welt: Vorschaubild der Welt (die CI nimmt es mit `scripts/welten-bilder.mjs` auf) und beim Überfahren
 * oder Fokussieren der Micro-Trailer wie bei den Spielkacheln (#720). Ohne Bild (Dev-Server) bleibt das Zeichen.
 */
export function WorldTile({ game, autoFocus, idPrefix = '3d' }: { game: Pick<ThreeDGame, 'id' | 'name' | 'symbol' | 'meta' | 'href' | 'external'>; autoFocus: boolean; idPrefix?: string }) {
  const image = useGameShots(game.id)[0]?.src;
  const { preview, handlers } = useTileClip(game.id);
  return (
    <KnsTile
      href={game.href}
      variant="link"
      {...(game.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      image={image}
      art={image ? '' : game.symbol}
      title={game.name}
      meta={game.external ? `${game.meta} (externe Seite)` : game.meta}
      preview={preview}
      {...handlers}
      data-kns-id={`${idPrefix}:${game.id}`}
      data-kns-autofocus={autoFocus ? '' : undefined}
      aria-label={`${game.name}. ${game.meta}${game.external ? '. Öffnet eine externe Seite in einem neuen Tab' : ''}`}
    />
  );
}

/**
 * 3D-Welten: zuerst die Stadt Mutschelbach (Treffpunkt und Portale), dann alle Spiele der 3D-Engine, am Ende die
 * Experimente im Forschungslabor, darunter die offenen Online-Runden. Wer in einer Runde mitspielen will, tippt sie an;
 * neue Runden eröffnet man im jeweiligen Spiel („Raum eröffnen“).
 */
export function ConsoleThreeD() {
  const all = threeDGames();
  const main = threeDMain(all);
  const stadt = main.filter((g) => g.id === LOBBY_WORLD_ID);
  const spiele = main.filter((g) => g.id !== LOBBY_WORLD_ID);
  const experimente = threeDExperiments(all);
  const rooms = useOpenRooms();
  const open = sortOpenRooms((rooms ?? []).filter((room) => room.hub));
  return (
    <ConsoleFrame tab="play">
      <KnsPage title="3D-Welten" subtitle="Die Stadt Mutschelbach und alle Spiele in der 3D-Engine: allein, zu mehreren an einem Gerät oder online.">
        {stadt.length > 0 && (
          <KnsSection title="Stadt und Treffpunkt" hint="Von hier geht es zu Spieltischen, Turnieren und allen anderen Welten.">
            <KnsGrid>
              {stadt.map((game, index) => (
                <li key={game.id}>
                  <WorldTile game={game} autoFocus={index === 0} />
                </li>
              ))}
            </KnsGrid>
          </KnsSection>
        )}
        <KnsSection title="Spiele">
          <KnsGrid>
            {spiele.map((game, index) => (
              <li key={game.id}>
                <WorldTile game={game} autoFocus={stadt.length === 0 && index === 0} />
              </li>
            ))}
          </KnsGrid>
        </KnsSection>
        <KnsSection title="Experimente" hint="Unfertige Welten aus dem Forschungslabor: sie können wackeln.">
          <KnsGrid>
            {experimente.map((game) => (
              <li key={game.id}>
                <WorldTile game={game} autoFocus={false} />
              </li>
            ))}
          </KnsGrid>
        </KnsSection>
        {GAME_SERVER && (
          <KnsSection title="Offene Tische" hint="Tippe einen Tisch an, um mitzuspielen.">
            {open.length === 0 ? (
              <KnsEmpty icon="🧊" title="Gerade kein offener Tisch" text="Öffne ein Spiel und eröffne dort einen Online-Tisch; er erscheint hier und in der Liste offener Tische." />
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
