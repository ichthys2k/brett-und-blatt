/*
 * Merker fürs Zuwachsen der Fabrik im Gelände (#2577): Er liegt im `localStorage` des Geräts. Die Regeln im Paket kennen keinen
 * Browser; wer hier im Browser einen Bauplatz öffnet, lädt dieses Modul mit.
 */
import { setDeviceGrowStore } from '@brett-und-blatt/fabrik-gelaende/regrow';
import { OLD_FACTORY, grownSuffix } from './factoryStore';

let owner = OLD_FACTORY;
/** Bauplätze, die ab jetzt geöffnet werden, gehören zu dieser Fabrik; ohne Angabe gilt der gemeinsame Merker des Geräts. */
export function setGrowOwner(id: string = OLD_FACTORY): void {
  owner = id;
}

setDeviceGrowStore(() => {
  if (typeof localStorage === 'undefined') return null;
  // Schon geöffnete Plätze behalten ihren Besitzer.
  const suffix = grownSuffix(owner);
  return { getItem: (key) => localStorage.getItem(key + suffix), setItem: (key, value) => localStorage.setItem(key + suffix, value) };
});
