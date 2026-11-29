import { BRIDGE_FROM_PAGE } from './names';

/*
 * Brücke zwischen Web-App und Erweiterung (#1027), läuft als Inhaltsskript auf den Seiten von Brett & Blatt.
 * Sie reicht nur Nachrichten weiter: Die Seite fragt nach dem Stand oder verbindet ihren Pass, der Hintergrund antwortet
 * mit `ExtensionStatus`. Geprüft wird im Hintergrund (`parsePageMessage`, eingetragene Seiten).
 */

function reply(status: unknown): void {
  if (status && typeof status === 'object') window.postMessage(status, window.location.origin);
}

function forward(message: unknown): void {
  chrome.runtime.sendMessage(message).then(reply, () => undefined);
}

window.addEventListener('message', (event: MessageEvent) => {
  if (event.source !== window || event.origin !== window.location.origin) return;
  const data = event.data as { source?: unknown } | null;
  if (data?.source === BRIDGE_FROM_PAGE) forward(data);
});

// Die Seite soll gleich wissen, dass die Erweiterung da ist (sie fragt beim Einhängen zusätzlich selbst nach).
forward({ source: BRIDGE_FROM_PAGE, type: 'ask' });
