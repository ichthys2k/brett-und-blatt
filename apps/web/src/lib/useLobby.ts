import { teamsFor } from '@brett-und-blatt/engine';
import { MAX_SEATS, type RoomMessage } from '@brett-und-blatt/online';
import { useEffect, useRef, useState } from 'react';
import { parseCatalogOption } from '../components/LobbyParts';
import { announceAvatar } from './avatar-sounds';
import { useGameScene } from './gameScene';
import type { RoomConnection, RoomState } from './online';
import { paths } from './router';
import { useLoadedGame } from './useLoadedGame';

/**
 * Zustand und abgeleitete Werte der Lobby eines Raums (#642): gewähltes Spiel, Plätze, ob gestartet werden kann,
 * Einladungslinks. Die klassische Lobby (`screens/Room.tsx`) und die Konsole (`console/ConsoleLobby.tsx`) nutzen
 * beide diesen Hook; gesendet wird über `send`.
 */
export function useLobby(room: RoomMessage, state: RoomState, connection: RoomConnection, isHost: boolean) {
  const { lobby } = room;
  useGameScene(lobby.gameId ?? undefined);
  const game = useLoadedGame(lobby.gameId);
  const teams = game ? teamsFor(game.info, lobby.options, lobby.seats.length) : undefined;
  const [showQr, setShowQr] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showCustomCards, setShowCustomCards] = useState(false);
  const checksum =
    (typeof lobby.options?.cardCatalogChecksum === 'string' && lobby.options.cardCatalogChecksum) ||
    parseCatalogOption(lobby.options?.customCardCatalog)?.checksum;
  // Neue Mitglieder kündigen sich mit ihrem Tier an – nicht beim Öffnen der Lobby und
  // nicht beim Wiederverbinden, denn dabei bleibt die Mitglieds-ID gleich. Ist ein Tisch-Bildschirm
  // verbunden, übernimmt er die Ansage (Party-Lobby, #1399), damit sie nicht doppelt klingt.
  const announced = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!announced.current) {
      announced.current = new Set(room.members.map((member) => member.id));
      return;
    }
    for (const member of room.members) {
      if (announced.current.has(member.id)) continue;
      announced.current.add(member.id);
      if (!room.displays) announceAvatar(member.avatar);
    }
  }, [room.members, room.displays]);
  const link = `${window.location.origin}${window.location.pathname}${paths.room(room.code)}`;
  const displayLink = `${window.location.origin}${window.location.pathname}${paths.display(room.code)}`;
  /** Beamer-Fenster der Raumleitung (#1399): dasselbe Gerät, darum mit Leitungsrechten in der Party-Lobby. */
  const partyLink = `${displayLink}?leitung=1`;
  const memberName = (id: string | null) => room.members.find((m) => m.id === id);
  const send = connection.send.bind(connection);
  const mySeat = lobby.seats.findIndex((seat) => seat.kind === 'human' && seat.memberId === state.you);
  // Freie Plätze fallen beim Start weg; es müssen nur genug besetzt sein.
  const filled = lobby.seats.filter((seat) => seat.kind === 'bot' || seat.memberId !== null).length;
  const humansSeated = lobby.seats.filter((seat) => seat.kind === 'human' && seat.memberId !== null).length;
  const humansMissing = game ? (game.info.minHumans ?? 1) - humansSeated : 0;
  const ready = game !== null && filled >= game.info.players.min && humansMissing <= 0;
  const openSeats = lobby.seats.length - filled;
  const seatedIds = new Set(lobby.seats.flatMap((seat) => (seat.kind === 'human' && seat.memberId ? [seat.memberId] : [])));
  const unseatedConnected = room.members.filter((m) => m.connected && !seatedIds.has(m.id)).length;
  const canGrowSeats = game !== null && lobby.seats.length < Math.min(game.info.players.max, MAX_SEATS);
  const canFillSeats = isHost && unseatedConnected > 0 && (openSeats > 0 || canGrowSeats);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setShowQr(true);
    }
  };

  return {
    lobby,
    game,
    teams,
    showQr,
    setShowQr,
    copied,
    showCustomCards,
    setShowCustomCards,
    checksum,
    link,
    displayLink,
    partyLink,
    memberName,
    send,
    mySeat,
    filled,
    humansSeated,
    humansMissing,
    ready,
    openSeats,
    unseatedConnected,
    canGrowSeats,
    canFillSeats,
    copy,
  };
}
