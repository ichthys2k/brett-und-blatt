/* Gewählte Grafikstufe (je Gerät) und ob „Automatisch“ in dieser Sitzung auf sparsam geschaltet hat. */
import { useSyncExternalStore } from 'react';
import { liesWahl, type GrafikWahl } from '../grafik';

const SCHLUESSEL = 'brett-und-blatt:grafik';

/** `?grafik=…` übersteuert die Einstellung (Messungen und Fehlersuche). */
const ausAdresse = (): string | null => (typeof window === 'undefined' ? null : /[?&]grafik=(auto|sparsam|voll)\b/.exec(window.location.hash)?.[1] ?? null);

function gespeichert(): string | null {
  try {
    return localStorage.getItem(SCHLUESSEL);
  } catch {
    return null;
  }
}

let stand: { wahl: GrafikWahl; ruckelt: boolean } = { wahl: liesWahl(ausAdresse() ?? gespeichert()), ruckelt: false };
const horcher = new Set<() => void>();

function setze(neu: Partial<typeof stand>): void {
  stand = { ...stand, ...neu };
  for (const h of horcher) h();
}

export function setzeGrafikWahl(wahl: GrafikWahl): void {
  try {
    localStorage.setItem(SCHLUESSEL, wahl);
  } catch {
    // Ohne Speicher gilt die Wahl nur für diese Sitzung.
  }
  setze({ wahl });
}

export const meldeRuckeln = (): void => setze({ ruckelt: true });

/** Fernsteuerte Browser (Proben, Bildschirmfotos) rechnen ohne Grafikkarte: dort schaltet „Automatisch“ nicht um. */
export const darfSelbstSchalten = (): boolean => ausAdresse() === 'auto' || !(typeof navigator !== 'undefined' && navigator.webdriver);

export function useGrafik(): { wahl: GrafikWahl; ruckelt: boolean; sparsam: boolean } {
  const s = useSyncExternalStore(
    (h) => {
      horcher.add(h);
      return () => void horcher.delete(h);
    },
    () => stand,
  );
  return { ...s, sparsam: s.wahl === 'sparsam' || (s.wahl === 'auto' && s.ruckelt) };
}
