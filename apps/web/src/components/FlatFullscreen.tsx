import { useEffect, useState } from 'react';
import { FullscreenIcon, canUseNativeFullscreen, currentFullscreenElement } from '@brett-und-blatt/tisch3d/fullscreen';
import { t } from '../i18n';

/**
 * Vollbild am flachen Spieltisch (Handy quer, blendet die Adresszeile aus). Nur per Knopf, nie von selbst.
 * In der installierten App gibt es keine Adresszeile, und ohne Fullscreen-API (iPhone) bewirkt der Knopf nichts:
 * Dort bleibt er weg.
 */
function canOfferFullscreen(): boolean {
  if (typeof document === 'undefined' || !canUseNativeFullscreen(document.documentElement)) return false;
  if (document.fullscreenEnabled === false) return false;
  return !window.matchMedia('(display-mode: standalone), (display-mode: minimal-ui)').matches;
}

const leaveFullscreen = () => {
  if (currentFullscreenElement() === document.documentElement) void Promise.resolve(document.exitFullscreen?.()).catch(() => undefined);
};

/** Beim Verlassen des Spieltischs endet auch das Vollbild. */
export function useLeaveFullscreenOnExit(): void {
  useEffect(() => leaveFullscreen, []);
}

export function FlatFullscreenButton() {
  const [full, setFull] = useState(() => currentFullscreenElement() !== null);
  useEffect(() => {
    const onChange = () => setFull(currentFullscreenElement() !== null);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  if (!canOfferFullscreen()) return null;
  const label = full ? t('play.fullscreenExit') : t('play.fullscreen');
  return (
    <button
      type="button"
      className="bub-flat-fullscreen"
      aria-label={label}
      title={label}
      aria-pressed={full}
      onClick={() => (full ? leaveFullscreen() : void Promise.resolve(document.documentElement.requestFullscreen?.()).catch(() => undefined))}
    >
      <FullscreenIcon active={full} />
    </button>
  );
}
