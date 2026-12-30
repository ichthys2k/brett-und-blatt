// Zählt die gespeicherten Gruppen des Aufbauspiels bei Cloudflare, bevor sie gelöscht werden (#2577). Liest nur, gibt nur die Zahl aus.
import { readFileSync } from 'node:fs';

const token = process.env.CLOUDFLARE_API_TOKEN;
if (!token) throw new Error('CLOUDFLARE_API_TOKEN fehlt.');
const config = readFileSync(new URL('../apps/server/wrangler.jsonc', import.meta.url), 'utf8');
const account = /"account_id": "([0-9a-f]{32})"/.exec(config)[1];
const script = /^\s*"name": "([^"]+)"/m.exec(config)[1];
const base = `https://api.cloudflare.com/client/v4/accounts/${account}/workers/durable_objects/namespaces`;

async function read(url) {
  const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  const answer = await response.json();
  if (!answer.success) throw new Error(`Cloudflare antwortet ${response.status}: ${JSON.stringify(answer.errors)}`);
  return answer;
}

let space;
for (let page = 1; !space; page++) {
  const { result } = await read(`${base}?per_page=100&page=${page}`);
  if (result.length === 0) throw new Error('WorkGroup nicht gefunden.');
  space = result.find((each) => each.class === 'WorkGroup' && each.script === script);
}
let all = 0;
let stored = 0;
let cursor = '';
do {
  const { result, result_info: info } = await read(`${base}/${space.id}/objects?limit=1000${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
  all += result.length;
  stored += result.filter((each) => each.hasStoredData).length;
  cursor = info?.cursor ?? '';
} while (cursor);
console.log(`Gruppen im Aufbauspiel mit gespeichertem Stand: ${stored} (von ${all} je angesprochenen Kennungen)`);
