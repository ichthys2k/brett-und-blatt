import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import type { Plugin } from 'vite';
import manifest from '../../packages/kenney3d/src/kits.json' with { type: 'json' };

/*
 * Legt die Kenney-Modelle (CC0) unter „kenney/<kit>/<datei>“ in die App (#1851). Die GLBs liegen nicht in diesem
 * Repo, sondern im öffentlichen Repo ichthys2k/brett-und-blatt-kenney (`kits/<kit>/`). Gesucht wird in KENNEY_DIR
 * oder neben diesem Repo in ../brett-und-blatt-kenney. Übernommen wird genau, was `packages/kenney3d/src/kits.json`
 * nennt (Modelle und Texturen); die Welten laden die Dateien erst, wenn sie sie brauchen (`kenney3d/src/urls.ts`).
 * Fehlt das Repo, bleiben die Kenney-Teile leer; in der CI (KENNEY_DIR gesetzt) ist das ein Fehler.
 */

interface ManifestKit {
  textures: string[];
  models: Record<string, unknown>;
}

const kits = (manifest as unknown as { kits: Record<string, ManifestKit> }).kits;

/** Alle Dateien (relativ zu `kits/`), die das Manifest nennt. */
const wanted = Object.entries(kits).flatMap(([slug, kit]) => [
  ...Object.keys(kit.models).map((model) => `${slug}/${model}.glb`),
  ...kit.textures.map((texture) => `${slug}/${texture}`),
]);
const wantedSet = new Set(wanted);

const MIME: Record<string, string> = { '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };

export function kenney(): Plugin {
  let dir = '';
  let base = '/';

  const path = (file: string) => resolve(dir, 'kits', file);
  const available = () => wanted.filter((file) => existsSync(path(file)));

  return {
    name: 'brett-und-blatt:kenney',
    configResolved(config) {
      base = config.base;
      // config.root ist apps/web; das Kenney-Repo liegt neben dem Repo-Ordner.
      dir = process.env.KENNEY_DIR ? resolve(process.env.KENNEY_DIR) : resolve(config.root, '../../../brett-und-blatt-kenney');
      const found = available();
      const missing = wanted.filter((file) => !found.includes(file));
      if (missing.length > 0 && process.env.KENNEY_DIR) {
        throw new Error(`Kenney-Dateien fehlen in ${dir}/kits (${missing.length} von ${wanted.length}): ${missing.slice(0, 5).join(', ')} …`);
      }
      if (missing.length > 0) {
        config.logger.warn(`Kenney: ${found.length} von ${wanted.length} Dateien in ${dir} gefunden – Welten und 3D-Tische ohne Kenney-Teile bleiben leer. KENNEY_DIR setzen oder ../brett-und-blatt-kenney klonen.`);
      }
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const prefix = `${base}kenney/`;
        const file = req.url?.startsWith(prefix) ? decodeURIComponent(req.url.slice(prefix.length).split('?')[0] ?? '') : null;
        if (!file || !wantedSet.has(file) || !existsSync(path(file)) || !statSync(path(file)).isFile()) return next();
        res.setHeader('Content-Type', MIME[extname(file)] ?? 'application/octet-stream');
        res.end(readFileSync(path(file)));
      });
    },
    generateBundle() {
      for (const file of available()) {
        this.emitFile({ type: 'asset', fileName: `kenney/${file}`, source: readFileSync(path(file)) });
      }
    },
  };
}
