import { registerSpeech, registerSpeechSequence, registerSpeechTask, reportSpeechActive } from '@brett-und-blatt/ui';
import { GAME_SERVER } from './server';
import { music } from './music';
import { noteSpoken } from './voiceReview';
import { getSoundSettings } from './sound';
import { clearSpokenHighlight, markSpokenHighlight } from './speechHighlight';
import { recordingIdsIn, speechHashFromSpoken, speechText, VOICE } from './vorleserKeys';

export { speechHash, speechHashFromSpoken, speechText } from './vorleserKeys';

// Zählt jede Hervorhebung; ein Ende räumt nur auf, wenn es zur jüngsten Hervorhebung gehört.
let highlightRun = 0;

function showHighlight(texts: string[]): number {
  highlightRun++;
  markSpokenHighlight(texts);
  return highlightRun;
}

function endHighlight(run: number): void {
  if (run === highlightRun) clearSpokenHighlight();
}

/*
 * Vorleser für Lernstoff (#1444): spielt eine vorgerenderte Kinderstimme ab (MP3 aus dem Klang-Repo,
 * Schlüssel = mathToSpeech-Text). Fehlt eine Datei, fällt er auf die Browserstimme zurück – aber immer
 * mit dem gesprochenen Text aus mathToSpeech, nie mit dem Rohtext.
 */

type VorleserManifest = { voice?: string; files?: Record<string, string>; parts?: Record<string, string> };

// Das Manifest wiegt rund 3 MB und wird erst geladen, wenn vorgelesen werden kann (Vorlese-Knopf oder Vorlesen).
let manifestLoad: Promise<void> | null = null;
let loadedManifest: VorleserManifest | null = null;
// Feste Texte (`files`) und Bausteine der Aufgabenvorlagen (`parts`, #1505) sind getrennt abgelegt.
const FILES: Record<string, string> = {};

/** Lädt das Verzeichnis der Aufnahmen einmal. Scheitert das (ohne Netz), versucht es der nächste Aufruf erneut. */
export function loadVorleser(): Promise<void> {
  // Früherer Speicher mit undurchsichtigen Antworten: passt nicht zu CORS-Anfragen und wird geräumt.
  if (typeof caches !== 'undefined') void caches.delete('vorleser').catch(() => {});
  manifestLoad ??= import('./vorleser-manifest.json')
    .then((module) => {
      const manifest = (module.default ?? module) as VorleserManifest;
      loadedManifest = manifest;
      Object.assign(FILES, manifest.files, manifest.parts);
    })
    .catch(() => {
      manifestLoad = null;
    });
  return manifestLoad;
}

// Die MP3s liegen nicht im Browser-Bundle, sondern in R2 (#1444) – sonst würde jeder Deploy mit jedem
// neuen Sprechtext größer. Ausgeliefert über den Spieleserver, Dateiname = Hash des Sprechtexts.
// Ohne Server (GAME_SERVER null) bleibt nur die Browserstimme.
const BASE = GAME_SERVER ? `${GAME_SERVER}/vorleser/` : null;

/** Dateiname (ohne Pfad) für einen Sprechtext, oder null wenn nicht vorgerendert. */
export function vorleserFile(text: string): string | null {
  const spoken = speechText(text);
  const hash = speechHashFromSpoken(spoken);
  const id = FILES[hash] ?? FILES[spoken];
  return id ? `${id}.mp3` : null;
}

const recordingIds = (spoken: string): string[] | null => recordingIdsIn(FILES, spoken);

/** Für „Vorleser prüfen“: was gleich zu hören ist, mit seinen Aufnahmen (ohne: Browserstimme). */
function note(spoken: string): void {
  const ids = BASE ? recordingIds(spoken) : null;
  noteSpoken(ids ? 'vorleser' : 'browser', spoken, ids ?? []);
}

/** Gibt es für den Text Aufnahmen (ganz oder aus Bausteinen)? Sonst spräche die Browserstimme. */
export function vorleserAvailable(text: string): boolean {
  return recordingIds(speechText(text)) !== null;
}

