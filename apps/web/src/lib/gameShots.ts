import { useEffect, useState } from 'react';

/*
 * Bildschirmfotos der Spiele (#717): Die CI fotografiert vor jeder Veröffentlichung jedes Spiel mitten in der Partie
 * (`scripts/bildschirmfotos.mjs`) und legt die Bilder mit `bildschirmfotos/index.json` neben die App. Lokal und im
 * Dev-Server gibt es die Liste nicht; dann zeigt die Spielseite einfach keine Bilder.
 */

export type ShotFormat = 'handy' | 'tv';
export type ShotScheme = 'hell' | 'dunkel';
export interface GameShot {
  key: string;
  format: ShotFormat;
  scheme: ShotScheme;
  src: string;
}

interface ShotIndex {
  spiele?: Record<string, string[]>;
  /** Micro-Trailer (#720): Spiel → vorhandene Farbmodi der Clips. */
  clips?: Record<string, string[]>;
}

const BASE = `${import.meta.env.BASE_URL}bildschirmfotos/`;
let indexPromise: Promise<ShotIndex | null> | null = null;

function loadIndex(): Promise<ShotIndex | null> {
  indexPromise ??= fetch(`${BASE}index.json`, { cache: 'no-cache' })
    .then((response) => (response.ok && response.headers.get('content-type')?.includes('json') ? (response.json() as Promise<ShotIndex>) : null))
    .catch(() => null);
  return indexPromise;
}

const SHOT_KEY = /^(handy|tv)-(hell|dunkel)$/;

/**
 * Bilder eines Spiels im Farbmodus des Geräts: hell eingestellt, nur helle Bilder, dunkel nur dunkle. Gibt es für den
 * Modus keine, die anderen (besser als gar keine). Fernseher vor Handy.
 */
export function shotsOf(index: ShotIndex | null, gameId: string, dark: boolean): GameShot[] {
  const keys = index?.spiele?.[gameId] ?? [];
  const shots = keys.flatMap((key) => {
    const match = SHOT_KEY.exec(key);
    return match ? [{ key, format: match[1] as ShotFormat, scheme: match[2] as ShotScheme, src: `${BASE}${encodeURIComponent(gameId)}/${key}.webp` }] : [];
  });
  const preferred: ShotScheme = dark ? 'dunkel' : 'hell';
  const matching = shots.filter((shot) => shot.scheme === preferred);
  return (matching.length > 0 ? matching : shots).sort((a, b) => Number(b.format === 'tv') - Number(a.format === 'tv'));
}

const DARK_QUERY = '(prefers-color-scheme: dark)';

/** Farbmodus des Geräts, folgt Änderungen sofort. */
export function useDarkScheme(): boolean {
  const [query] = useState(() => (typeof window.matchMedia === 'function' ? window.matchMedia(DARK_QUERY) : null));
  const [dark, setDark] = useState(() => query?.matches ?? false);
  useEffect(() => {
    if (!query) return;
    const update = () => setDark(query.matches);
    query.addEventListener?.('change', update);
    return () => query.removeEventListener?.('change', update);
  }, [query]);
  return dark;
}

export function useGameShots(gameId: string): GameShot[] {
  const [shots, setShots] = useState<GameShot[]>([]);
  const dark = useDarkScheme();
  useEffect(() => {
    let live = true;
    void loadIndex().then((index) => live && setShots(shotsOf(index, gameId, dark)));
    return () => {
      live = false;
    };
  }, [gameId, dark]);
  return shots;
}

/** Vorschaubild je Welt, für Schilder und Karten, die mehrere Ziele auf einmal zeigen (Portale): Kennung → Adresse; fehlt ein Bild, fehlt der Eintrag. */
export function useShotImages(ids: readonly string[]): Record<string, string> {
  const [images, setImages] = useState<Record<string, string>>({});
  const dark = useDarkScheme();
  const key = ids.join('|');
  useEffect(() => {
    let live = true;
    void loadIndex().then((index) => {
      if (!live) return;
      const next: Record<string, string> = {};
      for (const id of key.split('|')) {
        const src = shotsOf(index, id, dark)[0]?.src;
        if (src) next[id] = src;
      }
      setImages(next);
    });
    return () => {
      live = false;
    };
  }, [key, dark]);
  return images;
}

/** Micro-Trailer (#720): Adresse des Clips im Farbmodus des Geräts (sonst im anderen), oder null. */
export function clipOf(index: ShotIndex | null, gameId: string, dark: boolean): string | null {
  const schemes = index?.clips?.[gameId] ?? [];
  const scheme = schemes.includes(dark ? 'dunkel' : 'hell') ? (dark ? 'dunkel' : 'hell') : schemes.find((s) => s === 'hell' || s === 'dunkel');
  return scheme ? `${BASE}${encodeURIComponent(gameId)}/clip-${scheme}.webm` : null;
}

const media = (query: string) => typeof window.matchMedia === 'function' && window.matchMedia(query).matches;

/** Clip eines Spiels, sobald er gebraucht wird (`wanted`); bei „Bewegung reduzieren“ nie. */
export function useGameClip(gameId: string, wanted: boolean): string | null {
  const [clip, setClip] = useState<string | null>(null);
  const dark = useDarkScheme();
  useEffect(() => {
    if (!wanted || media('(prefers-reduced-motion: reduce)')) return;
    let live = true;
    void loadIndex().then((index) => live && setClip(clipOf(index, gameId, dark)));
    return () => {
      live = false;
    };
  }, [gameId, wanted, dark]);
  return wanted ? clip : null;
}
