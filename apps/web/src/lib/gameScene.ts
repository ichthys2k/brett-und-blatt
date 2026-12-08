import { useEffect } from 'react';
import { categoryOf } from './rubriken';
import { SCENE_BY_CATEGORY, SCENE_BY_GAME } from './sceneTable';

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

/** Adresse der Kulisse; `large` ist die @2x-Fassung (2560 × 1440) für den Tisch-Bildschirm. */
export function sceneUrl(sceneId: string, large = false): string | undefined {
  return FILES[`../assets/kulissen/${sceneId}${large ? '@2x' : ''}.webp`];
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
    const id = sceneFor(gameId);
    const url = sceneUrl(id, large);
    const root = document.documentElement;
    if (!url) return undefined;
    root.dataset.scene = id;
    root.style.setProperty('--bub-scene', `url("${url}")`);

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
      delete root.dataset.scene;
      root.style.removeProperty('--bub-scene');
      if (video) {
        video.pause();
        video.remove();
      }
    };
  }, [gameId, large]);
}
