import { describe, expect, it } from 'vitest';
import { MUSIC_BPM_RANGE, defaultPlaylist, musicTracks, pickTrack, playableTracks, playlists, playlistTracks, seasonPlaylists, seasonTracks, type MusicPrefs, type MusicTrack } from '../src/audio/music';

const track = (id: string): MusicTrack => ({ id, title: id, file: `${id}.mp3`, playlist: 'test' });
const prefs = (over: Partial<MusicPrefs> = {}): MusicPrefs => ({ starred: [], excluded: [], onlyStars: false, ...over });

describe('Musik-Katalog', () => {
  it('hat gültige Playlists und Stücke', () => {
    const ids = [...playlists, ...seasonPlaylists].map((list) => list.id);
    expect(new Set(ids).size).toBe(ids.length);
    const games = playlists.flatMap((list) => list.games);
    expect(new Set(games).size, 'jedes Spiel nur in einer Playlist').toBe(games.length);
    const trackIds = musicTracks.map((item) => item.id);
    expect(new Set(trackIds).size).toBe(trackIds.length);
    for (const item of musicTracks) {
      expect(ids, item.id).toContain(item.playlist);
      expect(item.file, item.id).toBe(`${item.id}.mp3`);
      expect(item.id, item.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      if (item.bpm !== undefined) {
        expect(Number.isFinite(item.bpm), `${item.id}: bpm ist eine Zahl`).toBe(true);
        expect(item.bpm, item.id).toBeGreaterThanOrEqual(MUSIC_BPM_RANGE[0]);
        expect(item.bpm, item.id).toBeLessThanOrEqual(MUSIC_BPM_RANGE[1]);
      }
    }
  });

  it('ordnet Spiele ihren Playlists zu, unbekannte dem Spielabend', () => {
    expect(defaultPlaylist('chess')).toBe('denkraum');
    expect(defaultPlaylist('tinker-workshop')).toBe('denkraum');
    expect(defaultPlaylist('solitaire')).toBe('patience');
    expect(defaultPlaylist('gibt-es-nicht')).toBe('spielabend');
  });

  it('spielt im Drachenspiel und in der Schatzleiter die eigene Playlist', () => {
    expect(defaultPlaylist('drachenspiel')).toBe('drachenspiel');
    expect(playlistTracks('drachenspiel').map((item) => item.id)).toEqual(['drachenspiel-soundtrack']);
    expect(defaultPlaylist('treasure-ladder')).toBe('schatzleiter');
    expect(playlistTracks('schatzleiter').map((item) => item.id)).toEqual(['the-final-question']);
  });

  it('spielt bei einer leeren Playlist alle Stücke', () => {
    const empty = playlists.find((list) => !musicTracks.some((item) => item.playlist === list.id));
    if (empty) expect(playlistTracks(empty.id)).toEqual(musicTracks);
  });
});

describe('playableTracks', () => {
  const tracks = [track('a'), track('b'), track('c')];

  it('lässt ausgeschlossene weg', () => {
    expect(playableTracks(tracks, prefs({ excluded: ['b'] })).map((item) => item.id)).toEqual(['a', 'c']);
  });

  it('nimmt mit „Nur Sterne“ nur Sterne – ohne Sterne alle erlaubten', () => {
    expect(playableTracks(tracks, prefs({ onlyStars: true, starred: ['c'] })).map((item) => item.id)).toEqual(['c']);
    expect(playableTracks(tracks, prefs({ onlyStars: true, excluded: ['a'] })).map((item) => item.id)).toEqual(['b', 'c']);
  });
});

describe('pickTrack', () => {
  const tracks = [track('a'), track('b'), track('c')];

  it('wiederholt nicht direkt', () => {
    for (let i = 0; i < 20; i++) expect(pickTrack(tracks, prefs(), ['a'], () => i / 20)?.id).not.toBe('a');
  });

  it('spielt ein einzelnes Stück trotzdem wieder', () => {
    expect(pickTrack([track('a')], prefs(), ['a'])?.id).toBe('a');
    expect(pickTrack([], prefs(), [])).toBeNull();
  });

  it('gewichtet Sterne doppelt', () => {
    // Gewichte a=2, b=1, c=1: die erste Hälfte des Zufallsbereichs gehört a.
    expect(pickTrack(tracks, prefs({ starred: ['a'] }), [], () => 0.49)?.id).toBe('a');
    expect(pickTrack(tracks, prefs({ starred: ['a'] }), [], () => 0.51)?.id).toBe('b');
    expect(pickTrack(tracks, prefs({ starred: ['a'] }), [], () => 0.99)?.id).toBe('c');
  });
});

describe('Saisonmusik (Weihnachtsbäckerei)', () => {
  it('die Playlist gibt es, taucht aber nicht in der Auswahl für Partien auf und hat keine Spiele', () => {
    const list = seasonPlaylists.find((entry) => entry.id === 'weihnachtsbaeckerei');
    expect(list).toBeDefined();
    expect(list!.season).toBe('weihnacht');
    expect(list!.games).toEqual([]);
    expect(playlists.map((entry) => entry.id)).not.toContain('weihnachtsbaeckerei');
    expect(defaultPlaylist('brezelbach')).toBe('spielabend');
  });

  it('streng: eine leere Saisonplaylist spielt nichts, auch keinen Ersatz', () => {
    expect(seasonTracks('weihnachtsbaeckerei').every((track) => track.playlist === 'weihnachtsbaeckerei')).toBe(true);
    expect(seasonTracks('spielabend')).toEqual([]);
    expect(seasonTracks('gibt-es-nicht')).toEqual([]);
  });

  it('Weihnachtsstücke landen nie in den Stücken für Partien (auch nicht als „alle Stücke“)', () => {
    expect(musicTracks.some((track) => track.playlist === 'weihnachtsbaeckerei')).toBe(false);
    expect(playlistTracks('spielabend').some((track) => track.playlist === 'weihnachtsbaeckerei')).toBe(false);
  });

  it('Weihnachtsstücke tragen die Kennung weihnacht-<nr>-<kurztitel> (Datei = Kennung)', () => {
    for (const track of seasonTracks('weihnachtsbaeckerei')) {
      expect(track.id).toMatch(/^weihnacht-\d{2}-[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(track.file).toBe(`${track.id}.mp3`);
    }
  });
});

import { variantPlaylist } from '../src/audio/music';

describe('Musik je Zustand (#51, Eins! im Flip-Modus)', () => {
  it('die Playlists für die helle und dunkle Seite gibt es, ohne eigene Spiele', () => {
    const hell = playlists.find((p) => p.id === 'eins-hell');
    const dunkel = playlists.find((p) => p.id === 'eins-dunkel');
    expect(hell?.variant).toEqual({ game: 'uno', key: 'light' });
    expect(dunkel?.variant).toEqual({ game: 'uno', key: 'dark' });
    expect(hell?.games).toEqual([]);
    expect(defaultPlaylist('uno')).toBe('kartentisch');
  });
  it('gewählt wird die Variante nur, wenn sie schon Stücke hat', () => {
    const mit = [{ id: 'eins-dunkel-1', title: 'x', file: 'eins-dunkel-1.mp3', playlist: 'eins-dunkel' }];
    expect(variantPlaylist('uno', 'dark', mit)).toBe('eins-dunkel');
    expect(variantPlaylist('uno', 'light', mit)).toBeNull();
    expect(variantPlaylist('uno', 'dark', [])).toBeNull();
    expect(variantPlaylist('uno', null, mit)).toBeNull();
    expect(variantPlaylist('skat', 'dark', mit)).toBeNull();
  });
});

import { inPlaylist } from '../src/audio/music';

describe('Stücke in mehreren Playlists (also)', () => {
  it('jede weitere Playlist gibt es, keine ist Saisonmusik, keine doppelt', () => {
    const ids = new Set(playlists.map((list) => list.id));
    for (const item of musicTracks) {
      const also = item.also ?? [];
      expect(new Set(also).size, item.id).toBe(also.length);
      for (const id of also) {
        expect(ids.has(id), `${item.id} → ${id}`).toBe(true);
        expect(id, item.id).not.toBe(item.playlist);
      }
    }
  });
  it('ein Stück mit also läuft in seiner Heimat und in den weiteren Playlists', () => {
    const t = { ...track('wirbel'), playlist: 'kartentisch', also: ['eins-hell'] };
    expect(inPlaylist(t, 'kartentisch')).toBe(true);
    expect(inPlaylist(t, 'eins-hell')).toBe(true);
    expect(inPlaylist(t, 'eins-dunkel')).toBe(false);
    expect(variantPlaylist('uno', 'light', [t])).toBe('eins-hell');
    expect(variantPlaylist('uno', 'dark', [t])).toBeNull();
  });
});

import { LOBBY_PLAYLIST, lobbyTracks } from '../src/audio/music';

describe('Warteraum der Party-Lobby (#1399)', () => {
  it('hat Stücke und spielt streng nur sie', () => {
    expect(playlists.some((list) => list.id === LOBBY_PLAYLIST)).toBe(true);
    expect(lobbyTracks().map((track) => track.id)).toContain('before-the-buzz');
    expect(lobbyTracks().every((track) => track.playlist === LOBBY_PLAYLIST || track.also?.includes(LOBBY_PLAYLIST))).toBe(true);
    expect(lobbyTracks([])).toEqual([]);
  });
});
