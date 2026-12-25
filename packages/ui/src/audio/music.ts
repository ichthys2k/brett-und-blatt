import catalog from './music.json';

/*
 * Hintergrundmusik: Playlists je Spielfamilie, erstellt mit Suno. Die Dateien liegen
 * wie die Effekte im Klang-Repo (Ordner „musik/“) und werden erst beim Abspielen
 * geladen – immer nur das laufende und das nächste Stück.
 */

export interface MusicTrack {
  id: string;
  title: string;
  file: string;
  playlist: string;
  /** Weitere Playlists, in denen das Stück auch läuft (z. B. ein Kartentisch-Stück auch auf der hellen Seite von Eins!). Nie Saisonmusik. */
  also?: string[];
  /** Tempo in Schlägen pro Minute (40 bis 240), optional (#1585, Stufe B): Tänze der Spielfigur laufen damit im Takt. Ohne Angabe tanzt die Figur im Grundtempo. */
  bpm?: number;
}

/** Kleinstes und größtes zulässiges Tempo eines Stücks. */
export const MUSIC_BPM_RANGE: readonly [number, number] = [40, 240];

/** Gehört das Stück zu dieser Playlist (als Heimat oder über `also`)? */
export const inPlaylist = (track: Pick<MusicTrack, 'playlist' | 'also'>, playlistId: string): boolean => track.playlist === playlistId || (track.also?.includes(playlistId) ?? false);

export interface Playlist {
  id: string;
  title: string;
  /** Stimmung in wenigen Worten, z. B. „ruhig und konzentriert“. */
  mood: string;
  /** Spiele, die diese Playlist von sich aus spielen. */
  games: string[];
  /** Saisonmusik (z. B. `weihnacht`): läuft nur in dieser Jahreszeit auf der Seite von Brezelbach, nie in Spielen und nie als Ersatz. */
  season?: string;
  /** Ambiente-Musik eines Orts der 3D-Welt (z. B. `wueste`): läuft nur dort und selten (`ambience.ts`), nie in Partien. */
  place?: string;
  /**
   * Musik für einen Zustand eines Spiels (#51), z. B. die dunkle Seite von Eins! im Flip-Modus: läuft, wenn `GameUi.musicVariant`
   * diesen Schlüssel meldet. Ist die Playlist noch leer, bleibt die gewöhnliche Playlist des Spiels.
   */
  variant?: { game: string; key: string };
}

const allPlaylists = catalog.playlists as Playlist[];
const allTracks = catalog.tracks as MusicTrack[];
const seasonal = new Set(allPlaylists.filter((list) => list.season).map((list) => list.id));
const ambient = new Set(allPlaylists.filter((list) => list.place).map((list) => list.id));

/** Playlists für Partien und die Auswahl in den Einstellungen (ohne Saison- und Ortsmusik). */
export const playlists: Playlist[] = allPlaylists.filter((list) => !list.season && !list.place);
/** Stücke für Partien (ohne Saisonmusik, damit sie auch als „alle Stücke“ nie in einer Partie landet). */
export const musicTracks: MusicTrack[] = allTracks.filter((track) => !seasonal.has(track.playlist) && !ambient.has(track.playlist));
/** Saisonplaylists, z. B. die Weihnachtsbäckerei. */
export const seasonPlaylists: Playlist[] = allPlaylists.filter((list) => list.season);

/**
 * Die Stücke einer Saisonplaylist, streng: ist sie noch leer, gibt es **keine** Stücke (kein Ersatz durch andere Musik wie
 * bei `playlistTracks`), damit zur Saison nichts Fremdes läuft, solange Cornelius noch keine Lieder ausgewählt hat.
 */
export function seasonTracks(playlistId: string): MusicTrack[] {
  return allTracks.filter((track) => track.playlist === playlistId && seasonal.has(playlistId));
}

/** Die Ambiente-Stücke eines Orts der 3D-Welt, streng: ohne eigene Stücke bleibt es dort still. */
export function placeTracks(place: string): MusicTrack[] {
  const ids = new Set(allPlaylists.filter((list) => list.place === place).map((list) => list.id));
  return allTracks.filter((track) => ids.has(track.playlist));
}

