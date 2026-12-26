import type { MemberInfo } from '@brett-und-blatt/online';
import { avatarUrl } from './avatarArt';
import map from './avatarMap.json';
import { botAvatar } from './botPortraits';

/**
 * Mindestens 30 gut unterscheidbare Emojis aus `avatarMap.json` (verschiedene Tiere, keine Doppelgänger).
 * Dient als festes Ausweichbild für Spieler ohne gewählten Avatar (#492).
 */
export const DEFAULT_AVATARS: readonly string[] = [
  '🐶', // hund
  '🐱', // katze
  '🐭', // maus
  '🐹', // hamster
  '🐰', // hase
  '🐮', // kuh
  '🐷', // schwein
  '🐎', // pferd
  '🐏', // widder
  '🐐', // ziege
  '🦙', // lama
  '🦌', // hirsch
  '🦊', // fuchs
  '🐻', // baer
  '🦡', // dachs
  '🦝', // waschbaer
  '🦨', // stinktier
  '🦦', // otter
  '🐿', // eichhoernchen
  '🦥', // faultier
  '🦁', // loewe
  '🐯', // tiger
  '🐆', // leopard
  '🦓', // zebra
  '🦍', // gorilla
  '🦧', // orangutan
  '🐵', // affe
  '🐘', // elefant
  '🦛', // nilpferd
  '🦏', // nashorn
  '🦒', // giraffe
  '🦘', // kaenguru
  '🐼', // panda
  '🐨', // koala
  '🐊', // krokodil
  '🐸', // frosch
  '🐢', // schildkroete
  '🦆', // ente
  '🦚', // pfau
  '🐙', // krake
  '🐬', // delphin
  '🦋', // schmetterling
];

/** Standard-Avatar für einen Platz nach Index (modulo Länge). */
export function defaultAvatar(index: number): string {
  const i = ((index % DEFAULT_AVATARS.length) + DEFAULT_AVATARS.length) % DEFAULT_AVATARS.length;
  return DEFAULT_AVATARS[i]!;
}

/** Liefert das zugehörige Raum-Mitglied für einen Sitz oder `null`. */
export function seatMember(
  seat: { kind: string; memberId?: string | null },
  members: readonly MemberInfo[],
): MemberInfo | null {
  if (seat.kind !== 'human' || !seat.memberId) return null;
  return members.find((m) => m.id === seat.memberId) ?? null;
}

export interface SeatIdentity {
  avatar: string;
}

/**
 * Ermittelt das Bild je Platz (#492).
 * Menschen ohne Avatar erhalten einen festen Standardwert je Platz; Bots ihr gemaltes Porträt.
 */
export function seatIdentity(input: {
  index: number;
  kind: 'human' | 'bot';
  gameId: string;
  seatAvatar?: string | null;      // aus der Sitzkonfiguration
  botId?: string;                  // Bots: welcher Bot (Figuren des Märchenstammtischs haben eigene Porträts)
  memberAvatar?: string | null;    // online: Avatar des Mitglieds
  own?: { avatar?: string | null } | null; // lokal: eigenes Profil, nur wenn es eindeutig zu diesem Platz gehört
}): SeatIdentity {
  if (input.kind === 'bot') return { avatar: input.botId?.startsWith('mst-') ? `bot:${input.botId}` : botAvatar(input.gameId) };
  const candidate = input.seatAvatar ?? input.memberAvatar ?? input.own?.avatar ?? null;
  return { avatar: candidate && avatarUrl(candidate) ? candidate : defaultAvatar(input.index) };
}
