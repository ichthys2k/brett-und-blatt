import { baseGameId } from '@brett-und-blatt/engine';
import { DEFAULT_MUSIC_PREFS, defaultPlaylist, lobbyTracks, MusicPlayer, type MusicPrefs, type MusicTrack, playlistTracks, playlists, seasonTracks, variantPlaylist } from '@brett-und-blatt/ui';
import { useEffect, useSyncExternalStore } from 'react';
import { getSoundSettings, sound, subscribeSoundSettings } from './sound';

/*
 * Musik für die ganze App. Sie läuft in Partien (lokal und online) und in den
 * Ton-Einstellungen zum Probehören; die Stücke baut vite.config.ts unter
 * „klaenge/musik/“ ein und lädt sie erst beim Abspielen.
 */
const PREFS_KEY = 'brett-und-blatt:musik';

export interface MusicSettings extends MusicPrefs {
  /** Gewählte Playlist je Spiel, wenn sie von der Standard-Playlist abweicht. */
  playlists: Record<string, string>;
  /** Ambiente-Musik in der 3D-Welt, ab und zu und leise. */
  world: boolean;
}

export const music = new MusicPlayer(`${import.meta.env.BASE_URL}klaenge/musik/`, () => sound.audioContext());

const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []);

function loadPrefs(): MusicSettings {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    const saved = raw ? (JSON.parse(raw) as Partial<MusicSettings>) : {};
    const chosen = saved.playlists && typeof saved.playlists === 'object' ? saved.playlists : {};
    return {
      starred: strings(saved.starred),
      excluded: strings(saved.excluded),
      world: saved.world !== false,
      onlyStars: typeof saved.onlyStars === 'boolean' ? saved.onlyStars : DEFAULT_MUSIC_PREFS.onlyStars,
      playlists: Object.fromEntries(Object.entries(chosen).filter(([, id]) => playlists.some((list) => list.id === id))),
    };
  } catch {
    return { ...DEFAULT_MUSIC_PREFS, playlists: {}, world: true };
  }
}

let prefs = loadPrefs();
const listeners = new Set<() => void>();

export function setMusicPrefs(next: Partial<MusicSettings>): void {
  prefs = { ...prefs, ...next };
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Speicher gesperrt – gilt dann nur bis zum Neuladen.
  }
  for (const listener of listeners) listener();
}

export function useMusicPrefs(): MusicSettings {
  return useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    () => prefs,
  );
}

export function toggleStar(track: MusicTrack): void {
  const starred = prefs.starred.includes(track.id) ? prefs.starred.filter((id) => id !== track.id) : [...prefs.starred, track.id];
  setMusicPrefs({ starred, excluded: prefs.excluded.filter((id) => id !== track.id) });
}

export function toggleExcluded(track: MusicTrack): void {
  const excluded = prefs.excluded.includes(track.id) ? prefs.excluded.filter((id) => id !== track.id) : [...prefs.excluded, track.id];
  setMusicPrefs({ excluded, starred: prefs.starred.filter((id) => id !== track.id) });
}

/** Die Playlist, die in diesem Spiel läuft: eigene Wahl, sonst die Playlist zum Zustand (#51), sonst die des Spiels. */
export function playlistFor(gameId: string, settings: MusicSettings = prefs, variant: string | null = null): string {
  return settings.playlists[gameId] ?? variantPlaylist(gameId, variant) ?? defaultPlaylist(gameId);
}

export function choosePlaylist(gameId: string, playlistId: string): void {
  const { [gameId]: _, ...rest } = prefs.playlists;
  setMusicPrefs({ playlists: playlistId === defaultPlaylist(gameId) ? rest : { ...rest, [gameId]: playlistId } });
}

/** Das laufende Stück, für Anzeigen. */
export function useCurrentTrack(): MusicTrack | null {
  return useSyncExternalStore(
    (onChange) => music.subscribe(onChange),
    () => music.current,
  );
}

/** Musik zur Partie: die Playlist des Spiels, solange die Komponente da ist. */
export function useGameMusic(gameId: string, enabled = true, variant: string | null = null): void {
  const settings = useMusicPrefs();
  const playlistId = playlistFor(baseGameId(gameId), settings, variant);
  useEffect(() => () => music.stop(), []);
  useEffect(() => {
    if (!enabled) {
      music.stop();
      return;
    }
    music.play(playlistTracks(playlistId), settings);
  }, [playlistId, settings, enabled]);
}

/**
 * Saisonmusik (Weihnachtsbäckerei): spielt die Saisonplaylist, solange die Komponente da ist und `enabled` gilt. Streng:
 * ist die Playlist noch leer, läuft nichts (kein Ersatz durch andere Stücke). Lautstärke und „Musik aus“ der Ton-Einstellungen gelten.
 */
export function useSeasonMusic(playlistId: string, enabled: boolean): void {
  const settings = useMusicPrefs();
  useEffect(() => {
    const tracks = enabled ? seasonTracks(playlistId) : [];
    if (tracks.length === 0) return;
    music.play(tracks, settings);
    return () => music.stop();
  }, [playlistId, settings, enabled]);
}

/** Musik der Party-Lobby auf dem Beamer (#1399): der Warteraum, solange die Lobby zu sehen ist. */
export function useLobbyMusic(enabled = true): void {
  const settings = useMusicPrefs();
  useEffect(() => {
    const tracks = enabled ? lobbyTracks() : [];
    if (tracks.length === 0) return;
    music.play(tracks, settings);
    return () => music.stop();
  }, [settings, enabled]);
}

const applyVolume = () => {
  const settings = getSoundSettings();
  music.setVolume(settings.musicOff ? 0 : settings.music);
};
applyVolume();
subscribeSoundSettings(applyVolume);

for (const type of ['pointerdown', 'keydown'] as const) window.addEventListener(type, () => music.unlock(), { capture: true, passive: true });
document.addEventListener('visibilitychange', () => music.setHidden(document.hidden));

// Spielt ein Spiel eigenen Ton oder ein Video ab (eigene Tafeln in „Der große Preis“), läuft die Musik leise mit.
window.addEventListener('bub:medien', (event) => music.setDucked((event as CustomEvent<boolean>).detail === true));
