// Lastmessung für die Teamstaffel: 30 nachgebaute Browser spielen Fragen auf dem Spieleserver (Gruppen antworten und tippen „Weiter“).
// Aufruf (Server läuft, z. B. lokal mit `wrangler dev`):
//   node apps/server/scripts/staffel.mjs [Adresse] [Spiel] [Plätze] [Fragen]
// Misst Nachrichten, Datenmenge und wie lange es dauert, bis alle eine Änderung gesehen haben.

const base = process.argv[2] ?? 'http://127.0.0.1:8787';
const gameId = process.argv[3] ?? 'team-relay';
const seats = Number(process.argv[4] ?? 30);
const questions = Number(process.argv[5] ?? 6);
const origin = 'http://localhost:5173';

const errors = [];
let messages = 0;
let host;
let bytes = 0;

function client(code, name) {
  const ws = new WebSocket(`${base.replace(/^http/, 'ws')}/rooms/${encodeURIComponent(code)}`, { headers: { Origin: origin } });
  const c = { name, game: null, room: null, send: (m) => ws.send(JSON.stringify(m)), close: () => ws.close(), onGame: null, you: null };
  ws.addEventListener('message', (event) => {
    messages++;
    bytes += event.data.length;
    const message = JSON.parse(event.data);
    if (message.type === 'welcome') c.you = message.you;
    if (message.type === 'room') c.room = message;
    if (message.type === 'game') {
      c.game = message;
      c.onGame?.(message);
    }
    if (message.type === 'error') errors.push(`${name}: ${message.code}`);
  });
  return new Promise((resolve, reject) => {
    ws.addEventListener('open', () => {
      c.send({ type: 'hello', protocol: 1, token: `${name}-${crypto.randomUUID()}`, name, avatar: String.fromCodePoint(0x1f98a) });
      resolve(c);
    });
    ws.addEventListener('error', reject);
  });
}

const until = async (test, ms = 20_000) => {
  const start = Date.now();
  while (!test()) {
    if (Date.now() - start > ms) {
      const v = host.game?.view;
      throw new Error(`Zeitüberschreitung: Gruppen ${JSON.stringify(v?.groups?.map((g) => [g.step, g.phase]))}, Fehlermeldungen ${errors.join(' | ')}`);
    }
    await new Promise((r) => setTimeout(r, 15));
  }
};

const response = await fetch(`${base}/rooms`, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: '{}' });
const { code } = await response.json();
host = await client(code, 'Host');
await until(() => host.room);
host.send({ type: 'setGame', gameId });
await until(() => host.room.gameId === gameId || host.room.lobby?.gameId === gameId);
host.send({ type: 'setSeatCount', count: seats });
const all = [host];
for (let i = 1; i < seats; i++) all.push(await client(code, `K${i}`));
await until(() => all.every((c) => c.you));
await new Promise((r) => setTimeout(r, 300));
host.send({ type: 'fillSeats' });
await new Promise((r) => setTimeout(r, 500));
const joined = messages;
const before = bytes;
host.send({ type: 'start' });
await until(() => all.every((c) => c.game));
console.log(`${all.length} Browser im Raum ${code}, ${gameId}, ${seats} Plätze, ${questions} Fragen`);


// Je Frage tippt aus jeder Gruppe ein Mitglied eine eigene Antwort, ein anderes danach „Weiter“.
const groupsOf = (view) => view.groups.map((g) => g.members);
const send = (c, move) => c.send({ type: 'move', version: c.game.version, move });
const stepMs = [];
for (let q = 0; q < questions; q++) {
  const start = Date.now();
  const groups = groupsOf(host.game.view);
  const byToken = (seat) => all.find((c) => c.game.yourSeat === seat);
  for (const members of groups) {
    const c = byToken(members[0]);
    const hand = c.game.view.deal[members[0]];
    send(c, { type: 'pick', option: hand[0] });
    await new Promise((r) => setTimeout(r, 40));
  }
  await until(() => groups.every((members) => byToken(members[0]).game.view.groups.find((g) => g.members[0] === members[0]).phase !== 'ask'));
  for (const members of groups) {
    send(byToken(members[1]), { type: 'next' });
    await new Promise((r) => setTimeout(r, 40));
  }
  await until(() => all.every((c) => c.game.view.over || c.game.view.groups.every((g) => g.step > q || g.phase === 'done')));
  stepMs.push(Date.now() - start);
  if (host.game.view.over) break;
}
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
console.log(`Eine Frage in allen ${groupsOf(host.game.view).length} Gruppen (antworten, Auflösung, weiter): Median ${median(stepMs)} ms (davon etwa ${groupsOf(host.game.view).length * 80} ms künstlicher Abstand)`);
console.log(`Nachrichten je Frage: ${Math.round((messages - joined) / stepMs.length)}, Daten je Frage: ${Math.round((bytes - before) / stepMs.length / 1024)} KB`);
console.log(`Größte Nachricht je Browser: Sicht ${Math.round(JSON.stringify(host.game).length / 1024)} KB`);
if (errors.length) console.log(`Fehlermeldungen: ${errors.join(' | ')}`);
process.exit(0);
