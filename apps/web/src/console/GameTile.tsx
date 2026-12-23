import type { GameInfo } from '@brett-und-blatt/engine';
import { KnsTile } from '@brett-und-blatt/ui';
import { useEffect, useState, type PointerEvent } from 'react';
import { t } from '../i18n';
import type { ControllerGrade } from '../lib/controllerGrade';
import { crestUrl } from '../lib/crest';
import { useGameClip } from '../lib/gameShots';
import { sceneFor, sceneUrl } from '../lib/gameScene';
import { useActiveLook, useScenesOn, type Look } from '../lib/look';
import { tileStickerUrl } from '../lib/tileSticker';

export const GRADE_BADGE: Record<ControllerGrade, string> = { direct: '🎮', carousel: '🎮↔', cursor: '🖱️' };

export function playerCountText(info: GameInfo): string {
  const { min, max } = info.players;
  return min === max ? t('home.playersFixed', { count: min }) : t('home.players', { min, max });
}

/** Kulisse als Kachelhintergrund – nur im Aussehen „Taverne“ mit eingeschalteten Kulissen. */
export function useTileScene(gameId: string): string | undefined {
  const tavern = useActiveLook() === 'tavern';
  const scenes = useScenesOn();
  return tavern && scenes ? sceneUrl(sceneFor(gameId)) : undefined;
}

/** Bild der Kachel: in der Taverne das gemalte Wappen, im Aussehen „Sticker“ der Aufkleber; sonst das Emoji. */
export function useTileArt(gameId: string): string | undefined {
  return tileArtUrl(useActiveLook(), gameId);
}

/** Wie `useTileArt`, für Listen: `look` einmal mit `useActiveLook` holen. */
export function tileArtUrl(look: Look, gameId: string): string | undefined {
  if (look === 'tavern') return crestUrl(gameId);
  return look === 'sticker' ? tileStickerUrl(gameId) : undefined;
}

/** Verweilen, bevor der Clip lädt – flüchtiges Überstreichen lädt nichts. */
const CLIP_DELAY_MS = 350;

/** Micro-Trailer (#720): Clip in Schleife, solange die Kachel überfahren wird oder den Fokus hat. */
export function useTileClip(gameId: string) {
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [wanted, setWanted] = useState(false);
  const want = hover || focus;
  useEffect(() => {
    if (!want) return setWanted(false);
    const timer = window.setTimeout(() => setWanted(true), CLIP_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [want]);
  const clip = useGameClip(gameId, wanted);
  const [playing, setPlaying] = useState(false);
  useEffect(() => setPlaying(false), [clip]);
  const preview = clip ? <video src={clip} className={playing ? 'kns-tile-clip kns-tile-clip-on' : 'kns-tile-clip'} data-on={playing ? '' : undefined} autoPlay muted loop playsInline disablePictureInPicture preload="auto" onPlaying={() => setPlaying(true)} /> : undefined;
  const handlers = {
    // Nur echte Mäuse: Ein Finger „überfährt“ beim Antippen und würde sonst kurz laden.
    onPointerEnter: (event: PointerEvent<HTMLElement>) => event.pointerType === 'mouse' && setHover(true),
    onPointerLeave: () => setHover(false),
    // Fokus zählt nur bei Controller oder Tastatur; sonst liefe beim Laden der Seite der Clip der ersten Kachel.
    onFocus: () => setFocus(document.documentElement.dataset.inputMode !== undefined && document.documentElement.dataset.inputMode !== 'pointer'),
    onBlur: () => setFocus(false),
  };
  return { preview, handlers };
}

/**
 * Spielkachel der Konsole (#607, K3b): Kulisse, Wappen oder Emoji, Name, Spielerzahl, Stern bei
 * Lieblingsspielen, Abzeichen der Controller-Eignung, beim Überfahren oder Fokus ein kurzer Clip (#720). Die ganze Kachel ist ein Link.
 */
/** `released`: Erscheinungsdatum („23.11.2026“), erscheint in der Bibliothek unter „Neueste Spiele“ hinter der Spielerzahl (auf der Kachel kurz „23.11.26“, vorgelesen vollständig). */
export function GameTile({ info, href, favorite, grade, released, restoreId, autoFocus }: { info: GameInfo; href: string; favorite?: boolean; grade?: ControllerGrade; released?: string; restoreId?: string; autoFocus?: boolean }) {
  const art = useTileArt(info.id);
  const scene = useTileScene(info.id);
  const players = playerCountText(info);
  const { preview, handlers } = useTileClip(info.id);
  const label = [info.name, players, released ? `seit ${released}` : '', favorite ? t('console.favorite') : '', grade ? t(`console.grade.${grade}` as Parameters<typeof t>[0]) : '']
    .filter(Boolean)
    .join(', ');
  return (
    <KnsTile
      href={href}
      image={scene}
      art={art ? <img src={art} alt="" loading="lazy" decoding="async" /> : info.emoji}
      title={info.name}
      meta={released ? `${players} · ${released.slice(0, 6)}${released.slice(8)}` : players}
      badge={grade ? GRADE_BADGE[grade] : undefined}
      mark={favorite ? '★' : undefined}
      preview={preview}
      {...handlers}
      data-kns-game={info.id}
      data-kns-id={restoreId ?? info.id}
      data-kns-autofocus={autoFocus ? '' : undefined}
      aria-label={label}
    />
  );
}
