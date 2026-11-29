import { display as rawDisplay, type WidgetStore } from './widget';
import type { WidgetLink } from './code';
import { withGermanNumbers } from './locale';

/*
 * Einstieg der Logik-Datei für das QML des Plasma-Widgets (#1028). `scripts/build.mjs` baut daraus `contents/ui/logic.js`
 * (ES2016, Polyfills aus `polyfills.js` davor); im QML heißt sie `Logic.Bub`.
 */
export { CLIENT_ID, applyPoll, applySync, bake, connect, loadStore, modeOf, pageUrl, poll, readLink, saveStore, sync, syncFailed } from './widget';
export const VERSION = '0.1.0';

export function display(store: WidgetStore, link: WidgetLink | null, now: number) {
  return withGermanNumbers(() => rawDisplay(store, link, now));
}