/** Playlist der Party-Lobby auf dem Beamer (#1399). */
export const LOBBY_PLAYLIST = 'warteraum';

/** Stücke des Warteraums, streng wie bei der Saisonmusik: ohne eigene Stücke läuft in der Lobby nichts. */
export function lobbyTracks(tracks: readonly MusicTrack[] = musicTracks): MusicTrack[] {
  return tracks.filter((track) => inPlaylist(track, LOBBY_PLAYLIST));
}

/** Ohne eigene Zuordnung spielt ein neues Spiel den Spielabend. */
const FALLBACK_PLAYLIST = 'spielabend';

export function defaultPlaylist(gameId: string): string {
  return playlists.find((list) => list.games.includes(gameId))?.id ?? FALLBACK_PLAYLIST;
}

/** Die Playlist für einen Zustand des Spiels (#51) – nur, wenn es sie gibt und sie schon Stücke hat; sonst `null`. */
export function variantPlaylist(gameId: string, key: string | null | undefined, tracks: readonly MusicTrack[] = musicTracks): string | null {
  if (!key) return null;
  const list = playlists.find((p) => p.variant?.game === gameId && p.variant.key === key);
  return list && tracks.some((track) => inPlaylist(track, list.id)) ? list.id : null;
}

/** Die Stücke einer Playlist – ist sie noch leer, alle Stücke, damit trotzdem Musik läuft. */
export function playlistTracks(playlistId: string): MusicTrack[] {
  const own = musicTracks.filter((track) => inPlaylist(track, playlistId));
  return own.length > 0 ? own : musicTracks;
}

export interface MusicPrefs {
  /** Mit Stern markierte Stücke laufen doppelt so oft. */
  starred: string[];
  /** Ausgeschlossene Stücke laufen nie. */
  excluded: string[];
  /** Nur Stücke mit Stern – solange es in der Auswahl welche gibt. */
  onlyStars: boolean;
}

export const DEFAULT_MUSIC_PREFS: MusicPrefs = { starred: [], excluded: [], onlyStars: false };

/** Was aus einer Auswahl laufen darf. */
export function playableTracks(tracks: MusicTrack[], prefs: MusicPrefs): MusicTrack[] {
  const allowed = tracks.filter((track) => !prefs.excluded.includes(track.id));
  if (!prefs.onlyStars) return allowed;
  const starred = allowed.filter((track) => prefs.starred.includes(track.id));
  return starred.length > 0 ? starred : allowed;
}

/** Zufälliges nächstes Stück: keine direkte Wiederholung, Sterne doppelt gewichtet. */
export function pickTrack(candidates: MusicTrack[], prefs: MusicPrefs, avoid: string[], random: () => number = Math.random): MusicTrack | null {
  const fresh = candidates.filter((track) => !avoid.includes(track.id));
  const pool = fresh.length > 0 ? fresh : candidates;
  const weights = pool.map((track) => (prefs.starred.includes(track.id) ? 2 : 1));
  let roll = random() * weights.reduce((sum, weight) => sum + weight, 0);
  for (const [i, track] of pool.entries()) {
    roll -= weights[i] as number;
    if (roll < 0) return track;
  }
  return pool.at(-1) ?? null;
}

const CROSSFADE_S = 2;
/** So viele Sekunden vor dem Ende wird das nächste Stück geladen. */
const PREPARE_S = 30;

interface Deck {
  element: HTMLAudioElement;
  gain: GainNode;
  track: MusicTrack | null;
  /** Das Ende ist eingeleitet – das nächste Stück blendet schon ein. */
  ending: boolean;
  /** Einmal in einer Berührung abgespielt; erst dann darf iOS ohne Berührung abspielen. */
  unlocked: boolean;
}

/** So lange bleibt ein nicht ladbares Stück außen vor. */
const RETRY_MS = 3 * 60_000;

