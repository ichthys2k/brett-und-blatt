import { bildMime, kompendiumBilder } from './kompendiumBilder';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { relative, resolve } from 'node:path';
import { runnerImport, type Plugin } from 'vite';
import { buildApkg, COMPENDIUM_CATEGORIES, compendiumCatalogFromTexts, contentFormatOf, contentPackCollection, figureMediaSvg, loadAllMaps, readContentPack, usedMedia, type ApkgDeps } from '../../packages/engine/src';
import { sqlDeps } from './src/lib/ankiSql';
import { bundleOf, isForLearning } from './src/lib/notForLearning';

/*
 * Inhalte, die ein Spiel erst zur Laufzeit lädt, statt sie ins JS-Bundle zu backen.
 * Der Fragenkatalog des Bibel-Quiz (und die Wortspiel-Kataloge) kommt im Normalfall vom Spieleserver; die Datei hier
 * ist der Rückfall, damit das Spiel auch ohne Server und ohne Internet startet (und der
 * Rauchtest ohne laufenden Server grün bleibt). Quelle ist seit #792 die Anki-Textdatei unter `content/`
 * (z. B. `content/bibelquiz/fragen.txt`); ausgeliefert wird daraus wie bisher JSON in der Form, die die Spiele kennen
 * – eine Datei, zwei Wege. Die PWA speichert sie mit dem Rest der App vorab.
 *
 * Dazu kommen die offiziellen Pakete zum Herunterladen (Lernen-Hub #792): Jede Datei `content/<pfad>.txt` liegt unter
 * `inhalte/<pfad>.txt` (Anki-Text) und `inhalte/<pfad>.apkg` (Anki-Paket mit den Notiztypen von Brett & Blatt und den Bildern),
 * `inhalte/index.json` zählt sie auf. Beides wird nicht vorab gespeichert.
 */
const KATALOGE = [
  { datei: 'bibelquiz/fragen.json', quelle: 'bibelquiz/fragen' },
  // Kompendium (#1094/#1088): gemeinsamer Fragenpool aus sechs Kategorie-Dateien (Wissensrad, Schatzleiter).
  { datei: 'kompendium/fragen.json', quelle: 'kompendium' },
  // Sonderkategorien im Kompendium (Schatzleiter, Lernen-Hub).
  { datei: 'kompendium/star-trek.json', quelle: 'kompendium/star-trek' },
  { datei: 'kompendium/star-wars.json', quelle: 'kompendium/star-wars' },
  // Wortspiele: Kategorien-Sprint, Wer bin ich?, Verboten!.
  { datei: 'wortspiele/kategorien.json', quelle: 'wortspiele/kategorien' },
  { datei: 'wortspiele/wer-bin-ich.json', quelle: 'wortspiele/wer-bin-ich' },
  { datei: 'wortspiele/begriffe.json', quelle: 'wortspiele/begriffe' },
  // Klassenspiele: Schätzmeister, Mehrheitsfrage, Zeitstrahl.
  { datei: 'klassenspiele/schaetzen.json', quelle: 'klassenspiele/schaetzen' },
  { datei: 'klassenspiele/mehrheit.json', quelle: 'klassenspiele/mehrheit' },
  { datei: 'klassenspiele/zeitstrahl.json', quelle: 'klassenspiele/zeitstrahl' },
];

/** Fester Zeitpunkt für die Pakete, damit derselbe Inhalt dieselbe Datei ergibt. */
const PAKET_ZEIT = 1_764_000_000_000;

/** Der Katalog als JSON in der Form, die das Spiel kennt. */
export function katalogJson(root: string, quelle: string): string {
  if (quelle === 'kompendium') {
    const sources = COMPENDIUM_CATEGORIES.map(({ id }) => ({
      path: `content/kompendium/${id}.txt`,
      text: readFileSync(resolve(root, `content/kompendium/${id}.txt`), 'utf8'),
    }));
    return JSON.stringify(compendiumCatalogFromTexts(sources));
  }
  if (quelle.startsWith('kompendium/')) {
    const text = readFileSync(resolve(root, 'content', `${quelle}.txt`), 'utf8');
    return JSON.stringify(compendiumCatalogFromTexts([{ path: `content/${quelle}.txt`, text }]));
  }
  const format = contentFormatOf(quelle);
  if (!format) throw new Error(`Kein Leser für content/${quelle}.txt`);
  return JSON.stringify(format.read(readFileSync(resolve(root, 'content', `${quelle}.txt`), 'utf8'), `content/${quelle}.txt`));
}

