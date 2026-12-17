import { DEFAULT_FIGURE, figureFromSeed, parsePlayerFigure, type FigureSpec } from '@brett-und-blatt/engine';

/**
 * Figuren der Avatare (VR-Taverne T4, #911): Kenney „Mini Characters“ (CC0), übernommen als
 * `apps/xr/public/modelle/figur-<id>.glb` mit Skelett und Bewegungen, Vorschau in
 * `apps/xr/public/figuren/<id>.webp`. Jeder wählt seine Figur auf der Startseite; ohne Wahl gibt es
 * eine feste Figur aus der eigenen Kennung, damit sich Figuren selten doppeln. Bots sind Roboter.
 */
export const FIGURES = [
  { id: 'female-a', label: 'Ada' },
  { id: 'female-b', label: 'Bea' },
  { id: 'female-c', label: 'Cora' },
  { id: 'female-d', label: 'Dora' },
  { id: 'female-e', label: 'Elli' },
  { id: 'female-f', label: 'Fiona' },
  { id: 'male-a', label: 'Anton' },
  { id: 'male-b', label: 'Bruno' },
  { id: 'male-c', label: 'Carl' },
  { id: 'male-d', label: 'David' },
  { id: 'male-e', label: 'Emil' },
  { id: 'male-f', label: 'Felix' },
  { id: 'male-g', label: 'Gustav' },
  { id: 'knight', label: 'Ritterin' },
  { id: 'worker', label: 'Baumeister' },
] as const;

export type FigureId = (typeof FIGURES)[number]['id'] | 'robot';
export const BOT_FIGURE: FigureId = 'robot';

/** Optionale eigene Klötzchen-Spielfigur aus dem Pass (#1587, #1615 W3). Bleibt getrennt von `FIGURES` (GLB-Katalog). */
export const PASS_FIGURE_ID = 'figur3d' as const;
export type AvatarChoice = FigureId | typeof PASS_FIGURE_ID;
export const PASS_FIGURE_STORAGE_KEY = 'brett-und-blatt:spielfigur';

export const isFigure = (id: unknown): id is FigureId => id === 'robot' || FIGURES.some((f) => f.id === id);
export const isPassFigure = (id: unknown): id is typeof PASS_FIGURE_ID => id === PASS_FIGURE_ID;
export const isAvatarChoice = (id: unknown): id is AvatarChoice => isPassFigure(id) || isFigure(id);

/** Feste Figur aus einer Kennung (gleiche Kennung, gleiche Figur; ohne Zufall). */
export function figureFor(key: string): FigureId {
  let h = 2166136261;
  for (let i = 0; i < key.length; i += 1) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return FIGURES[(h >>> 0) % FIGURES.length]!.id;
}

/** Löst einen gespeicherten Pass-Figurtext oder deterministischen Seed-Ersatz auf. */
export function resolvePassFigureSpec(seed: string, storedSpecText?: string | null): FigureSpec {
  const parsed = storedSpecText ? parsePlayerFigure(storedSpecText) : null;
  if (parsed) return parsed;
  return seed ? figureFromSeed(seed) : DEFAULT_FIGURE;
}

/** Liest die lokal gespeicherte Pass-Figur (`brett-und-blatt:spielfigur`) mit Seed-Fallback. */
export function readLocalPassFigureSpec(seed: string): FigureSpec {
  let raw: string | null = null;
  try {
    raw = typeof localStorage !== 'undefined' ? localStorage.getItem(PASS_FIGURE_STORAGE_KEY) : null;
  } catch {
    raw = null;
  }
  return resolvePassFigureSpec(seed, raw);
}

export const figureModel = (id: FigureId): string => `figur-${id}`;
export const figurePreview = (id: FigureId): string => `${import.meta.env.BASE_URL}figuren/${id}.webp`;
