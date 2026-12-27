/*
 * Texturpakete der Klötzchen-Welt: ein zweiter Atlas mit demselben Raster wie `block-atlas.webp`, also nur anderes
 * Aussehen; Welt, Spielstände und UVs bleiben. Die Wahl liegt je Gerät im Browser, `?texturen=<id>` in der Adresse
 * (oder im Hash) geht vor. Neue Kacheln: `scripts/3d/sticker-kacheln.mjs`, danach `atlas-bauen.mjs --paket <id>`.
 */
import { useSyncExternalStore } from 'react';

export const TEXTURPAKETE = {
  klassisch: new URL('./block-atlas.webp', import.meta.url).href,
  sticker: new URL('./block-atlas-sticker.webp', import.meta.url).href,
  weich: new URL('./block-atlas-weich.webp', import.meta.url).href,
} as const;

export type TexturPaket = keyof typeof TEXTURPAKETE;

export const TEXTURPAKET_KEY = 'brett-und-blatt:texturpaket';

export function parseTexturPaket(value: string | null | undefined): TexturPaket | null {
  return value && Object.hasOwn(TEXTURPAKETE, value) ? (value as TexturPaket) : null;
}

let chosen: TexturPaket | null = null;
const listeners = new Set<() => void>();

function initial(): TexturPaket {
  if (typeof window === 'undefined') return 'klassisch';
  const fromUrl = /[?&]texturen=([a-z]+)/.exec(window.location.search + window.location.hash)?.[1];
  let stored: string | null = null;
  try {
    stored = window.localStorage.getItem(TEXTURPAKET_KEY);
  } catch {
    // ohne Speicher gilt die Vorgabe
  }
  return parseTexturPaket(fromUrl) ?? parseTexturPaket(stored) ?? 'klassisch';
}

export function texturPaket(): TexturPaket {
  return (chosen ??= initial());
}

export function setTexturPaket(paket: TexturPaket): void {
  chosen = paket;
  try {
    window.localStorage.setItem(TEXTURPAKET_KEY, paket);
  } catch {
    // ohne Speicher gilt die Wahl nur bis zum Neuladen
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useTexturPaket(): TexturPaket {
  return useSyncExternalStore(subscribe, texturPaket, () => 'klassisch' as const);
}
