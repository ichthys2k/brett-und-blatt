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

/** Gehört die Datei in die Startschale? */
export function isShellFile(url: string, refs: ReadonlySet<string>): boolean {
  if (refs.has(url)) return true;
  return !url.includes('/') || url.startsWith('icons/');
}
