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
export function StadtEinstieg({ allein, forceFallback, children }: { allein: boolean; forceFallback: boolean; children: ReactNode }) {
  const aktiv = !allein && mutschelbachOeffentlich() && (typeof navigator === 'undefined' || navigator.onLine !== false);
  const [aufgegeben, setAufgegeben] = useState(false);

  useEffect(() => {
    if (!aktiv) return;
    let alive = true;
    enterMutschelbach()
      .then((entry) => {
        // Ersetzt den Eintrag, damit „Zurück“ nicht wieder hierher führt.
        if (alive) window.location.replace(paths.worldRoom('mutschelbach', entry.code, forceFallback ? { fallback: true } : undefined));
      })
      .catch(() => {
        if (alive) setAufgegeben(true);
      });
    return () => {
      alive = false;
    };
  }, [aktiv, forceFallback]);

  if (!aktiv || aufgegeben) return <>{children}</>;
  return <ConsoleLoadingPage />;
}
