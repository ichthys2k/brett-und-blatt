import { baseGameId } from '@brett-und-blatt/engine';
import { useEffect } from 'react';
import { categoryOf } from './rubriken';
import { SCENE_BY_CATEGORY, SCENE_BY_GAME } from './sceneTable';
import { prefersDark, subscribeLook } from './look';

/**
 * Kulissen der Spiele (#316): Zu jedem Spiel gehört eine gemalte Kulisse als Seitenhintergrund (Einrichtung, Lobby,
 * Spieltisch-Rand, Tisch-Bildschirm). Spiel-Kulisse vor Rubrik-Kulisse; das Spielfeld selbst bleibt auf seiner Tischfläche.
 */
const FILES = import.meta.glob<string>('../assets/kulissen/*.webp', { eager: true, query: '?url', import: 'default' });
const VIDEO_FILES = import.meta.glob<string>('../assets/kulissen/*.mp4', { eager: true, query: '?url', import: 'default' });

/** Kennung der Kulisse eines Spiels (Spiel vor Rubrik). */
export function sceneFor(gameId: string): string {
  return SCENE_BY_GAME[gameId] ?? SCENE_BY_CATEGORY[categoryOf(gameId)] ?? 'rubrik-familie';
}

/** Gilt aktuell eine Nacht-Kulisse? Ja im Dunkelmodus oder abends/nachts (20–6 Uhr Ortszeit). */
export function isNightScene(now: Date = new Date(), darkScheme = false): boolean {
  if (darkScheme) return true;
  const hour = now.getHours();
  return hour >= 20 || hour < 6;
}

/** Adresse der Kulisse; `large` ist die @2x-Fassung (2560 × 1440) für den Tisch-Bildschirm, `night` nutzt ggf. `*-nacht`. */
export function sceneUrl(sceneId: string, large = false, night = false): string | undefined {
  const suffix = large ? '@2x' : '';
  if (night) {
    const nightUrl = FILES[`../assets/kulissen/${sceneId}-nacht${suffix}.webp`];
    if (nightUrl) return nightUrl;
  }
  return FILES[`../assets/kulissen/${sceneId}${suffix}.webp`];
}

/** Adresse eines optionalen animierten Kulissen-Loops (MP4). */
export function sceneVideoUrl(sceneId: string): string | undefined {
  return VIDEO_FILES[`../assets/kulissen/${sceneId}.mp4`];
}

function sceneMotionAllowed(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  return !(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
}

/**
 * Legt die Kulisse des Spiels als Seitenhintergrund fest (Attribut `data-scene` und Variable `--bub-scene` auf <html>);
 * die Regeln stehen in look.css und gelten nur im Taverne-Aussehen und solange der Schalter „Kulissen der Spiele“ an ist.
 * Liegt für die Kulisse ein Loop-Video vor (z. B. `wuerfelstube.mp4`), läuft es sanft hinter der Seite.
 */
export function useGameScene(gameId: string | undefined, large = false): void {
  useEffect(() => {
    if (!gameId) return undefined;
    const id = sceneFor(baseGameId(gameId));
    const root = document.documentElement;
    const darkMedia = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)')
      : null;
    const apply = () => {
      const url = sceneUrl(id, large, isNightScene(new Date(), prefersDark()));
      if (!url) return false;
      root.dataset.scene = id;
      root.style.setProperty('--bub-scene', `url("${url}")`);
      return true;
    };
    if (!apply()) return undefined;
    darkMedia?.addEventListener?.('change', apply);
    const unsubscribe = subscribeLook(apply);

    let video: HTMLVideoElement | null = null;
    const videoUrl = sceneMotionAllowed() ? sceneVideoUrl(id) : undefined;
    if (videoUrl && document.body) {
      video = document.createElement('video');
      video.className = 'bub-scene-video';
      video.src = videoUrl;
      video.autoplay = true;
      video.loop = true;
      video.muted = true;
      video.playsInline = true;
      video.preload = 'metadata';
      video.setAttribute('aria-hidden', 'true');
      video.tabIndex = -1;
      video.onplaying = () => video?.setAttribute('data-shown', '1');
      document.body.prepend(video);
      video.play().catch(() => {});
    }

    return () => {
      darkMedia?.removeEventListener?.('change', apply);
      unsubscribe();
      delete root.dataset.scene;
      root.style.removeProperty('--bub-scene');
      if (video) {
        video.pause();
        video.remove();
      }
    };
  }, [gameId, large]);
}
