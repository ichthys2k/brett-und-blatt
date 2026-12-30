/* Kurze Meldung nach dem Nachholen. Bleibt stehen, bis man sie wegklickt oder eine Weile spielt. */
import { useEffect } from 'react';
import { rueckkehrText } from '@brett-und-blatt/fabrik-gelaende/echazwerk/abwesenheit';
import type { Rueckkehr } from '@brett-und-blatt/fabrik-gelaende/echazwerk/protokoll';

const BLEIBT_MS = 20_000;

export function Rueckkehrer({ rueckkehr, onZu }: { rueckkehr: Rueckkehr; onZu: () => void }) {
  useEffect(() => {
    const id = window.setTimeout(onZu, BLEIBT_MS);
    return () => window.clearTimeout(id);
  }, [rueckkehr, onZu]);
  return (
    <div className="ezw-rueckkehr" role="status" data-testid="echazwerk-rueckkehr">
      <p>{rueckkehrText(rueckkehr)}</p>
      <button type="button" className="ezw-knopf" onClick={onZu}>Schön!</button>
    </div>
  );
}
