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

/** Bilder eines Spiels, die zum Farbmodus des Geräts passenden zuerst. */
export function shotsOf(index: ShotIndex | null, gameId: string, dark: boolean): GameShot[] {
  const keys = index?.spiele?.[gameId] ?? [];
  const shots = keys.flatMap((key) => {
    const match = SHOT_KEY.exec(key);
    return match ? [{ key, format: match[1] as ShotFormat, scheme: match[2] as ShotScheme, src: `${BASE}${encodeURIComponent(gameId)}/${key}.webp` }] : [];
  });
  const preferred: ShotScheme = dark ? 'dunkel' : 'hell';
  return shots.sort((a, b) => Number(b.scheme === preferred) - Number(a.scheme === preferred));
}

export function useGameShots(gameId: string): GameShot[] {
  const [shots, setShots] = useState<GameShot[]>([]);
  useEffect(() => {
    let live = true;
    const dark = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches;
    void loadIndex().then((index) => live && setShots(shotsOf(index, gameId, dark)));
    return () => {
      live = false;
    };
  }, [gameId]);
  return shots;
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
  useEffect(() => {
    if (!wanted || media('(prefers-reduced-motion: reduce)')) return;
    let live = true;
    void loadIndex().then((index) => live && setClip(clipOf(index, gameId, media('(prefers-color-scheme: dark)'))));
    return () => {
      live = false;
    };
  }, [gameId, wanted]);
  return wanted ? clip : null;
}
