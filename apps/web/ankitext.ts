import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

/*
 * Inhaltsdateien als Anki-Text (`content/**\/*.txt`, Lernen-Hub #792): `import text from '…/tiere.txt'` liefert den Inhalt als
 * Zeichenkette. Gilt für die Web-App, die VR-App und alle Tests (Vitest); der Spieleserver nimmt dafür die eingebaute Regel von
 * Wrangler. Typen in `content/inhalte.d.ts`. Vite selbst hielte `.txt` für eine Bilddatei o. Ä. und gäbe nur ihre Adresse zurück –
 * deshalb lädt dieses Plugin die Datei vorher selbst.
 * Im Worker der Web-App gilt es über `worker.plugins` ebenso.
 */
export function ankiText(): Plugin {
  return {
    name: 'brett-und-blatt:anki-text',
    enforce: 'pre',
    load(id) {
      const [path, query] = id.split('?');
      if (!path!.endsWith('.txt') || query) return null;
      this.addWatchFile(path!);
      // `moduleType`: Rolldown (Build) läse `.txt` sonst noch einmal als Text und verpackte die Zeichenkette doppelt.
      return { code: `export default ${JSON.stringify(readFileSync(path!, 'utf8'))};`, map: null, moduleType: 'js' };
    },
  };
}
