/*
 * Werkzeug-Zugang einer Klasse (#1145): Der Zugangscode entsteht im Browser; der Server bekommt nur seinen Prüfwert (SHA-256).
 * Den Code liest der Befehl `lernpaket` (`apps/cli/src/lernpaket.mjs`).
 */

export interface NewClassTool {
  /** Zum einmaligen Anzeigen: `bubw1:<Klassencode>:<Geheimnis>`. */
  access: string;
  hash: string;
}

export async function newClassTool(code: string): Promise<NewClassTool> {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const secret = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret)));
  return { access: `bubw1:${code}:${secret}`, hash: [...digest].map((b) => b.toString(16).padStart(2, '0')).join('') };
}
