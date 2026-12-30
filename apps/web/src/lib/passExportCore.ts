/*
 * „Meine Daten herunterladen“ (#2574), reiner Kern: aus dem Gerätespeicher und den Antworten des Servers die Dateien des ZIP
 * machen. Geheimnisse (Geräte-Kennung, Passschlüssel, PINs, Rettungscodes, Schreibgeheimnisse, Push- und API-Schlüssel) und
 * Daten anderer Menschen kommen nie hinein: ganze Einträge fallen weg, Felder mit geheimem Namen fallen weg, und jeder
 * bekannte geheime Wert wird zusätzlich überall im Text ersetzt.
 */

const P = 'brett-und-blatt:';

/** Einträge, die nur aus Zugängen oder Daten anderer bestehen, mit dem Grund für die Übersicht. */
export const DROPPED_KEYS: Record<string, string> = {
  geraet: 'geheime Kennung dieses Passes',
  spielercode: 'Spielercode',
  passschluessel: 'Passschlüssel',
  schloss: 'PIN-Schloss',
  'ki-schluessel': 'API-Schlüssel',
  klassenschluessel: 'Schlüssel der Klassenleitung',
  'farbensortierer:sicherung': 'Rettungscode',
  party: 'Party-Code',
  'party-schluessel': 'Party-Schlüssel',
  'welten-plaetze': 'Schlüssel der gespeicherten Welten',
  'welten-weitere': 'Weitere Schlüssel gespeicherter Welten',
  'aufbau-gruppen': 'Schlüssel der Gruppen im Aufbauspiel',
  freundeswelten: 'Schlüssel der privaten Welten mit Freunden',
  'welten-geteilt': 'Schlüssel der geteilten Welten',
  'welten-geteilt-stand': 'Zuletzt geladener Stand einer geteilten Welt',
  briefkasten: 'Zugang zum Briefkasten',
  'briefkasten-karte': 'Zugang zum Briefkasten',
  'briefkasten-meldung': 'Zugang zum Briefkasten',
  klassenausweise: 'Ausweise anderer Kinder',
  gutscheine: 'noch nicht eingelöste Gutscheincodes',
};

/** Einträge, deren ganzer Wert geheim ist: Er wird auch an allen anderen Stellen ersetzt. */
const SECRET_VALUE_KEYS = ['geraet', 'spielercode', 'passschluessel', 'party-schluessel', 'welten-plaetze', 'welten-weitere', 'welten-geteilt', 'aufbau-gruppen', 'freundeswelten', 'farbensortierer:sicherung', 'ki-schluessel', 'gutscheine', 'briefkasten', 'briefkasten-karte'];

const SECRET_FIELD = /^(token|tokens|secret|secrets|key|keys|priv|privateKey|passKey|passkeys|pin|auth|authHash|newAuth|password|syncCode|playerCode|rescue|apiKey|p256dh|endpoint|lock|mac|emojiPin|schluessel|geheimnis)$/i;
/** Schlüssel in Links (`#/paket?k=…`, `?schluessel=…`). */
const LINK_KEY = /([?&](?:k|key|schluessel|leitung|ticket)=)[A-Za-z0-9_-]{6,}/g;

export function parseValue(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return raw;
  }
}

function collect(value: unknown, secretField: boolean, out: Set<string>): void {
  if (typeof value === 'string') {
    // Kurzes (PIN, „gesichert“) nicht: Es steckte sonst zufällig in harmlosem Text. Solche Felder fallen ohnehin weg.
    if (secretField && value.length >= 8) out.add(value);
  } else if (Array.isArray(value)) for (const item of value) collect(item, secretField, out);
  else if (value && typeof value === 'object') for (const [name, item] of Object.entries(value)) collect(item, secretField || SECRET_FIELD.test(name), out);
}

/** Alle geheimen Werte im Gerätespeicher (Schlüssel mit Vorspann `brett-und-blatt:`). */
export function collectSecrets(entries: Record<string, string>, extra: readonly string[] = []): string[] {
  const out = new Set<string>(extra.filter((s) => s.length >= 6));
  for (const [key, raw] of Object.entries(entries)) collect(parseValue(raw), SECRET_VALUE_KEYS.includes(key.slice(P.length)), out);
  // Längste zuerst, damit ein Teilstück nicht den Rest eines längeren stehen lässt.
  return [...out].sort((a, b) => b.length - a.length);
}

/** Entfernt Geheimes aus einem Wert. `fields: false` lässt Feldnamen unberührt (Lernkarten), ersetzt aber bekannte Werte. */
export function scrub(value: unknown, secrets: readonly string[], fields = true): unknown {
  if (typeof value === 'string') {
    let text = value.replace(LINK_KEY, '$1[entfernt]');
    for (const secret of secrets) text = text.split(secret).join('[entfernt]');
    return text;
  }
  if (Array.isArray(value)) return value.map((item) => scrub(item, secrets, fields));
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value)
        .filter(([name]) => !fields || !SECRET_FIELD.test(name))
        .map(([name, item]) => [scrub(name, secrets, false) as string, scrub(item, secrets, fields)]),
    );
  return value;
}

type Obj = Record<string, unknown>;
const list = (value: unknown): Obj[] => (Array.isArray(value) ? value.filter((v): v is Obj => Boolean(v) && typeof v === 'object') : []);
const object = (value: unknown): Obj => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Obj) : {});

