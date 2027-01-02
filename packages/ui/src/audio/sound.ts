import type { GameEvent } from '@brett-und-blatt/engine';
import catalog from './catalog.json';

/*
 * Klänge für alle Spiele. Die Spiele nennen nur Klangnamen (z. B. „stein-setzen“);
 * welche Datei dahintersteht, regelt der Katalog. Die Dateien selbst liegen nicht im
 * öffentlichen Repo (siehe docs/KONZEPT.md, Abschnitt „Klänge“) – fehlen sie, bleibt
 * die App einfach stumm.
 */

export type SoundName = keyof typeof catalog;

export interface SoundSpec {
  file: string;
  /** Ausschnitt der Datei in Sekunden. */
  start?: number;
  end?: number;
  /** Angleichung der Lautheit, 1 = unverändert. */
  gain?: number;
  /** Abspielgeschwindigkeit (und damit Tonhöhe), 1 = unverändert. */
  rate?: number;
}

export const soundCatalog: Record<SoundName, SoundSpec> = catalog;

/** Alle Dateien, die der Katalog braucht – ohne Doppelte. */
export const soundFiles: string[] = [...new Set(Object.values(soundCatalog).map((spec) => spec.file))].sort();

/** Wie ein Spiel seine Ereignisse vertont: Ereignistyp → Klangname, oder eine Funktion für Feinheiten. */
export type SoundMap = Record<string, SoundName | ((event: GameEvent, context: SoundContext) => SoundName | SoundName[] | null)>;

/** Wer an diesem Gerät spielt: `local` sind die Plätze der Menschen (leer beim Zuschauen), damit ein Spiel „du hast gewonnen“ vertonen kann. */
export interface SoundContext {
  local: readonly number[];
}

/** Die Klänge zu den Ereignissen eines Zugs, in Reihenfolge und ohne Doppelte. */
export function soundsForEvents(events: GameEvent[], map: SoundMap | undefined, context: SoundContext = { local: [] }): SoundName[] {
  if (!map) return [];
  const names: SoundName[] = [];
  for (const event of events) {
    const entry = map[event.type];
    const found = typeof entry === 'function' ? entry(event, context) : entry;
    for (const name of Array.isArray(found) ? found : found ? [found] : []) if (!names.includes(name)) names.push(name);
  }
  return names;
}

/** Klänge, die jede Partie braucht: Ende, Zugbeginn und Zeit. */
const TABLE_SOUNDS: readonly SoundName[] = ['sieg', 'niederlage', 'unentschieden', 'dein-zug', 'zeit-knapp', 'zeit-um'];

/**
 * Was eine Partie vorab lädt: die Klänge jedes Tischs und die fest zugeordneten des Spiels. Was eine Funktion erst zum Ereignis
 * auswählt, kommt beim ersten Mal. Der ganze Katalog (rund 240 Dateien) verstopfte langsame Leitungen, sodass Bilder ausblieben.
 */
export function soundsToPreload(map: SoundMap | undefined): SoundName[] {
  const own = Object.values(map ?? {}).filter((entry) => typeof entry === 'string');
  return [...new Set([...TABLE_SOUNDS, ...own])];
}

/** Vibrationsmuster in Millisekunden (Vibrieren, Pause, …), z. B. `[75, 35, 110]`. */
export type HapticPattern = readonly number[];

/** Spielspezifische Vibrationsmuster: Ereignistyp → Muster oder Funktion für Feinheiten (z. B. je Karte/Zauber). */
export type HapticMap = Record<string, HapticPattern | ((event: GameEvent) => HapticPattern | null)>;

/** Die spielspezifischen Vibrationsmuster zu den Ereignissen eines Zugs, in Reihenfolge. */
export function hapticsForEvents(events: GameEvent[], map: HapticMap | undefined): HapticPattern[] {
  if (!map) return [];
  const patterns: HapticPattern[] = [];
  for (const event of events) {
    const entry = map[event.type];
    const found = typeof entry === 'function' ? entry(event) : entry;
    if (found && found.length > 0) patterns.push(found);
  }
  return patterns;
}

/**
 * Nur die Ereignisse, die zu den eigenen Plätzen gehören (oder zu keinem bestimmten Platz).
 * Für Spiele, in denen alle gleichzeitig und unabhängig spielen: Was andere tun, soll man nicht hören (#116).
 */
export function eventsOfSeats(events: GameEvent[], seats: readonly number[]): GameEvent[] {
  return events.filter((event) => typeof event.seat !== 'number' || seats.includes(event.seat));
}

