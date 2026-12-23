/*
 * Netz und Rechenzeit von „Schneegestöber“ messen, ohne Browser (docs/spiele/schneegestoeber.md, Abschnitt „Netz“):
 * eine ganze Bot-Runde, in der jede Figur als Mitglied zählt. Die Leitung rechnet, packt für alle Gäste Rahmen (10 je Sekunde)
 * und alle 5 s den Übergabe-Stand für ihre Nachfolge.
 * Aufruf: node scripts/schneegestoeber-netz.mjs [Karte] [Plätze, Standard 32] [Squad-Größe, Standard 1] [Spielart] [Menschen, Standard alle]
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL('..', import.meta.url));
const { createServer } = await import(require.resolve('vite', { paths: [`${root}apps/web`] }));
const server = await createServer({ root, configFile: false, logLevel: 'error', server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true } });
const G = await server.ssrLoadModule('/packages/worlds/schneegestoeber/src/index.ts');

const map = G.mapById(process.argv[2] ?? 'uracher-kessel');
if (!map) throw new Error('Unbekannte Karte');
if (map.relief) await G.installRelief(map.relief, readFileSync(`${root}packages/worlds/schneegestoeber/data/${map.relief}.bin`));
const slots = Number(process.argv[3] ?? 32);
const squadSize = Number(process.argv[4] ?? 1);

const mode = process.argv[5] ?? 'klassisch';
const people = Number(process.argv[6] ?? slots);

const roster = Array.from({ length: people }, (_, i) => ({ id: `m${i}`, name: `Mitglied ${i}` }));
const host = G.RoundHost.create({ squadSize, botLevel: 'mittel', slots, map: map.id, mode }, roster, 'messung');
const bots = host.state.figures.map((f) => G.botFor(host.state, f));
const writers = roster.map((_, i) => new G.FrameWriter(i));
const step = [];
const frames = [];
const sizes = [];
const wire = (f) => JSON.stringify({ k: 'e', s: 99999, p: { t: 'frame', round: 1, n: 99999, f } }).length;
let guestBytes = 0;
let heirBytes = 0;
let parts = 0;
let worstSecond = 0;
let second = 0;
let warm = 0;
while (host.state.phase !== 'over' && host.state.tick < 20 * 60 * G.TICK_HZ) {
  const s = host.state;
  const t0 = performance.now();
  G.stepRound(s, G.botInputs(s, bots));
  // Die ersten Sekunden (Übersetzen des Codes, Wald, Wegraster) zählen nicht zum Mittel.
  if (s.tick > 200) step.push(performance.now() - t0);
  if (s.tick % (G.TICK_HZ / G.FRAME_HZ) === 0) {
    const t1 = performance.now();
    const texts = roster.slice(1).map((r, i) => {
      const f = host.frameFor(r.id);
      return writers[i].write(f.view, f.me);
    });
    if (s.tick > 200) frames.push(performance.now() - t1);
    for (const text of texts) {
      const size = wire(text);
      sizes.push(size);
      guestBytes += size;
      second += size;
    }
  }
  if (s.tick % (5 * G.TICK_HZ) === 0) {
    const saved = host.save();
    parts = Math.max(parts, saved.length);
    heirBytes += saved.reduce((n, p) => n + p.length + 90, 0);
  }
  if (s.tick % G.TICK_HZ === 0) {
    worstSecond = Math.max(worstSecond, second);
    second = 0;
    warm += 1;
  }
}
const show = (list, digits = 2) => {
  list.sort((a, b) => a - b);
  const mean = list.reduce((a, b) => a + b, 0) / list.length;
  return `Mittel ${mean.toFixed(digits)}, 99 % unter ${list[Math.floor(list.length * 0.99)].toFixed(digits)}, höchstens ${list.at(-1).toFixed(digits)}`;
};
const kb = (n) => `${(n / 1000).toFixed(1)} kB/s`;
const guests = people - 1;
console.log(`${G.MODES[mode].name}, ${map.name}, ${host.state.figures.length} Plätze, ${people} Menschen, Squads zu ${host.state.squadSize}, ${(warm / 60).toFixed(1)} min`);
console.log(`Schritt mit allen Bots (ms):            ${show(step)}`);
console.log(`Sichten und Rahmen für ${guests} Gäste (ms): ${show(frames)}`);
console.log(`Rahmen als Nachricht (Byte):            ${show(sizes, 0)}`);
console.log(`Gast empfängt:   ${kb(guestBytes / guests / warm)} (Nachfolge dazu ${kb(heirBytes / warm)}, ${parts} Teile je Stand)`);
console.log(`Leitung sendet:  ${kb(guestBytes / warm + (heirBytes / warm) * Math.min(G.HEIRS, guests))} im Mittel, Rahmen in der stärksten Sekunde ${kb(worstSecond)}`);
await server.close();
