// Lasttest für Welt-Räume mit bis zu 64 Spielern (#1764, M5).
// Baut 64 nachgebaute Spieler (nur das offene Protokoll, wie die Web-App im WebSocket-Rückfall) gegen den lokalen
// Spieleserver auf: Posen mit 20 Hz im echten Drahtformat, gerichtete Stöße, Ping/Pong zum Uhr-Abgleich.
// Gemessen werden Nachrichten pro Sekunde (gesendet und empfangen), Bandbreite je Client, Fehler des Servers,
// Zurücksetzen durch die Plausibilitätsprüfung und die Streuung der geschätzten Uhr-Versätze.
//
//   corepack pnpm --filter @brett-und-blatt/server dev        (in einem anderen Fenster; Server läuft auf :8787)
//   node scripts/welt-last-64.mjs [--server http://127.0.0.1:8787] [--players 64] [--seconds 30] [--hz 20] [--area 40]
//
// `--rennen` bildet stattdessen den Rumpelpfad nach (#1818): alle laufen vom Startgatter (x = -4) mit etwa 6 m/s
// in +X zum Ziel (x = 355), Stöße nur selten, am Ziel ein Ziel-Ereignis (`finish`) an alle.
//
// `--area` ist die Kantenlänge (m) des Spielfelds: 40 = alle nah beieinander (schlimmster Fall), 200 = verteilt.
import { setTimeout as sleep } from 'node:timers/promises';

function arg(name, fallback) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : fallback;
}
const server = arg('--server', 'http://127.0.0.1:8787');
const players = Number(arg('--players', 64));
const seconds = Number(arg('--seconds', 30));
const hz = Number(arg('--hz', 20));
const area = Number(arg('--area', 40));
const race = process.argv.includes('--rennen');
const origin = arg('--origin', 'http://localhost:5173');
const PROTOCOL = 2;
const wsUrl = server.replace(/^http/, 'ws');

const res = await fetch(`${server}/rooms`, {
  method: 'POST',
  headers: { Origin: origin, 'Content-Type': 'application/json' },
  body: JSON.stringify({ isPublic: false, world: true }),
});
if (res.status !== 201) {
  console.error(`Raum anlegen fehlgeschlagen: ${res.status} ${await res.text()}`);
  process.exit(2);
}
const { code, invite } = await res.json();
console.log(`Welt-Raum ${code}, ${players} Spieler, ${seconds} s, ${hz} Hz, Feld ${area} m`);

const round3 = (n) => Math.round(n * 1000) / 1000;
const pushBuckets = [];
const sentBuckets = [];
let runStart = Infinity;
let seed = 1234567;
const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 0x100000000);

