import { useEffect, useState } from 'react';

const calmQuery = '(prefers-reduced-motion: reduce)';

/** Darf ein animierter Kulissen-Loop laufen? Nicht bei „Bewegung reduzieren“ oder Datensparmodus. */
function allowedNow(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.matchMedia === 'function' && window.matchMedia(calmQuery).matches) return false;
  return !(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
}

/**
 * Animierter Hintergrund-Loop für einen Raum am Märchenstammtisch (Märchenwald, Hexenküche, Kyffhäuser, Rheinfelsen).
 * Blendet sanft über das gemalte Standbild ein, sobald das Video läuft; bei Fehler, Datensparmodus oder
 * `prefers-reduced-motion` bleibt nahtlos das Standbild sichtbar.
 */
export function RoomVideo({ src, className = 'bub-quiet-room-video' }: { src?: string; className?: string }) {
  const [allowed, setAllowed] = useState(allowedNow);
  const [shown, setShown] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const q = window.matchMedia(calmQuery);
    const update = () => setAllowed(allowedNow());
    q.addEventListener?.('change', update);
    return () => q.removeEventListener?.('change', update);
  }, []);

  useEffect(() => {
    setShown(false);
    setFailed(false);
  }, [src]);

  if (!src || !allowed || failed) return null;
  return (
    <video
      key={src}
      src={src}
      className={className}
      data-shown={shown || undefined}
      autoPlay
      loop
      muted
      playsInline
      disablePictureInPicture
      preload="metadata"
      aria-hidden="true"
      tabIndex={-1}
      onPlaying={() => setShown(true)}
      onError={() => setFailed(true)}
    />
  );
}
