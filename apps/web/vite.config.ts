import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { ankiText } from './ankitext.ts';
import { CHUNK_GROUPS, shellEntries } from './precache.ts';
import { inhaltsbilder } from './inhaltsbilder.ts';
import { kataloge } from './kataloge.ts';
import { csp } from './csp.ts';
import { kenney } from './kenney.ts';
import { klaenge } from './klaenge.ts';
import { snes } from './snes.ts';
import { spielorte } from './spielorte.ts';
import { themeCss } from './theme-css.ts';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** Kennung dieses Builds (Commit-Kurzform aus der CI, sonst „dev“) und Zeitpunkt – für die Versionsanzeige (#175). */
const buildId = (process.env.GITHUB_SHA ?? 'dev').slice(0, 7);
const buildTime = Date.now();

const base = process.env.BASE_PATH ?? '/';
/** Tatsächlicher Ausgabeordner (auch bei `--outDir`), für die Auswahl der Startschale. */
let outDir = fileURLToPath(new URL('./dist', import.meta.url));

export default defineConfig({
  // Unter einer Unteradresse (z. B. GitHub Pages) mit BASE_PATH=/brett-und-blatt/ bauen.
  base,
  // Helligkeit „Hell“/„Dunkel“ von Hand: dunkle Regeln auch ohne die Einstellung des Geräts (theme-css.ts).
  css: { postcss: { plugins: [themeCss()] } },
  plugins: [
    {
      // `version.json` liegt neben der App und wird nicht vorab gespeichert: Die App fragt damit nach, ob die
      // bereitstehende Version wirklich jünger ist als die laufende (#175).
      // Die eigene Kennung liest die App aus `index.html`: Im JavaScript einkompiliert benennte jede
      // Veröffentlichung auch unveränderte Dateien um.
      name: 'brett-und-blatt:version',
      configResolved(config) {
        outDir = resolve(config.root, config.build.outDir);
      },
      transformIndexHtml() {
        return [{ tag: 'meta', attrs: { name: 'bub-build', content: `${buildId},${buildTime}` }, injectTo: 'head' }];
      },
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ id: buildId, time: buildTime }) });
      },
    },
    csp(),
    ankiText(),
    react(),
    tailwindcss(),
    klaenge(),
    kenney(),
    snes(),
    spielorte(),
    kataloge(),
    inhaltsbilder(),
    VitePWA({
      // „prompt“: Eine neue Version wartet, bis wir sie anwenden (Hinweisleiste oder Pause zwischen Partien) – statt mitten im Spiel neu zu laden.
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Brett & Blatt',
        short_name: 'Brett & Blatt',
        description: 'Karten- und Brettspiele – allein gegen Bots, zu mehreren an einem Gerät oder online.',
        lang: 'de',
        start_url: '.',
        scope: '.',
        display: 'standalone',
        orientation: 'any',
        background_color: '#f3efe6',
        theme_color: '#f3efe6',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Schon die erste Sitzung schreibt in den Speicher; ein Update wartet weiter auf die Bestätigung.
        clientsClaim: true,
        // Hinweise aufs Gerät (Web Push, #242): kleines Zusatzskript im selben Service Worker, kein Umbau auf injectManifest.
        importScripts: ['push-sw.js'],
        // Vorab nur die Startschale (`precache.ts`): In der Schule teilen sich alle Geräte eine IP-Adresse, das ganze
        // Bundle vorab zu laden sprengte die Bremse von GitHub Pages. Der Rest kommt beim ersten Gebrauch (unten)
        // und ist danach ohne Internet da.
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest,mp3,json,woff2}'],
        manifestTransforms: [
          (entries) => {
            const html = readFileSync(resolve(outDir, 'index.html'), 'utf8');
            return { manifest: shellEntries(entries, html, base), warnings: [] };
          },
        ],
        // Musik, Tierstimmen (Drachenspiel, rund 14 MB), Avatar-Ansagen (gut 5 MB), Enten-Rallye-Ton und die Stimmen
        // des Märchenstammtischs (gut 30 MB) sind zu groß zum Vorab-Speichern: Sie kommen beim ersten Abspielen in einen eigenen Speicher.
        // Der Vorleser (#1444) liegt gar nicht erst im Bundle, sondern kommt vom Spieleserver (R2).
        // Ebenso werden Rapier (3D-Physik, ~2,3 MB WASM) und welt3d erst geladen, wenn der 3D- bzw. Welten-Modus läuft (#1455, #1612).
        globIgnores: ['**/version.json', '**/og.png', '**/inhalte/**', '**/snes/**', '**/quartett/bilder/**', '**/gross/**', '**/klaenge/musik/**', '**/klaenge/tiere/**', '**/klaenge/avatare/**', '**/klaenge/duck-rally/**', '**/klaenge/stammtisch/**', '**/klaenge/ansager/**', '**/klaenge/ansager-frech/**', '**/kenney/**', '**/physik3d-rapier-*.js', '**/rapier*.js', '**/welt3d-*.js', '**/fragenimport-*.js', '**/vorleser-manifest-*.js', '**/bub-emoji-bilder-*.woff2'],
        navigateFallback: 'index.html',
        // Das Easter Egg (#596) liegt als eigene Seite unter snes/ und lädt erst beim Auslösen.
        // Die Spotify-Brücke von Plattenjahr (#759) ist eine eigene Seite mit eigener CSP und Rückleit-Adresse der Anmeldung.
        navigateFallbackDenylist: [/\/snes\//, /\/spotify\//],
        // Die Bildschrift der gemalten Emoji (rund 2 MB) lädt nur bei Bedarf (unicode-range) und kommt beim ersten Gebrauch in einen eigenen Speicher.
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.origin === self.location.origin && /\/bub-emoji-bilder-[^/]*\.woff2$/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'emoji-bilder', expiration: { maxEntries: 3, purgeOnQuotaError: true }, cacheableResponse: { statuses: [200] } },
          },
          {
            urlPattern: ({ url }) => url.origin === self.location.origin && /\/(?:physik3d-rapier|rapier)[^/]*\.js$/.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'physik3d',
              expiration: { maxEntries: 6, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // Fragen-Import (#1767): Leser für Kahoot, Moodle, QTI u. a. samt ZIP-Bibliothek, erst beim ersten Einlesen geladen.
            urlPattern: ({ url }) => url.origin === self.location.origin && /\/fragenimport[^/]*\.js$/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'fragenimport', expiration: { maxEntries: 4, purgeOnQuotaError: true }, cacheableResponse: { statuses: [200] } },
          },
          {
            urlPattern: ({ url }) => url.origin === self.location.origin && /\/welt3d[^/]*\.js$/.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'welt3d',
              expiration: { maxEntries: 8, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // Quartett-Bilder (#319): je Set beim ersten Spielen laden, dann offline da.
            urlPattern: ({ url }) => url.origin === self.location.origin && url.pathname.includes('/quartett/bilder/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'quartett-bilder',
              expiration: { maxEntries: 400, maxAgeSeconds: 60 * 60 * 24 * 60, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // Kenney-Modelle (#1851): erst bei Bedarf laden (nicht vorab gespeichert), danach offline da.
            urlPattern: ({ url }) => url.origin === self.location.origin && url.pathname.includes('/kenney/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'kenney-modelle',
              expiration: { maxEntries: 800, maxAgeSeconds: 60 * 60 * 24 * 60, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ url }) => url.origin === self.location.origin && url.pathname.includes('/klaenge/tiere/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'tiere',
              expiration: { maxEntries: 400, maxAgeSeconds: 60 * 60 * 24 * 60, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ url }) => url.origin === self.location.origin && url.pathname.includes('/klaenge/stammtisch/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'stammtisch',
              expiration: { maxEntries: 500, maxAgeSeconds: 60 * 60 * 24 * 60, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ url }) => url.origin === self.location.origin && url.pathname.includes('/klaenge/avatare/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'avatare',
              expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 60, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // Vorleser (#1444): Kinderstimme für Lernstoff, je Sprechtext eine kurze Datei, beim Vorlesen vom
            // Spieleserver geladen (R2, nicht im Bundle – sonst würde jeder Deploy mit jedem neuen Text größer).
            urlPattern: ({ url }) => /^\/vorleser\/[0-9a-f]{16}(?:-[0-9]{1,3})?\.mp3$/.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'vorleser-cors',
              expiration: { maxEntries: 3000, maxAgeSeconds: 60 * 60 * 24 * 365, purgeOnQuotaError: true },
              // Die App fragt mit CORS an: nur gelungene Antworten speichern.
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // Die Enten-Rallye spielt über <audio>, das in Stücken (Range) anfragt. Gespeichert wird nur die
            // ganze Datei, die das Spiel im Hintergrund vorlädt (`RallyAudio.prefetch`); `rangeRequests`
            // schneidet daraus die angefragten Stücke.
            urlPattern: ({ url }) => url.origin === self.location.origin && url.pathname.includes('/klaenge/duck-rally/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'enten-rallye',
              rangeRequests: true,
              expiration: { maxEntries: 40, maxAgeSeconds: 60 * 60 * 24 * 60, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // Alle WebP-Bilder (Porträts, Karten, Figuren …): erst beim ersten Anblick speichern.
            urlPattern: ({ url }) => url.origin === self.location.origin && url.pathname.endsWith('.webp'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'portraets',
              expiration: { maxEntries: 2500, maxAgeSeconds: 60 * 60 * 24 * 60, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ url }) => url.origin === self.location.origin && url.pathname.includes('/klaenge/musik/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'musik',
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 60, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [200] },
            },
          },
          // Ab hier das Allgemeine (die erste passende Regel gewinnt).
          {
            // Effekte: feste Namen, darum höchstens 30 Tage alt.
            urlPattern: ({ url }) => url.origin === self.location.origin && url.pathname.includes('/klaenge/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'effekte',
              expiration: { maxEntries: 600, maxAgeSeconds: 60 * 60 * 24 * 30, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // Programmstücke, Stile, Schriften, Bilder mit Prüfsumme im Namen. Ohne Videos (`assets/media/`): Die
            // fragt der Browser stückweise an.
            urlPattern: ({ url }) => url.origin === self.location.origin && url.pathname.includes('/assets/') && !url.pathname.includes('/assets/media/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'stuecke',
              expiration: { maxEntries: 2500, maxAgeSeconds: 60 * 60 * 24 * 60, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // Bündel je Fach (Suche, „Fach offline speichern“): eigener Speicher, damit die vielen einzelnen Pakete sie nicht verdrängen.
            urlPattern: ({ url }) => url.origin === self.location.origin && url.pathname.includes('/inhalte/buendel/'),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'lernbuendel', expiration: { maxEntries: 40, purgeOnQuotaError: true }, cacheableResponse: { statuses: [200] } },
          },
          {
            // Wörterlisten und Kataloge ohne Prüfsumme: sofort aus dem Speicher, im Hintergrund erneuern.
            urlPattern: ({ url }) => url.origin === self.location.origin && (/\/(?:wortspiele|kompendium|klassenspiele|inhalte|bibelquiz)\//.test(url.pathname) || url.pathname.endsWith('/bildschirmfotos/index.json')),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'kataloge', expiration: { maxEntries: 300, purgeOnQuotaError: true }, cacheableResponse: { statuses: [200] } },
          },
        ],
      },
    }),
  ],
  // Rapier (#1455) bringt sein WASM eingebettet mit (~2,3 MB), wird erst im 3D-Modus mit Physik nachgeladen.
  build: {
    chunkSizeWarningLimit: 2400,
    // Keine Rasterbilder als Base64 ins JavaScript (kaum komprimierbar): Sie laden erst, wenn sie gebraucht werden.
    // Kleine SVGs bleiben eingebettet (gut komprimierbar und auch ohne Netz da).
    assetsInlineLimit: (file: string) => (/\.(?:webp|png|jpe?g|gif|avif)$/.test(file) ? false : undefined),
    rollupOptions: {
      output: {
        // Videos in einen eigenen Ordner: Der Service Worker lässt sie durch, und bei Cloudflare beantwortet nur
        // dort eine Funktion die Teilanfragen von Safari (`apps/web/cloudflare/`).
        assetFileNames: (asset) => (/\.(?:mp4|webm)$/.test(asset.names[0] ?? '') ? 'assets/media/[name]-[hash][extname]' : 'assets/[name]-[hash][extname]'),
        codeSplitting: { groups: CHUNK_GROUPS },
      },
    },
  },
  resolve: {
    dedupe: ['react', 'react-dom'],
    // PDF-Leser (unpdf mit pdf.js) braucht der Fragen-Import nicht (Google-Forms-Ausdrucke sind abgeschaltet): Platzhalter statt 1 MB mehr.
    alias: { unpdf: fileURLToPath(new URL('./src/lib/unpdfLeer.ts', import.meta.url)) },
  },
  worker: {
    // Der Bot-Worker lädt Spiele bei Bedarf nach – das geht nur mit ES-Modulen.
    format: 'es',
    // Auch im Worker kommen die Inhalte (Anki-Text, #792) als Zeichenkette an.
    plugins: () => [ankiText()],
  },
});
