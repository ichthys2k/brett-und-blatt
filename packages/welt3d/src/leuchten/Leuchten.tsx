/*
 * Leuchten und Farbstimmung als Nachbearbeitung: weicher Schein um Leuchtendes und eine milde Tönung nach der
 * Tageszeit. Am Rechner ab Grafikstufe 4 von 5 von allein an (seit 27.12.2026), `?bloom=0` in der Adresse schaltet ab; nie
 * am Handy und nie in der Brille. Wo es aus ist, wird das Bündel nicht geladen. Eine Welt setzt `<Leuchten />` in ihr
 * `<Canvas>`. Was leuchten soll, bekommt am Stoff `userData={{ glut: <Faktor> }}`.
 */
import { lazy, Suspense } from 'react';
import { useGrafik } from '../grafik';

const LeuchtenBild = lazy(() => import('./LeuchtenBild'));

/** Ab dieser Stufe (0…4), also „Stufe 4 von 5“. */
export const LEUCHTEN_AB_STUFE = 3;

/** An, solange die Adresse (auch hinter dem `#`) nicht mit `bloom=0` abschaltet. */
export const leuchtenGewuenscht = (adresse: string): boolean => !/[?&]bloom=0(?![0-9])/.test(adresse);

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
