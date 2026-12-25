import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';
import catalog from '../../packages/ui/src/audio/catalog.json' with { type: 'json' };
import music from '../../packages/ui/src/audio/music.json' with { type: 'json' };
import { XR_AMBIENT, XR_SOUND_NAMES } from './src/sound-names';

/*
 * Baut die wenigen Klänge der VR-App (#349) unter „klaenge/“ ein. Wie bei der Web-App liegen die
 * Dateien nur im privaten Repo brett-und-blatt-klaenge (ElevenLabs-Lizenz, nie ins öffentliche
 * Repo): gesucht in KLAENGE_DIR oder neben diesem Repo in ../brett-und-blatt-klaenge, Ordner
 * effekte/. Fehlen sie, bleibt die App stumm. Übernommen werden nur die Klänge aus
 * src/sound-names.ts; welche das sind, hat Cornelius für die Web-App ausgewählt, dazu der Raumklang
 * der Taverne (`XR_AMBIENT`, T1 #908).
 *
 * Dazu die Musik der Partien unter „klaenge/musik/“ (wie in der Web-App aus `music.json`, ohne Saison- und
 * Ortsmusik); sie wird erst beim Abspielen geladen.
 */
const files = [...new Set([...XR_SOUND_NAMES.map((name) => (catalog as Record<string, { file: string }>)[name]?.file).filter((f): f is string => Boolean(f)), ...Object.values(XR_AMBIENT)])];

const notForGames = new Set((music.playlists as { id: string; season?: string; place?: string }[]).filter((list) => list.season || list.place).map((list) => list.id));
const effects = files.map((file) => ({ source: `effekte/${file}`, url: file }));
const tracks = music.tracks.filter((track) => !notForGames.has(track.playlist)).map((track) => ({ source: `musik/${track.file}`, url: `musik/${track.file}` }));
const all = [...effects, ...tracks];

export function klaenge(): Plugin {
  let dir = '';
  return {
    name: 'brett-und-blatt:xr-klaenge',
    configResolved(config) {
      dir = process.env.KLAENGE_DIR ? resolve(process.env.KLAENGE_DIR) : resolve(config.root, '../../../brett-und-blatt-klaenge');
      const missing = all.filter((file) => !existsSync(resolve(dir, file.source))).map((file) => file.source);
      if (missing.length > 0 && process.env.KLAENGE_DIR) throw new Error(`Klänge fehlen in ${dir}: ${missing.join(', ')}`);
      if (missing.length > 0) config.logger.warn(`Klänge: ${all.length - missing.length} von ${all.length} Dateien gefunden – die VR-App bleibt dafür stumm.`);
    },
    configureServer(server) {
      server.middlewares.use('/klaenge/', (req, res, next) => {
        const file = decodeURIComponent((req.url ?? '').replace(/^\//, '').split('?')[0] ?? '');
        const found = all.find((entry) => entry.url === file);
        if (!found || !existsSync(resolve(dir, found.source))) return next();
        res.setHeader('Content-Type', 'audio/mpeg');
        res.end(readFileSync(resolve(dir, found.source)));
      });
    },
    generateBundle() {
      for (const file of all) {
        const path = resolve(dir, file.source);
        if (existsSync(path)) this.emitFile({ type: 'asset', fileName: `klaenge/${file.url}`, source: readFileSync(path) });
      }
    },
  };
}
