/**
 * Klänge der VR-App (#349): wenige Effekte aus dem Katalog der Web-App, abgespielt über Web Audio.
 * Fehlen die Dateien (Build ohne das private Klang-Repo), bleibt alles still.
 */
import type { GameMessage } from '@brett-und-blatt/online';
import catalog from '../../../packages/ui/src/audio/catalog.json';
import { XR_AMBIENT, type XrAmbientName, type XrSoundName } from './sound-names';

interface Spec {
  file: string;
  start?: number;
  end?: number;
  gain?: number;
}

type GameEvent = GameMessage['events'][number];

const STORE = 'brett-und-blatt-xr-ton';
let volume = readVolume();
let context: AudioContext | null = null;
const buffers = new Map<string, Promise<AudioBuffer | null>>();
const listeners = new Set<() => void>();

function readVolume(): number {
  try {
    const value = Number(localStorage.getItem(STORE));
    return localStorage.getItem(STORE) !== null && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0.7;
  } catch {
    return 0.7;
  }
}

export function getVolume(): number {
  return volume;
}

export function setVolume(next: number): void {
  volume = Math.round(Math.min(1, Math.max(0, next)) * 10) / 10;
  try {
    localStorage.setItem(STORE, String(volume));
  } catch {
    // ohne Speicher nur bis zum Neuladen
  }
  if (ambientBus && context) ambientBus.gain.setTargetAtTime(volume * AMBIENT_LEVEL, context.currentTime, 0.1);
  for (const fn of listeners) fn();
}

export function onVolumeChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Browser erlauben Ton erst nach einer Berührung; beim ersten Klick aufrufen. */
export function unlockAudio(): void {
  context ??= new AudioContext();
  if (context.state === 'suspended') void context.resume();
}

