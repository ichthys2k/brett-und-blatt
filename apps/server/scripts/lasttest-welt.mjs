// Lasttest für Welt-Räume (#1673): 64 nachgebaute Browser in einem Welt-Raum.
// Aufruf (Server läuft, z. B. lokal mit `wrangler dev`):
//   node apps/server/scripts/lasttest-welt.mjs [http://127.0.0.1:8787] [Sekunden] [Spieler]
// Prüft: alle 64 Plätze werden belegt, der 65. wird abgewiesen, Posen kommen nahe in voller
// Rate und fern gedrosselt an; gemessen werden Latenz (p50/p95) und Nachrichten je Sekunde.

const base = process.argv[2] ?? 'http://127.0.0.1:8787';
const seconds = Number(process.argv[3] ?? 15);
const players = Number(process.argv[4] ?? 64);
const origin = 'http://localhost:5173';
let failures = 0;
const check = (ok, text) => {
  console.log(`${ok ? '✓' : '✗'} ${text}`);
  if (!ok) failures++;
};

const created = await fetch(`${base}/rooms`, {
  method: 'POST',
  headers: { Origin: origin, 'Content-Type': 'application/json' },
  body: JSON.stringify({ isPublic: false, world: true }),
});
const { code, invite } = await created.json();
check(created.status === 201 && typeof code === 'string', `Welt-Raum erstellt: ${code}`);

async function join(index) {
  const ws = new WebSocket(`${base.replace(/^http/, 'ws')}/rooms/${encodeURIComponent(code)}`, { headers: { Origin: origin } });
  const c = { index, ws, received: 0, near: 0, far: 0, latencies: [], error: null, you: null };
  c.pos = [(index % 8) * 10 + (index < players / 2 ? 0 : 400), (Math.floor(index / 8) % 8) * 10];
  ws.addEventListener('message', (event) => {
    const m = JSON.parse(event.data);
    if (m.type === 'welcome') c.you = m.you;
    if (m.type === 'error') c.error = m.code;
    if (m.type === 'worldPose') {
      c.received++;
      const p = JSON.parse(m.packet);
      c.latencies.push(Date.now() - p[4]);
      const d = Math.hypot(p[1] - c.pos[0], p[3] - c.pos[1]);
      if (d <= 80) c.near++;
      else c.far++;
    }
  });
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  ws.send(JSON.stringify({ type: 'hello', protocol: 1, token: `last-${index}-${crypto.randomUUID()}`, name: `S${index}`, avatar: '🦊', invite }));
  await new Promise((resolve) => {
    const t = setTimeout(resolve, 5000);
    ws.addEventListener('message', function onMsg(e) {
      const m = JSON.parse(e.data);
      if (m.type === 'welcome' || m.type === 'error') {
        clearTimeout(t);
        ws.removeEventListener('message', onMsg);
        resolve();
      }
    });
  });
  if (c.you) ws.send(JSON.stringify({ type: 'world', on: true, bau: 2 }));
  return c;
}

const clients = [];
for (let i = 0; i < players; i++) clients.push(await join(i));
const joined = clients.filter((c) => c.you).length;
check(joined === players, `${joined} von ${players} Spielern angemeldet`);
if (players >= 64) {
  const extra = await join(players);
  check(!extra.you && extra.error !== null, `Platz ${players + 1} wird abgewiesen (${extra.error})`);
  extra.ws.close();
}

const started = Date.now();
const timer = setInterval(() => {
  for (const c of clients) {
    if (!c.you || c.ws.readyState !== 1) continue;
    c.pos[0] += (Math.random() - 0.5) * 0.4;
    const packet = JSON.stringify([c.index, c.pos[0], 12, c.pos[1], Date.now(), 0, 0, 0, 0, 0]);
    c.ws.send(JSON.stringify({ type: 'worldPose', packet }));
  }
}, 100);
await new Promise((r) => setTimeout(r, seconds * 1000));
clearInterval(timer);
await new Promise((r) => setTimeout(r, 500));
const elapsed = (Date.now() - started) / 1000;

const all = clients.flatMap((c) => c.latencies).sort((a, b) => a - b);
const pct = (p) => all[Math.min(all.length - 1, Math.floor(all.length * p))] ?? NaN;
const near = clients.reduce((s, c) => s + c.near, 0);
const far = clients.reduce((s, c) => s + c.far, 0);
console.log(`Posen empfangen: ${all.length} (${(all.length / elapsed / players).toFixed(0)} je Spieler und Sekunde), nah ${near}, fern ${far}`);
console.log(`Latenz p50 ${pct(0.5)} ms, p95 ${pct(0.95)} ms, max ${all[all.length - 1]} ms`);
check(near > 0, 'nahe Spieler bekommen Posen');
check(far < near, 'ferne Spieler bekommen deutlich weniger Posen als nahe');
check(pct(0.95) < 1000, 'p95-Latenz unter einer Sekunde');
check(clients.every((c) => c.ws.readyState === 1), 'alle Verbindungen blieben offen');
for (const c of clients) c.ws.close();
process.exit(failures ? 1 : 0);
