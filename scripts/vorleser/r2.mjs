/**
 * Gemeinsame R2-Anbindung der Vorleser-Werkzeuge (#1444, #1506).
 *
 * Spricht R2 über die S3-kompatible API an (Access Key + Secret), nicht über
 * `wrangler r2 object put`: bei ~18.000 kleinen Dateien bräuchte das einen eigenen Prozess
 * pro Datei; hier reicht ein ListObjectsV2-Aufruf für den Bestand, dann parallele PUTs.
 *
 * Zugangsdaten aus scripts/vorleser/.env (gitignoriert) oder der Umgebung:
 *   R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET (Standard: vorleser-brett-und-blatt)
 */
import { createHash, createHmac } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_BUCKET = 'vorleser-brett-und-blatt';

const REGION = 'auto';
const SERVICE = 's3';
const moduleDir = path.dirname(fileURLToPath(import.meta.url));

/** `.env` neben diesem Modul einlesen; vorhandene Umgebungsvariablen bleiben unberührt. */
export function loadEnv(dir = moduleDir) {
  const envPath = path.join(dir, '.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

/**
 * Zugangsdaten aus der Umgebung; null, wenn eine fehlt.
 * Liefert { accountId, accessKeyId, secretAccessKey, bucket, host, endpoint }.
 */
export function r2Config(env = process.env) {
  const accountId = env.R2_ACCOUNT_ID;
  const accessKeyId = env.R2_ACCESS_KEY_ID;
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY;
  if (!accountId || !accessKeyId || !secretAccessKey) return null;
  // Der Bucket liegt in der EU-Jurisdiction (wie PACKAGES/anki-brett-blatt) – dafür gilt ein eigener Host,
  // sonst meldet R2 „bucket not found“ trotz richtigem Namen, oder die Signatur passt nicht zum Zielhost.
  const host = `${accountId}.eu.r2.cloudflarestorage.com`;
  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucket: env.R2_BUCKET ?? DEFAULT_BUCKET,
    host,
    endpoint: `https://${host}`,
  };
}

const sha256Hex = (data) => createHash('sha256').update(data).digest('hex');
const hmac = (key, data) => createHmac('sha256', key).update(data, 'utf8').digest();

/** AWS SigV4 für eine einzelne Anfrage an R2 (siehe https://developers.cloudflare.com/r2/api/s3/tokens/). */
export function signedHeaders(config, { method, objectPath, query = '', payloadHash, extraHeaders = {} }) {
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const headers = {
    host: config.host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
    ...extraHeaders,
  };
  const sortedHeaderKeys = Object.keys(headers).sort();
  const canonicalHeaders = sortedHeaderKeys.map((k) => `${k}:${headers[k]}\n`).join('');
  const signedHeaderList = sortedHeaderKeys.join(';');
  const canonicalRequest = [method, objectPath, query, canonicalHeaders, signedHeaderList, payloadHash].join('\n');
  const credentialScope = `${dateStamp}/${REGION}/${SERVICE}/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, credentialScope, sha256Hex(canonicalRequest)].join('\n');
  const kDate = hmac(`AWS4${config.secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, REGION);
  const kService = hmac(kRegion, SERVICE);
  const kSigning = hmac(kService, 'aws4_request');
  const signature = hmac(kSigning, stringToSign).toString('hex');
  const authorization = `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaderList}, Signature=${signature}`;
  return { ...headers, Authorization: authorization };
}

/** Alle Objektschlüssel im Bucket (ListObjectsV2, 1000 je Seite) – optional mit Präfix. */
export async function listKeys(config, { prefix = '' } = {}) {
  const keys = new Set();
  let continuationToken = '';
  for (;;) {
    const params = { 'list-type': '2', 'max-keys': '1000' };
    if (prefix) params.prefix = prefix;
    if (continuationToken) params['continuation-token'] = continuationToken;
    // SigV4 verlangt die Query-Parameter alphabetisch sortiert im Canonical Request; URLSearchParams
    // behält dagegen die Einfügereihenfolge, darum hier von Hand sortieren.
    const qs = Object.keys(params)
      .sort()
      .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(params[k])}`)
      .join('&');
    const headers = signedHeaders(config, { method: 'GET', objectPath: `/${config.bucket}`, query: qs, payloadHash: sha256Hex('') });
    const res = await fetch(`${config.endpoint}/${config.bucket}?${qs}`, { method: 'GET', headers });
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

/** Eine Datei in den Bucket legen. */
export async function putObject(config, key, body, contentType = 'audio/mpeg') {
  const payloadHash = sha256Hex(body);
  const headers = signedHeaders(config, {
    method: 'PUT',
    objectPath: `/${config.bucket}/${key}`,
    payloadHash,
    extraHeaders: { 'content-type': contentType },
  });
  const res = await fetch(`${config.endpoint}/${config.bucket}/${key}`, { method: 'PUT', headers, body });
  if (!res.ok) throw new Error(`PUT ${key} fehlgeschlagen: ${res.status} ${await res.text()}`);
}