/** Länge eines Klangs in Sekunden (ohne Ausschnitt nicht bekannt, dann 0,3 s). */
export function soundDuration(name: SoundName): number {
  const spec = soundCatalog[name];
  return spec.end === undefined ? 0.3 : (spec.end - (spec.start ?? 0)) / (spec.rate ?? 1);
}

/** Vorlesen des Lernstoffs (#1444): aus, nur auf Knopfdruck oder automatisch. */
export type SpeechMode = 'off' | 'button' | 'auto';

export interface SoundSettings {
  /** Soundeffekte aus; die Lautstärke bleibt für später erhalten. */
  effectsOff: boolean;
  /** Musik aus; es wird dann auch nichts geladen. */
  musicOff: boolean;
  /** Lautstärke der Effekte, 0 bis 1. */
  effects: number;
  /** Lautstärke der Musik, 0 bis 1 (spielt der MusicPlayer). */
  music: number;
  /** Merkt, dass `music` schon zum Grundwert 25 % passt; ohne ihn gilt ein gespeicherter alter Grundwert (40 %) nicht als eigene Wahl. */
  musicBase?: typeof MUSIC_BASE;
  /** Ob in Online-Partien auch als Mitspieler (nicht Raumleitung) Musik laufen soll. */
  clientMusic?: boolean;
  /** Wie viel die Figuren des Märchenstammtischs reden (#1069). */
  chatter?: 'chatty' | 'sometimes' | 'quiet';
  /** Ob die Figuren ihre Zeilen auch sprechen (sonst nur Sprechblasen). */
  chatterVoices?: boolean;
  /** Ruhiger Tisch des Märchenstammtischs: die nächste Hand ohne „Tippen zum Geben“ (Standard: aus). */
  chatterAutoDeal?: boolean;
  /** Vorlesen des Lernstoffs (#1444). */
  speechMode?: SpeechMode;
  /** Lautstärke der Vorlesestimme, 0 bis 1 (#1444). */
  speechVolume?: number;
  /** Stimme der eigenen Figur in den Geschichten: weiblich oder männlich. */
  playerVoice?: 'w' | 'm';
  /** Ansager der 3D-Spiele aus. */
  announcerOff?: boolean;
  /** Lautstärke des Ansagers, 0 bis 1; die Effekte-Lautstärke gilt zusätzlich. */
  announcerVolume?: number;
  /** Wie der Ansager spricht: sachlich (Standard) oder frech. */
  announcerStyle?: 'normal' | 'frech';
}

/** Grundwert der Musik in Prozent: Lauter wird sie nur, wenn man den Regler selbst verstellt. */
export const MUSIC_BASE = 25;
/** Früherer Grundwert; er wurde beim Ändern anderer Ton-Einstellungen mitgespeichert. */
const OLD_DEFAULT_MUSIC = 0.4;

export const DEFAULT_SOUND_SETTINGS: SoundSettings = { effectsOff: false, musicOff: false, effects: 0.7, music: MUSIC_BASE / 100, musicBase: MUSIC_BASE, clientMusic: false, chatter: 'sometimes', chatterVoices: true, chatterAutoDeal: false, speechMode: 'button', speechVolume: 0.9, playerVoice: 'w', announcerOff: false, announcerVolume: 1, announcerStyle: 'normal' };

/** Liest gespeicherte Einstellungen; das frühere gemeinsame `muted` schaltet beides aus. */
export function soundSettingsFrom(saved: Partial<SoundSettings> & { muted?: unknown }): SoundSettings {
  const wasMuted = saved.muted === true;
  const untouched = saved.musicBase !== MUSIC_BASE && saved.music === OLD_DEFAULT_MUSIC;
  return {
    effectsOff: typeof saved.effectsOff === 'boolean' ? saved.effectsOff : wasMuted,
    musicOff: typeof saved.musicOff === 'boolean' ? saved.musicOff : wasMuted,
    effects: typeof saved.effects === 'number' ? saved.effects : DEFAULT_SOUND_SETTINGS.effects,
    music: typeof saved.music === 'number' && !untouched ? saved.music : DEFAULT_SOUND_SETTINGS.music,
    musicBase: MUSIC_BASE,
    clientMusic: typeof saved.clientMusic === 'boolean' ? saved.clientMusic : (DEFAULT_SOUND_SETTINGS.clientMusic ?? false),
    chatterVoices: typeof saved.chatterVoices === 'boolean' ? saved.chatterVoices : true,
    chatterAutoDeal: typeof saved.chatterAutoDeal === 'boolean' ? saved.chatterAutoDeal : false,
    chatter: saved.chatter === 'chatty' || saved.chatter === 'quiet' || saved.chatter === 'sometimes' ? saved.chatter : 'sometimes',
    speechMode: saved.speechMode === 'off' || saved.speechMode === 'auto' || saved.speechMode === 'button' ? saved.speechMode : DEFAULT_SOUND_SETTINGS.speechMode,
    playerVoice: saved.playerVoice === 'm' ? 'm' : 'w',
    speechVolume: typeof saved.speechVolume === 'number' ? Math.max(0, Math.min(1, saved.speechVolume)) : (DEFAULT_SOUND_SETTINGS.speechVolume ?? 0.9),
    announcerOff: saved.announcerOff === true,
    announcerVolume: typeof saved.announcerVolume === 'number' ? Math.max(0, Math.min(1, saved.announcerVolume)) : 1,
    announcerStyle: saved.announcerStyle === 'frech' ? 'frech' : 'normal',
  };
}

