/**
 * Hintergrundmusik der VR-App: derselbe `MusicPlayer` und Katalog wie in der Web-App. Sie läuft, solange am Tisch eine
 * Partie liegt, mit der Playlist des Spiels; eigene Wahl und Sterne werden unter `brett-und-blatt:musik` gelesen.
 * Spiele mit eigener Musik (`GameInfo.ownMusic`) bleiben unbegleitet. Fehlen die Dateien, bleibt es still.
 */
import { baseGameId } from '@brett-und-blatt/engine';
import type { GameMessage } from '@brett-und-blatt/online';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { DEFAULT_MUSIC_PREFS, defaultPlaylist, MusicPlayer, type MusicPrefs, playlists, playlistTracks, variantPlaylist } from '../../../packages/ui/src/audio/music';
import { getAudioSettings, onAudioSettingsChange } from './audio-settings';
import { loadGameModule } from './game-module';
import { audioContext } from './sound';

export const music = new MusicPlayer(`${import.meta.env.BASE_URL}klaenge/musik/`, audioContext);

const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []);

export function loadMusicPrefs(): MusicPrefs & { playlists: Record<string, string> } {
  try {
    const saved = JSON.parse(localStorage.getItem('brett-und-blatt:musik') ?? '{}') as { starred?: unknown; excluded?: unknown; onlyStars?: unknown; playlists?: Record<string, string> };
    return {
      starred: strings(saved.starred),
      excluded: strings(saved.excluded),
      onlyStars: saved.onlyStars === true,
      playlists: saved.playlists && typeof saved.playlists === 'object' ? saved.playlists : {},
    };
  } catch {
    return { ...DEFAULT_MUSIC_PREFS, playlists: {} };
  }
}

/** Zustand mit eigener Playlist (#51), wie `GameUi.musicVariant` der Web-App (die Oberflächen lädt die VR-App nicht). */
export function musicVariantOf(game: Pick<GameMessage, 'gameId' | 'view'>): string | null {
  const view = (game.view ?? {}) as { options?: { variant?: unknown }; activeSide?: unknown; stage?: unknown };
  switch (baseGameId(game.gameId)) {
    case 'uno':
      return view.options?.variant === 'flip' && typeof view.activeSide === 'string' ? view.activeSide : null;
    case 'treasure-ladder':
      return typeof view.stage === 'number' && view.stage >= 10 ? 'high' : null;
    default:
      return null;
  }
}

export function playlistForGame(game: Pick<GameMessage, 'gameId' | 'view'>, chosen: Record<string, string>): string {
  const id = baseGameId(game.gameId);
  const own = chosen[id];
  if (own && playlists.some((list) => list.id === own)) return own;
  return variantPlaylist(id, musicVariantOf(game)) ?? defaultPlaylist(id);
}

/** Musik zum Tisch: `null` (Eingang, Lobby) heißt still. */
export function useXrMusic(game: GameMessage | null): void {
  const settings = useSyncExternalStore(onAudioSettingsChange, getAudioSettings);
  const gameId = game ? baseGameId(game.gameId) : null;
  const [checked, setChecked] = useState<{ id: string; ownMusic: boolean } | null>(null);
  useEffect(() => {
    if (!gameId) return;
    let alive = true;
    void loadGameModule(gameId).then((module) => alive && setChecked({ id: gameId, ownMusic: Boolean(module?.info.ownMusic) }));
    return () => {
      alive = false;
    };
  }, [gameId]);
  const wanted = game && !settings.musicOff && checked?.id === gameId && !checked?.ownMusic ? playlistForGame(game, loadMusicPrefs().playlists) : null;
  useEffect(() => {
    music.setVolume(settings.musicOff ? 0 : settings.music);
  }, [settings]);
  useEffect(() => {
    if (wanted) music.play(playlistTracks(wanted), loadMusicPrefs());
    else music.stop();
  }, [wanted]);
  useEffect(() => {
    const hidden = () => music.setHidden(document.hidden);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      document.removeEventListener('visibilitychange', hidden);
      music.stop();
    };
  }, []);
}
