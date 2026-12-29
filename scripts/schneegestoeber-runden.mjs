/*
 * Viele reine Bot-Runden von „Schneegestöber“ mit Kennzahlen (docs/spiele/schneegestoeber.md).
 * Aufruf: node scripts/schneegestoeber-runden.mjs [Runden je Squad-Größe, Standard 67] [Stufe] [Karte] [Plätze] [Squad-Größen, z. B. 2,4] [Spielart] [Menschen]
 * Spielarten: klassisch (Standard), kurz, koop. „Menschen“ zählt nur bei koop (Standard 1): So viele Figuren gelten als Menschen, gespielt von Bots der Stufe „mittel“ (MENSCHEN=schwer ändert das); die Stufe gilt den Bot-Squads.
 * AB=20 beginnt beim Startwert 20 statt 0, damit sich lange Messungen in kurze Läufe teilen lassen.
 * Bei koop: AUSGLEICH='{"hits":8,"spread":0.6}' probiert andere Startwerte der Bot-Squads aus (Felder von `FoeStart`, nur gegen mehrere Team-Squads).
 * ZEITEN=1 nennt die Dauer jeder Runde, PLAN=0 überspringt die Regeln der Aufstellung (Plätze), ORTE=1 die Stellen, an denen jemand festhängt, ORTSZEIT=1 zählt je Ort Ausschnitte, Landungen und Laufzeit.
 * Karten: graukarte-1km (Standard), uracher-kessel (mit 16 Plätzen im zufälligen Ausschnitt von 2 km, mit 32 von 2,8 km Kantenlänge), achalm (8 oder 16 Plätze), lichtenstein (16 oder 32 Plätze).
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL('..', import.meta.url));
const { createServer } = await import(require.resolve('vite', { paths: [`${root}apps/web`] }));
const server = await createServer({ root, configFile: false, logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true } });
const G = await server.ssrLoadModule('/packages/worlds/schneegestoeber/src/index.ts');

const per = Number(process.argv[2] ?? 67);
const first = Number(process.env.AB ?? 0);
const level = process.argv[3] ?? 'mittel';
const map = G.mapById(process.argv[4] ?? 'graukarte-1km');
if (!map) throw new Error('Unbekannte Karte');
if (G.isMutschelbach(map.id)) await G.installMutschelbach(map.id);
else if (map.relief) await G.installRelief(map.relief, readFileSync(`${root}packages/worlds/schneegestoeber/data/${map.relief}.bin`));
const wanted = Number(process.argv[5] ?? (map.relief ? 16 : 32));
const mode = process.argv[7] ?? 'klassisch';
if (!G.isMode(mode)) throw new Error('Unbekannte Spielart');
const coop = mode === 'koop';
const people = coop ? Number(process.argv[8] ?? 1) : 0;
/** Squad-Größe und Plätze wie in der Aufstellung (`planOf`); `PLAN=0` nimmt außer bei koop die Plätze genau wie angegeben. */
const planFor = (squadSize) => G.planOf({ mode, squadSize, botLevel: level, slots: wanted, map: map.id }, people);
console.log(`${G.MODES[mode].name}${coop ? `, ${people} Menschen` : ''}, Karte ${map.name}, Stufe ${level}`);
let teamWins = 0;
/** Bot-Squads bei koop: Figuren, die mindestens einmal eingeschneit waren, und Balltreffer bis dahin (Kleidung und Wärme). */
const foes = { snowed: 0, hits: 0, most: 0 };
if (process.env.AUSGLEICH) for (const list of Object.values(G.COOP_FOES)) list.forEach((v, i) => void (list[i] = { ...v, ...JSON.parse(process.env.AUSGLEICH) }));
/** Festhängen: Ein Bot will 20 s am Stück laufen und kommt dabei keine 3 m weit. */
const stuck = { figures: 0, seconds: 0, total: 0, longest: 0 };
const started = performance.now();
let spent = 0;
const total = { rounds: 0, winners: 0, out: 0, storm: 0, returns: 0, caps: 0 };
const landing = {};
/** Je Ort: Runden, in denen er im Ausschnitt liegt, Squads, die dort landen, und Figurensekunden dort (zu Fuß). */
const visits = Object.fromEntries(map.places.map((p) => [p.id, { rounds: 0, squads: 0, seconds: 0 }]));
let walked = 0;
/** Schlitten: Figuren, die gefahren sind, Squads mit Fahrt, Fahrzeit und -strecke, Rempler (Stürze); `found` = Squads, die einem Schlitten auf 60 m nahe kamen. */
const sleds = { placed: 0, figures: 0, squads: 0, of: 0, ofSquads: 0, seconds: 0, metres: 0, rides: 0, bumps: 0, pairs: 0, found: 0 };
for (const squadSize of (coop ? '4' : (process.argv[6] ?? '1,2,4')).split(',').map(Number)) {
  const plan = planFor(squadSize);
  const slots = coop || process.env.PLAN !== '0' ? plan.slots : wanted;
  const times = [];
  /** Rückkehr: Ausgeschiedene in den Sturmschritten 1–3, liegen gebliebene Mützen, eingesammelte Mützen, Rückkehren. */
  const back = { early: 0, left: 0, caps: 0, returns: 0 };
  for (let i = first; i < first + per; i += 1) {
    const s = G.createRound({ seed: `lauf-${squadSize}-${i}`, squadSize, botLevel: level, map, slots, mode, ...(coop ? { players: Array.from({ length: plan.people }, (_, m) => `m${m}`) } : {}) });
    const bots = s.figures.map((f) => Object.assign(G.botFor(s, f), f.by && process.env.MENSCHEN ? { level: process.env.MENSCHEN } : {}));
    for (const p of map.places) if (G.inArea(s.area, p)) visits[p.id].rounds += 1;
    const marks = new Map();
    const hung = new Set();
    const spots = new Map();
    const watch = (state) => {
      if (state.phase === 'play' && state.tick % 20 === 0) {
        for (const b of bots) {
          const f = state.figures[b.id];
          const walks = f.state === 'up' && b.held.move && Math.hypot(b.held.move.x, b.held.move.z) > 0.5;
          const m = marks.get(b.id);
          if (!walks || f.sled >= 0 || !m || Math.hypot(f.x - m.x, f.z - m.z) > 3) marks.set(b.id, { x: f.x, z: f.z, t: state.phaseT });
          else if (state.phaseT - m.t > 20) {
            stuck.longest = Math.max(stuck.longest, state.phaseT - m.t);
            stuck.seconds += 1;
            hung.add(b.id);
            if (process.env.ORTE && state.phaseT - m.t < 21.5) console.log(`  hängt: ${s.seed} Figur ${b.id} bei ${f.x.toFixed(0)}/${f.z.toFixed(0)}, Steigung ${G.slopeAt(map, f.x, f.z).steep.toFixed(2)}, Ziel ${JSON.stringify(b.way?.goal)}`);
          }
        }
      }
      if (state.phase === 'play' && state.phaseT > 12 && spots.size === 0) {
        for (const q of state.squads) {
          const f = state.figures.find((x) => x.squad === q.id);
          const place = state.map.places.find((p) => Math.hypot(p.x - f.x, p.z - f.z) <= p.r + 30);
          spots.set(q.id, place ? place.class : 'frei');
          if (place) visits[place.id].squads += 1;
        }
      }
    };
    const found = new Set();
    const was = s.figures.map(() => ({ out: false, caps: 0, sled: -1, daze: 0, rode: false }));
    sleds.placed += s.sleds.length;
    const taken = coop ? s.figures.filter((f) => f.squad >= s.allies).map((f) => ({ f, hits: 0, warmth: f.warmth, clothing: f.clothing, done: false })) : [];
    while (s.phase !== 'over' && s.tick < 20 * 60 * G.TICK_HZ) {
      G.stepRound(s, G.botInputs(s, bots));
      for (const t of taken) {
        if (t.done) continue;
        // Wärme, die außerhalb des Kreises verloren geht, zählt als Sturm.
        if (t.f.clothing < t.clothing || (t.f.warmth < t.warmth && Math.hypot(t.f.x - s.storm.x, t.f.z - s.storm.z) <= s.storm.r)) t.hits += 1;
        [t.warmth, t.clothing] = [t.f.warmth, t.f.clothing];
        if (t.f.state !== 'snowed' && t.f.state !== 'out') continue;
        t.done = true;
        foes.snowed += 1;
        foes.hits += t.hits;
        foes.most = Math.max(foes.most, t.hits);
      }
      for (const f of s.figures) {
        const b = was[f.id];
        const out = f.state === 'out';
        if (out && !b.out && s.storm.step < G.MODES[mode].returnSteps) {
          back.early += 1;
          if (s.figures.some((m) => m.squad === f.squad && m.state !== 'out')) back.left += 1;
        }
        if (f.caps.length > b.caps) back.caps += f.caps.length - b.caps;
        if (f.sled >= 0) {
          sleds.seconds += G.DT;
          sleds.metres += s.sleds[f.sled].v * G.DT;
          if (b.sled < 0) sleds.rides += 1;
          if (b.sled < 0 && s.sleds[f.sled].riders.length > 1) sleds.pairs += 1;
          b.rode = true;
        }
        if (f.dazeT > b.daze) sleds.bumps += 1;
        [b.out, b.caps, b.sled, b.daze] = [out, f.caps.length, f.sled, f.dazeT];
      }
      if (s.phase === 'play' && s.tick % 40 === 0) for (const f of s.figures) if (f.state === 'up' && !found.has(f.squad) && s.sleds.some((d) => Math.hypot(d.x - f.x, d.z - f.z) < 60)) found.add(f.squad);
      watch(s);
      if (process.env.ORTSZEIT && s.phase === 'play' && s.tick % 20 === 0) {
        for (const f of s.figures) {
          if (f.state !== 'up') continue;
          walked += 1;
          const place = map.places.find((p) => Math.hypot(p.x - f.x, p.z - f.z) <= p.r + 20);
          if (place) visits[place.id].seconds += 1;
        }
      }
    }
    sleds.figures += was.filter((b) => b.rode).length;
    sleds.of += was.length;
    sleds.squads += s.squads.filter((q) => s.figures.some((f) => f.squad === q.id && was[f.id].rode)).length;
    sleds.ofSquads += s.squads.length;
    sleds.found += found.size;
    const seconds = s.tick * G.DT;
    stuck.figures += hung.size;
    stuck.total += bots.length;
    spent += seconds;
    times.push(seconds);
    if (process.env.ZEITEN) console.log(`  ${s.seed}: ${(seconds / 60).toFixed(1)} min, Sturmschritt ${s.storm.step + 1}, Ausschnitt ${s.area.x}/${s.area.z}${coop ? (s.winner === 0 ? ", geschafft" : ", nicht geschafft") : ""}`);
    total.rounds += 1;
    if (s.winner !== null && s.squads.filter((q) => q.place === 1).length === 1) total.winners += 1;
    if (coop && s.winner === 0) teamWins += 1;
    total.out += s.stats.outByStorm + s.stats.outBySnow;
    total.storm += s.stats.outByStorm;
    total.returns += s.stats.returns;
    back.returns += s.stats.returns;
    for (const [id, kind] of spots) {
      landing[kind] ??= { squads: 0, wins: 0 };
      landing[kind].squads += 1;
      if (id === s.winner) landing[kind].wins += 1;
    }
  }
  times.sort((a, b) => a - b);
  const min = (v) => (v / 60).toFixed(1);
  console.log(`Squads zu ${squadSize}, ${slots} Plätze: ${per} Runden, Dauer Mittel ${min(times.reduce((a, b) => a + b, 0) / per)} min, kürzeste ${min(times[0])}, längste ${min(times.at(-1))} min`);
  if (squadSize > 1) console.log(`  Ausgeschieden in Sturmschritt 1–3: ${back.early}, davon mit Squad ${back.left}; Mützen eingesammelt ${back.caps}, zurückgekehrt ${back.returns} (${((100 * back.returns) / Math.max(1, back.early)).toFixed(1)} %)`);
}
const pct = (a, b) => `${((100 * a) / Math.max(1, b)).toFixed(1)} %`;
if (coop) {
  console.log(`Team geschafft: ${teamWins}/${total.rounds} (${pct(teamWins, total.rounds)})`);
  console.log(`Balltreffer je Bot-Figur bis zum ersten Einschneien: ${(foes.hits / Math.max(1, foes.snowed)).toFixed(1)} im Mittel, höchstens ${foes.most} (${foes.snowed} Figuren)`);
}
else console.log(`Genau ein Sieger-Squad: ${total.winners}/${total.rounds}`);
console.log(`Ausscheiden durch Sturm: ${pct(total.storm, total.out)} (${total.storm} von ${total.out})`);
console.log(`Rückkehrquote (Rückkehren je Ausscheiden, alle Größen): ${pct(total.returns, total.out)} (${total.returns})`);
for (const [kind, v] of Object.entries(landing)) console.log(`Landeort ${kind}: ${v.squads} Squads, Siegquote ${pct(v.wins, v.squads)}`);
if (process.env.ORTSZEIT) for (const p of map.places) console.log(`Ort ${p.name}: in ${pct(visits[p.id].rounds, total.rounds)} der Runden im Ausschnitt, ${visits[p.id].squads} Squads gelandet, ${pct(visits[p.id].seconds, walked)} der Laufzeit`);
console.log(`Schlitten: ${(sleds.placed / total.rounds).toFixed(1)} je Runde; ${pct(sleds.found, sleds.ofSquads)} der Squads kamen einem nahe; gefahren ${pct(sleds.figures, sleds.of)} der Figuren, ${pct(sleds.squads, sleds.ofSquads)} der Squads; ${sleds.rides} Fahrten zu ${(sleds.metres / Math.max(1, sleds.rides)).toFixed(0)} m und ${(sleds.seconds / Math.max(1, sleds.rides)).toFixed(0)} s im Mittel, davon ${sleds.pairs} als Mitfahrer; ${sleds.bumps} Rempler`);
console.log(`Festhängen: ${stuck.figures} von ${stuck.total} Figuren (${pct(stuck.figures, stuck.total)}), zusammen ${stuck.seconds} s, längstens ${stuck.longest.toFixed(0)} s`);
console.log(`Rechenzeit: ${((performance.now() - started) / spent / G.TICK_HZ).toFixed(3)} ms je Schritt mit allen Bots`);
await server.close();
