/**
 * Probelauf für einen Spieleabend (#1645): Bundesliga-Modus mit Turnierabend (Minutenfrist) und mehreren
 * Disziplinen, mit vielen nachgebauten Browsern gegen den laufenden Spieleserver. Jede Partie läuft in einem
 * echten Raum und wird durch Aufgeben beendet; gemessen werden Dauer je Runde und Größe der Sicht der Leitung
 * (ein Maß für den gespeicherten Spielstand, Limit eines Wertes im Durable Object vermutlich 128 KiB).
 * Aufruf: node apps/server/scripts/spieleabend.mjs [Adresse] [Spieler=26] [Runden=3] [Disziplinen=tic-tac-toe,four-in-a-row,...] [--spielwahl] [--ende=<Minuten>]
 * `--spielwahl`: jedes Paar wählt sein Spiel selbst (#1644, beide wählen dasselbe, jedes Paar reihum ein anderes).
 * `--ende=<Minuten>`: Endzeit des Turniers (#1643); der Probelauf prüft nur, dass sie gesetzt wird.
 * Nicht gemessen wird, wie lange Menschen oder Bots für eine echte Partie brauchen.
 */
const flags = process.argv.slice(2).filter((a) => a.startsWith('--'));
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const pairChoice = flags.includes('--spielwahl');
const endMinutes = Number(flags.find((f) => f.startsWith('--ende='))?.slice(7) ?? 0);
const base = args[0] ?? 'http://127.0.0.1:8787';
const count = Number(args[1] ?? 26);
const rounds = Number(args[2] ?? 3);
const disciplines = (args[3] ?? 'tic-tac-toe,four-in-a-row,factor-grid,black-peter,quartett,reversi,ultimate-tic-tac-toe,drachenspiel').split(',');
const origin = 'http://localhost:5173';
const wsBase = base.replace(/^http/, 'ws');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function until(what, check, ms = 20000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const value = check();
    if (value) return value;
    await sleep(25);
  }
  throw new Error(`Zeit abgelaufen: ${what}`);
}

