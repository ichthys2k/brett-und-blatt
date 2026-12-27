/**
 * Musik und Vorleser der VR-App: dieselben Schlüssel und Formate wie in der Web-App (`brett-und-blatt:ton`), nur auf dem
 * Gerät gemerkt. Die VR-App läuft unter eigener Adresse und hat darum ihren eigenen Stand. Die Lautstärke der
 * Spielklänge bleibt getrennt (`sound.ts`).
 */
import { DEFAULT_SOUND_SETTINGS, MUSIC_BASE, soundSettingsFrom, type SoundSettings, type SpeechMode } from '../../../packages/ui/src/audio/sound';

const KEY = 'brett-und-blatt:ton';
const listeners = new Set<() => void>();

function read(): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function load(): SoundSettings {
  try {
    return soundSettingsFrom(read());
  } catch {
    return DEFAULT_SOUND_SETTINGS;
  }
}

let settings = load();

export const getAudioSettings = (): SoundSettings => settings;

export function onAudioSettingsChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function setAudioSettings(next: Partial<SoundSettings>): void {
  settings = { ...settings, ...next };
  try {
    // Nur die geänderten Felder schreiben, alles andere unter dem Schlüssel bleibt stehen.
    // Eine hier gewählte Lautstärke gilt als eigene Wahl, auch wenn sie dem früheren Grundwert gleicht.
    localStorage.setItem(KEY, JSON.stringify({ ...read(), ...next, ...(next.music === undefined ? {} : { musicBase: MUSIC_BASE }) }));
  } catch {
    // ohne Speicher nur bis zum Neuladen
  }
  for (const fn of listeners) fn();
}

export const speechMode = (): SpeechMode => settings.speechMode ?? 'button';

export function nextSpeechMode(mode: SpeechMode): SpeechMode {
  return mode === 'off' ? 'button' : mode === 'button' ? 'auto' : 'off';
}
