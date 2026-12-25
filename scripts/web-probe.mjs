// Probe der veröffentlichten Web-App (CI, nach dem Veröffentlichen; nur lesend):
//   node scripts/web-probe.mjs https://spiele.lipponer.de <Commit> [Versuche] [Pause in ms]
// Prüft: `version.json` nennt den Commit dieses Laufs, `index.html` gehört zum selben Build, und ihr Startskript lädt.
// Das Verteilnetz liefert nach einer Veröffentlichung kurz noch den alten Stand; deshalb mehrere Versuche.
import { pathToFileURL } from 'node:url';

/** Ein Durchgang; gibt den Grund zurück, warum es noch nicht passt, sonst null. */
export async function probeWeb(base, commit, get = fetch) {
  const id = commit.slice(0, 7);
  const load = async (path) => {
    const response = await get(new URL(path, base), { cache: 'no-store', signal: AbortSignal.timeout(20_000) });
    if (!response.ok) throw new Error(`${path} antwortet mit ${response.status}`);
    return response;
  };
  try {
    const version = await (await load(`version.json?t=${Date.now()}`)).json();
    if (version?.id !== id) return `version.json nennt ${String(version?.id).slice(0, 20)} statt ${id}`;
    const html = await (await load(`?t=${Date.now()}`)).text();
    const build = /<meta[^>]*name="bub-build"[^>]*content="([^",]*)/.exec(html)?.[1];
    if (build !== id) return `index.html gehört zu ${String(build).slice(0, 20)} statt ${id}`;
    const script = /<script[^>]*type="module"[^>]*src="([^"]+)"/.exec(html)?.[1];
    if (!script) return 'index.html nennt kein Startskript';
    const type = (await load(script)).headers.get('content-type') ?? '';
    return /javascript/.test(type) ? null : `das Startskript kommt als „${type}“`;
  } catch (error) {
    return error.message;
  }
}

async function main() {
  const [address, commit, tries = '40', pause = '15000'] = process.argv.slice(2);
  if (!address || !commit) throw new Error('Aufruf: node scripts/web-probe.mjs <Adresse> <Commit>');
  const base = address.endsWith('/') ? address : `${address}/`;
  let reason = '';
  for (let i = 1; i <= Number(tries); i++) {
    reason = await probeWeb(base, commit);
    if (reason === null) {
      console.log(`✓ ${base} liefert den Stand ${commit.slice(0, 7)} aus (Versuch ${i}).`);
      return;
    }
    console.log(`Versuch ${i}: ${reason}`);
    if (i < Number(tries)) await new Promise((resolve) => setTimeout(resolve, Number(pause)));
  }
  console.error(`✗ Die Web-App ist nicht auf dem erwarteten Stand: ${reason}`);
  process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
