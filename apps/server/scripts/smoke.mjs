// Rauchtest für den Spieleserver: verhält sich wie zwei Browser.
// Aufruf (Server läuft, z. B. lokal mit `wrangler dev`):
//   node apps/server/scripts/smoke.mjs [http://127.0.0.1:8787]
// Prüft: Raum erstellen, Anmelden, Lobby, eine ganze Partie, Wiedereinstieg,
// Herkunftsprüfung, Bot-Antwortzeit, Zeitablauf mit Bot-Zug und Emoji-Reaktion,
// dazu einen fremden Client ohne Webseite (#334): Kennung, Partie gegen einen Bot, Ratenbegrenzung,
// und die Welt-Plätze (#1850): mit Schalter `welten-speichern` Hin und zurück, ohne Schalter 403.
//
// Mit `--kurz` nur die Probe nach dem Veröffentlichen (CI): Startseite, `/freigaben` gegen wrangler.jsonc, ein privater Raum mit
// Beitritt über das offene Protokoll. Er steht in keiner Liste, wird gleich wieder verlassen und läuft von selbst ab.
import { readFileSync } from 'node:fs';

const short = process.argv.includes('--kurz');
const base = (process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'http://127.0.0.1:8787').replace(/\/$/, '');
const origin = 'http://localhost:5173';
let failures = 0;

function check(ok, text) {
  console.log(`${ok ? '✓' : '✗'} ${text}`);
  if (!ok) failures++;
}

/** Ein nachgebauter Browser mit einer WebSocket-Verbindung. */
async function client(code, name, token = `${name}-${crypto.randomUUID()}`, { cli, hello = {}, knocks = false } = {}) {
  // Ein Programm ohne Webseite (#334) schickt keinen Origin, sondern nennt seine Kennung.
  const url = `${base.replace(/^http/, 'ws')}/rooms/${encodeURIComponent(code)}${cli ? `?client=${cli}` : ''}`;
  const ws = new WebSocket(url, cli ? {} : { headers: { Origin: origin } });
  const messages = [];
  const waiting = [];
  ws.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    messages.push(message);
    // Eine Fehlermeldung des Servers beendet jedes Warten sofort, statt erst nach der Zeitüberschreitung.
    for (const w of [...waiting]) {
      if (w.test(message)) waiting.splice(waiting.indexOf(w), 1) && w.resolve(message);
      else if (message.type === 'error') waiting.splice(waiting.indexOf(w), 1) && w.reject(new Error(`${name}: Server meldet ${message.code} – ${message.message}`));
    }
  });
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  const c = {
    token,
    messages,
    send: (m) => ws.send(JSON.stringify(m)),
    /** Wartet auf die nächste ankommende Nachricht, die passt. */
    next: (test, timeoutMs = 10_000) =>
      new Promise((resolve, reject) => {
        const entry = { test, resolve: (m) => (clearTimeout(timer), resolve(m)), reject: (e) => (clearTimeout(timer), reject(e)) };
        const timer = setTimeout(() => {
          waiting.splice(waiting.indexOf(entry), 1);
          reject(new Error(`${name}: Zeitüberschreitung beim Warten`));
        }, timeoutMs);
        waiting.push(entry);
      }),
    /**
     * Schickt eine Nachricht und wartet, bis der Raum sie bestätigt. Nachrichten verschiedener
     * Browser kommen beim Server in beliebiger Reihenfolge an – nur so bleibt die Abfolge sicher.
     */
    step: (message, test, timeoutMs) => {
      const done = c.next((m) => m.type === 'room' && test(m), timeoutMs);
      c.send(message);
      return done;
    },
    close: () => ws.close(),
  };
  // `knocks`: nur anmelden und nicht auf `welcome` warten (die Raumleitung muss erst antworten).
  const welcome = knocks ? null : c.next((m) => m.type === 'welcome');
  c.send({ type: 'hello', protocol: 1, token, name, avatar: '🦊', ...hello });
  if (knocks) return c;
  c.you = (await welcome).you;
  return c;
}