class Bot {
  constructor(i) {
    this.i = i;
    this.id = null;
    this.members = [];
    this.recv = { total: 0, bytes: 0, worldPose: 0, worldEvent: 0, room: 0, error: 0, pong: 0, other: 0 };
    this.sent = { total: 0, bytes: 0, pose: 0, push: 0, ping: 0 };
    this.errors = new Map();
    this.rollbacks = 0;
    this.pushesReceived = 0;
    this.pings = [];
    this.bestSample = null;
    this.x = race ? -4 - (i % 8) * 1.7 : (rnd() - 0.5) * area;
    this.z = race ? ((i / 8 | 0) - 3.5) * 2 : (rnd() - 0.5) * area;
    this.dir = rnd() * Math.PI * 2;
    this.seq = 1;
    this.eventSeq = 1;
    this.pushSeq = 1;
  }
  open() {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(`${wsUrl}/rooms/${encodeURIComponent(code)}`, { headers: { Origin: origin } });
      this.ws = ws;
      ws.onerror = () => reject(new Error(`Spieler ${this.i}: Verbindung fehlgeschlagen`));
      ws.onopen = () => {
        this.send({ type: 'hello', protocol: PROTOCOL, token: `last-${this.i}-0123456789abcdef`, name: `Last ${this.i}`, avatar: '🦊', invite });
        this.send({ type: 'world', on: true });
      };
      ws.onmessage = (ev) => {
        const raw = typeof ev.data === 'string' ? ev.data : '';
        if (raw === 'pong') return;
        this.recv.total += 1;
        this.recv.bytes += raw.length;
        let msg;
        try {
          msg = JSON.parse(raw);
        } catch {
          return;
        }
        if (msg.type === 'welcome') {
          this.id = msg.you;
          resolve();
        } else if (msg.type === 'room') {
          this.recv.room += 1;
          this.members = msg.members.map((m) => m.id);
        } else if (msg.type === 'worldPose') this.recv.worldPose += 1;
        else if (msg.type === 'worldEvent') {
          this.recv.worldEvent += 1;
          if (msg.payload.includes('"k":"c"')) this.rollbacks += 1;
          else if (msg.payload.includes('"push"')) {
            this.pushesReceived += 1;
            const bucket = Math.floor((performance.now() - runStart) / 5000);
            pushBuckets[bucket] = (pushBuckets[bucket] ?? 0) + 1;
          }
        } else if (msg.type === 'pong') {
          this.recv.pong += 1;
          const sent = this.pings.shift();
          if (sent !== undefined) {
            const now = performance.timeOrigin + performance.now();
            const rtt = now - sent;
            const offset = msg.serverNow + rtt / 2 - now;
            if (!this.bestSample || rtt < this.bestSample.rtt) this.bestSample = { rtt, offset };
          }
        } else if (msg.type === 'error') {
          this.recv.error += 1;
          this.errors.set(msg.code, (this.errors.get(msg.code) ?? 0) + 1);
        } else this.recv.other += 1;
      };
      ws.onclose = () => (this.closed = true);
      setTimeout(() => reject(new Error(`Spieler ${this.i}: Zeitüberschreitung beim Anmelden`)), 20_000);
    });
  }
  send(msg) {
    if (this.ws.readyState !== 1) return;
    const text = JSON.stringify(msg);
    this.ws.send(text);
    this.sent.total += 1;
    this.sent.bytes += text.length;
    return text;
  }
  tick(dt) {
    if (race) return this.raceTick(dt);
    // Zufallsgang mit etwa 5 m/s, am Feldrand umkehren.
    if (rnd() < 0.05) this.dir += (rnd() - 0.5) * 2;
    const speed = 5;
    this.x += Math.cos(this.dir) * speed * dt;
    this.z += Math.sin(this.dir) * speed * dt;
    const half = area / 2;
    if (Math.abs(this.x) > half || Math.abs(this.z) > half) {
      this.dir += Math.PI;
      this.x = Math.max(-half, Math.min(half, this.x));
      this.z = Math.max(-half, Math.min(half, this.z));
    }
    const vx = Math.cos(this.dir) * speed;
    const vz = Math.sin(this.dir) * speed;
    const packet = JSON.stringify([this.i % 64, round3(this.x), 1, round3(this.z), round3(this.dir), round3(vx), 0, round3(vz), 1, 1, this.seq++]);
    this.send({ type: 'worldPose', packet });
    this.sent.pose += 1;
  }
  raceTick(dt) {
    if (this.finished === undefined) {
      this.x += (5 + (this.i % 5)) * dt;
      this.z = Math.sin(this.x / 9 + this.i) * 5;
      if (this.x >= 355) {
        this.finished = true;
        this.send({ type: 'worldEvent', payload: JSON.stringify({ k: 'e', s: this.eventSeq++, p: { type: 'finish', by: this.id, ms: Math.round(performance.now() - runStart), round: 0 } }) });
      }
    }
    const vx = this.finished ? 0 : 5 + (this.i % 5);
    const packet = JSON.stringify([this.i % 64, round3(this.x), 1, round3(this.z), 0, round3(vx), 0, 0, 1, 1, this.seq++]);
    this.send({ type: 'worldPose', packet });
    this.sent.pose += 1;
  }
  push() {
    const others = this.members.filter((m) => m !== this.id);
    if (others.length === 0) return;
    const to = others[Math.floor(rnd() * others.length)];
    const a = rnd() * Math.PI * 2;
    const payload = JSON.stringify({ k: 'e', s: this.eventSeq++, p: { t: 'push', to, d: [round3(Math.cos(a)), round3(Math.sin(a))], s: 6, q: this.pushSeq++ } });
    this.send({ type: 'worldEvent', payload, to });
    this.sent.push += 1;
    const bucket = Math.floor((performance.now() - runStart) / 5000);
    sentBuckets[bucket] = (sentBuckets[bucket] ?? 0) + 1;
  }
  ping() {
    this.pings.push(performance.timeOrigin + performance.now());
    this.send({ type: 'ping' });
    this.sent.ping += 1;
  }
}

const bots = Array.from({ length: players }, (_, i) => new Bot(i));
const t0 = Date.now();
for (let i = 0; i < bots.length; i += 8) await Promise.all(bots.slice(i, i + 8).map((b) => b.open()));
console.log(`${players} Spieler angemeldet nach ${Date.now() - t0} ms`);
await sleep(1500);
// Anmeldung (große Raumnachrichten bei jedem Beitritt) zählt nicht zur Dauerlast.
for (const b of bots) {
  b.recv = { total: 0, bytes: 0, worldPose: 0, worldEvent: 0, room: 0, error: 0, pong: 0, other: 0 };
  b.sent = { total: 0, bytes: 0, pose: 0, push: 0, ping: 0 };
}

