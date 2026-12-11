#!/usr/bin/env node
/**
 * Lädt gerenderte Vorleser-MP3s zu R2 hoch (#1444).
 *
 * Die MP3s liegen nicht im Browser-Bundle, sondern im Bucket `vorleser-brett-und-blatt` – sonst würde
 * jeder Deploy mit jedem neuen Sprechtext größer. Ausgeliefert werden sie über den Spieleserver
 * (`GET /vorleser/<hash>.mp3`, `apps/server/src/index.ts`).
 *
 * Spricht R2 über die S3-kompatible API an (Access Key + Secret), nicht über `wrangler r2 object put`:
 * bei ~18.000 kleinen Dateien bräuchte das einen eigenen Prozess pro Datei; hier reicht ein
 * ListObjectsV2-Aufruf fürs Inkrement, dann parallele PUTs für die fehlenden Dateien.
 *
 * Zugangsdaten aus scripts/vorleser/.env (gitignoriert) oder der Umgebung:
 *   R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET (Standard: vorleser-brett-und-blatt)
 *
 * Aufruf: node scripts/vorleser/hochladen.mjs
 */
import { createHash, createHmac } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

// .env einlesen, falls vorhanden (kein Paket nötig für so ein einfaches Format).
const envPath = path.join(root, 'scripts/vorleser/.env');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const ACCOUNT_ID = process.env.R2_ACCOUNT_ID;
const ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID;
const SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY;
const BUCKET = process.env.R2_BUCKET ?? 'vorleser-brett-und-blatt';
const KLAENGE_DIR = process.env.KLAENGE_DIR ? path.resolve(process.env.KLAENGE_DIR) : path.resolve(root, '../brett-und-blatt-klaenge');
const LOCAL_DIR = path.join(KLAENGE_DIR, 'vorleser');
const REGION = 'auto';
const SERVICE = 's3';
// Der Bucket liegt in der EU-Jurisdiction (wie PACKAGES/anki-brett-blatt) – dafür gilt ein eigener Host,
// sonst meldet R2 „bucket not found“ trotz richtigem Namen, oder die Signatur passt nicht zum Zielhost.
const HOST = `${ACCOUNT_ID}.eu.r2.cloudflarestorage.com`;
const ENDPOINT = `https://${HOST}`;
const CONCURRENCY = 32;

if (!ACCOUNT_ID || !ACCESS_KEY_ID || !SECRET_ACCESS_KEY) {
  console.error('Fehlende Zugangsdaten: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY (scripts/vorleser/.env oder Umgebung).');
  process.exit(1);
}

const sha256Hex = (data) => createHash('sha256').update(data).digest('hex');
const hmac = (key, data) => createHmac('sha256', key).update(data, 'utf8').digest();

/** AWS SigV4 für eine einzelne Anfrage an R2 (siehe https://developers.cloudflare.com/r2/api/s3/tokens/). */
function signedHeaders({ method, path: objectPath, query = '', payloadHash, extraHeaders = {} }) {
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const headers = { host: HOST, 'x-amz-content-sha256': payloadHash, 'x-amz-date': amzDate, ...extraHeaders };
  const sortedHeaderKeys = Object.keys(headers).sort();
  const canonicalHeaders = sortedHeaderKeys.map((k) => `${k}:${headers[k]}\n`).join('');
  const signedHeaderList = sortedHeaderKeys.join(';');
  const canonicalRequest = [method, objectPath, query, canonicalHeaders, signedHeaderList, payloadHash].join('\n');
  const credentialScope = `${dateStamp}/${REGION}/${SERVICE}/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, credentialScope, sha256Hex(canonicalRequest)].join('\n');
  const kDate = hmac(`AWS4${SECRET_ACCESS_KEY}`, dateStamp);
  const kRegion = hmac(kDate, REGION);
  const kService = hmac(kRegion, SERVICE);
  const kSigning = hmac(kService, 'aws4_request');
  const signature = hmac(kSigning, stringToSign).toString('hex');
  const authorization = `AWS4-HMAC-SHA256 Credential=${ACCESS_KEY_ID}/${credentialScope}, SignedHeaders=${signedHeaderList}, Signature=${signature}`;
  return { ...headers, Authorization: authorization };
}

async function listExistingKeys() {
  const keys = new Set();
  let continuationToken = '';
  for (;;) {
    const params = { 'list-type': '2', 'max-keys': '1000', ...(continuationToken ? { 'continuation-token': continuationToken } : {}) };
    // SigV4 verlangt die Query-Parameter alphabetisch sortiert im Canonical Request; URLSearchParams
    // behält dagegen die Einfügereihenfolge, darum hier von Hand sortieren.
    const qs = Object.keys(params)
      .sort()
      .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(params[k])}`)
      .join('&');
    const headers = signedHeaders({ method: 'GET', path: `/${BUCKET}`, query: qs, payloadHash: sha256Hex('') });
    const res = await fetch(`${ENDPOINT}/${BUCKET}?${qs}`, { method: 'GET', headers });
    if (!res.ok) throw new Error(`ListObjectsV2 fehlgeschlagen: ${res.status} ${await res.text()}`);
    const xml = await res.text();
    for (const m of xml.matchAll(/<Key>([^<]+)<\/Key>/g)) keys.add(m[1]);
    const isTruncated = /<IsTruncated>true<\/IsTruncated>/.test(xml);
    const nextToken = /<NextContinuationToken>([^<]*)<\/NextContinuationToken>/.exec(xml)?.[1];
    if (!isTruncated || !nextToken) break;
    continuationToken = nextToken;
  }
  return keys;
}

async function putObject(key, filePath) {
  const body = fs.readFileSync(filePath);
  const payloadHash = sha256Hex(body);
  const headers = signedHeaders({ method: 'PUT', path: `/${BUCKET}/${key}`, payloadHash, extraHeaders: { 'content-type': 'audio/mpeg' } });
  const res = await fetch(`${ENDPOINT}/${BUCKET}/${key}`, { method: 'PUT', headers, body });
  if (!res.ok) throw new Error(`PUT ${key} fehlgeschlagen: ${res.status} ${await res.text()}`);
}

async function main() {
  if (!fs.existsSync(LOCAL_DIR)) {
    console.error(`Ordner fehlt: ${LOCAL_DIR}`);
    process.exit(1);
  }
  const localFiles = fs.readdirSync(LOCAL_DIR).filter((f) => f.endsWith('.mp3'));
  console.log(`Lokal: ${localFiles.length} MP3s in ${LOCAL_DIR}`);
  console.log('Frage vorhandene Objekte im Bucket ab …');
  const existing = await listExistingKeys();
  console.log(`Im Bucket: ${existing.size} Objekte`);
  const missing = localFiles.filter((f) => !existing.has(f));
  console.log(`Fehlend: ${missing.length}`);
  if (missing.length === 0) {
    console.log('Nichts zu tun.');
    return;
  }
  let done = 0;
  let failed = 0;
  const queue = [...missing];
  async function worker() {
    for (;;) {
      const file = queue.shift();
      if (!file) return;
      try {
        await putObject(file, path.join(LOCAL_DIR, file));
        done++;
      } catch (err) {
        failed++;
        console.error(String(err.message ?? err));
      }
      if ((done + failed) % 200 === 0) console.log(`… ${done + failed}/${missing.length}`);
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, missing.length) }, worker));
  console.log(`Fertig: ${done} hochgeladen, ${failed} fehlgeschlagen.`);
  if (failed > 0) process.exit(1);
}

await main();