/**
 * Spielt Musik mit Überblenden über zwei Abspieler, die abwechselnd laufen. Der Ton geht
 * durch Web Audio (sonst ließe sich die Lautstärke auf iPhones nicht einstellen); die
 * Dateien werden ganz geladen und als Blob abgespielt, so landen sie im Offline-Speicher.
 */
export class MusicPlayer {
  private decks: Deck[] = [];
  private active = 0;
  private master: GainNode | null = null;
  private volume = 0;
  private ducked = false;
  private hidden = false;
  private selection: { tracks: MusicTrack[]; prefs: MusicPrefs } | null = null;
  /** Zuletzt gespielte Stücke, damit sich nichts direkt wiederholt. */
  private recent: string[] = [];
  /** Stücke, die nicht geladen werden konnten, mit Zeitpunkt: nach einer Weile wird es wieder versucht. */
  private failed = new Map<string, number>();
  private loads = new Map<string, Promise<string | null>>();
  private upcoming: MusicTrack | null = null;
  /** Nur ein Stück spielen, ohne Überblenden ins nächste und ohne Vorladen; danach der Rückruf. */
  private once: (() => void) | null = null;
  /** Jeder Wechsel bekommt eine Nummer; ein überholter Ladevorgang verwirft sein Ergebnis. */
  private token = 0;
  private listeners = new Set<() => void>();

  /**
   * @param baseUrl Ordner mit den Stücken, z. B. „/klaenge/musik/“.
   * @param getContext Der gemeinsame AudioContext der Effekte.
   */
  constructor(
    private readonly baseUrl: string,
    private readonly getContext: () => AudioContext | null,
  ) {}

  /** Das laufende Stück oder null. */
  get current(): MusicTrack | null {
    return this.decks[this.active]?.track ?? null;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Aus einer Berührung aufrufen: schaltet die Abspieler frei (iOS) und startet ausstehende Musik. */
  unlock(): void {
    if (!this.ensureGraph()) return;
    for (const deck of this.decks) {
      if (deck.unlocked || deck.track) continue;
      deck.element.src = SILENCE;
      deck.element
        .play()
        .then(() => {
          deck.unlocked = true;
          if (!deck.track) deck.element.pause();
        })
        .catch(() => {});
    }
    this.kick();
  }

  /** 0 hält die Musik an, ohne die Auswahl zu vergessen. */
  setVolume(volume: number): void {
    const was = this.volume;
    this.volume = Math.max(0, Math.min(1, volume));
    this.applyGain(0);
    if (this.volume === 0 && was > 0) this.halt();
    else if (this.volume > 0 && was === 0) this.kick();
  }

  /** Senkt die Musik auf 10 % (Vorleser spricht) und blendet sie danach wieder auf. */
  setDucked(ducked: boolean): void {
    if (this.ducked === ducked) return;
    this.ducked = ducked;
    this.applyGain(ducked ? 0.15 : 0.4);
  }

  private applyGain(seconds: number): void {
    if (!this.master) return;
    const target = this.volume * (this.ducked ? 0.1 : 1);
    const param = this.master.gain;
    const context = this.getContext();
    if (!context || seconds === 0) {
      param.value = target;
      return;
    }
    const now = context.currentTime;
    param.cancelScheduledValues(now);
    param.setValueAtTime(param.value, now);
    param.linearRampToValueAtTime(target, now + seconds);
  }

  /** Wenn die Seite verborgen ist (Handy gesperrt, anderer Tab), pausiert die Musik. */
  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    if (hidden) for (const deck of this.decks) deck.element.pause();
    else this.kick();
  }

  /** Musik aus dieser Auswahl. Passt das laufende Stück noch, läuft es weiter. */
  play(tracks: MusicTrack[], prefs: MusicPrefs): void {
    this.once = null;
    this.selection = { tracks, prefs };
    const candidates = this.candidates();
    if (this.upcoming && !candidates.some((track) => track.id === this.upcoming?.id)) this.upcoming = null;
    const current = this.current;
    if (current && !candidates.some((track) => track.id === current.id)) void this.advance();
    else this.kick();
  }

