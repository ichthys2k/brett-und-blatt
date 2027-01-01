import { mitWahl } from '../../lib/grabenWeg';
import { standortVergessen } from '@brett-und-blatt/world-mutschelbach/standort';
import { ankunftMerken } from '../../lib/mutschelbachPortale';
import { useEffect, useState, type ReactNode } from 'react';
import { enterMutschelbach, mutschelbachOeffentlich } from '../../lib/mutschelbachInstanz';
import { paths } from '../../lib/router';
import { ConsoleLoadingPage } from '../ConsoleState';

/*
 * Einstieg in die öffentliche Stadt (D2 #2161): Wer `#/welt/mutschelbach` ohne Raumcode öffnet und online ist, betritt
 * die erste Instanz „Mutschelbach 1–7“ mit freiem Platz, ohne Konto und ohne Rückfrage. Offline, ohne Server, bei
 * Fehler oder voller Stadt, mit `?allein=1` oder mit abgeschaltetem Schalter `MUTSCHELBACH_PUBLIC` läuft die Stadt
 * allein (`children`). Mit Raumcode ist der Raum privat und dieser Einstieg wird nicht verwendet.
 */
export function StadtEinstieg({ allein, forceFallback, ziel, children }: { allein: boolean; forceFallback: boolean; ziel?: string; children: ReactNode }) {
  const aktiv = !allein && mutschelbachOeffentlich() && (typeof navigator === 'undefined' || navigator.onLine !== false);
  const [aufgegeben, setAufgegeben] = useState(false);

  useEffect(() => {
    if (!aktiv) return;
    let alive = true;
    enterMutschelbach()
      .then((entry) => {
        // Ersetzt den Eintrag, damit „Zurück“ nicht wieder hierher führt.
        if (!alive) return;
        // Ankunftsort aus dem Link über die Weiterleitung in die öffentliche Stadt retten.
        if (ziel) {
          standortVergessen();
          ankunftMerken(ziel);
        }
        window.location.replace(mitWahl(paths.worldRoom('mutschelbach', entry.code, forceFallback ? { fallback: true } : undefined), window.location.hash));
      })
      .catch(() => {
        if (alive) setAufgegeben(true);
      });
    return () => {
      alive = false;
    };
  }, [aktiv, forceFallback, ziel]);

  if (!aktiv || aufgegeben) return <>{children}</>;
  return <ConsoleLoadingPage />;
}