const dt = 1 / hz;
let ticks = 0;
const start = performance.now();
runStart = start;
const timer = setInterval(() => {
  ticks += 1;
  for (const b of bots) b.tick(dt);
  // Stöße: je Spieler im Mittel alle 4 s (der Raum lässt höchstens einen je 300 ms zu).
  for (const b of bots) if (rnd() < dt / 4) b.push();
  // Ping alle 2 s, gestaffelt.
  if (ticks % Math.round(hz * 2) === 0) for (const b of bots) b.ping();
}, 1000 / hz);
// Erste Pings gleich, damit jeder eine Probe hat.
for (const b of bots) b.ping();
await sleep(seconds * 1000);
clearInterval(timer);
const elapsed = (performance.now() - start) / 1000;
const tail = Number(arg('--nachlauf', 3000));
await sleep(tail);
// Empfangenes zählt über Messzeit plus Nachlauf (der Server staut bei hoher Last etwas auf).
const recvSeconds = elapsed + tail / 1000;

const sum = (f) => bots.reduce((a, b) => a + f(b), 0);
const sentPoses = sum((b) => b.sent.pose);
const gotPoses = sum((b) => b.recv.worldPose);
const errorsAll = new Map();
for (const b of bots) for (const [k, v] of b.errors) errorsAll.set(k, (errorsAll.get(k) ?? 0) + v);
const offsets = bots.map((b) => b.bestSample?.offset).filter((v) => v !== undefined);
const rtts = bots.map((b) => b.bestSample?.rtt).filter((v) => v !== undefined);
const per = (n) => (n / elapsed).toFixed(1);
const perRecv = (n) => (n / recvSeconds).toFixed(1);
const downBytes = bots.map((b) => b.recv.bytes / recvSeconds).sort((a, b) => a - b);
const upBytes = bots.map((b) => b.sent.bytes / elapsed).sort((a, b) => a - b);
console.log(`\nMessung über ${elapsed.toFixed(1)} s (${ticks} Takte):`);
console.log(`  gesendet je Spieler:   ${per(sum((b) => b.sent.total) / players)} Nachr./s (Posen ${per(sentPoses / players)}/s, Stöße ${per(sum((b) => b.sent.push) / players)}/s)`);
console.log(`  empfangen je Spieler:  ${perRecv(sum((b) => b.recv.total) / players)} Nachr./s (Posen ${perRecv(gotPoses / players)}/s, Ereignisse ${perRecv(sum((b) => b.recv.worldEvent) / players)}/s)`);
console.log(`  Server insgesamt:      ${perRecv(sum((b) => b.recv.total))} Nachr./s hinaus, ${per(sum((b) => b.sent.total))} Nachr./s herein`);
console.log(`  Bandbreite je Spieler: hoch ${(upBytes[Math.floor(upBytes.length / 2)] / 1024).toFixed(1)} KiB/s (Median), runter ${(downBytes[Math.floor(downBytes.length / 2)] / 1024).toFixed(1)} KiB/s (Median), ${(downBytes.at(-1) / 1024).toFixed(1)} KiB/s (Höchstwert)`);
console.log(`  Posen angekommen/gesendet: ${(gotPoses / Math.max(1, sentPoses)).toFixed(2)} Empfänger je Pose (Obergrenze ${players - 1})`);
console.log(`  Stöße zugestellt: ${sum((b) => b.pushesReceived)} von ${sum((b) => b.sent.push)} gesendet`);
console.log(`  Fehlermeldungen des Servers: ${errorsAll.size === 0 ? 'keine' : [...errorsAll].map(([k, v]) => `${k} ${v}`).join(', ')}`);
console.log(`  Stöße je 5 s (gesendet/zugestellt): ${sentBuckets.map((n, i) => `${n}/${pushBuckets[i] ?? 0}`).join('  ')}`);
console.log(`  Zurücksetzen (Plausibilität): ${sum((b) => b.rollbacks)}`);
if (offsets.length) {
  console.log(`  Uhr-Versatz (beste Probe je Spieler): Streuung ${(Math.max(...offsets) - Math.min(...offsets)).toFixed(1)} ms, beste Laufzeit im Mittel ${(rtts.reduce((a, b) => a + b, 0) / rtts.length).toFixed(1)} ms`);
}
const closed = bots.filter((b) => b.closed).length;
console.log(`  vorzeitig getrennt: ${closed}`);
for (const b of bots) b.ws.close();
await sleep(200);
process.exit(closed > 0 || sum((b) => b.rollbacks) > 0 ? 1 : 0);