  /** Spielt genau ein Stück aus dieser Auswahl und meldet dann `onEnd` (auch wenn sich keines laden lässt). */
  playOnce(tracks: MusicTrack[], prefs: MusicPrefs, onEnd: () => void): void {
    this.once = onEnd;
    this.selection = { tracks, prefs };
    this.upcoming = null;
    void this.advance();
  }

  private finishOnce(): void {
    const onEnd = this.once;
    this.once = null;
    this.stop();
    onEnd?.();
  }

  /** Sofort zum nächsten Stück (oder zu einem bestimmten) überblenden. */
  next(track?: MusicTrack): void {
    if (!this.selection) return;
    void this.advance(track);
  }

  /** Blendet aus und vergisst die Auswahl, z. B. beim Verlassen einer Partie. */
  stop(fadeSeconds?: number): void {
    this.once = null;
    this.selection = null;
    this.upcoming = null;
    this.halt(fadeSeconds);
  }

  private candidates(): MusicTrack[] {
    if (!this.selection) return [];
    return playableTracks(this.selection.tracks, this.selection.prefs).filter((track) => Date.now() - (this.failed.get(track.file) ?? -Infinity) >= RETRY_MS);
  }

  private canPlay(): boolean {
    return this.selection !== null && this.volume > 0 && !this.hidden && this.getContext()?.state === 'running';
  }

  /** Startet oder setzt fort, sobald alles bereit ist. */
  private kick(): void {
    if (!this.canPlay() || !this.ensureGraph()) return;
    const deck = this.decks[this.active] as Deck;
    if (deck.track) void deck.element.play().catch(() => {});
    else void this.advance();
  }

  private async advance(chosen?: MusicTrack): Promise<void> {
    if (!this.selection || !this.ensureGraph()) return;
    const token = ++this.token;
    const track = chosen ?? this.choose();
    if (!track) return this.once ? this.finishOnce() : this.halt();
    const url = await this.load(track);
    if (token !== this.token || !this.canPlay()) return;
    if (!url) {
      // Fehlt die Datei (z. B. ohne Klang-Repo gebaut), das nächste versuchen – bis keins mehr übrig ist.
      this.failed.set(track.file, Date.now());
      return this.advance();
    }
    const context = this.getContext() as AudioContext;
    const from = this.decks[this.active] as Deck;
    const toIndex = 1 - this.active;
    const to = this.decks[toIndex] as Deck;
    if (from.track) this.fadeOut(from, CROSSFADE_S);
    to.track = track;
    to.ending = false;
    to.element.src = url;
    to.element.currentTime = 0;
    const now = context.currentTime;
    to.gain.gain.cancelScheduledValues(now);
    to.gain.gain.setValueAtTime(0, now);
    to.gain.gain.linearRampToValueAtTime(1, now + (from.track ? CROSSFADE_S : 0.5));
    this.active = toIndex;
    this.recent = [track.id, ...this.recent.filter((id) => id !== track.id)].slice(0, 2);
    this.upcoming = null;
    this.emit();
    try {
      await to.element.play();
      to.unlocked = true;
    } catch {
      // Ohne Berührung verweigert – unlock() startet es später.
    }
    this.release();
  }

  /** Das nächste Stück: das schon vorbereitete, wenn es noch passt. */
  private choose(): MusicTrack | null {
    const candidates = this.candidates();
    if (this.upcoming && candidates.some((track) => track.id === this.upcoming?.id)) return this.upcoming;
    return pickTrack(candidates, this.selection?.prefs ?? DEFAULT_MUSIC_PREFS, this.recent.slice(0, candidates.length > 2 ? 2 : 1));
  }

  /** Lädt das nächste Stück kurz vor dem Ende des laufenden, damit das Überblenden pünktlich klappt. */
  private prepareNext(): void {
    const candidates = this.candidates().filter((track) => track.id !== this.current?.id);
    this.upcoming = pickTrack(candidates, this.selection?.prefs ?? DEFAULT_MUSIC_PREFS, this.recent);
    if (this.upcoming) void this.load(this.upcoming);
  }

