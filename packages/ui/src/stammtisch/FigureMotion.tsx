import { useEffect, useRef, useState } from 'react';
import { idleSources, lipsyncSource, motionSources, pickNextIdle, type Motion } from './motion';

const calmQuery = '(prefers-reduced-motion: reduce)';

/** Zierbewegung erlaubt? Nicht bei „Bewegung reduzieren“ und nicht im Datensparmodus. */
function motionAllowed(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.matchMedia === 'function' && window.matchMedia(calmQuery).matches) return false;
  return !(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
}

function useMotionAllowed(): boolean {
  const [allowed, setAllowed] = useState(motionAllowed);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia(calmQuery);
    const update = () => setAllowed(motionAllowed());
    query.addEventListener?.('change', update);
    return () => query.removeEventListener?.('change', update);
  }, []);
  return allowed;
}

function loadSources(video: HTMLVideoElement, sources: readonly { src: string; type: string }[], loop: boolean, tag: string) {
  video.replaceChildren(
    ...sources.map(({ src, type }) => {
      const source = document.createElement('source');
      source.src = src;
      source.type = type;
      return source;
    }),
  );
  video.loop = loop;
  video.dataset.motion = tag;
  video.load();
}

/**
 * Bewegtes Porträt einer Figur (#1395, #1423) über dem Standbild:
 * - Gibt es für `said` einen lippensynchronen Clip (`lippensync/<figur>-<hash>.mp4`), läuft genau dieser einmal ab.
 * - Sonst läuft der passende Bewegungs-Clip aus `bewegt/` und danach die Ruhe-Schleife (oder weich zurück ins
 *   Standbild, wenn die Figur keine Ruhe-Schleife hat).
 * Zwei Videos wechseln sich ab, damit Übergänge ohne Ladepause gelingen. Das Standbild darunter bleibt der Rückfall
 * (Bewegung reduzieren, Datensparmodus, Fehler).
 */
export function FigureMotion({ figure, motion, said, className = 'bub-quiet-motion' }: { figure: string; motion: Motion; said?: string; className?: string }) {
  const allowed = useMotionAllowed();
  const [failed, setFailed] = useState(false);
  const videos = [useRef<HTMLVideoElement>(null), useRef<HTMLVideoElement>(null)] as const;
  const front = useRef(0);
  const lastIdle = useRef(-1);
  const queued = useRef<Motion | null>(null);
  const [shown, setShown] = useState<number | null>(null);
  const idleVariants = idleSources(figure);
  const hasIdle = idleVariants.length > 0;
  const hasMotionSet = motionSources(figure, 'sprechen1').length > 0;

  // Clip im hinteren Video laden und nach vorn holen, sobald er läuft.
  const showSources = (sources: readonly { src: string; type: string }[], loop: boolean, tag: string) => {
    if (sources.length === 0) return;
    const back = videos[1 - front.current]!.current;
    if (!back) return;
    loadSources(back, sources, loop, tag);
    back.onplaying = () => {
      back.onplaying = null;
      front.current = 1 - front.current;
      setShown(front.current);
      videos[1 - front.current]!.current?.pause();
    };
    back.play().catch((error: unknown) => {
      // Ein neuer Clip oder das Abbauen der Ansicht bricht das Abspielen ab; das ist kein Fehler.
      if ((error as { name?: string } | null)?.name !== 'AbortError') setFailed(true);
    });
  };

  const showIdle = () => {
    const picked = pickNextIdle(idleVariants, lastIdle.current);
    if (!picked) {
      setShown(null);
      return;
    }
    lastIdle.current = picked.index;
    showSources(picked.sources, idleVariants.length === 1, 'ruhe');
  };

  const show = (next: Motion) => {
    if (next === 'ruhe') {
      showIdle();
      return;
    }
    showSources(motionSources(figure, next), false, next);
  };

  // Beginn: Ruhe-Schleife (oder zufällige Ruhe-Clips, falls vorhanden).
  useEffect(() => {
    if (!allowed || failed) return;
    front.current = 1;
    lastIdle.current = -1;
    if (hasIdle) showIdle();
    return () => videos.forEach((v) => v.current?.pause());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allowed, failed, figure, hasIdle]);

  // Lippensync-Clip für die aktuelle Sprechzeile hat Vorrang (#1423).
  const lipSrc = lipsyncSource(figure, said);
  useEffect(() => {
    if (!allowed || failed || !lipSrc) return;
    queued.current = null;
    showSources([{ src: lipSrc, type: 'video/mp4' }], false, `lipsync:${lipSrc}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lipSrc, allowed, failed]);

  // Allgemeine Bewegung (#1395), wenn kein Lippensync-Clip für diese Zeile da ist.
  useEffect(() => {
    if (!allowed || failed || lipSrc || motion === 'ruhe' || !hasMotionSet) return;
    const current = videos[front.current]!.current?.dataset.motion;
    if (!current || current === 'ruhe') show(motion);
    else queued.current = motion;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [motion, lipSrc, allowed, failed, hasMotionSet]);

  if (!allowed || failed) return null;
  const onEnded = () => {
    if (queued.current && hasMotionSet) {
      const next = queued.current;
      queued.current = null;
      show(next);
      return;
    }
    queued.current = null;
    if (hasIdle) showIdle();
    else setShown(null);
  };
  return (
    <>
      {[0, 1].map((i) => (
        <video
          key={i}
          ref={videos[i]}
          className={className}
          data-shown={shown === i || undefined}
          muted
          playsInline
          disablePictureInPicture
          preload="none"
          aria-hidden="true"
          tabIndex={-1}
          onEnded={onEnded}
          onError={() => setFailed(true)}
        />
      ))}
    </>
  );
}