const FADE_S = 0.03;
/** Lädt ein Klang länger als das, gehört er nicht mehr zum Ereignis und bleibt aus. */
const MAX_LATE_S = 1.5;
/** Zeitkonstante, mit der eine Schleife lauter, leiser und still wird. */
const LOOP_FADE_S = 0.15;
/** MP3 hat an den Enden etwas Stille; so viel fällt bei Schleifen weg, und so lang blenden Ende und Anfang ineinander. */
const LOOP_TRIM_S = 0.05;
const LOOP_SEAM_S = 0.5;

/** Schneidet `trim` Werte an beiden Enden ab und blendet die letzten `seam` in die ersten, damit die Schleife ohne Knacken läuft. */
export function seamlessLoop(data: Float32Array, trim: number, seam: number): Float32Array<ArrayBuffer> {
  const length = data.length - 2 * trim - seam;
  // Zu kurz zum Blenden: unverändert.
  if (length < seam) return new Float32Array(data);
  const out = new Float32Array(data.subarray(trim, trim + length));
  for (let i = 0; i < seam; i += 1) {
    const k = i / seam;
    out[i] = data[trim + i]! * Math.sqrt(k) + data[trim + length + i]! * Math.sqrt(1 - k);
  }
  return out;
}

/** Laufende (oder noch ladende) Schleife. */
interface Loop {
  level: number;
  playing: { source: AudioBufferSourceNode; gain: GainNode } | null;
}

/** So viele dekodierte Klänge bleiben im Speicher. */
const MAX_BUFFERS = 96;
/** Wartezeit nach einem gescheiterten Laden. */
const RETRY_MS = 30_000;

/** Spielt Klänge über Web Audio ab. Eine Instanz für die ganze App. */
export class SoundPlayer {
  private static sharedContext: AudioContext | null = null;
  private static sharedSettings: SoundSettings = DEFAULT_SOUND_SETTINGS;
  private static instances = new Set<SoundPlayer>();

  private output: GainNode | null = null;
  private buffers = new Map<string, Promise<AudioBuffer | null>>();
  private loopBuffers = new Map<string, Promise<AudioBuffer | null>>();
  private loops = new Map<SoundName, Loop>();

  /** @param baseUrl Ordner mit den Dateien, z. B. „/klaenge/“. */
  constructor(private readonly baseUrl: string) {
    SoundPlayer.instances.add(this);
  }

  /** Browser erlauben Ton erst nach einer Berührung oder einem Tastendruck. */
  unlock(): void {
    const context = this.ensureContext();
    if (context && context.state !== 'running') void context.resume().catch(() => {});
  }

  /** Der gemeinsame AudioContext, auch für die Musik. */
  audioContext(): AudioContext | null {
    return this.ensureContext();
  }

  setSettings(settings: SoundSettings): void {
    SoundPlayer.sharedSettings = settings;
    for (const inst of SoundPlayer.instances) {
      if (inst.output) inst.output.gain.value = inst.volume();
    }
  }

  /** Lädt und dekodiert Klänge vorab, damit der erste nicht verzögert kommt. */
  preload(names: Iterable<SoundName>): void {
    for (const name of names) void this.buffer(soundCatalog[name].file);
  }