function open(url) {
  const ws = new WebSocket(url, { headers: { Origin: origin } });
  const box = { ws, messages: [], send: (m) => ws.send(JSON.stringify(m)) };
  ws.addEventListener('message', (e) => box.messages.push(JSON.parse(e.data)));
  return new Promise((resolve, reject) => {
    ws.addEventListener('open', () => resolve(box), { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
}

const latest = (box, type) => box.messages.filter((m) => m.type === type).at(-1);
const view = (box) => latest(box, 'tournament')?.view;
const kb = (n) => `${(n / 1024).toFixed(1)} KB`;

const created = await fetch(`${base}/turniere`, {
  method: 'POST',
  headers: { Origin: origin, 'Content-Type': 'application/json' },
  body: JSON.stringify({ token: 'kennung-der-leitung-0001', name: 'Leitung', settings: { name: 'Spieleabend', gameId: disciplines[0], format: 'league', time: 'fast', days: 1, minutes: 5, disciplines, ...(pairChoice ? { pairChoice: true } : {}), ...(endMinutes ? { endMinutes } : {}) } }),
});
if (created.status !== 201) throw new Error(`Anlegen: ${created.status} ${await created.text()}`);
const { code } = await created.json();
console.log(`Turnier ${code}: ${count} Spieler, ${disciplines.length} Disziplinen, ${rounds} Runden`);

const url = `${wsBase}/turniere/${code}`;
const leader = await open(url);
leader.send({ type: 'hello', token: 'kennung-der-leitung-0001', name: 'Leitung', avatar: '🦉' });
await until('Sicht der Leitung', () => view(leader));

const players = [];
for (let i = 0; i < count; i++) {
  const box = await open(url);
  box.token = `kennung-spieler-${String(i).padStart(8, '0')}`;
  box.send({ type: 'hello', token: box.token, name: `Kind${i}`, avatar: '🦊' });
  await until('Sicht', () => view(box));
  box.send({ type: 'join' });
  await until('eingeschrieben', () => view(box)?.you);
  players.push(box);
}
leader.send({ type: 'start' });
await until('gestartet', () => view(leader)?.phase === 'running', 30000);
if (endMinutes && !view(leader).endsAt) throw new Error('Endzeit wurde nicht gesetzt');
console.log(`Gestartet: ${view(leader).matches.length} Partien insgesamt, Sicht ${kb(JSON.stringify(view(leader)).length)}`);

let failed = 0;
for (let round = 1; round <= rounds && view(leader).phase === 'running'; round++) {
  const t0 = Date.now();
  leader.send({ type: 'startRound' });
  // Bei freier Spielwahl wählt jedes Paar (beide dasselbe), reihum ein anderes Spiel.
  if (pairChoice) {
    const open = view(leader).matches.filter((m) => m.stage === round - 1 && m.status === 'open');
    open.forEach((match, i) => {
      for (const slot of match.slots) players.find((p) => view(p).you === slot.player).send({ type: 'pick', match: match.id, discipline: disciplines[i % disciplines.length] });
    });
  }
  const matches = await until(`Partien der Runde ${round} laufen`, () => {
    const inRound = view(leader).matches.filter((m) => m.stage === round - 1);
    const running = inRound.filter((m) => m.status === 'running');
    // Alle Partien der Runde laufen (bei freier Spielwahl erst nach den Wahlen).
    return running.length > 0 && running.length === inRound.length ? running : null;
  });
  const results = await Promise.all(
    matches.map(async (match) => {
      const started = Date.now();
      try {
        const roomCode = await until('Raum', () => view(leader).matches.find((m) => m.id === match.id)?.roomCode, 30000);
        const sides = match.slots.map((slot) => players.find((p) => view(p).you === slot.player));
        const seats = [];
        for (const side of sides) {
          const room = await open(`${wsBase}/rooms/${encodeURIComponent(roomCode)}`);
          room.send({ type: 'hello', protocol: 1, token: side.token, name: 'x', avatar: '🦊' });
          seats.push(room);
        }
        await until('Partie läuft', () => latest(seats[1], 'game'), 30000);
        seats[1].send({ type: 'resign' });
        await until('Ergebnis', () => view(leader).matches.find((m) => m.id === match.id)?.outcome, 30000);
        for (const room of seats) room.ws.close();
        return { ok: true, ms: Date.now() - started };
      } catch (error) {
        return { ok: false, error: String(error.message ?? error), match: match.id };
      }
    }),
  );
  const bad = results.filter((r) => !r.ok);
  failed += bad.length;
  const size = JSON.stringify(view(leader)).length;
  const names = [...new Set(matches.map((m) => view(leader).matches.find((x) => x.id === m.id)?.gameId ?? view(leader).disciplines[(round - 1) % view(leader).disciplines.length]?.id))];
  console.log(`Runde ${round} (${names.join(', ')}): ${matches.length} Partien in ${((Date.now() - t0) / 1000).toFixed(1)} s, Sicht der Leitung ${kb(size)}${bad.length ? `, ${bad.length} FEHLER (${bad[0].error})` : ''}`);
  // Nächste Runde erst, wenn die Runde fertig ist (alle Ergebnisse da).
  await until('Runde beendet', () => !view(leader).matches.some((m) => m.status === 'running'), 30000).catch(() => {});
}
const total = JSON.stringify(view(leader)).length;
console.log(`Ende: Sicht der Leitung ${kb(total)}; vermutetes Limit 128 KiB (Sicht ist nur ein Näherungswert für den Speicher).`);
for (const box of [leader, ...players]) box.ws.close();
if (failed) {
  console.log(`✗ ${failed} Partien fehlgeschlagen`);
  process.exit(1);
}
console.log('✓ Spieleabend-Probelauf bestanden');
process.exit(0);
