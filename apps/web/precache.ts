/*
 * Was der Service Worker vorab speichert. Früher war es das ganze Bundle (rund 1.260 Dateien je Gerät und nach jeder
 * Veröffentlichung wieder viele davon) – in der Schule teilen sich alle Geräte eine IP-Adresse, und GitHub Pages
 * antwortete mit „Rate limit exceeded“. Jetzt nur noch die Startschale: was `index.html` selbst lädt, dazu die
 * kleinen Dateien im Wurzelverzeichnis. Alles andere speichert der Service Worker beim ersten Gebrauch.
 */

/** Alle Dateien, auf die `index.html` verweist, als Pfade relativ zum Ausgabeordner. */
export function shellReferences(html: string, base = '/'): Set<string> {
  const refs = new Set<string>();
  for (const [, url] of html.matchAll(/\b(?:src|href)="([^"]+)"/g)) {
    const path = url!.startsWith(base) ? url!.slice(base.length) : url!.replace(/^\.?\//, '');
    refs.add(path);
  }
  return refs;
}

/**
 * Die Startschale für den Vorab-Speicher. Bricht ab, wenn eine Datei unter `assets/`, die `index.html` lädt, fehlt
 * (ausgeschlossen oder zu groß): Sonst bliebe die App nach dem ersten Besuch ohne Netz leer.
 */
export function shellEntries<T extends { url: string }>(entries: readonly T[], html: string, base = '/'): T[] {
  const refs = shellReferences(html, base);
  const urls = new Set(entries.map((entry) => entry.url));
  const missing = [...refs].filter((ref) => ref.startsWith('assets/') && !urls.has(ref));
  if (missing.length > 0) throw new Error(`Startschale unvollständig, nicht im Vorab-Speicher: ${missing.join(', ')}`);
  return entries.filter((entry) => isShellFile(entry.url, refs));
}

/**
 * Von Hand benannte Stücke. Vites Nachlade-Helfer bekommt mit höherem Vorrang ein eigenes kleines Stück: Sonst zieht
 * ihn die Gruppe „fragenimport“ als Abhängigkeit mit, und der ganze Fragen-Import gehört zur Startschale.
 */
export const CHUNK_GROUPS = [
  { name: 'nachlader', test: /vite\/preload-helper/, priority: 2 },
  {
    name: (id: string): string | null => {
      if (/packages\/games\/[^/]+\/src\/meta\.ts$/.test(id)) return 'katalog';
      // Fragen-Import (#1767): die Leser und jszip liegen zusammen in einem eigenen, nachgeladenen Stück.
      if (/node_modules\/(?:\.pnpm\/)?(?:@teacherdotdev|jszip|lie@|pako|readable-stream|setimmediate|immediate)/.test(id)) return 'fragenimport';
      return null;
    },
    priority: 1,
  },
];

/** Gehört die Datei in die Startschale? */
export function isShellFile(url: string, refs: ReadonlySet<string>): boolean {
  // Die Anmeldung des Service Workers lädt `workbox-window` gleich beim Start nach.
  if (refs.has(url) || /^assets\/workbox-window[^/]*\.js$/.test(url)) return true;
  return !url.includes('/') || url.startsWith('icons/');
}
