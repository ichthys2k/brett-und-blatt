// Antwort tippen in VR (Lernen/Mathe, #1129): legt über das offene Protokoll einen Raum mit Schatzleiter allein
// und Option „Tippen“ an (die Raumleitung ist ein Text-Client), setzt die XR-App auf den Platz, betritt VR im
// Quest-Nachbau und macht Bildschirmfotos des Ziffernblocks (und der Buchstabentastatur nach „ABC“).
// Voraussetzungen: Spieleserver lokal (8787) und XR-Dev-Server (5175).
//   RAUCHTEST_CHROMIUM=/usr/bin/chromium node apps/xr/test/tippen.mjs [Ordner für die Fotos]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { Connection, createRoom, inviteFor, newToken } from '../../cli/src/connection.mjs';

const server = 'http://127.0.0.1:8787';
const out = process.argv[2] ?? '.';
mkdirSync(out, { recursive: true });
const code = await createRoom(server);
const host = new Connection({ server, code, token: newToken(), name: 'Leitung' });
await host.connect();
host.send({ type: 'setGame', gameId: 'treasure-ladder' });
host.send({ type: 'setOption', id: 'antworten', value: 'tippen' });
host.send({ type: 'setSeatCount', count: 1 });

const browser = await chromium.launch({
  executablePath: process.env.RAUCHTEST_CHROMIUM || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const errors = [];
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('pageerror', (e) => errors.push(String(e)));
await page.addInitScript(() => Object.defineProperty(navigator, 'xr', { value: undefined, writable: true, configurable: true }));
await page.goto(`http://localhost:5175/?server=${server}#${encodeURIComponent(code)}?einladung=${inviteFor(code)}`);
await page.getByText('Lobby').waitFor();
await page.getByRole('button', { name: 'Hinsetzen' }).first().click();
await page.waitForTimeout(500);
host.send({ type: 'start' });
await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}/2d.png` });
await page.getByRole('button', { name: /In VR betreten/ }).click();
await page.waitForFunction(() => window.__xrLeistung?.presenting, null, { timeout: 30_000 });
await page.waitForTimeout(4000);
await page.screenshot({ path: `${out}/tippen-ziffernblock.png` });
console.log(JSON.stringify({ code, fehler: errors }));
host.closing = true;
await browser.close();
process.exit(errors.length ? 1 : 0);
