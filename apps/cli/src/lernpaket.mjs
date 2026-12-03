#!/usr/bin/env node
/**
 * `lernpaket` (#1145): Lernpakete bauen und mit Zeitfenster in eine Klasse legen – für die Klassenleitung am eigenen Rechner.
 * Den Zugang erzeugt die Leitung in der Klasse unter „Lernen“; er darf nur Pakete einstellen und deren Zeitfenster setzen.
 * Anleitung: docs/lernpaket-werkzeug.md
 */
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { parseAccess, parseArgs, parseWhen, randomText, sealBytes, shareId } from './lernpaket-core.mjs';

const DEFAULT_SERVER = 'https://brett-und-blatt.lipponer.workers.dev';

const USAGE = `lernpaket – Lernpakete für eine Klasse (Brett & Blatt)

  verbinden                         Zugangscode aus der Klasse eingeben und speichern
  liste       [--klasse <Code>]     Pakete der Klasse mit Zeitfenster
  bauen       --karten k.json --name "Brüche KA 3" --aus brueche.apkg
  hochladen   --datei p.apkg --name "…" [--klasse <Code>] [--sichtbar-ab …] [--sichtbar-bis 2026-12-11T08:00]
  fenster     --paket <Kennung> [--klasse <Code>] [--sichtbar-ab …] [--sichtbar-bis …]

  --server <url>   Spieleserver (Standard: ${DEFAULT_SERVER})`;

const configFile = () => join(process.env.XDG_CONFIG_HOME ?? join(homedir(), '.config'), 'brett-und-blatt', 'lernpaket.json');

function loadConfig() {
  try {
    const data = JSON.parse(readFileSync(configFile(), 'utf8'));
    return { classes: data.classes ?? {}, packs: data.packs ?? {} };
  } catch (error) {
    if (error.code === 'ENOENT') return { classes: {}, packs: {} };
    throw new Error(`${configFile()} ist unlesbar.`);
  }
}

function saveConfig(config) {
  const file = configFile();
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
  chmodSync(file, 0o600);
}

function chooseClass(config, server, code) {
  const known = Object.values(config.classes).filter((c) => c.server === server);
  const found = code ? known.find((c) => c.code === code) : known.length === 1 ? known[0] : undefined;
  if (found) return found;
  if (!known.length) throw new Error('Noch keine Klasse verbunden: zuerst „lernpaket verbinden“.');
  throw new Error(`Welche Klasse? --klasse mit einem von: ${known.map((c) => `${c.code} (${c.name})`).join(', ')}`);
}

async function call(server, cls, body) {
  const response = await fetch(`${server}/werkzeug/klassen/${encodeURIComponent(cls.code)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cls.secret}` },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error === 'rate' ? 'Zu viele Versuche. Bitte später noch einmal.' : (data.error ?? `Der Server antwortet mit ${response.status}.`));
  return data;
}

const when = (ms) => new Date(ms).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' });
const windowText = (p) => `${p.from ? `ab ${when(p.from)}` : 'ab sofort'}, ${p.until ? `bis ${when(p.until)}` : 'ohne Ende'}`;
const windowOf = (options) => ({
  from: options['sichtbar-ab'] ? parseWhen(options['sichtbar-ab'], 'from') : null,
  until: options['sichtbar-bis'] ? parseWhen(options['sichtbar-bis'], 'until') : null,
});
const need = (options, name) => {
  if (!options[name]) throw new Error(`--${name} fehlt.`);
  return options[name];
};

