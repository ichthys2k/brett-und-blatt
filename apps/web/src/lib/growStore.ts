/*
 * Merker fürs Zuwachsen der Fabrik im Gelände (#2577): Er liegt im `localStorage` des Geräts. Die Regeln im Paket kennen keinen
 * Browser; wer hier im Browser einen Bauplatz öffnet, lädt dieses Modul mit.
 */
import { setDeviceGrowStore } from '@brett-und-blatt/fabrik-gelaende/regrow';

setDeviceGrowStore(() => (typeof localStorage === 'undefined' ? null : localStorage));