/** Einträge, die nur zusammengefasst mitkommen (sie mischen Eigenes mit Geheimem). */
const SUMMARIES: Record<string, (value: unknown) => unknown> = {
  freunde: (value) => list(value).filter((f) => !f.deleted).map((f) => ({ name: f.name, bild: f.avatar, seit: f.since })),
  teilen: () => ({ passIstGeteilt: true }),
  paketteilen: (value) => ({ geteiltePakete: Object.keys(object(value)) }),
  paketarchive: (value) => Object.values(object(value)).map((v) => ({ name: object(v).name, notizen: object(v).notes, karten: object(v).cards, am: object(v).at })),
  'blatt-links': (value) => ({ weitergegebeneBlaetter: Object.keys(object(value)) }),
};

/** Der Gerätespeicher des Passes ohne Geheimes: Name (ohne Vorspann) → Wert. */
export function deviceData(entries: Record<string, string>, secrets: readonly string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, raw] of Object.entries(entries).sort(([a], [b]) => a.localeCompare(b))) {
    const name = key.slice(P.length);
    if (key.startsWith(P) && name in DROPPED_KEYS) continue;
    const value = parseValue(raw);
    out[name] = scrub(key.startsWith(P) && SUMMARIES[name] ? SUMMARIES[name](value) : value, secrets);
  }
  return out;
}

/** Ein Abschnitt vom Server: Daten oder der Grund, warum sie fehlen. */
export interface ServerSection {
  id: string;
  title: string;
  data?: unknown;
  error?: string;
}

export interface ExportInput {
  now: number;
  name: string;
  entries: Record<string, string>;
  /** Geheimes, das nicht wörtlich im Speicher steht (z. B. der Rettungscode mit Strichen). */
  extraSecrets?: readonly string[];
  anki: unknown[];
  files: { media: unknown[]; map: unknown; worksite?: unknown; factory?: unknown };
  server: ServerSection[];
}

const escape = (text: string) => text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const size = (value: unknown): string => (Array.isArray(value) ? `${value.length} ${value.length === 1 ? 'Eintrag' : 'Einträge'}` : value === null || value === undefined ? 'nichts gespeichert' : 'vorhanden');
const json = (value: unknown) => JSON.stringify(value ?? null, null, 2);

/** Die Textdateien des ZIP: Pfad → Inhalt. */
export function buildExport(input: ExportInput): Record<string, string> {
  const secrets = collectSecrets(input.entries, input.extraSecrets);
  const device = deviceData(input.entries, secrets);
  const files: Record<string, string> = {
    'geraet/pass.json': json(device),
    'geraet/lernkarten.json': json(scrub(input.anki, secrets, false)),
    'geraet/dateien.json': json(scrub({ dateien: input.files.media, gelaendekarte: input.files.map, werkort: input.files.worksite ?? null, fabrik: input.files.factory ?? null }, secrets)),
  };
  const rows: string[] = [];
  for (const section of input.server) {
    if (section.error === undefined) files[`server/${section.id}.json`] = json(scrub(section.data, secrets));
    rows.push(`<tr><td>${escape(section.title)}</td><td>${escape(section.error ? `Fehlt: ${section.error}` : `${size(section.data)} (server/${section.id}.json)`)}</td></tr>`);
  }
  const local = Object.entries(device).map(([key, value]) => `<tr><td>${escape(key)}</td><td>${escape(size(value))}</td></tr>`);
  const left = [...new Set(Object.keys(input.entries).flatMap((key) => DROPPED_KEYS[key.slice(P.length)] ?? []))];
  files['LIESMICH.html'] = `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Meine Daten – Brett &amp; Blatt</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:46rem;margin:2rem auto;padding:0 1rem}table{border-collapse:collapse;width:100%}td,th{border:1px solid #999;padding:.25rem .5rem;text-align:left;vertical-align:top;overflow-wrap:anywhere}</style></head><body>
<h1>Meine Daten bei Brett &amp; Blatt</h1>
<p>Pass: <b>${escape(String(scrub(input.name || 'ohne Namen', secrets)))}</b>, erstellt am ${escape(new Date(input.now).toLocaleString('de-DE'))}.</p>
<p>Die Dateien im Ordner <code>geraet</code> stammen von diesem Gerät, die im Ordner <code>server</code> vom Spieleserver. Alle sind JSON-Textdateien.
Die verschlüsselten Sicherungen auf dem Server sind Kopien der Daten aus <code>geraet</code>.</p>
<h2>Vom Spieleserver</h2><table><tr><th>Was</th><th>Stand</th></tr>${rows.join('')}</table>
<h2>Von diesem Gerät</h2><table><tr><th>Eintrag</th><th>Stand</th></tr>${local.join('')}
<tr><td>Lernkarten-Pakete (geraet/lernkarten.json)</td><td>${escape(size(input.anki))}</td></tr>
<tr><td>Eigene Bilder, Ton und Video, Geländekarte (geraet/dateien.json, nur als Liste)</td><td>${escape(size(input.files.media))}</td></tr></table>
<h2>Bewusst nicht enthalten</h2>
<p>Zugänge, mit denen jemand deinen Pass übernehmen könnte, und Daten anderer Menschen${left.length ? `: ${escape(left.join(', '))}` : ''}.
Spielstände und Welten, die für alle an diesem Gerät gelten, gehören zu keinem Pass und stehen nicht darin.</p>
</body></html>`;
  return files;
}