/** Alle Inhaltsdateien `content/**\/*.txt` als Pfad ohne Endung (z. B. `paare/tiere`). */
export function inhaltsdateien(root: string): string[] {
  const out: string[] = [];
  const gehe = (ordner: string) => {
    for (const name of readdirSync(ordner).sort()) {
      const pfad = resolve(ordner, name);
      if (statSync(pfad).isDirectory()) gehe(pfad);
      else if (name.endsWith('.txt')) out.push(relative(resolve(root, 'content'), pfad).replace(/\\/g, '/').replace(/\.txt$/, ''));
    }
  };
  gehe(resolve(root, 'content'));
  return out;
}

let sql: Promise<ApkgDeps> | null = null;
async function apkgDeps(): Promise<ApkgDeps> {
  sql ??= (async () => {
    const require = createRequire(import.meta.url);
    const { default: initSqlJs } = await import('sql.js');
    const { decompress } = await import('fzstd');
    const SQL = await initSqlJs({ locateFile: (file: string) => require.resolve(`sql.js/dist/${file}`) });
    return sqlDeps(SQL, decompress, () => {
      throw new Error('zstd wird für Legacy 2 nicht gebraucht');
    });
  })();
  return sql;
}

/** Bilder der Pakete liegen unter `content/quartett/bilder/<set>/` und `content/kompendium/bilder/`. */
function medien(root: string, namen: Set<string>): Map<string, Uint8Array> {
  const map = new Map<string, Uint8Array>();
  const quartett = resolve(root, 'content/quartett/bilder');
  if (existsSync(quartett)) {
    for (const set of readdirSync(quartett)) {
      for (const name of readdirSync(resolve(quartett, set))) if (namen.has(name)) map.set(name, readFileSync(resolve(quartett, set, name)));
    }
  }
  const kompendium = resolve(root, 'content/kompendium/bilder');
  if (existsSync(kompendium)) {
    for (const name of readdirSync(kompendium)) {
      const pfad = resolve(kompendium, name);
      if (namen.has(name) && statSync(pfad).isFile()) map.set(name, readFileSync(pfad));
    }
  }
  // Erzeugte Bilder der Aufgabenvorlagen (#1190, `figur-….svg`) gibt es nicht als Datei: aus dem Namen zeichnen.
  for (const name of namen) {
    const svg = map.has(name) ? null : figureMediaSvg(name);
    if (svg) map.set(name, new TextEncoder().encode(svg));
  }
  return map;
}

/** Das Anki-Paket (`.apkg`, Legacy 2) zu einer Inhaltsdatei: Notizen, Notiztypen mit Vorlagen und CSS, Bilder. */
export async function inhaltApkg(root: string, quelle: string): Promise<Uint8Array> {
  const { zipSync } = await import('fflate');
  const collection = contentPackCollection(readContentPack(readFileSync(resolve(root, 'content', `${quelle}.txt`), 'utf8'), `content/${quelle}.txt`));
  // Karten (`figur-karte….svg`) zeichnet die Engine erst, wenn ihre Daten geladen sind.
  await loadAllMaps();
  const media = medien(root, usedMedia(collection));
  const files = buildApkg({ collection, media }, { scheduling: false, media: true, now: PAKET_ZEIT }, await apkgDeps());
  return zipSync(Object.fromEntries(Object.entries(files).map(([name, data]) => [name, [data, { level: name.startsWith('collection') || name === 'media' ? 6 : 0, mtime: PAKET_ZEIT }]])));
}

/** Verzeichnis der offiziellen Pakete für den Hub. */
export function inhaltsVerzeichnis(root: string): { pfad: string; stapel: string; notiztyp: string; notizen: number }[] {
  return inhaltsdateien(root).map((pfad) => {
    const pack = readContentPack(readFileSync(resolve(root, 'content', `${pfad}.txt`), 'utf8'), `content/${pfad}.txt`);
    return { pfad, stapel: pack.deck, notiztyp: pack.notetype.name, notizen: pack.notes.length };
  });
}

/** Ein Bündel je oberstem Ordner: alle Lernpakete darin als `{ pfad: Anki-Text }`, damit niemand Tausende Dateien einzeln holt. */
export function inhaltsBuendel(root: string): Map<string, string> {
  const bundles = new Map<string, Record<string, string>>();
  for (const pfad of inhaltsdateien(root).filter(isForLearning)) {
    const bundle = bundles.get(bundleOf(pfad)) ?? {};
    bundle[pfad] = readFileSync(resolve(root, 'content', `${pfad}.txt`), 'utf8');
    bundles.set(bundleOf(pfad), bundle);
  }
  return new Map([...bundles].map(([name, packs]) => [name, JSON.stringify(packs)]));
}

