type SaveDataConnection = { saveData?: boolean };

/** Darf Zierbewegung laufen? Nein bei „Bewegung reduzieren“ im System und bei „Datensparmodus“ (#1395). */
export function motionAllowed(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  const connection = (navigator as Navigator & { connection?: SaveDataConnection }).connection;
  return !connection?.saveData;
}
