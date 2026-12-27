import { useEffect } from 'react';
import { paths } from '../../lib/router';
import { ConsoleLoadingPage } from '../ConsoleState';

/** Von der Spielseite an den Stausee; ersetzt den Eintrag, damit „Zurück“ nicht wieder hierher führt. */
export function ToStausee() {
  useEffect(() => {
    window.location.replace(paths.stausee);
  }, []);
  return <ConsoleLoadingPage />;
}