// Solange der Vorleser spricht, läuft die Musik auf 10 %. Kurze Pausen zwischen Teilen einer Folge
// halten sie unten; erst nach einer Gedenksekunde blendet sie wieder auf.
let duckRelease: ReturnType<typeof setTimeout> | null = null;
function duckMusic(on: boolean): void {
  if (duckRelease) clearTimeout(duckRelease);
  duckRelease = null;
  const apply = (active: boolean) => {
    music.setDucked(active);
    reportSpeechActive(active);
  };
  if (on) apply(true);
  else duckRelease = setTimeout(() => apply(false), 500);
}

let currentAudio: HTMLAudioElement | null = null;
let currentUtterance: SpeechSynthesisUtterance | null = null;

// Beendet das gerade laufende Teilstück einer Folge, ohne dass es auf die Browserstimme ausweicht.
let abortPart: (() => void) | null = null;
/** Kennung der laufenden Sprechfolge: Ein neuer Aufruf (oder `stopSpeech`) macht eine ältere ungültig. */
let sequenceToken: symbol | null = null;

export function stopSpeech(): void {
  duckMusic(false);
  highlightRun++;
  clearSpokenHighlight();
  sequenceToken = null;
  const abort = abortPart;
  abortPart = null;
  abort?.();
  if (currentAudio) {
    currentAudio.onended = null;
    currentAudio.onerror = null;
    currentAudio.pause();
    currentAudio.src = '';
    currentAudio = null;
  }
  try {
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
  } catch {
    // ohne Sprachausgabe nichts zu stoppen
  }
  currentUtterance = null;
}

function speakWithBrowser(spoken: string, volume: number, done: () => void = () => {}): void {
  try {
    if (typeof speechSynthesis === 'undefined') {
      duckMusic(false);
      done();
      return;
    }
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(spoken);
    u.lang = 'de-DE';
    u.volume = Math.max(0, Math.min(1, volume));
    currentUtterance = u;
    u.onend = () => {
      if (currentUtterance === u) currentUtterance = null;
      duckMusic(false);
      done();
    };
    u.onerror = () => {
      duckMusic(false);
      done();
    };
    speechSynthesis.speak(u);
  } catch {
    duckMusic(false);
    done();
  }
}

function playSpoken(spoken: string, opts: { volume?: number; force?: boolean; highlight?: string } = {}): boolean {
  const settings = getSoundSettings();
  const mode = settings.speechMode ?? 'button';
  if (!opts.force && mode === 'off') return false;
  const volume = opts.volume ?? settings.speechVolume ?? 0.9;
  if (!spoken) return false;
  stopSpeech();
  duckMusic(true);
  const run = opts.highlight ? showHighlight([opts.highlight]) : highlightRun;
  const finish = () => endHighlight(run);
  const speak = () => {
    note(spoken);
    const ids = recordingIds(spoken);
    if (ids && BASE) {
      // Ein Text, den es nur in Bausteinen gibt, läuft als kurze Folge; sonst spielt die eine Datei.
      void playFilesAsync(ids, volume).then((ok) => {
        if (ok === 'error') speakWithBrowser(spoken, volume, finish);
        else finish();
      });
      return;
    }
    speakWithBrowser(spoken, volume, finish);
  };
  if (!BASE || loadedManifest) speak();
  else {
    // Erstes Vorlesen: auf das Verzeichnis warten, außer inzwischen wurde gestoppt oder neu gesprochen.
    const started = highlightRun;
    void loadVorleser().then(() => {
      if (started === highlightRun) speak();
    });
  }
  return true;
}

/** Liest den (Roh-)Text vor (Kinderstimme-Datei oder Browser-Fallback). */
export function speakMathText(text: string, opts: { volume?: number; force?: boolean } = {}): boolean {
  return playSpoken(speechText(text), { ...opts, highlight: text });
}

