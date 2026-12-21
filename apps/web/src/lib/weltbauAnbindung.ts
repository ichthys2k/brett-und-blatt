import { setzeWeltBearbeiter } from '@brett-und-blatt/world-mutschelbach';
import { bearbeiteteWelt, ladeBau } from './weltbauStore';

/** Lässt die Mehrspieler-Welt Mutschelbach die im Editor gespeicherten Änderungen dieses Geräts zeigen (#2116). */
export function anbinden(): void {
  setzeWeltBearbeiter((welt) => bearbeiteteWelt(welt, ladeBau()));
}
