import { setzeWeltBearbeiter } from '@brett-und-blatt/world-mutschelbach';
import { holeStandardBau } from './weltbauStandard';
import { bearbeiteteWelt, ladeBau } from './weltbauStore';

/**
 * Lässt die Mehrspieler-Welt Mutschelbach die Standardstadt zeigen, die der Betreiber im Editor veröffentlicht hat (#2116), damit alle dieselbe Stadt
 * sehen. Gibt es keinen veröffentlichten Stand (oder der Server fehlt), gelten die im Editor gespeicherten Änderungen dieses Geräts.
 */
export async function anbinden(): Promise<void> {
  const standard = await holeStandardBau();
  setzeWeltBearbeiter((welt) => bearbeiteteWelt(welt, standard ? standard.doc : ladeBau()));
}
