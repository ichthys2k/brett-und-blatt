/*
 * Leichter Teil der Klötzchen-Figur (#1587) ohne three.js: WebGL-Prüfung und Wahl der Qualität. Die Web-App lädt nur
 * diesen Teil sofort; `FigureStage` (mit three.js) kommt erst über `React.lazy`.
 */

/** Hart (Handy, nur Umriss) oder rund (starke Geräte), wie im Konzept entschieden. */
export type Figure3dQuality = 'einfach' | 'schoen';

/** WebGL verfügbar? Sonst bleibt die 2D-Figur. */
export function canUseWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return !!(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

/** Rund nur mit feinem Zeiger, breitem Fenster und mindestens sechs Kernen; sonst hart. */
export function figure3dQuality(): Figure3dQuality {
  if (typeof window === 'undefined') return 'einfach';
  const fine = window.matchMedia?.('(pointer: fine)').matches === true;
  const wide = window.innerWidth >= 900;
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency ?? 2 : 2;
  return fine && wide && cores >= 6 ? 'schoen' : 'einfach';
}
