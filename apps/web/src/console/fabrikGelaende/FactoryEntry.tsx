/*
 * Wege ins Fabrikspiel (#2577): Es gibt ein Spiel mit einem Stand für Graben, Baukosten, Träger und Geländeaufträge. Frühere
 * Adressen und das Gartentor von Mats führen dorthin.
 */
import { lazy, Suspense, useEffect, useState } from 'react';
import { paths } from '../../lib/router';
import { ConsoleLoadingPage } from '../ConsoleState';
import { hasHomeFactory } from '../graben/homeSite';

const DigWorld = lazy(() => import('../graben/DigWorld').then((m) => ({ default: m.DigWorld })));

/** Ersetzt den Eintrag im Verlauf, damit „Zurück“ nicht wieder am Eingang landet. */
const forward = (path: string): void => window.location.replace(path);

/** Die frühere Adresse `hash` als Adresse des Fabrikspiels; übrige Angaben wie `grossprojekt=1` bleiben. */
export function factoryAddress(hash: string): string {
  const extra = new URLSearchParams(hash.split('?')[1] ?? '');
  for (const key of ['fabrik', ...new URLSearchParams(paths.factory.split('?')[1]).keys()]) extra.delete(key);
  return extra.size > 0 ? `${paths.factory}&${extra}` : paths.factory;
}

/** `?fabrik=1`, `?fabrik=wahl`: Lesezeichen und alte Neuigkeiten. */
export function OldFactoryAddress() {
  useEffect(() => forward(factoryAddress(window.location.hash)), []);
  return <ConsoleLoadingPage />;
}

/** `?graben=1` (Mats am Gartentor): Steht am eigenen Stand schon eine Fabrik, geht es ins Fabrikspiel, sonst nur zum Graben. */
export function DigOrFactory({ planning }: { planning?: boolean | undefined }) {
  const [digOnly, setDigOnly] = useState(false);
  useEffect(() => {
    let gone = false;
    void hasHomeFactory().then((built) => {
      if (gone) return;
      if (built) forward(paths.factory);
      else setDigOnly(true);
    });
    return () => {
      gone = true;
    };
  }, []);
  if (!digOnly) return <ConsoleLoadingPage />;
  return (
    <Suspense fallback={<ConsoleLoadingPage />}>
      <DigWorld home planning={planning} />
    </Suspense>
  );
}
