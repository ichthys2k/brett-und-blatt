/** HUD der Probewiese: Graben und Schütten (`packages/graben`) mit Zaun, Tor und Hacke (`packages/farmen`). */
import { withFarm } from '@brett-und-blatt/farmen';
import { DIG_HUD } from '@brett-und-blatt/graben';

export const PROBE_HUD = withFarm(DIG_HUD);
/** Mit einem Werkzeug in der Hand. */
export const HOF_HUD = withFarm(DIG_HUD, true);
export const PROBE_HOTBAR = PROBE_HUD.hotbars[0]!;