  private load(track: MusicTrack): Promise<string | null> {
    let promise = this.loads.get(track.file);
    if (!promise) {
      promise = fetch(this.baseUrl + track.file)
        .then((response) => (response.ok ? response.blob() : Promise.reject(new Error(String(response.status)))))
        .then((blob) => URL.createObjectURL(blob))
        .catch(() => {
          // Nicht merken: der nächste Versuch lädt neu.
          this.loads.delete(track.file);
          return null;
        });
      this.loads.set(track.file, promise);
    }
    return promise;
  }

  /** Gibt geladene Stücke frei, die weder laufen noch als Nächstes dran sind. */
  private release(): void {
    const keep = new Set([...this.decks.map((deck) => deck.track?.file), this.upcoming?.file]);
    for (const [file, promise] of this.loads) {
      if (keep.has(file)) continue;
      this.loads.delete(file);
      void promise.then((url) => url && URL.revokeObjectURL(url));
    }
  }

  private halt(fadeSeconds = 0.8): void {
    this.token++;
    for (const deck of this.decks) if (deck.track) this.fadeOut(deck, fadeSeconds);
    this.emit();
  }

  private fadeOut(deck: Deck, seconds: number): void {
    const context = this.getContext();
    const track = deck.track;
    deck.track = null;
    deck.ending = false;
    if (!context || !track) return;
    const now = context.currentTime;
    deck.gain.gain.cancelScheduledValues(now);
    deck.gain.gain.setValueAtTime(deck.gain.gain.value, now);
    deck.gain.gain.linearRampToValueAtTime(0, now + seconds);
    window.setTimeout(() => {
      if (deck.track) return;
      deck.element.pause();
      this.release();
    }, seconds * 1000 + 100);
  }

  private ensureGraph(): boolean {
    if (this.master) return true;
    const context = this.getContext();
    if (!context || typeof Audio === 'undefined') return false;
    this.master = context.createGain();
    this.master.gain.value = this.volume * (this.ducked ? 0.1 : 1);
    this.master.connect(context.destination);
    for (let i = 0; i < 2; i++) {
      const element = new Audio();
      element.preload = 'auto';
      const gain = context.createGain();
      gain.gain.value = 0;
      context.createMediaElementSource(element).connect(gain).connect(this.master);
      const deck: Deck = { element, gain, track: null, ending: false, unlocked: false };
      const isActive = () => this.decks[this.active] === deck && deck.track !== null;
      element.addEventListener('timeupdate', () => {
        if (this.once || !isActive() || deck.ending || !Number.isFinite(element.duration)) return;
        const left = element.duration - element.currentTime;
        // Das nächste Stück erst gegen Ende laden: Wer kurz spielt, lädt nur eines.
        if (left <= PREPARE_S && !this.upcoming) this.prepareNext();
        if (left > CROSSFADE_S) return;
        deck.ending = true;
        void this.advance();
      });
      element.addEventListener('ended', () => {
        if (!isActive() || deck.ending) return;
        if (this.once) this.finishOnce();
        else void this.advance();
      });
      element.addEventListener('error', () => {
        if (!isActive() || !deck.track) return;
        this.failed.set(deck.track.file, Date.now());
        void this.advance();
      });
      this.decks.push(deck);
    }
    context.addEventListener('statechange', () => this.kick());
    return true;
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
  }
}

/** Eine Zehntelsekunde Stille als WAV – zum Freischalten der Abspieler auf iOS. */
const SILENCE = (() => {
  const samples = 800;
  const bytes = new Uint8Array(44 + samples * 2);
  const view = new DataView(bytes.buffer);
  const text = (offset: number, value: string) => [...value].forEach((char, i) => view.setUint8(offset + i, char.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, 36 + samples * 2, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 8000, true);
  view.setUint32(28, 16000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, samples * 2, true);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `data:audio/wav;base64,${btoa(binary)}`;
})();
