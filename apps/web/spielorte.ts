import { fileURLToPath } from 'node:url';
import { runnerImport, type Plugin } from 'vite';

/*
 * Miniaturwelten der Spiel-Schauplätze (#2577) für die normale Oberfläche: beim Bauen aus Mutschelbach geschnitten, damit
 * kein Gerät dafür erst die ganze Welt erzeugen muss (am Kindle Sekunden). `virtual:spielorte-miniatur` liefert je
 * Spiel-id die Vorgabe für `miniaturKulisse`.
 */
const ID = 'virtual:spielorte-miniatur';
const WELT = fileURLToPath(new URL('../../packages/worlds/mutschelbach/src/spielorte/', import.meta.url));

interface Ort {
  id: string;
  name: string;
  miniatur: object;
  spiele: readonly { id: string; params: Readonly<Record<string, string>> }[];
}

const runden = (_: string, v: unknown): unknown => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v);

export function spielorte(): Plugin {
  return {
    name: 'brett-und-blatt:spielorte-miniatur',
    resolveId: (id) => (id === ID ? `\0${ID}` : null),
    async load(id) {
      if (id !== `\0${ID}`) return null;
      const index = await runnerImport<{ SPIELORTE: readonly Ort[]; STADT_ORTE: readonly Ort[] }>(`${WELT}index.ts`, { configFile: false, logLevel: 'error' });
      const mini = await runnerImport<{ miniaturWelt: (ort: Ort) => unknown; miniaturTeile: (welt: unknown, ort: Ort) => unknown }>(`${WELT}miniatur.ts`, { configFile: false, logLevel: 'error' });
      for (const datei of [...index.dependencies, ...mini.dependencies]) this.addWatchFile(datei);
      const daten: Record<string, unknown> = {};
      for (const ort of [...index.module.SPIELORTE, ...index.module.STADT_ORTE]) {
        const spiele = ort.spiele.filter((s) => s.params.schauplatz);
        if (spiele.length === 0) continue;
        const vorgabe = { id: ort.id, name: ort.name, ...ort.miniatur, teile: mini.module.miniaturTeile(mini.module.miniaturWelt(ort), ort) };
        for (const spiel of spiele) daten[spiel.id] ??= vorgabe;
      }
      // Als JSON-Text: Der Browser liest ihn schneller als ein großes Objektliteral.
      return { code: `export default JSON.parse(${JSON.stringify(JSON.stringify(daten, runden))});`, map: null };
    },
  };
}