/** Kurze Probe gegen den veröffentlichten Server; wirft beim ersten Fehler. */
async function shortProbe() {
  const get = async (path, init) => {
    const response = await fetch(`${base}${path}`, { ...init, signal: AbortSignal.timeout(20_000) });
    if (!response.ok) throw new Error(`${path} antwortet mit ${response.status}`);
    return response;
  };
  if (!(await (await get('/')).text()).includes('Spieleserver')) throw new Error('Startseite: „Spieleserver“ fehlt');

  const config = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8');
  const wanted = (/^\s*"FREIGABEN":\s*"([^"]*)"/m.exec(config)?.[1] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  // `/freigaben` liest nur die eigene Web-App: ihre Adresse, beim lokalen Server die des Dev-Servers.
  const site = /^http:\/\/(127\.0\.0\.1|localhost)/.test(base) ? origin : 'https://spiele.lipponer.de';
  const { on } = await (await get('/freigaben', { headers: { Origin: site } })).json();
  const missing = Array.isArray(on) ? wanted.filter((name) => name !== 'alle' && !on.includes(name)) : ['Liste unlesbar'];
  if (missing.length) throw new Error(`/freigaben: ${missing.join(', ')} fehlt`);

  const cli = 'veroeffentlichung-probe';
  const made = await (await get(`/rooms?client=${cli}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ isPublic: false }) })).json();
  if (typeof made.code !== 'string') throw new Error('Raum: kein Code in der Antwort');
  const guest = await client(made.code, 'Probe', undefined, { cli });
  try {
    if (!guest.you) throw new Error('Raum: keine Begrüßung');
    const open = await (await get(`/rooms/open?client=${cli}`)).json();
    if (open.some((room) => room.code === made.code)) throw new Error('Raum: ein privater Raum steht in der öffentlichen Liste');
    guest.send({ type: 'leave' });
  } finally {
    guest.close();
  }
  return wanted.length;
}

if (short) {
  // Direkt nach dem Veröffentlichen antwortet kurz noch der alte Stand, und offene Verbindungen brechen ab: bis zu fünf Versuche.
  for (let attempt = 1; ; attempt++) {
    try {
      const count = await shortProbe();
      console.log(`✓ Spieleserver antwortet, ${count} Freigaben wie eingetragen, privater Raum angelegt und betreten (Versuch ${attempt}).`);
      process.exit(0);
    } catch (error) {
      console.log(`Versuch ${attempt}: ${error?.message ?? 'Verbindung gescheitert'}`);
      if (attempt >= 5) process.exit(1);
      await new Promise((resolve) => setTimeout(resolve, 10_000));
    }
  }
}

const preflight = await fetch(`${base}/rooms`, {
  method: 'OPTIONS',
  headers: {
    Origin: origin,
    'Access-Control-Request-Method': 'POST',
    'Access-Control-Request-Headers': 'Content-Type',
  },
});
const allowHeaders = preflight.headers.get('Access-Control-Allow-Headers') ?? '';
check(
  preflight.status === 204 && allowHeaders.toLowerCase().includes('content-type'),
  'CORS-Preflight erlaubt Content-Type Header',
);

const created = await fetch(`${base}/rooms`, {
  method: 'POST',
  headers: { Origin: origin, 'Content-Type': 'application/json' },
  body: JSON.stringify({ isPublic: true }),
});
const { code } = await created.json();
check(created.status === 201 && typeof code === 'string', `Raum erstellt: ${code}`);

const foreign = await fetch(`${base}/rooms`, { method: 'POST', headers: { Origin: 'https://fremde-seite.example' } });
check(foreign.status === 403, 'fremde Seiten dürfen keine Räume anlegen');

const missing = await fetch(`${base}/rooms/${encodeURIComponent('🐶🐶🐶🐶')}`, { headers: { Origin: origin } });
check((await fetch(`${base}/rooms/${encodeURIComponent('🐶🐶🐶🐶')}`)).status === 403, 'die Raum-Abfrage braucht eine erlaubte Seite oder ?client= (#321)');
check((await missing.json()).exists === false, 'ein unbekannter Code führt ins Leere');

const openInitial = await fetch(`${base}/rooms/open`, { headers: { Origin: origin } });
check(openInitial.status === 200, 'GET /rooms/open antwortet mit 200');

const anna = await client(code, 'Anna');
const ben = await client(code, 'Ben');
check(anna.you === 'm1' && ben.you === 'm2', 'beide angemeldet, Anna leitet den Raum');

// Lobby: Tic-Tac-Toe. Mit der Spielwahl sitzen beide von selbst; Ben steht für die Proben der offenen Liste noch einmal auf.
await anna.step({ type: 'setGame', gameId: 'tic-tac-toe' }, (m) => m.lobby.gameId === 'tic-tac-toe' && m.lobby.seats.length === 2 && m.lobby.seats[0]?.memberId === 'm1' && m.lobby.seats[1]?.memberId === 'm2');
check(true, 'bei der Spielwahl sitzen beide sofort');
await ben.step({ type: 'leaveSeat' }, (m) => m.lobby.seats[1]?.memberId === null);
const openWithGame = await (await fetch(`${base}/rooms/open`, { headers: { Origin: origin } })).json();
check(openWithGame.some((r) => r.code === code && r.gameId === 'tic-tac-toe'), 'öffentlicher Raum mit Spiel erscheint in /rooms/open');

await anna.step({ type: 'setPublic', isPublic: false }, (m) => m.lobby.isPublic === false);
const openPrivate = await (await fetch(`${base}/rooms/open`, { headers: { Origin: origin } })).json();
check(!openPrivate.some((r) => r.code === code), 'privater Raum verschwindet aus /rooms/open');

await anna.step({ type: 'setPublic', isPublic: true }, (m) => m.lobby.isPublic === true);
const openPublicAgain = await (await fetch(`${base}/rooms/open`, { headers: { Origin: origin } })).json();
check(openPublicAgain.some((r) => r.code === code), 'wieder öffentlicher Raum erscheint erneut in /rooms/open');

await anna.step({ type: 'takeSeat', index: 0 }, (m) => m.lobby.seats[0]?.memberId === 'm1');
await ben.step({ type: 'takeSeat', index: 1 }, (m) => m.lobby.seats[1]?.memberId === 'm2');
let annaGame = anna.next((m) => m.type === 'game');
let benGame = ben.next((m) => m.type === 'game');
anna.send({ type: 'start' });
let games = { Anna: await annaGame, Ben: await benGame };
check(games.Anna.yourSeat === 0 && games.Ben.yourSeat === 1, 'Partie gestartet, jeder kennt seinen Platz');
const openStarted = await (await fetch(`${base}/rooms/open`, { headers: { Origin: origin } })).json();
check(!openStarted.some((r) => r.code === code), 'gestarteter Raum verschwindet aus /rooms/open');

// Zurücknehmen mit Zustimmung: Anna zieht, bittet ums Zurücknehmen, Ben erlaubt es.
{
  const mover = games.Anna.current[0] === 0 ? anna : ben;
  const other = mover === anna ? ben : anna;
  const own = mover === anna ? games.Anna : games.Ben;
  const moved = mover.next((m) => m.type === 'game' && m.canTakeBack === true);
  mover.send({ type: 'move', version: own.version, move: own.legalMoves[0] });
  await moved;
  const asked = other.next((m) => m.type === 'game' && m.takeBack?.status === 'pending');
  mover.send({ type: 'takeBack' });
  check((await asked).legalMoves.length === 0, 'Bitte ums Zurücknehmen kommt an, die Partie ruht');
  const doneA = anna.next((m) => m.type === 'game' && m.takeBack?.status === 'accepted');
  const doneB = ben.next((m) => m.type === 'game' && m.takeBack?.status === 'accepted');
  other.send({ type: 'answerTakeBack', accept: true });
  games = { Anna: await doneA, Ben: await doneB };
  check(games.Anna.view.board.every((cell) => cell === null), 'Nach Zustimmung ist der Zug zurückgenommen');
}

// Ganze Partie: Wer dran ist, nimmt den ersten erlaubten Zug.
for (let turn = 0; turn < 9 && !games.Anna.result; turn++) {
  const mover = games.Anna.current[0] === 0 ? anna : ben;
  const own = mover === anna ? games.Anna : games.Ben;
  annaGame = anna.next((m) => m.type === 'game' && m.version > games.Anna.version);
  benGame = ben.next((m) => m.type === 'game' && m.version > games.Ben.version);
  mover.send({ type: 'move', version: own.version, move: own.legalMoves[0] });
  games = { Anna: await annaGame, Ben: await benGame };
}
check(games.Anna.result !== null, `Partie zu Ende: ${JSON.stringify(games.Anna.result)}`);

// Wiedereinstieg: Ben trennt die Verbindung und kommt mit derselben Kennung zurück.
ben.close();
await anna.next((m) => m.type === 'room' && m.members.some((x) => x.id === 'm2' && !x.connected));
const benAgain = await client(code, 'Ben', ben.token);
check(benAgain.you === 'm2', 'Ben kommt mit derselben Kennung zurück auf seinen Platz');

// Revanche gegen einen Bot (schwer) bei Vier in einer Reihe: Wie lange denkt er nach?
await anna.step({ type: 'toLobby' }, (m) => m.phase === 'lobby');
await anna.step({ type: 'setGame', gameId: 'four-in-a-row' }, (m) => m.lobby.gameId === 'four-in-a-row');
await benAgain.step({ type: 'leaveSeat' }, (m) => m.lobby.seats.every((s) => s.memberId !== 'm2'));
await anna.step({ type: 'setSeat', index: 1, seat: { bot: 'hard' } }, (m) => m.lobby.seats[1]?.kind === 'bot');
annaGame = anna.next((m) => m.type === 'game');
anna.send({ type: 'start' });
let game = await annaGame;
const times = [];
for (let turn = 0; turn < 4 && !game.result; turn++) {
  const reply = anna.next((m) => m.type === 'game' && m.current.includes(0) && m.version > game.version + 1, 20_000);
  const started = Date.now();
  anna.send({ type: 'move', version: game.version, move: game.legalMoves[Math.floor(game.legalMoves.length / 2)] });
  game = await reply;
  times.push(Date.now() - started);
}
check(times.length > 0, `Bot „schwer“ antwortet nach ${times.join(', ')} ms`);
if (!game.result) {
  const undone = anna.next((m) => m.type === 'game' && m.takeBack?.status === 'accepted');
  anna.send({ type: 'takeBack' });
  check((await undone).current.includes(0), 'Gegen den Bot: Zurücknehmen ohne Abstimmung');
}

// Zeitablauf über den Wecker des Servers: Tic-Tac-Toe „schnell“ (5 s pro Zug), Anna zieht nicht.
// Zuerst schenkt der Server ihr einmal 10 s Extrazeit (#2212), dann zieht der Bot.
await anna.step({ type: 'toLobby' }, (m) => m.phase === 'lobby');
await anna.step({ type: 'setGame', gameId: 'tic-tac-toe' }, (m) => m.lobby.gameId === 'tic-tac-toe');
await anna.step({ type: 'setTime', time: 'fast' }, (m) => m.lobby.time === 'fast');
await anna.step({ type: 'setSeat', index: 1, seat: 'open' }, (m) => m.lobby.seats[1]?.kind === 'human' && m.lobby.seats[1].memberId === null);
await benAgain.step({ type: 'takeSeat', index: 1 }, (m) => m.lobby.seats[1]?.memberId === 'm2');
annaGame = anna.next((m) => m.type === 'game');
anna.send({ type: 'start' });
game = await annaGame;
const waitStarted = Date.now();
await benAgain.next((m) => m.type === 'game' && m.events?.some((e) => e.type === 'extraTime' && e.seat === 0), 10_000);
const extraAfter = Date.now() - waitStarted;
check(extraAfter >= 5000 && extraAfter < 8000, `Extrazeit für Anna nach ${extraAfter} ms`);
const timedOut = await benAgain.next((m) => m.type === 'game' && m.current.includes(1) && m.legalMoves.length > 0, 15_000);
const waited = Date.now() - waitStarted;
check(timedOut.current.includes(1) && waited >= 15_000 && waited < 19_000, `Zeitablauf nach ${waited} ms: Für Anna hat der Bot gezogen`);

// Emoji-Reaktion kommt beim anderen an.
const signal = benAgain.next((m) => m.type === 'signal');
anna.send({ type: 'react', emoji: '👏' });
check((await signal).value === '👏', 'Emoji-Reaktion kommt an');

anna.close();
benAgain.close();

// Fremder Client ohne Webseite (#334): ohne Kennung abgewiesen, mit Kennung eine ganze Partie gegen einen Bot.
const noId = await fetch(`${base}/rooms`, { method: 'POST' });
check(noId.status === 403, 'ohne Origin und ohne Kennung kein Raum');
const fakeSite = await fetch(`${base}/rooms?client=smoke-cli`, { method: 'POST', headers: { Origin: 'https://fremde-seite.example' } });
check(fakeSite.status === 403, 'eine fremde Webseite kann sich nicht als Programm ausgeben');
const cliCreated = await fetch(`${base}/rooms?client=smoke-cli`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ isPublic: false }) });
const cliCode = (await cliCreated.json()).code;
check(cliCreated.status === 201 && typeof cliCode === 'string', `fremder Client legt Raum an: ${cliCode}`);
const cliOpen = await fetch(`${base}/rooms/open?client=smoke-cli`);
check(cliOpen.status === 200, 'fremder Client sieht die offenen Räume');
const cli = await client(cliCode, 'Kommandozeile', undefined, { cli: 'smoke-cli' });
check(cli.you === 'm1', 'fremder Client ist angemeldet und leitet den Raum');
await cli.step({ type: 'setGame', gameId: 'tic-tac-toe' }, (m) => m.lobby.gameId === 'tic-tac-toe');
await cli.step({ type: 'setSeat', index: 1, seat: { bot: 'easy' } }, (m) => m.lobby.seats[1]?.kind === 'bot');
await cli.step({ type: 'takeSeat', index: 0 }, (m) => m.lobby.seats[0]?.memberId === cli.you);
let cliGame = await (() => {
  const started = cli.next((m) => m.type === 'game');
  cli.send({ type: 'start' });
  return started;
})();
for (let turn = 0; turn < 20 && !cliGame.result; turn++) {
  if (!cliGame.current.includes(0) || cliGame.legalMoves.length === 0) {
    cliGame = await cli.next((m) => m.type === 'game' && m.version > cliGame.version);
    continue;
  }
  if (turn < 2) check(cliGame.moveLabels?.length === cliGame.legalMoves.length && cliGame.moveLabels[0].startsWith('Kreuz auf'), `Zugtexte kommen mit (#335): ${cliGame.moveLabels?.[0]}`);
  const next = cli.next((m) => m.type === 'game' && m.version > cliGame.version);
  cli.send({ type: 'move', version: cliGame.version, move: cliGame.legalMoves[0] });
  cliGame = await next;
}
check(cliGame.result !== null, `fremder Client spielt eine ganze Partie gegen den Bot: ${JSON.stringify(cliGame.result)}`);

// Ratenbegrenzung: Ein Schwall von Nachrichten wird gebremst.
const tooFast = cli.next((m) => m.type === 'error' && m.code === 'tooFast', 5000).catch(() => null);
for (let i = 0; i < 80; i++) cli.send({ type: 'ping' });
check((await tooFast) !== null, 'zu viele Nachrichten eines fremden Clients werden gebremst');
cli.close();

// Welt-Raum (WA-I1, #1844): der Raum hält Bauten je Chunk und liefert sie auf Anfrage, die nächsten zuerst.
const worldCreated = await fetch(`${base}/rooms`, {
  method: 'POST',
  headers: { Origin: origin, 'Content-Type': 'application/json' },
  body: JSON.stringify({ isPublic: false, world: true }),
});
const { code: worldCode, invite: worldInvite } = await worldCreated.json();
const builder = await client(worldCode, 'Baumeisterin');
builder.send({ type: 'world', on: true, bau: 2 });
const bauStapel = (cx, from) => Array.from({ length: 64 }, (_, i) => [cx, 1, 0, from + i, 3]);
let bauSeq = 1;
for (const cx of [5, 0, 2]) {
  for (const from of [0, 64]) {
    builder.send({ type: 'worldEvent', payload: JSON.stringify({ k: 'e', s: bauSeq++, p: { type: 'bau', by: builder.you, deltas: bauStapel(cx, from) } }) });
  }
}
await new Promise((r) => setTimeout(r, 300));
const visitor = await client(worldCode, 'Gast', undefined, { hello: { invite: worldInvite } });
visitor.send({ type: 'world', on: true, bau: 2 });
const chunkAnswers = [];
const allChunks = new Promise((resolve) => {
  const started = Date.now();
  const tick = setInterval(() => {
    chunkAnswers.splice(0, chunkAnswers.length, ...visitor.messages.filter((m) => m.type === 'worldEvent' && m.from === visitor.you && m.payload.includes('"chunk"')));
    const cells = chunkAnswers.flatMap((m) => JSON.parse(m.payload).p.list).reduce((n, piece) => n + piece.r.reduce((a, v, i) => (i % 2 === 0 && piece.r[i + 1] !== -1 ? a + v : a), 0), 0);
    if (cells >= 384 || Date.now() - started > 5000) {
      clearInterval(tick);
      resolve(cells);
    }
  }, 50);
});
visitor.send({ type: 'worldEvent', payload: JSON.stringify({ k: 'e', s: 0, p: { type: 'chunk?', by: visitor.you, c: [[0, 1, 0], [2, 1, 0], [5, 1, 0], [9, 1, 9]] } }) });
const chunkCells = await allChunks;
check(chunkCells === 384, `Welt-Raum liefert Bauten je Chunk auf Anfrage (#1844): ${chunkCells} Zellen`);
const order = chunkAnswers.flatMap((m) => JSON.parse(m.payload).p.list.map((piece) => piece.c[0]));
check(order.join(',') === '0,2,5' && chunkAnswers.every((m) => m.payload.length < 8000), `Chunks kommen (ohne bekannte Lage in der angefragten Reihenfolge) in Stapeln unter 8 000 Zeichen: ${order.join(",")}`);
builder.close();
visitor.close();

// Anklopfen (privater Raum): Der Server entscheidet, wer direkt hereinkommt.
{
  const headers = { Origin: origin, 'Content-Type': 'application/json' };
  const privateRoom = async (body) => (await fetch(`${base}/rooms`, { method: 'POST', headers, body: JSON.stringify({ isPublic: false, ...body }) })).json();
  const knocking = (c) => c.messages.some((m) => m.type === 'knock' && m.state === 'waiting') || c.next((m) => m.type === 'knock' && m.state === 'waiting').then(() => true);
  const room = await privateRoom({});
  const lead = await client(room.code, 'Leitung');
  const guest = await client(room.code, 'Gast', undefined, { knocks: true });
  check((await knocking(guest)) && !guest.messages.some((m) => m.type === 'room' || m.type === 'welcome'), 'privater Raum: Der bloße Code klopft an und zeigt nichts vom Raum');
  const asked = lead.messages.findLast((m) => m.type === 'room' && m.knocks) ?? (await lead.next((m) => m.type === 'room' && m.knocks));
  const admitted = guest.next((m) => m.type === 'welcome');
  lead.send({ type: 'answerKnock', id: asked.knocks[0].id, ok: true });
  check(Boolean(await admitted), 'nach dem Ja der Raumleitung ist der Gast drin');
  const friend = await client(room.code, 'Freundin', undefined, { hello: { invite: room.invite } });
  check(Boolean(friend.you), 'mit dem Einladungsschlüssel direkt herein');
  const screen = async (hello) => {
    const ws = new WebSocket(`${base.replace(/^http/, 'ws')}/rooms/${encodeURIComponent(room.code)}`, { headers: { Origin: origin } });
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Tisch-Bildschirm: Zeitüberschreitung')), 10_000);
      ws.addEventListener('open', () => ws.send(JSON.stringify({ type: 'display', protocol: 1, ...hello })));
      ws.addEventListener('message', (event) => {
        clearTimeout(timer);
        resolve(JSON.parse(event.data).type);
        ws.close();
      }, { once: true });
    });
  };
  check((await screen({})) === 'knock' && (await screen({ invite: room.invite })) === 'welcome', 'Tisch-Bildschirm: ohne Einladung anklopfen, mit Einladung direkt');
  for (const c of [lead, guest, friend]) c.close();

  // Klasse und Party: Der Raum gehört zum Kreis, seine Mitglieder kommen mit dem bloßen Code herein, andere klopfen an.
  const teacher = `lehrkraft-${crypto.randomUUID()}`;
  const child = `kind-${crypto.randomUUID()}`;
  const klass = await (await fetch(`${base}/klassen`, { method: 'POST', headers, body: JSON.stringify({ className: 'Anklopfen', token: teacher, name: 'Leitung', avatar: '🦊' }) })).json();
  const klassPath = `${base}/klassen/${encodeURIComponent(klass.code)}`;
  await fetch(klassPath, { method: 'POST', headers, body: JSON.stringify({ action: 'join', token: child, name: 'Kind', avatar: '🐻' }) });
  const classRoom = await privateRoom({ classCode: klass.code });
  const t = await client(classRoom.code, 'Lehrkraft', teacher);
  const k = await client(classRoom.code, 'Kind', child);
  const stranger = await client(classRoom.code, 'Fremd', undefined, { knocks: true });
  check(Boolean(k.you) && (await knocking(stranger)), 'Klassenraum: Mitglied der Klasse direkt, Fremde klopfen an');
  for (const c of [t, k, stranger]) c.close();
  await fetch(klassPath, { method: 'POST', headers, body: JSON.stringify({ action: 'dissolve', token: teacher }) });

  const { code: partyCode } = await (await fetch(`${base}/parties`, { method: 'POST', headers, body: '{}' })).json();
  const keys = [1, 2].map((n) => `partyschluessel-${n}-${crypto.randomUUID()}`);
  const partySockets = await Promise.all(keys.map(async (key, i) => {
    const ws = new WebSocket(`${base.replace(/^http/, 'ws')}/parties/${encodeURIComponent(partyCode)}`, { headers: { Origin: origin } });
    const joined = new Promise((resolve) => ws.addEventListener('message', (e) => JSON.parse(e.data).type === 'party' && resolve()));
    ws.addEventListener('open', () => ws.send(JSON.stringify({ type: 'hello', key, name: `P${i}`, avatar: '🦊' })));
    await joined;
    return ws;
  }));
  const partyRoom = await privateRoom({ party: partyCode });
  const host = await client(partyRoom.code, 'P0', undefined, { hello: { party: { code: partyCode, key: keys[0] } } });
  const mate = await client(partyRoom.code, 'P1', undefined, { hello: { party: { code: partyCode, key: keys[1] } } });
  const fake = await client(partyRoom.code, 'Fremd', undefined, { knocks: true, hello: { party: { code: partyCode, key: `partyschluessel-3-${crypto.randomUUID()}` } } });
  check(Boolean(mate.you) && (await knocking(fake)), 'Party-Raum: Mitglied der Party direkt, falscher Nachweis klopft an');
  for (const c of [host, mate, fake, ...partySockets]) c.close();
}

