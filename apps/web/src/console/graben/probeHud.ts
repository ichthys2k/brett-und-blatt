/** HUD der Probewiese: Graben und Schütten (`packages/graben`) mit Zaun, Tor und Hacke (`packages/farmen`). */
import { withFarm } from '@brett-und-blatt/farmen';
import { DIG_HUD } from '@brett-und-blatt/graben';

export const PROBE_HUD = withFarm(DIG_HUD);
/** Mit einem Werkzeug in der Hand; das dritte Werkzeug heißt nach Saat, Brunnen oder Bienenkorb. */
export const HOF_HUDS = {
  grain: withFarm(DIG_HUD, true, 'grain'),
  flax: withFarm(DIG_HUD, true, 'flax'),
  madder: withFarm(DIG_HUD, true, 'madder'),
  well: withFarm(DIG_HUD, true, 'well'),
  hive: withFarm(DIG_HUD, true, 'hive'),
};
export const PROBE_HOTBAR = PROBE_HUD.hotbars[0]!;
