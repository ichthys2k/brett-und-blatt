/*
 * Das Echazwerk zu Fuß: die offene Welt, allein und nur über `#/welt/mutschelbach?echazwerk=1`. Die Fabrik steht hier als Zutat
 * auf der Baufläche; ohne diesen Link ändert sich in der Stadt nichts, und nichts davon geht ins Netz.
 */
import { useMemo, useState } from 'react';
import { LOBBY_WORLD_ID } from '../../lib/worlds';
import { navigate, paths } from '../../lib/router';
import { ConsoleWorld } from '../welten/ConsoleWorld';
import { FabrikInWelt } from './FabrikInWelt';
import { ZU_FUSS } from './flaeche';
import { holeWerk } from './werk';
import './echazwerk.css';

export function EchazwerkWelt() {
  const [nah, setNah] = useState(false);
  const werk = useMemo(() => ({ start: ZU_FUSS, inhalt: <FabrikInWelt werk={holeWerk('echazwerk')} onNah={setNah} /> }), []);
  return (
    <>
      <ConsoleWorld worldId={LOBBY_WORLD_ID} werk={werk} />
      {nah && (
        <div className="ezw-zu-fuss">
          <button type="button" className="ezw-knopf" data-haupt="" onClick={() => navigate(paths.echazwerk)}>Bauansicht</button>
        </div>
      )}
    </>
  );
}