// Welt-Plätze (#1850): je nach Schalter des Servers (lokal `dev`: alle an; mit `--var FREIGABEN:` aus).
const post = async (path, body) => {
  const r = await fetch(`${base}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const worldsOn = (await post('/freigaben', { codes: [] })).body.on?.includes('welten-speichern') === true;
const boxPath = `/welten/${crypto.randomUUID().replace(/-/g, '')}`;
const slotBody = { bau: 2, world: 'kloetzchenland', seed: 'kloetzchenland-1', gen: 1, chunks: { '0,1,0': [7, -1, 3, 4] }, kisten: { '1,9,1': [{ item: 'holz', count: 3 }] }, name: 'darf nicht hinein' };
if (!worldsOn) {
  const refused = await post(boxPath, { action: 'worldSave', slot: 0, ...slotBody });
  check(refused.status === 403 && refused.body.feature === 'welten-speichern', `Welt-Plätze ohne Schalter abgelehnt (#1850): ${refused.status}`);
  check((await post(boxPath, { action: 'worldList' })).status === 403, 'Welt-Plätze ohne Schalter: auch die Liste ist zu');
  check((await post(boxPath, { action: 'worldDelete', slot: 0 })).status === 200, 'Welt-Plätze ohne Schalter: Löschen geht');
} else {
  const saved = await post(boxPath, { action: 'worldSave', slot: 1, ...slotBody });
  check(saved.status === 200 && saved.body.saved?.chunks === 1, `Welt-Platz des Passes gesichert (#1850): ${saved.status}`);
  const loaded = await post(boxPath, { action: 'worldLoad', bau: 2, slot: 1 });
  check(loaded.status === 200 && JSON.stringify(loaded.body.world.chunks) === JSON.stringify(slotBody.chunks) && !JSON.stringify(loaded.body).includes('darf nicht'), 'Welt-Platz kommt unverändert zurück, ohne fremde Felder');
  check((await post(boxPath, { action: 'worldDelete', slot: 1 })).status === 200 && (await post(boxPath, { action: 'worldLoad', bau: 2, slot: 1 })).status === 404, 'Welt-Platz gelöscht');
  const lead = `lead-${crypto.randomUUID()}`;
  const kid = `kid-${crypto.randomUUID()}`;
  const created = await post('/klassen', { className: 'Rauchtest', token: lead, name: 'Leitung', avatar: '🦊' });
  const cls = `/klassen/${encodeURIComponent(created.body.code)}`;
  await post(cls, { action: 'join', token: kid, name: 'Kind', avatar: '🐻' });
  check((await post(cls, { action: 'worldList', token: `fremd-${crypto.randomUUID()}` })).status === 403, 'Klassenwelt: Fremde kommen nicht hinein');
  check((await post(cls, { action: 'worldSave', token: kid, slot: 0, ...slotBody })).status === 403, 'Klassenwelt: ein Mitglied darf nicht überschreiben');
  check((await post(cls, { action: 'worldSave', token: lead, slot: 0, ...slotBody })).status === 200, 'Klassenwelt: die Leitung sichert');
  check((await post(cls, { action: 'worldDelete', token: kid, slot: 0 })).status === 403, 'Klassenwelt: löschen darf nur die Leitung');
  check((await post(cls, { action: 'worldLoad', bau: 2, token: lead, slot: 0 })).status === 200, 'Klassenwelt: die Leitung lädt sie');
  await post(cls, { action: 'dissolve', token: lead });
  check((await post(cls, { action: 'worldLoad', token: lead, slot: 0 })).status === 404, 'Klasse aufgelöst: die Klassenwelt ist weg');
}

console.log(failures === 0 ? '\nAlles in Ordnung.' : `\n${failures} Prüfung(en) fehlgeschlagen.`);
process.exit(failures === 0 ? 0 : 1);
