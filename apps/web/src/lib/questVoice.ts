import { lineKey } from '@brett-und-blatt/ui';
import { useEffect, useRef } from 'react';
import { QUEST_FIGURES } from './questFigures';
import { getSoundSettings, useSoundSettings } from './sound';

/* Spricht Zeilen der Geschichten: eigener Abspieler, damit „Weiter“ und Schließen sofort verstummen. */
export function questVoiceFile(speaker: string, text: string): string | null {
  const figure = QUEST_FIGURES[speaker];
  return figure && !figure.silent ? `${import.meta.env.BASE_URL}klaenge/quests/${figure.key}-${lineKey(text)}.mp3` : null;
}

export function useQuestVoice(lines: readonly { speaker: string; text: string }[]): { speaks: boolean; say: (speaker: string, text: string) => void } {
  const settings = useSoundSettings();
  const speaks = settings.speechMode !== 'off';
  const audio = useRef<HTMLAudioElement | null>(null);
  const stop = () => {
    audio.current?.pause();
    audio.current = null;
  };
  const play = (files: readonly string[]) => {
    stop();
    const [first, ...rest] = files;
    if (!first) return;
    const next = new Audio(first);
    next.volume = getSoundSettings().speechVolume ?? 0.9;
    next.onended = () => play(rest);
    audio.current = next;
    // Fehlt die Aufnahme oder erlaubt der Browser noch keinen Ton, bleibt es still.
    void next.play().catch(() => {});
  };
  // Bei „automatisch vorlesen“ laufen die neuen Zeilen nacheinander.
  const key = lines.map((l) => `${l.speaker}|${l.text}`).join('\n');
  useEffect(() => {
    if (settings.speechMode === 'auto') play(lines.flatMap((l) => questVoiceFile(l.speaker, l.text) ?? []));
    return stop;
  }, [key, settings.speechMode]);
  return { speaks, say: (speaker, text) => play([questVoiceFile(speaker, text) ?? ''].filter(Boolean)) };
}
