import { useEffect, useState } from 'react';

type SaveDataConnection = { saveData?: boolean };

/** Darf Zierbewegung laufen? Nein bei „Bewegung reduzieren“ im System und bei „Datensparmodus“ (#1395). */
export function motionAllowed(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  const connection = (navigator as Navigator & { connection?: SaveDataConnection }).connection;
  return !connection?.saveData;
}

/** Wie `motionAllowed`, folgt aber einer Änderung der Systemeinstellung, während die Seite offen ist. */
export function useMotionAllowed(): boolean {
  const [allowed, setAllowed] = useState(motionAllowed);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setAllowed(motionAllowed());
    query.addEventListener?.('change', update);
    return () => query.removeEventListener?.('change', update);
  }, []);
  return allowed;
}
