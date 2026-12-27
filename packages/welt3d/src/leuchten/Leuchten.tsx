/*
 * Leuchten und Farbstimmung als Nachbearbeitung (Versuch): weicher Schein um Leuchtendes und eine milde Tönung nach der
 * Tageszeit. Nur mit `?bloom=1` in der Adresse, nur am Rechner ab Grafikstufe 4 von 5, nie am Handy und nie in der
 * Brille. Ohne den Schalter passiert nichts und das Bündel wird nicht geladen. Eine Welt setzt `<Leuchten />` in ihr
 * `<Canvas>`. Was leuchten soll, bekommt am Stoff `userData={{ glut: <Faktor> }}`.
 */
import { lazy, Suspense } from 'react';
import { useGrafik } from '../grafik';

const LeuchtenBild = lazy(() => import('./LeuchtenBild'));

/** Ab dieser Stufe (0…4), also „Stufe 4 von 5“. */
export const LEUCHTEN_AB_STUFE = 3;

/** Steht der Schalter in der Adresse (auch hinter dem `#`)? */
export const leuchtenGewuenscht = (adresse: string): boolean => /[?&]bloom=1(?![0-9])/.test(adresse);

const amRechner = (): boolean =>
  typeof matchMedia === 'function' && !matchMedia('(pointer: coarse)').matches && !/OculusBrowser|Quest|Mobi|Android|iPhone|iPad/.test(navigator.userAgent);

export function Leuchten() {
  const { stufe } = useGrafik();
  if (typeof window === 'undefined' || stufe < LEUCHTEN_AB_STUFE || !leuchtenGewuenscht(window.location.search + window.location.hash) || !amRechner()) return null;
  return (
    <Suspense fallback={null}>
      <LeuchtenBild />
    </Suspense>
  );
}
