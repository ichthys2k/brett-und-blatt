/*
 * Der Eingang ins Fabrikspiel (#2577, 1.1.2027): Es gibt ein Spiel mit einem Stand für Graben, Baukosten, Träger und
 * Geländeaufträge. Wer noch eine bisherige Fabrik hat (Bauen kostenlos), wählt; an ihr wird nichts geändert.
 */
import { KnsButton, KnsEmpty } from '@brett-und-blatt/ui';
import { lazy, Suspense, useEffect, useState } from 'react';
import { navigate, paths } from '../../lib/router';
import { ConsoleLoadingPage, ConsoleStatePage } from '../ConsoleState';
import { hasHomeFactory } from '../graben/homeSite';
import { hasOldFactory } from './soloFactory';

const DigWorld = lazy(() => import('../graben/DigWorld').then((m) => ({ default: m.DigWorld })));

/** Ersetzt den Eintrag im Verlauf, damit „Zurück“ nicht wieder am Eingang landet. */
const forward = (path: string): void => window.location.replace(path);

export function FactoryDoor() {
  const [choose, setChoose] = useState(false);
  useEffect(() => {
    let gone = false;
    void hasOldFactory()
      // Lässt sich nichts lesen, sagt das Spiel selbst Bescheid.
      .catch(() => false)
      .then((old) => {
        if (gone) return;
        if (old) setChoose(true);
        else forward(paths.factoryHome);
      });
    return () => {
      gone = true;
    };
  }, []);
  if (!choose) return <ConsoleLoadingPage />;
  return (
    <ConsoleStatePage>
      <KnsEmpty
        icon="🏠" title="Welche Fabrik?"
        text="Neu mit Graben, Baukosten und Trägern. Deine bisherige bleibt, wie sie ist."
        action={
          <div className="kns-state-actions">
            <KnsButton variant="primary" data-bub-autofocus="" onClick={() => navigate(paths.factoryHome)}>Neues Fabrikspiel</KnsButton>
            <KnsButton onClick={() => navigate(paths.factoryOld)}>Bisherige Fabrik</KnsButton>
          </div>
        }
      />
    </ConsoleStatePage>
  );
}

/** `?graben=1` (Mats am Gartentor): Steht am eigenen Stand schon eine Fabrik, geht es ins Fabrikspiel, sonst nur zum Graben. */
export function DigOrFactory({ planning }: { planning?: boolean | undefined }) {
  const [digOnly, setDigOnly] = useState(false);
  useEffect(() => {
    let gone = false;
    void hasHomeFactory().then((built) => {
      if (gone) return;
      if (built) forward(paths.factoryHome);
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
