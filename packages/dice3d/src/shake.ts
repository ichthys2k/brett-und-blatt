import { useEffect, useRef } from 'react';

/*
 * Schütteln zum Würfeln (#811): Beschleunigung über `devicemotion`. iOS fragt erst nach Erlaubnis
 * (`requestShakePermission` muss aus einem Antippen heraus aufgerufen werden).
 */

type MotionWithPermission = typeof DeviceMotionEvent & { requestPermission?: () => Promise<'granted' | 'denied'> };

export function shakeSupported(): boolean {
  return typeof window !== 'undefined' && 'DeviceMotionEvent' in window;
}

/** Fragt (nur auf iOS nötig) nach Zugriff auf die Bewegungssensoren. */
export async function requestShakePermission(): Promise<boolean> {
  if (!shakeSupported()) return false;
  const ctor = window.DeviceMotionEvent as MotionWithPermission;
  if (typeof ctor.requestPermission !== 'function') return true;
  try {
    return (await ctor.requestPermission()) === 'granted';
  } catch {
    return false;
  }
}

/** Ruft `onShake` auf, wenn das Gerät kräftig geschüttelt wird (höchstens alle 1,2 s). */
export function useShake(onShake: () => void, enabled: boolean, threshold = 22) {
  const cb = useRef(onShake);
  cb.current = onShake;
  useEffect(() => {
    if (!enabled || !shakeSupported()) return;
    let last = 0;
    const onMotion = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity ?? e.acceleration;
      if (!a) return;
      const force = Math.hypot(a.x ?? 0, a.y ?? 0, a.z ?? 0);
      // Mit Schwerkraft liegt der Ruhewert bei etwa 9,8.
      if (force < threshold) return;
      const now = Date.now();
      if (now - last < 1200) return;
      last = now;
      cb.current();
    };
    window.addEventListener('devicemotion', onMotion);
    return () => window.removeEventListener('devicemotion', onMotion);
  }, [enabled, threshold]);
}
