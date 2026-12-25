/**
 * Vorleser in der VR-App: dieselben Aufnahmen wie in der Web-App (#1444, `/vorleser/<Kennung>.mp3` vom Spieleserver).
 * Fehlt eine Aufnahme, spricht die Browserstimme; der Quest-Browser hat oft keine, dann meldet `speechNote` das.
 */
import type { GameMessage } from '@brett-und-blatt/online';
import { useEffect } from 'react';
import { recordingIdsIn, speechText, type RecordingIndex } from '../../web/src/lib/vorleserKeys';
import { getAudioSettings, speechMode } from './audio-settings';
import { music } from './music';
import { serverUrl } from './net';
import { spokenQuestionOf, type SpokenQuestion } from './scene/spoken-question';

export const NO_VOICE_NOTE = 'Keine Aufnahme, und dieser Browser hat keine Stimme.';

// Das Verzeichnis wiegt rund 3 MB und wird erst geladen, wenn vorgelesen wird.
let index: Promise<RecordingIndex> | null = null;

function loadIndex(): Promise<RecordingIndex> {
  index ??= import('../../web/src/lib/vorleser-manifest.json')
    .then((module) => {
      const manifest = (module.default ?? module) as { files?: Record<string, string>; parts?: Record<string, string> };
      return { ...manifest.files, ...manifest.parts };
    })
    .catch(() => {
      index = null;
      return {};
    });
  return index;
}

let state: { speaking: boolean; note: string | null } = { speaking: false, note: null };
const listeners = new Set<() => void>();
/** Jede Folge hat ihre Nummer; eine neue Folge oder „Stopp“ macht die alte ungültig. */
let run = 0;
let abort: (() => void) | null = null;

export const speechState = () => state;

export function onSpeechChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function update(next: Partial<typeof state>): void {
  state = { ...state, ...next };
  for (const fn of listeners) fn();
}

function cancel(): void {
  run++;
  abort?.();
  abort = null;
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
}

export function stopSpeech(): void {
  cancel();
  music.setDucked(false);
  update({ speaking: false, note: null });
}

function playFile(url: string, volume: number): Promise<boolean> {
  return new Promise((resolve) => {
    const audio = new Audio(url);
    audio.volume = volume;
    const done = (ok: boolean) => {
      audio.onended = audio.onerror = null;
      resolve(ok);
    };
    abort = () => {
      audio.pause();
      done(true);
    };
    audio.onended = () => done(true);
    audio.onerror = () => done(false);
    void audio.play().catch(() => done(false));
  });
}

function speakWithBrowser(text: string, volume: number): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof speechSynthesis === 'undefined') return resolve(false);
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'de-DE';
    utterance.volume = volume;
    // Sicherung: Ohne installierte Stimme bleibt jedes Ereignis aus.
    const guard = setTimeout(() => done(false), 3000 + text.length * 120);
    const done = (ok: boolean) => {
      clearTimeout(guard);
      resolve(ok);
    };
    abort = () => done(true);
    utterance.onend = () => done(true);
    utterance.onerror = () => done(false);
    speechSynthesis.speak(utterance);
  });
}

export async function speakQuestion(question: SpokenQuestion): Promise<void> {
  cancel();
  const token = run;
  music.setDucked(true);
  update({ speaking: true, note: null });
  const files = await loadIndex();
  if (token !== run) return;
  const volume = Math.max(0, Math.min(1, getAudioSettings().speechVolume ?? 0.9));
  const base = `${serverUrl()}/vorleser/`;
  // Vorlagenaufgabe: nur ganz aus Bausteinen, sonst die Frage am Stück – nie halb und halb (wie in der Web-App).
  const task = (question.task ?? []).filter((part) => speechText(part) !== '');
  const complete = task.length > 1 && task.every((part) => recordingIdsIn(files, speechText(part)));
  const parts = complete ? [...task, ...question.parts.slice(1)] : question.parts;
  let failed = false;
  for (const spoken of parts.map(speechText).filter(Boolean)) {
    let ok = false;
    const ids = recordingIdsIn(files, spoken);
    if (ids) {
      ok = true;
      for (const id of ids) {
        ok = await playFile(`${base}${id}.mp3`, volume);
        if (token !== run) return;
        if (!ok) break;
      }
    }
    if (!ok) ok = await speakWithBrowser(spoken, volume);
    if (token !== run) return;
    failed ||= !ok;
  }
  abort = null;
  music.setDucked(false);
  update({ speaking: false, note: failed ? NO_VOICE_NOTE : null });
}

/** Neue Frage: die alte verstummt; bei „automatisch“ wird die neue gesprochen. Beim Verlassen ist Ruhe. */
export function useXrVorleser(game: GameMessage | null): void {
  const question = game ? spokenQuestionOf(game) : null;
  const key = question ? `${game!.gameId}\n${question.parts.join('\n')}` : '';
  useEffect(() => {
    if (question && speechMode() === 'auto') void speakQuestion(question);
    return () => stopSpeech();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}
