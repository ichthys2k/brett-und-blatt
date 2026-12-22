/*
 * Die Bilder unter `content/kompendium/bilder/` für die Builds: `kataloge.ts` (Web-App) und die VR-App (#2216) liefern sie aus.
 * Eigene Datei, damit die Vite-Einstellung der VR-App nicht die Engine lädt.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';

const BILD_MIME: Record<string, string> = {
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
};

export function bildMime(name: string): string | undefined {
  const dot = name.lastIndexOf('.');
  return dot >= 0 ? BILD_MIME[name.slice(dot).toLowerCase()] : undefined;
}

/** Alle Bilddateien unter `content/kompendium/bilder/` (ohne `lizenzen.json`). */
export function kompendiumBilder(root: string): string[] {
  const dir = resolve(root, 'content/kompendium/bilder');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => Boolean(bildMime(name)) && statSync(resolve(dir, name)).isFile())
    .sort();
}

/** Nur die Bilder des Kompendiums unter `kompendium/bilder/`, für die VR-App (#2216). */
export function kompendiumBilderPlugin(): Plugin {
  let base = '/';
  let root = '';
  return {
    name: 'brett-und-blatt:kompendium-bilder',
    configResolved(config) {
      base = config.base;
      root = resolve(config.root, '../..');
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const name = /^\/kompendium\/bilder\/([^/]+)$/.exec((req.url?.split('?')[0] ?? '').replace(base, '/'))?.[1];
        if (!name || !kompendiumBilder(root).includes(decodeURIComponent(name))) return next();
        res.setHeader('Content-Type', bildMime(name)!);
        res.end(readFileSync(resolve(root, 'content/kompendium/bilder', decodeURIComponent(name))));
      });
    },
    generateBundle() {
      for (const name of kompendiumBilder(root)) this.emitFile({ type: 'asset', fileName: `kompendium/bilder/${name}`, source: readFileSync(resolve(root, 'content/kompendium/bilder', name)) });
    },
  };
}
