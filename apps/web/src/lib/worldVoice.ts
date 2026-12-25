import type { VoiceChat, VoiceState } from '@brett-und-blatt/rtc';
import { useFeature } from './features';
import type { RoomConnection, RoomState } from './online';
import { GAME_SERVER } from './server';
import { useVoiceAllowed } from './voiceAllowed';
import { useVoice } from './voice';

/**
 * Sprache in Welt-Räumen (#1873): Steuerung für Bühne und Menü an einer Stelle. Nur mit dem Schalter `weltsprache` (Server und
 * Oberfläche), in privaten Räumen und auf Geräten, auf denen Eltern bzw. Lehrkraft Sprache erlaubt haben (`voiceAllowed`).
 * Ohne Schalter oder im öffentlichen Raum ist `offered` falsch und es entsteht weder eine Verbindung noch ein Bedienelement.
 */
export interface WorldVoiceControl {
  /** Schalter an, privater Raum mit Server: Das Menü wird angeboten. */
  offered: boolean;
  /** Auf diesem Gerät erlaubt (Elternschalter); sonst nur ein Hinweis statt des Menüs. */
  allowed: boolean;
  voice: VoiceChat | null;
  voiceState: VoiceState;
  /** Pause nach einer Meldung: wann Sprache wieder geht (Uhr dieses Geräts), sonst `null`. */
  pausedUntil: number | null;
}

export function useWorldVoice(connection: RoomConnection | null, state: RoomState | null): WorldVoiceControl {
  // Ob im Raum wirklich Sprache geht, sagt der Server (`voiceOff`); der engere Schalter gilt nur in der Klassenstadt.
  const wide = useFeature('weltsprache');
  const town = useFeature('klassenstadt-sprache');
  const feature = wide || town;
  const allowed = useVoiceAllowed();
  const room = state?.status === 'open' || state?.status === 'reconnecting' ? state.room : null;
  const offered = feature && Boolean(GAME_SERVER) && room !== null && room !== undefined && room.voiceOff !== 'public' && room.voiceOff !== 'feature';
  const { voice, voiceState } = useVoice(connection, offered && allowed ? state : null);
  const pausedUntil = room?.voiceOff === 'reported' && room.voiceOffUntil !== undefined ? room.voiceOffUntil - (state?.serverOffset ?? 0) : null;
  return { offered, allowed, voice, voiceState, pausedUntil };
}
