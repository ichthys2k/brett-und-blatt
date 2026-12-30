import { lineKey, speakUiSequence } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState } from 'react';
import { QUEST_FIGURES } from './questFigures';
import { tonPause } from './questSound';
import { getSoundSettings, useSoundSettings } from './sound';
import { noteSpoken } from './voiceReview';
import { stopSpeech } from './vorleser';

/*
 * Ein Leseweg für die Geschichten: Zeilen der Figuren mit ihrer Stimme, Aufgaben, Antworten und Hinweise mit dem
 * Vorleser, alles nacheinander in einer Warteschlange, damit nie zwei Stimmen zugleich sprechen.
 */
export interface VoiceItem {
  /** Nur bei Zeilen einer Figur; ohne Sprecher liest der Vorleser. */
  speaker?: string;
  text: string;
  /** Unterscheidet gleiche Texte, die erneut vorgelesen werden sollen (derselbe Hinweis nach einem neuen Versuch). */
  again?: number;
  /** Fehlt die Aufnahme der Figur, liest der Vorleser (Aufgaben, Hinweise, Fragen), statt dass es still bleibt. */
  fallback?: boolean;
}

/** So heißt die eigene Figur in den Geschichten; sie spricht mit der unter Einstellungen → Ton gewählten Stimme. */
export const PLAYER = 'Du';

/** Name der Aufnahme ohne Ordner und Endung; `null`, wenn niemand mit eigener Stimme spricht. */
function recording(speaker: string, text: string): string | null {
  const key = speaker === PLAYER ? `spieler-${getSoundSettings().playerVoice ?? 'w'}` : QUEST_FIGURES[speaker]?.key;
  return key ? `${key}-${lineKey(text)}` : null;
}

export function questVoiceFile(speaker: string, text: string): string | null {
  const name = recording(speaker, text);
  return name ? `${import.meta.env.BASE_URL}klaenge/quests/${name}.mp3` : null;
}

const itemKey = (item: VoiceItem) => `${item.speaker ?? ''}|${item.again ?? ''}|${item.text}`;

export function useQuestVoice(items: readonly VoiceItem[]): { speaks: boolean; say: (items: readonly VoiceItem[]) => void; current: VoiceItem | null } {
  const settings = useSoundSettings();
  const speaks = settings.speechMode !== 'off';
  const audio = useRef<HTMLAudioElement | null>(null);
  /** Die Zeile, deren Aufnahme gerade läuft (die Figur bewegt dazu den Mund). */
  const [current, setCurrent] = useState<VoiceItem | null>(null);
  /** Zählt jede neue Folge; eine alte hängt dann nichts mehr an. */
  const run = useRef(0);
  const heard = useRef(new Set<string>());
  const stop = () => {
    run.current++;
    audio.current?.pause();
    audio.current = null;
    setCurrent(null);
    stopSpeech();
  };
  const play = (queue: readonly VoiceItem[], id: number): void => {
    const [first, ...rest] = queue;
    if (id !== run.current) return;
    setCurrent(null);
    if (!first) return;
    const next = (): void => play(rest, id);
    if (first.speaker === undefined) {
      // Aufeinanderfolgende Vorleser-Texte in einem Zug, damit keine Pausen zwischen den Antworten entstehen.
      const end = queue.findIndex((i) => i.speaker !== undefined);
      const texts = queue.slice(0, end < 0 ? queue.length : end).map((i) => i.text);
      const after = queue.slice(texts.length);
      if (!speakUiSequence(texts, { force: true, onPart: (part) => part === null && play(after, id) })) play(after, id);
      return;
    }
    const missing = (): void => {
      if (id !== run.current) return;
      if (!first.fallback || !speakUiSequence([first.text], { force: true, onPart: (part) => part === null && next() })) next();
    };
    const file = questVoiceFile(first.speaker, first.text);
    if (!file) return missing();
    noteSpoken('quest', first.text, [`quests/${recording(first.speaker, first.text)}`]);
    const sound = new Audio(file);
    sound.volume = getSoundSettings().speechVolume ?? 0.9;
    sound.onended = next;
    audio.current = sound;
    // Fehlt die Aufnahme, liest ggf. der Vorleser; erlaubt der Browser noch keinen Ton, bleibt es still.
    sound.onerror = missing;
    void sound.play().then(
      () => id === run.current && setCurrent(first),
      () => {},
    );
  };
  const say = (queue: readonly VoiceItem[]) => {
    stop();
    play(queue, run.current);
  };
  // Bei „automatisch vorlesen“ läuft, was neu dazugekommen ist.
  const key = items.map(itemKey).join('\n');
  useEffect(() => {
    const fresh = items.filter((i) => !heard.current.has(itemKey(i)));
    heard.current = new Set(items.map(itemKey));
    if (settings.speechMode !== 'auto' || fresh.length === 0) return;
    const pause = tonPause();
    if (pause === 0) return say(fresh);
    // Erst der Ton für die richtige Antwort, dann die nächste Zeile; wer inzwischen selbst vorlesen lässt, geht vor.
    stop();
    const id = run.current;
    const timer = window.setTimeout(() => id === run.current && say(fresh), pause);
    return () => window.clearTimeout(timer);
  }, [key, settings.speechMode]);
  useEffect(
    () => () => {
      // Beim Verlassen verstummt alles; ein neuer Aufbau (Strict Mode) liest wieder von vorn.
      stop();
      heard.current = new Set();
    },
    [],
  );
  return { speaks, say, current };
}
