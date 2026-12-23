import { dailyDateOf, hasOwnContent, sheetKey, sheetScore, type LocalSession } from '@brett-und-blatt/engine';
import { useEffect, useState } from 'react';
import { t } from '../i18n';
import type { LoadedGame } from './registry';
import { saveSheetScore, sheetBest } from './sheetStore';
import { sheetLink } from './sheets';

/** `JJJJ-MM-TT` als `TT.MM.JJJJ`. */
export function germanDate(date: string): string {
  return date.split('-').reverse().join('.');
}

export function sheetValue(n: number, unit: string): string {
  return t('sheet.value', { n, unit });
}

/** Was der Spieltisch zu einem festen Blatt zeigt (#2369). `session` ist null, wenn nichts zählt (online, Zuschauen). */
export function useSheet({ session, game }: { session: LocalSession | null; game: LoadedGame }) {
  const { info, module } = game;
  const daily = info.daily;
  const [note, setNote] = useState<string | null>(null);
  const result = session?.result ?? null;

  useEffect(() => {
    if (!session || !daily || !result) {
      setNote(null);
      return;
    }
    const run = session.sheetRun();
    const key = sheetKey(module, session.config);
    const score = sheetScore(module, run);
    if (key === null) return;
    if (score === null) {
      setNote(run.config.assisted ? t('sheet.assisted') : null);
      return;
    }
    const before = sheetBest(key)?.best;
    const record = saveSheetScore(key, score, daily.better, dailyDateOf(session.config.seed, module, session.config.options));
    // Nach dem Neuladen wird derselbe Wert noch einmal eingetragen; dann bleibt es beim „neuen Bestwert“ der ersten Wertung.
    setNote((shown) => shown ?? (record.isBest || before === undefined ? t('sheet.newBest', { score: sheetValue(score, daily.unit) }) : t('sheet.result', { score: sheetValue(score, daily.unit), best: sheetValue(record.entry.best, daily.unit) })));
  }, [session, module, daily, result]);

  if (!session || !daily) return { canRepeat: false, link: null as string | null, note: null, notice: null as string | null };
  const { config } = session;
  const date = dailyDateOf(config.seed, module, config.options);
  return {
    canRepeat: Boolean(result),
    link: result && !hasOwnContent(module, config.options) ? sheetLink(info.id, module, config.options, config.seed) : null,
    note,
    notice: [date ? t('sheet.dailyOn', { date: germanDate(date) }) : null, config.assisted ? t('sheet.assisted') : null].filter(Boolean).join(' · ') || null,
  };
}