  /**
   * @param volume Anteil an der eingestellten Lautstärke, z. B. leiser für Züge der Gegner.
   * @param delay Verzögerung in Sekunden, um mehrere Klänge nacheinander zu spielen.
   * @param rate Zusätzlicher Faktor auf Tempo und damit Tonhöhe, z. B. für eine ansteigende Folge.
   * @param pan Richtung im Stereobild, -1 (links) bis 1 (rechts).
   * @param signal Bricht den Klang ab, auch einen noch nicht begonnenen (z. B. beim Verlassen der Seite).
   */
  play(name: SoundName, { volume = 1, delay = 0, rate = 1, pan = 0, signal }: { volume?: number; delay?: number; rate?: number; pan?: number; signal?: AbortSignal | undefined } = {}): void {
    if (this.volume() === 0 || signal?.aborted) return;
    const context = this.ensureContext();
    // Vor der ersten Berührung nichts aufstauen, sonst kommt später alles auf einmal.
    if (!context || context.state !== 'running') return;
    const spec = soundCatalog[name];
    const asked = context.currentTime;
    void this.buffer(spec.file).then((buffer) => {
      if (!buffer || !this.output || signal?.aborted || context.currentTime - asked > MAX_LATE_S) return;
      const source = context.createBufferSource();
      source.buffer = buffer;
      // Etwas Abwechslung, damit zehn Steine hintereinander nicht mechanisch klingen.
      source.playbackRate.value = (spec.rate ?? 1) * rate * (0.97 + Math.random() * 0.06);
      const gain = context.createGain();
      let out: AudioNode = this.output;
      if (pan && typeof context.createStereoPanner === 'function') {
        const panner = context.createStereoPanner();
        panner.pan.value = Math.max(-1, Math.min(1, pan));
        panner.connect(this.output);
        out = panner;
      }
      source.connect(gain).connect(out);
      signal?.addEventListener('abort', () => source.stop(), { once: true });
      const offset = spec.start ?? 0;
      const length = Math.max(FADE_S, (spec.end ?? buffer.duration) - offset);
      const at = context.currentTime + delay;
      const end = at + length / source.playbackRate.value;
      const level = (spec.gain ?? 1) * volume;
      gain.gain.setValueAtTime(level, at);
      gain.gain.setValueAtTime(level, Math.max(at, end - FADE_S));
      gain.gain.linearRampToValueAtTime(0, end);
      source.start(at, offset, length);
      source.stop(end + 0.05);
    });
  }

  /**
   * Dauerklang (Sturm, Lagerfeuer, Kufen): läuft als Schleife, solange die Lautstärke über 0 liegt, je Name höchstens einmal. Zum
   * Nachführen immer wieder aufrufen; 0 blendet aus und beendet. Geladen wird erst beim ersten Ton. Wer eine Schleife startet, muss
   * sie beim Verlassen und bei verborgenem Reiter selbst auf 0 setzen.
   */
  setLoop(name: SoundName, volume: number): void {
    // Sind die Effekte aus, endet die Schleife ganz; der nächste Aufruf nach dem Einschalten startet sie wieder.
    const level = this.volume() === 0 ? 0 : Math.max(0, Math.min(1, volume)) * (soundCatalog[name].gain ?? 1);
    const loop = this.loops.get(name);
    if (loop) {
      if (level > 0 && Math.abs(level - loop.level) < 0.005) return;
      loop.level = level;
      if (level === 0) this.loops.delete(name);
      if (!loop.playing) return;
      const { source, gain } = loop.playing;
      gain.gain.setTargetAtTime(level, gain.context.currentTime, LOOP_FADE_S);
      if (level === 0) source.stop(gain.context.currentTime + LOOP_FADE_S * 6);
      return;
    }
    if (level === 0) return;
    const context = this.ensureContext();
    if (!context || context.state !== 'running') return;
    const next: Loop = { level, playing: null };
    this.loops.set(name, next);
    void this.loopBuffer(soundCatalog[name].file, context).then((buffer) => {
      // Inzwischen beendet (oder neu begonnen): nichts mehr starten.
      if (!buffer || !this.output || this.loops.get(name) !== next) return;
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const gain = context.createGain();
      gain.gain.value = 0;
      gain.gain.setTargetAtTime(next.level, context.currentTime, LOOP_FADE_S);
      source.connect(gain).connect(this.output);
      source.start();
      next.playing = { source, gain };
    });
  }

