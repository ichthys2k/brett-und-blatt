import type { SeriesView } from '@brett-und-blatt/online';
import { useCallback, useEffect, useRef, useState } from 'react';
import { paths } from './router';
import { fetchSeries, rememberSeries, takeSeriesLeadership } from './seriesServer';

/** Die Rangliste aktualisiert sich von selbst, solange die Seite offen ist. */
const REFRESH_MS = 30_000;

/** `undefined` = lädt noch, `null` = nicht gefunden, `'failed'` = Server nicht erreichbar. */
export type SeriesState = SeriesView | null | 'failed' | undefined;

/**
 * Serie laden (#205, #647): alle 30 s und beim Zurückkehren auf die Seite neu; ein Übergabelink (`?leitung=`) wird
 * einmal eingelöst und aus der Adresszeile genommen. Klassische Seite und Konsole nutzen denselben Hook.
 */
export function useSeries(code: string, leader?: string): { view: SeriesState; takeError: string | null; load: () => Promise<void> } {
  const [view, setView] = useState<SeriesState>(undefined);
  const [takeError, setTakeError] = useState<string | null>(null);
  const load = useCallback(async () => {
    const result = await fetchSeries(code);
    setView((old) => (result === 'failed' && old && old !== 'failed' ? old : result));
    if (result && result !== 'failed') rememberSeries({ code, name: result.name });
  }, [code]);
  const took = useRef(false);
  useEffect(() => {
    if (!leader || took.current) return;
    took.current = true;
    window.history.replaceState(null, '', paths.series(code));
    void takeSeriesLeadership(code, leader).then(async (error) => {
      setTakeError(error);
      await load();
    });
  }, [leader, code, load]);
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), REFRESH_MS);
    const onVisible = () => document.visibilityState === 'visible' && void load();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [load]);
  return { view, takeError, load };
}

/** Link zur Serie und Einbett-Code. */
export function seriesLinks(code: string): { link: string; iframe: string } {
  const base = `${window.location.origin}${window.location.pathname}`;
  return { link: `${base}${paths.series(code)}`, iframe: `<iframe src="${base}${paths.seriesEmbed(code)}" title="Serie" width="100%" height="500" style="border:0" loading="lazy"></iframe>` };
}

/** Übergabelink für die Leitung. */
export const seriesTransferLink = (code: string, transfer: string) => `${window.location.origin}${window.location.pathname}${paths.series(code)}?leitung=${transfer}`;
