/*
 * Das Echazwerk zu Fuß: die offene Welt, allein und nur über `#/welt/mutschelbach?echazwerk=1`. Die Fabrik steht hier als Zutat
 * auf der Baufläche; ohne diesen Link ändert sich in der Stadt nichts, und nichts davon geht ins Netz.
 */
import { useMemo, useState, useSyncExternalStore } from 'react';
import { LOBBY_WORLD_ID } from '../../lib/worlds';
import { navigate, paths } from '../../lib/router';
import { ConsoleWorld } from '../welten/ConsoleWorld';
import { FabrikInWelt } from './FabrikInWelt';
import { Gueterbahn } from './Gueterbahn';
import { bahnhofKoerper } from './bahnform';
import { FLAECHE, ZU_FUSS } from './flaeche';
import { koerperVon } from './koerper';
import { gemerkterPlatz } from './platzMerker';
import { holeWerk } from './werk';
import { PFULLINGEN } from '@brett-und-blatt/fabrik-gelaende/echazwerk/zug';
import './echazwerk.css';

export function EchazwerkWelt() {
  const [nah, setNah] = useState(false);
  const fabrik = useMemo(() => holeWerk(gemerkterPlatz()), []);
  // Zu Fuß baut niemand; der Bau kommt also einmal, sobald der Arbeitsfaden ihn hat.
  const { bau } = useSyncExternalStore(fabrik.abonniere, () => fabrik.stand);
  const werk = useMemo(() => ({ start: ZU_FUSS, inhalt: <><FabrikInWelt werk={fabrik} onNah={setNah} /><Gueterbahn werk={fabrik} hier={PFULLINGEN} schau /></>, blocker: [...(bau ? koerperVon(bau) : []), ...bahnhofKoerper(FLAECHE.x0, FLAECHE.z0)] }), [fabrik, bau]);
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