  /**
   * Spielt eine beliebige Audiodatei ab (z. B. Tier-Sounds für das Drachenspiel).
   * @param file Relativer Pfad unter baseUrl, z. B. „tiere/drache/01_Der Drache.mp3“.
   * @param volume Anteil an der eingestellten Lautstärke.
   * @param delay Verzögerung in Sekunden.
   * @returns Länge des abgespielten Ausschnitts in Sekunden, 0 wenn nichts kam.
   */
  async playFile(
    file: string,
    { volume = 1, delay = 0, gain = 1, rate = 1, onStart }: { volume?: number; delay?: number; gain?: number; rate?: number; onStart?: (samples: Float32Array, sampleRate: number) => void } = {},
  ): Promise<number> {
    if (this.volume() === 0) return 0;
    const context = this.ensureContext();
    if (!context || context.state !== 'running') return 0;
    const buffer = await this.buffer(file);
    if (!buffer || !this.output) return 0;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const gainNode = context.createGain();
    source.connect(gainNode).connect(this.output);
    const length = buffer.duration;
    const at = context.currentTime + delay;
    const end = at + length / source.playbackRate.value;
    const level = gain * volume;
    gainNode.gain.setValueAtTime(level, at);
    gainNode.gain.setValueAtTime(level, Math.max(at, end - FADE_S));
    gainNode.gain.linearRampToValueAtTime(0, end);
    source.start(at, 0, length);
    source.stop(end + 0.05);
    onStart?.(buffer.getChannelData(0), buffer.sampleRate);
    return length / source.playbackRate.value;
  }

  /**
   * Ausgang für erzeugte Töne (Notenbilder und Hörfragen, #2006): derselbe Regler wie die Klänge. Null, wenn die Effekte aus sind oder der
   * Browser keinen Ton kann. Nur aus einer Berührung heraus aufrufen, sonst bleibt der Ton gesperrt.
   */
  async toneOutput(): Promise<{ context: AudioContext; output: GainNode } | null> {
    if (this.volume() === 0) return null;
    const context = this.ensureContext();
    if (!context) return null;
    if (context.state !== 'running') await context.resume().catch(() => {});
    return this.output && context.state === 'running' ? { context, output: this.output } : null;
  }

  private volume(): number {
    return SoundPlayer.sharedSettings.effectsOff ? 0 : Math.max(0, Math.min(1, SoundPlayer.sharedSettings.effects));
  }

  private ensureContext(): AudioContext | null {
    if (SoundPlayer.sharedContext) {
      if (!this.output) {
        this.output = SoundPlayer.sharedContext.createGain();
        this.output.gain.value = this.volume();
        this.output.connect(SoundPlayer.sharedContext.destination);
      }
      return SoundPlayer.sharedContext;
    }
    if (typeof AudioContext === 'undefined') return null;
    SoundPlayer.sharedContext = new AudioContext();
    this.output = SoundPlayer.sharedContext.createGain();
    this.output.gain.value = this.volume();
    this.output.connect(SoundPlayer.sharedContext.destination);
    return SoundPlayer.sharedContext;
  }

  private buffer(file: string): Promise<AudioBuffer | null> {
    let promise = this.buffers.get(file);
    if (promise) this.buffers.delete(file);
    else {
      const context = this.ensureContext();
      promise = context ? this.load(file, context) : Promise.resolve(null);
      this.forgetOnFailure(this.buffers, file, promise);
    }
    // Zuletzt benutzt steht hinten; über der Obergrenze fällt der am längsten ungenutzte Klang weg.
    this.buffers.set(file, promise);
    while (this.buffers.size > MAX_BUFFERS) this.buffers.delete(this.buffers.keys().next().value!);
    return promise;
  }

  private loopBuffer(file: string, context: AudioContext): Promise<AudioBuffer | null> {
    let promise = this.loopBuffers.get(file);
    if (!promise) {
      promise = this.load(file, context).then((raw) => {
        if (!raw) return null;
        const parts = Array.from({ length: raw.numberOfChannels }, (_, c) => seamlessLoop(raw.getChannelData(c), Math.round(LOOP_TRIM_S * raw.sampleRate), Math.round(LOOP_SEAM_S * raw.sampleRate)));
        const buffer = context.createBuffer(parts.length, parts[0]!.length, raw.sampleRate);
        parts.forEach((part, c) => buffer.copyToChannel(part, c));
        return buffer;
      });
      this.loopBuffers.set(file, promise);
      this.forgetOnFailure(this.loopBuffers, file, promise);
    }
    return promise;
  }

  /** Ein gescheitertes Laden gilt nur eine Weile; danach wird die Datei neu geholt. */
  private forgetOnFailure(cache: Map<string, Promise<AudioBuffer | null>>, file: string, promise: Promise<AudioBuffer | null>): void {
    void promise.then((buffer) => {
      if (buffer) return;
      setTimeout(() => {
        if (cache.get(file) === promise) cache.delete(file);
      }, RETRY_MS);
    });
  }

  private load(file: string, context: AudioContext): Promise<AudioBuffer | null> {
    return (
      fetch(encodeURI(`${this.baseUrl}${file}`))
        .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error(String(response.status)))))
        .then((data) => context.decodeAudioData(data))
        // Fehlt die Datei (z. B. beim Bauen ohne Klang-Repo), bleibt es still.
        .catch(() => null)
    );
  }
}
