import { useEffect, useRef, useState } from 'react';
import { motionSources, type Motion } from './motion';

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

function load(video: HTMLVideoElement, figure: string, motion: Motion) {
  video.replaceChildren(
    ...motionSources(figure, motion).map(({ src, type }) => {
      const source = document.createElement('source');
      source.src = src;
      source.type = type;
      return source;
    }),
  );
  video.loop = motion === 'ruhe';
  video.dataset.motion = motion;
  video.load();
}

/**
 * Bewegtes Porträt einer Figur (#1395) über dem Standbild: Ruhe-Schleife, und wenn die Figur spricht oder eine
 * Marotte zeigt, einmal der passende Clip, danach wieder Ruhe. Zwei Videos wechseln sich ab, damit der Übergang ohne
 * Ladepause gelingt. `className` setzt das Spiel (eigenes Präfix, z. B. `poker-quiet-motion`). Das Standbild darunter bleibt der Rückfall (Bewegung reduzieren, Datensparmodus, Fehler).
 */
export function FigureMotion({ figure, motion, className = 'bub-quiet-motion' }: { figure: string; motion: Motion; className?: string }) {
  const allowed = useMotionAllowed();
  const [failed, setFailed] = useState(false);
  const videos = [useRef<HTMLVideoElement>(null), useRef<HTMLVideoElement>(null)] as const;
  const front = useRef(0);
  const queued = useRef<Motion | null>(null);
  const [shown, setShown] = useState<number | null>(null);

  // Clip im hinteren Video laden und nach vorn holen, sobald er läuft.
  const show = (next: Motion) => {
    const back = videos[1 - front.current]!.current;
    if (!back) return;
    load(back, figure, next);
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

  // Beginn: Ruhe-Schleife.
  useEffect(() => {
    if (!allowed || failed) return;
    front.current = 1;
    show('ruhe');
    return () => videos.forEach((v) => v.current?.pause());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allowed, failed, figure]);

  // Neue Bewegung: sofort, wenn gerade Ruhe läuft; sonst nach dem laufenden Clip.
  useEffect(() => {
    if (!allowed || failed || motion === 'ruhe') return;
    const current = videos[front.current]!.current?.dataset.motion;
    if (!current || current === 'ruhe') show(motion);
    else queued.current = motion;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [motion, allowed, failed]);

  if (!allowed || failed) return null;
  const onEnded = () => {
    const next = queued.current ?? 'ruhe';
    queued.current = null;
    show(next);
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