async function build(options) {
  const { runnerImport } = await import('vite');
  const here = dirname(fileURLToPath(import.meta.url));
  const { module } = await runnerImport(resolve(here, 'lernpaket-bauen.ts'), { configFile: false, root: resolve(here, '../../..'), logLevel: 'error' });
  const out = resolve(need(options, 'aus'));
  const pack = await module.buildPack(readFileSync(resolve(need(options, 'karten')), 'utf8'), need(options, 'name'));
  writeFileSync(out, pack.bytes);
  for (const card of pack.cards) console.log(`${card.warning ? '⚠️ ' : '  '}${card.title}  —  ${card.detail}${card.warning ? `\n     ${card.warning}` : ''}`);
  console.log(`\n${pack.cards.length} Karten in ${out}${pack.skipped ? `, ${pack.skipped} unbrauchbare verworfen` : ''}.`);
  const warnings = pack.cards.filter((c) => c.warning).length;
  if (warnings) console.log(`${warnings} Rechenwarnung(en) – bitte vor dem Hochladen prüfen.`);
}

async function main(argv) {
  const { command, options } = parseArgs(argv);
  const server = (options.server ?? DEFAULT_SERVER).replace(/\/+$/, '');
  if (command === 'hilfe' || command === '--hilfe' || command === '-h') return console.log(USAGE);
  if (command === 'bauen') return build(options);
  const config = loadConfig();
  if (command === 'verbinden') {
    let text = options.zugang;
    if (!text) {
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      text = await rl.question('Zugangscode einfügen: ');
      rl.close();
    }
    const access = parseAccess(text);
    const view = await call(server, access, { action: 'view' });
    config.classes[`${server} ${access.code}`] = { server, ...access, name: view.name };
    saveConfig(config);
    return console.log(`Verbunden mit „${view.name}“ (${access.code}). Gespeichert in ${configFile()}.`);
  }
  const cls = chooseClass(config, server, options.klasse);
  if (command === 'liste') {
    const view = await call(server, cls, { action: 'view' });
    console.log(`Klasse „${view.name}“:`);
    for (const p of view.packs) console.log(`  ${p.id}  ${p.name}  (${windowText(p)}; ${{ planned: 'geplant', visible: 'sichtbar', ended: 'abgelaufen' }[p.phase]}${p.own ? '' : '; nicht von diesem Zugang'})`);
    if (!view.packs.length) console.log('  noch keine Pakete');
    return;
  }
  if (command === 'fenster') {
    const view = await call(server, cls, { action: 'packWindow', id: need(options, 'paket'), ...windowOf(options) });
    const pack = view.packs.find((p) => p.id === options.paket);
    return console.log(`„${pack.name}“: ${windowText(pack)}.`);
  }
  if (command === 'hochladen') {
    const bytes = readFileSync(resolve(need(options, 'datei')));
    const name = options.name ?? basename(options.datei).replace(/\.apkg$/i, '');
    if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw new Error('Das ist keine .apkg-Datei.');
    const times = windowOf(options);
    // Gleiche Klasse und gleicher Name: dasselbe Paket erneuern (Link und Eintrag bleiben).
    const slot = `${server} ${cls.code} ${name}`;
    const share = config.packs[slot] ?? { key: randomText(), secret: randomText() };
    config.packs[slot] = share;
    saveConfig(config);
    const upload = await fetch(`${server}/werkzeug/klassen/${encodeURIComponent(cls.code)}/paket/${await shareId(share.key)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/octet-stream', Authorization: `Bearer ${cls.secret}`, 'X-Geheimnis': share.secret },
      body: await sealBytes(share.key, bytes),
    });
    if (!upload.ok) {
      const data = await upload.json().catch(() => ({}));
      throw new Error(data.error === 'size' ? 'Das Paket ist zu groß.' : (data.error ?? `Hochladen fehlgeschlagen (${upload.status}).`));
    }
    const view = await call(server, cls, { action: 'addPack', name, key: share.key, ...times });
    const pack = view.packs.find((p) => p.id === view.id);
    return console.log(`„${pack.name}“ liegt in „${view.name}“ (Kennung ${view.id}): ${windowText(pack)}.`);
  }
  throw new Error(`Unbekannter Befehl „${command}“.\n\n${USAGE}`);
}

main(process.argv.slice(2)).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