/** Liest mehrere Texte nacheinander vor (z. B. Frage + Antwortmöglichkeiten). */
export async function speakMathSequence(texts: string[], opts: { volume?: number; force?: boolean; onPart?: (index: number | null) => void } = {}): Promise<boolean> {
  // Der Index bleibt der des ursprünglichen Textes, auch wenn leere Teile wegfallen.
  const parts = texts.map((t, index) => ({ spoken: speechText(t), index })).filter((p) => p.spoken);
  if (parts.length === 0) return false;
  const settings = getSoundSettings();
  const mode = settings.speechMode ?? 'button';
  if (!opts.force && mode === 'off') return false;
  const volume = opts.volume ?? settings.speechVolume ?? 0.9;
  stopSpeech();
  // Sequenz-Token, damit ein neuer Aufruf eine alte Sequenz stoppt.
  const token = Symbol('speech');
  sequenceToken = token;
  if (BASE && !loadedManifest) await loadVorleser();
  preload(parts.flatMap((part) => recordingIds(part.spoken) ?? []));
  for (const { spoken, index } of parts) {
    if (sequenceToken !== token) return false;
    showHighlight([texts[index]]);
    opts.onPart?.(index);
    const ok = await playSpokenAsync(spoken, volume);
    if (sequenceToken !== token) return false;
    void ok;
  }
  // Nur das reguläre Ende meldet „fertig“; bei einem Abbruch spricht schon die nächste Folge.
  clearSpokenHighlight();
  opts.onPart?.(null);
  return true;
}

// Vorab geladene Aufnahmen: Ohne sie holt der Browser jede Datei erst, wenn die vorige zu Ende ist, und
// aus Bausteinen oder Frage mit Antworten wird ein gestückelter Vortrag.
const ready = new Map<string, HTMLAudioElement>();
const READY_MAX = 80;

function audioFor(id: string): HTMLAudioElement {
  const known = ready.get(id);
  if (known) return known;
  // Mit CORS, damit der Service Worker den Status sieht und keine Fehlerantwort behält.
  const audio = new Audio();
  audio.crossOrigin = 'anonymous';
  audio.preload = 'auto';
  audio.src = `${BASE}${id}.mp3`;
  return audio;
}

/** Lädt die Aufnahmen einer Folge, bevor die erste zu Ende ist. */
function preload(ids: readonly string[]): void {
  if (!BASE) return;
  for (const id of ids) {
    if (ready.has(id)) continue;
    ready.set(id, audioFor(id));
    if (ready.size > READY_MAX) ready.delete(ready.keys().next().value!);
  }
}

/** Spielt Aufnahmen nacheinander: 'ok' (alle), 'error' (eine ließ sich nicht abspielen), 'aborted' (stopSpeech). */
function playFilesAsync(ids: string[], volume: number): Promise<'ok' | 'error' | 'aborted'> {
  preload(ids);
  return new Promise((resolve) => {
    let finished = false;
    let index = 0;
    const done = (result: 'ok' | 'error' | 'aborted') => {
      if (finished) return;
      finished = true;
      if (abortPart === abort) abortPart = null;
      resolve(result);
    };
    // stopSpeech() (neue Folge, Seitenwechsel): still beenden, nicht auf die Browserstimme ausweichen.
    const abort = () => done('aborted');
    abortPart = abort;
    const next = () => {
      if (finished) return;
      const id = ids[index++];
      if (!id) return done('ok');
      const audio = audioFor(id);
      // Jedes Element spielt nur einmal; dieselbe Aufnahme danach kommt aus dem Browser-Zwischenspeicher.
      ready.delete(id);
      audio.volume = Math.max(0, Math.min(1, volume));
      currentAudio = audio;
      let failed = false;
      // onerror und ein abgelehntes play() melden denselben Fehler; er zählt nur einmal.
      const fail = () => {
        if (failed) return;
        failed = true;
        if (currentAudio === audio) currentAudio = null;
        done('error');
      };
      audio.onended = () => {
        if (currentAudio === audio) currentAudio = null;
        next();
      };
      audio.onerror = fail;
      void audio.play().catch(fail);
    };
    next();
  });
}

function playSpokenAsync(spoken: string, volume: number): Promise<boolean> {
  return new Promise((resolveRaw) => {
    let done = false;
    const resolve = (ok: boolean) => {
      if (done) return;
      done = true;
      duckMusic(false);
      resolveRaw(ok);
    };
    if (!spoken) return resolve(false);
    duckMusic(true);
    note(spoken);
    const ids = BASE ? recordingIds(spoken) : null;
    if (!ids) {
      void speakWithBrowserAsync(spoken, volume).then(resolve);
      return;
    }
    void playFilesAsync(ids, volume).then((result) => {
      if (result === 'ok') resolve(true);
      else if (result === 'aborted') resolve(false);
      else void speakWithBrowserAsync(spoken, volume).then(resolve);
    });
  });
}