/** Das Themenverzeichnis der Stoffauswahl (`inhalte/themen.json`). */
export async function themenVerzeichnis(root: string): Promise<string> {
  // Über Vite geladen: Die Konfiguration selbst kann die Workspace-Pakete (TypeScript ohne Endungen) nicht importieren.
  const { module } = await runnerImport<typeof import('../../packages/ui/src/packs/learnTopics')>(resolve(root, 'packages/ui/src/packs/learnTopics.ts'), { configFile: false, root: resolve(root, 'apps/web') });
  const sources = inhaltsdateien(root)
    .filter(isForLearning)
    .map((pfad) => ({ key: `bub:${pfad}`, group: 'Offizielle Pakete', col: contentPackCollection(readContentPack(readFileSync(resolve(root, 'content', `${pfad}.txt`), 'utf8'), `content/${pfad}.txt`)) }));
  return JSON.stringify(module.buildTopicCatalog(sources));
}

export function kataloge(): Plugin {
  let base = '/';
  let root = '';
  // Im Dev-Server einmal je Start gerechnet.
  let themen: Promise<string> | null = null;

  return {
    name: 'brett-und-blatt:kataloge',
    configResolved(config) {
      base = config.base;
      root = resolve(config.root, '../..');
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url?.split('?')[0] ?? '').replace(base, '/');
        const treffer = KATALOGE.find((k) => path === `/${k.datei}`);
        if (treffer) {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(katalogJson(root, treffer.quelle));
          return;
        }
        const bild = /^\/kompendium\/bilder\/([^/]+)$/.exec(path);
        if (bild) {
          const name = decodeURIComponent(bild[1]!);
          const mime = bildMime(name);
          const datei = resolve(root, 'content/kompendium/bilder', name);
          if (mime && !name.includes('..') && existsSync(datei) && statSync(datei).isFile()) {
            res.setHeader('Content-Type', mime);
            res.end(readFileSync(datei));
            return;
          }
        }
        const inhalt = /^\/inhalte\/(.+)\.(txt|apkg)$/.exec(path);
        if (inhalt && inhaltsdateien(root).includes(inhalt[1]!)) {
          if (inhalt[2] === 'txt') {
            res.setHeader('Content-Type', 'text/plain; charset=utf-8');
            res.end(readFileSync(resolve(root, 'content', `${inhalt[1]}.txt`)));
          } else {
            inhaltApkg(root, inhalt[1]!).then(
              (bytes) => {
                res.setHeader('Content-Type', 'application/octet-stream');
                res.end(bytes);
              },
              (error: unknown) => next(error),
            );
          }
          return;
        }
        if (path === '/inhalte/themen.json') {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          (themen ??= themenVerzeichnis(root)).then(
            (json) => res.end(json),
            (error: unknown) => next(error),
          );
          return;
        }
        const buendel = /^\/inhalte\/buendel\/([a-z0-9-]+)\.json$/.exec(path);
        const inhaltsBuendelText = buendel ? inhaltsBuendel(root).get(buendel[1]!) : undefined;
        if (inhaltsBuendelText) {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(inhaltsBuendelText);
          return;
        }
        if (path === '/inhalte/index.json') {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify(inhaltsVerzeichnis(root)));
          return;
        }
        next();
      });
    },
    async generateBundle() {
      for (const k of KATALOGE) this.emitFile({ type: 'asset', fileName: k.datei, source: katalogJson(root, k.quelle) });
      for (const name of kompendiumBilder(root)) {
        this.emitFile({ type: 'asset', fileName: `kompendium/bilder/${name}`, source: readFileSync(resolve(root, 'content/kompendium/bilder', name)) });
      }
      for (const pfad of inhaltsdateien(root)) {
        this.emitFile({ type: 'asset', fileName: `inhalte/${pfad}.txt`, source: readFileSync(resolve(root, 'content', `${pfad}.txt`)) });
        this.emitFile({ type: 'asset', fileName: `inhalte/${pfad}.apkg`, source: await inhaltApkg(root, pfad) });
      }
      this.emitFile({ type: 'asset', fileName: 'inhalte/themen.json', source: await themenVerzeichnis(root) });
      for (const [name, source] of inhaltsBuendel(root)) this.emitFile({ type: 'asset', fileName: `inhalte/buendel/${name}.json`, source });
      this.emitFile({ type: 'asset', fileName: 'inhalte/index.json', source: JSON.stringify(inhaltsVerzeichnis(root)) });
    },
  };
}
