/*
 * Viele reine Bot-Runden von „Schneegestöber“ mit Kennzahlen (docs/spiele/schneegestoeber.md).
 * Aufruf: node scripts/schneegestoeber-runden.mjs [Runden je Squad-Größe, Standard 67] [Stufe]
 */
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL('..', import.meta.url));
const { createServer } = await import(require.resolve('vite', { paths: [`${root}apps/web`] }));
const server = await createServer({ root, configFile: false, logLevel: 'error', server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true } });
const G = await server.ssrLoadModule('/packages/worlds/schneegestoeber/src/index.ts');

const per = Number(process.argv[2] ?? 67);
const level = process.argv[3] ?? 'mittel';
const total = { rounds: 0, winners: 0, out: 0, storm: 0, returns: 0, caps: 0 };
const landing = {};
for (const squadSize of [1, 2, 4]) {
  const times = [];
  for (let i = 0; i < per; i += 1) {
    const s = G.createRound({ seed: `lauf-${squadSize}-${i}`, squadSize, botLevel: level });
    const spots = new Map();
    const seconds = G.playBotRound(s, 20 * 60, (state) => {
      if (state.phase === 'play' && state.phaseT > 12 && spots.size === 0) {
        for (const q of state.squads) {
          const f = state.figures.find((x) => x.squad === q.id);
          const place = state.map.places.find((p) => Math.hypot(p.x - f.x, p.z - f.z) <= p.r + 30);
          spots.set(q.id, place ? place.class : 'frei');
        }
      }
    });
    times.push(seconds);
    total.rounds += 1;
    if (s.winner !== null && s.squads.filter((q) => q.place === 1).length === 1) total.winners += 1;
    total.out += s.stats.outByStorm + s.stats.outBySnow;
    total.storm += s.stats.outByStorm;
    total.returns += s.stats.returns;
    for (const [id, kind] of spots) {
      landing[kind] ??= { squads: 0, wins: 0 };
      landing[kind].squads += 1;
      if (id === s.winner) landing[kind].wins += 1;
    }
  }
  times.sort((a, b) => a - b);
  const min = (v) => (v / 60).toFixed(1);
  console.log(`Squads zu ${squadSize}: ${per} Runden, Dauer Mittel ${min(times.reduce((a, b) => a + b, 0) / per)} min, kürzeste ${min(times[0])}, längste ${min(times.at(-1))} min`);
}
const pct = (a, b) => `${((100 * a) / Math.max(1, b)).toFixed(1)} %`;
console.log(`Genau ein Sieger-Squad: ${total.winners}/${total.rounds}`);
console.log(`Ausscheiden durch Sturm: ${pct(total.storm, total.out)} (${total.storm} von ${total.out})`);
console.log(`Rückkehrquote (Rückkehren je Ausscheiden, alle Größen): ${pct(total.returns, total.out)} (${total.returns})`);
for (const [kind, v] of Object.entries(landing)) console.log(`Landeort ${kind}: ${v.squads} Squads, Siegquote ${pct(v.wins, v.squads)}`);
await server.close();