function speakWithBrowserAsync(spoken: string, volume: number): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      if (typeof speechSynthesis === 'undefined') return resolve(false);
      // Kein cancel() hier: Eine neue Folge hat schon über stopSpeech() aufgeräumt, und ein cancel() unmittelbar
      // vor speak() lässt Chrome die neue Äußerung verschlucken (dann fehlten Teile der Folge).
      const u = new SpeechSynthesisUtterance(spoken);
      u.lang = 'de-DE';
      u.volume = Math.max(0, Math.min(1, volume));
      currentUtterance = u;
      // Sicherung: Bleibt das Ende-Ereignis aus (bekannter Fehler langer Äußerungen), geht die Folge trotzdem weiter.
      const guard = setTimeout(() => finish(true), 3000 + spoken.length * 120);
      const finish = (ok: boolean) => {
        clearTimeout(guard);
        if (currentUtterance === u) currentUtterance = null;
        resolve(ok);
      };
      u.onend = () => finish(true);
      u.onerror = () => finish(false);
      speechSynthesis.speak(u);
    } catch {
      resolve(false);
    }
  });
}

/** Macht aus Karten-HTML (mit \(...\)-Formeln) den Vorlesetext. */
export function htmlToSpeechText(html: string): string {
  const text = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<\/div>/gi, '\n')
    .replace(/<\/li>/gi, '\n')
    .replace(/<li[^>]*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
  return speechText(text);
}

/** Liest Karten-HTML vor (für Frage/Antwort/Lösung). */
export function speakMathHtml(html: string, opts: { volume?: number; force?: boolean } = {}): boolean {
  return playSpoken(htmlToSpeechText(html), opts);
}

export function speechAvailable(): boolean {
  return true;
}

export function vorleserVoice(): string {
  return loadedManifest?.voice ?? VOICE;
}

/**
 * Spricht eine Aufgabe aus einer Vorlage (#1505): Die Bausteine kommen als vorgerenderte Sequenz,
 * danach der Anschluss (z. B. A–D). Fehlt auch nur ein Baustein, kommt die ganze Aufgabe am Stück
 * über die Browserstimme – nie halb vorgerendert, halb Browser.
 */
export async function speakTaskParts(
  parts: string[] | null,
  fallbackText: string,
  tail: string[] = [],
  opts: { volume?: number; force?: boolean; lead?: string[]; onTail?: (index: number | null) => void; onHead?: (index: number | null) => void } = {}
): Promise<boolean> {
  // Erst wenn das Manifest da ist, lässt sich sagen, ob alle Bausteine vorgerendert sind.
  await loadVorleser();
  // Teile ohne Sprechtext (z. B. ein Komma) fallen weg; erst dann entscheidet sich, ob alle Bausteine da sind.
  const audible = (parts ?? []).filter((part) => speechText(part) !== '');
  const complete = audible.length > 1 && audible.every((part) => vorleserAvailable(part));
  const head = [...(opts.lead ?? []), ...(complete ? audible : [fallbackText])];
  const { onTail, onHead } = opts;
  const onPart =
    onTail || onHead
      ? (index: number | null) => {
          onHead?.(index === null || index >= head.length ? null : index);
          onTail?.(index === null || index < head.length ? null : index - head.length);
        }
      : undefined;
  return speakMathSequence([...head, ...tail], { ...opts, ...(onPart ? { onPart } : {}) });
}

// Web-App meldet den Vorleser bei der UI an (für Quiz-Hülle usw.).
registerSpeech(
  (text, opts) => speakMathText(text, opts),
  () => {
    const mode = getSoundSettings().speechMode ?? 'button';
    // Die Oberfläche fragt hier, bevor sie Vorlese-Knöpfe zeigt: Dann liegt das Verzeichnis beim Antippen schon bereit.
    if (mode !== 'off' && BASE) void loadVorleser();
    return mode;
  },
);
registerSpeechSequence((texts, opts) => {
  void speakMathSequence(texts, opts);
});
registerSpeechTask((parts, fallback, tail, opts) => {
  void speakTaskParts(parts, fallback, tail, opts);
});
