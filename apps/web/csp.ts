import type { Plugin } from 'vite';
import { AI_PROVIDER_ORIGINS } from './src/lib/ai/providers.ts';

/**
 * Content-Security-Policy für die gebaute Web-App (#322), als `<meta>`, weil GitHub Pages keine
 * eigenen Kopfzeilen erlaubt. Zweite Verteidigungslinie hinter dem Bereiniger für Anki-Karten:
 * Auch ein eingeschleustes Skript oder `onerror="…"` läuft nicht.
 * Nur im Build – der Dev-Server von Vite braucht für das Neuladen eingebettete Skripte.
 * `frame-ancestors` wirkt in einer Meta-CSP nicht und fehlt deshalb.
 */
export function csp(): Plugin {
  return {
    name: 'brett-und-blatt:csp',
    apply: 'build',
    transformIndexHtml() {
      const server = process.env.VITE_GAME_SERVER?.replace(/\/+$/, '');
      // Dazu die KI-Anbieter für „Mit KI erzeugen“ mit eigenem Schlüssel (#1053, #1151): nur Verbindungen, keine Skripte oder Bilder.
      const connect = ["'self'", 'blob:', 'data:', ...Object.values(AI_PROVIDER_ORIGINS)];
      // Der Vorleser (#1444) spielt Dateien vom Spieleserver über <audio>: dafür braucht auch media-src den Ursprung (WEB-S-3).
      const media = ["'self'", 'blob:', 'data:'];
      if (server) {
        const origin = new URL(server).origin;
        connect.push(origin, origin.replace(/^http/, 'ws'));
        media.push(origin);
      }
      const policy = [
        "default-src 'self'",
        // WebAssembly für sql.js (Anki-Pakete) und zstd; sonst nur eigene Skripte.
        "script-src 'self' 'wasm-unsafe-eval'",
        // React setzt Stile als Attribute; Tailwind liefert eigene Dateien.
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' blob: data:",
        `media-src ${media.join(' ')}`,
        "font-src 'self' data:",
        `connect-src ${connect.join(' ')}`,
        // Bots laufen im Web Worker; der Service Worker kommt aus derselben Quelle.
        "worker-src 'self' blob:",
        // Nur das Easter Egg „Brett & Blatt 16“ (#596) bettet eine eigene Seite ein (snes/index.html).
        "frame-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ].join('; ');
      return [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' }];
    },
  };
}
