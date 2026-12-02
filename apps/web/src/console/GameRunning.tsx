import type { GameInfo } from '@brett-und-blatt/engine';
import { KnsList, KnsListItem, KnsSection } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { openRoomSeatsText } from '../components/OpenRooms';
import { t } from '../i18n';
import { supportsOnline } from '../lib/gameCatalog';
import { useMyRooms } from '../lib/myRooms';
import { GAME_SERVER, useOpenRooms } from '../lib/online';
import { paths } from '../lib/router';
import { storage } from '../lib/storage';
import { openRoomHref, sortOpenRooms } from './openRooms';

/** Online-Runden dieses Spiels: eigene zuerst, dann offene Runden anderer (ohne Turnier-Ausschreibungen). Nur eingehängt, wenn es einen Spieleserver gibt. */
function OnlineRunning({ info, children }: { info: GameInfo; children: (items: React.ReactNode[]) => React.ReactNode }) {
  const mine = useMyRooms().filter((room) => room.gameId === info.id);
  const open = useOpenRooms();
  const own = new Set(mine.map((room) => room.code));
  const others = sortOpenRooms((open ?? []).filter((room) => room.gameId === info.id && !own.has(room.code) && !room.tournament));
  const items = [
    ...mine.map((room) => {
      const state = room.phase === 'playing' ? t('console.myRooms.playing') : t('console.myRooms.lobby');
      const meta = `${t('console.game.running.mine')} · ${state}${room.correspondence ? ` · ${t('console.myRooms.correspondence')}` : ''}`;
      return <KnsListItem key={`mine:${room.code}`} focusId={`mine:${room.code}`} leading={room.phase === 'playing' ? '🎲' : '⏳'} title={room.name} meta={meta} trailing={t('console.myRooms.back')} label={`${room.name}, ${meta}: ${t('console.myRooms.back')}`} href={paths.room(room.code)} />;
    }),
    ...others.map((room) => {
      const action = room.running ? t('join.watch') : t('home.openGames.join');
      const meta = `${room.hostAvatar} ${room.hostName} · ${openRoomSeatsText(room)}`;
      return <KnsListItem key={`room:${room.code}`} focusId={`room:${room.code}`} leading={room.running ? '👀' : '🟢'} title={room.gameName} meta={meta} trailing={action} label={`${room.gameName}, ${meta}: ${action}`} href={openRoomHref(room)} />;
    }),
  ];
  return <>{children(items)}</>;
}

/**
 * Laufende Partien eines Spiels auf der Spielseite der Konsole: die angefangene Partie auf diesem Gerät, eigene
 * Online-Räume (`lib/myRooms.ts`) und offene Runden anderer. Ohne Eintrag entfällt der Abschnitt.
 */
export function GameRunning({ info }: { info: GameInfo }) {
  const [snapshot] = useState(() => storage.loadActive());
  const local =
    snapshot && snapshot.config.gameId === info.id ? (
      <KnsListItem
        key="local"
        focusId="running:local"
        leading="▶️"
        title={t('console.game.running.local')}
        meta={snapshot.config.seats.map((seat) => seat.name).join(' gegen ')}
        trailing={t('home.resume.play')}
        label={`${t('console.game.running.local')}: ${t('home.resume.play')}`}
        href={paths.play}
      />
    ) : null;
  const render = (online: React.ReactNode[]) => {
    const items = [local, ...online].filter(Boolean);
    if (items.length === 0) return null;
    return (
      <KnsSection title={t('console.game.running')}>
        <KnsList>{items}</KnsList>
      </KnsSection>
    );
  };
  return GAME_SERVER && supportsOnline(info) ? <OnlineRunning info={info}>{render}</OnlineRunning> : render([]);
}