function load(file: string): Promise<AudioBuffer | null> {
  let hit = buffers.get(file);
  if (!hit) {
    hit = fetch(`${import.meta.env.BASE_URL}klaenge/${file}`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((data) => context!.decodeAudioData(data))
      .catch(() => null);
    buffers.set(file, hit);
  }
  return hit;
}

/** Der gemeinsame AudioContext (Musik läuft darüber); `null` vor der ersten Berührung. */
export function audioContext(): AudioContext | null {
  return context;
}

type Placer = (event: unknown) => [number, number, number] | null;
let placer: Placer | null = null;

/** Die Szene meldet, wo ein Ereignis erklingt; `null` (Browser) heißt: ohne Ort. */
export function setPlacer(next: Placer | null): void {
  placer = next;
}

export function placeOf(event: unknown): [number, number, number] | null {
  return placer ? placer(event) : null;
}

/** Hörer (Kopf) im Raum; die Szene meldet ihn jeden Bildaufbau. Ohne Aufruf hört man alles ohne Ort. */
export function setListener(position: [number, number, number], forward: [number, number, number], up: [number, number, number]): void {
  const l = context?.listener;
  if (!l) return;
  if (l.positionX) {
    l.positionX.value = position[0];
    l.positionY.value = position[1];
    l.positionZ.value = position[2];
    l.forwardX.value = forward[0];
    l.forwardY.value = forward[1];
    l.forwardZ.value = forward[2];
    l.upX.value = up[0];
    l.upY.value = up[1];
    l.upZ.value = up[2];
  }
}

/** `at` gesetzt (in Brille): der Klang kommt von dort; sonst wie bisher ohne Ort. */
export function play(name: XrSoundName, at?: [number, number, number] | null): void {
  if (volume <= 0 || !context) return;
  const spec = (catalog as Record<string, Spec>)[name];
  if (!spec) return;
  void load(spec.file).then((buffer) => {
    if (!buffer || !context) return;
    const source = context.createBufferSource();
    source.buffer = buffer;
    const gain = context.createGain();
    gain.gain.value = volume * (spec.gain ?? 1) * 0.6;
    if (at) {
      const panner = context.createPanner();
      panner.panningModel = 'HRTF';
      panner.distanceModel = 'inverse';
      panner.refDistance = 0.8;
      panner.rolloffFactor = 0.8;
      panner.positionX.value = at[0];
      panner.positionY.value = at[1];
      panner.positionZ.value = at[2];
      source.connect(gain).connect(panner).connect(context.destination);
    } else {
      source.connect(gain).connect(context.destination);
    }
    const start = spec.start ?? 0;
    source.start(0, start, spec.end !== undefined ? Math.max(0.05, spec.end - start) : undefined);
  });
}

/**
 * Welcher Klang zu einem Ereignis passt – ohne Spielregeln, nur nach Art des Ereignisses,
 * angelehnt an die Klänge, die die Spiele in der Web-App nutzen.
 */
export function soundsFor(gameId: string, event: GameEvent): XrSoundName[] {
  const e = event as GameEvent & { captured?: unknown; flipped?: unknown[]; san?: string };
  switch (event.type) {
    case 'placed':
      if (gameId === 'go') return Array.isArray(e.captured) && e.captured.length ? ['stein-schlagen'] : ['stein-schiefer'];
      if (gameId === 'gomoku') return ['stein-schiefer'];
      if (gameId === 'reversi' && e.flipped?.length) return ['stein-setzen', 'steine-wenden'];
      return ['stein-setzen'];
    case 'dropped':
      return ['stein-fallen'];
    case 'popped':
      return ['stein-heraus'];
    case 'moved':
      if (typeof e.san === 'string' && /^O-O/.test(e.san)) return ['schach-rochade'];
      if (typeof e.san === 'string' && /=/.test(e.san)) return ['schach-umwandlung'];
      return e.captured ? ['stein-schlagen'] : ['stein-ziehen'];
    case 'mill':
      return ['muehle'];
    case 'removed':
      return ['stein-schlagen'];
    case 'drawOffered':
      return ['remis-angebot'];
    case 'win':
      return gameId === 'gomoku' ? ['gomoku-fuenf'] : [];
    default:
      return [];
  }
}

/** Raumklang (T1, #908): eigene Summe, leiser als die Spielklänge und mit der Lautstärke geregelt. */
const AMBIENT_LEVEL = 0.5;
let ambientBus: GainNode | null = null;

/** Läuft der Ton (nach der ersten Berührung)? Erst dann lohnt es, Schleifen zu starten. */
export function audioReady(): boolean {
  return context !== null && context.state === 'running';
}

function bus(): GainNode {
  if (!ambientBus) {
    ambientBus = context!.createGain();
    ambientBus.gain.value = volume * AMBIENT_LEVEL;
    ambientBus.connect(context!.destination);
  }
  return ambientBus;
}

export interface AmbientOptions {
  /** Ort im Raum; `null` ohne Ort. */
  at: [number, number, number] | null;
  gain: number;
  /** Bis zu diesem Abstand volle Lautstärke, danach leiser (Meter). */
  refDistance?: number;
  rolloff?: number;
  /** Abspielgeschwindigkeit (verschiedene Werte für übereinanderliegende Schleifen). */
  rate?: number;
}

function route(node: AudioNode, opts: AmbientOptions): AudioNode {
  const gain = context!.createGain();
  gain.gain.value = opts.gain;
  node.connect(gain);
  if (!opts.at) {
    gain.connect(bus());
    return gain;
  }
  const panner = context!.createPanner();
  panner.panningModel = 'HRTF';
  panner.distanceModel = 'inverse';
  panner.refDistance = opts.refDistance ?? 1;
  panner.rolloffFactor = opts.rolloff ?? 1;
  panner.positionX.value = opts.at[0];
  panner.positionY.value = opts.at[1];
  panner.positionZ.value = opts.at[2];
  gain.connect(panner).connect(bus());
  return panner;
}

/**
 * Raumklang in Dauerschleife. Die Klänge sind kurz (1–2 s); damit man die Wiederholung nicht hört,
 * legt die Szene zwei Schleifen mit verschiedener Geschwindigkeit übereinander. Gibt `stop` zurück.
 */
export function startLoop(name: XrAmbientName, opts: AmbientOptions): () => void {
  if (!context) return () => {};
  let source: AudioBufferSourceNode | null = null;
  let stopped = false;
  void load(XR_AMBIENT[name]).then((buffer) => {
    if (!buffer || !context || stopped) return;
    source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    // MP3 hat am Anfang und Ende etwas Stille; für eine nahtlose Schleife abschneiden.
    source.loopStart = Math.min(0.05, buffer.duration / 10);
    source.loopEnd = Math.max(source.loopStart + 0.1, buffer.duration - 0.05);
    source.playbackRate.value = opts.rate ?? 1;
    route(source, opts);
    source.start(0, source.loopStart + (buffer.duration * (opts.rate ?? 1)) % 0.7);
  });
  return () => {
    stopped = true;
    try {
      source?.stop();
    } catch {
      // schon gestoppt
    }
  };
}

/** Einmaliger Raumklang an einem Ort (z. B. die Wanduhr zur vollen Stunde). */
export function playAmbient(name: XrAmbientName, opts: AmbientOptions): void {
  if (!context || volume <= 0) return;
  void load(XR_AMBIENT[name]).then((buffer) => {
    if (!buffer || !context) return;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = opts.rate ?? 1;
    route(source, opts);
    source.start();
  });
}
