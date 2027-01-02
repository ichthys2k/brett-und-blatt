/**
 * Technische Fehlermeldungen der App: was gesendet werden darf und wie es bereinigt wird. App und Spieleserver nutzen dieselben
 * Funktionen; der Server bereinigt noch einmal, was ankommt. Eine Meldung enthält nie Namen, Pass, Geräte-Kennung oder Codes:
 * Alles, was danach aussieht, wird durch einen Platzhalter ersetzt – im Zweifel lieber zu viel als zu wenig.
 */

export const ERROR_TEXT_MAX = 200;
/** Größter Körper einer Meldung in Zeichen. */
export const ERROR_BODY_MAX = 1000;
/** So viele Tage bleiben die Zähler auf dem Server. */
export const ERROR_KEEP_DAYS = 30;

/** Grobe Geräteart, mehr nicht. */
export const ERROR_DEVICES = ['handy', 'tablet', 'rechner', 'tv', 'vr'] as const;
export type ErrorDevice = (typeof ERROR_DEVICES)[number];

/** Seiten der App: nur der erste Teil der Adresse, nie Codes oder Parameter (`#/raum/<Code>` → `raum`). Unbekanntes heißt `andere`. */
export const ERROR_ROUTES = [
  'start', 'andere',
  '3d', 'abbau-probe', 'anmelden', 'apps', 'aufbau-gruppen', 'bausteine', 'benchmark', 'fabrik-gelaende', 'fabrik-messung', 'betreiber', 'bewegungslabor', 'bibliothek', 'blatt', 'brett', 'brezelbach', 'datenschutz', 'demo', 'dorf', 'echazwerk',
  'einloesen', 'einzelspieler', 'faltwerkstatt', 'module', 'figuren', 'figurenzauber', 'freunde', 'freundeswelten', 'graben', 'grosswerk', 'helfer', 'hof', 'impressum', 'klasse', 'klassen', 'konto', 'koppeln', 'kulissen',
  'lernen', 'lernstoff', 'mehrspieler', 'minigolf', 'mutschelbach', 'neu', 'neuigkeiten', 'online', 'org', 'organisationen', 'paket', 'partie', 'party', 'pass',
  'plattenjahr', 'questbuch', 'rangliste', 'raum', 'rettung', 'rumpelpfad', 'sammlung', 'schneeball', 'serie', 'spielersuche', 'spielwiese',
  'stillarbeit', 'tafeln', 'tisch', 'ton', 'tueftel', 'turnier', 'turniere', 'verbinden', 'welt', 'werkzeuge',
] as const;
export type ErrorRoute = (typeof ERROR_ROUTES)[number];

/** Alles, was eine Meldung enthält. */
export interface ErrorReport {
  /** Art des Fehlers, z. B. `TypeError`. */
  name: string;
  /** Bereinigter Text, höchstens `ERROR_TEXT_MAX` Zeichen. */
  text: string;
  /** Gebaute Datei der obersten Stack-Zeile ohne Pfad und Query, sonst leer. */
  file: string;
  route: ErrorRoute;
  /** Kurzform des Commits. */
  version: string;
  device: ErrorDevice;
}

const GAP = '[…]';
const BUILT_FILE = /^[A-Za-z0-9_.-]{1,76}\.(?:mjs|js|css|wasm)$/;
const NAME = /^[A-Z][A-Za-z]{2,39}$/;
const VERSION = /^(?:dev|[0-9a-f]{7})$/;
/** Bezeichner der Plattform, die wie ein Code aussehen (Ziffern im Wort). */
const PLATFORM_WORD = /^(?:(?:Big)?(?:Uint|Int|Float)(?:8|16|32|64)(?:Clamped)?Array|WebGL2RenderingContext|WebGL2)$/;

/** Dateiname ohne Pfad und Query, wenn es eine gebaute Datei ist; sonst leer. */
export function cleanErrorFile(input: string): string {
  const base = input.replace(/[?#].*$/, '').split(/[\\/]/).pop() ?? '';
  return BUILT_FILE.test(base) ? base : '';
}

/** Seite aus der Adresse hinter dem `#`: nur ein Name aus `ERROR_ROUTES`. */
export function errorRoute(hash: string): ErrorRoute {
  const first = hash.replace(/^#\/?/, '').replace(/\?.*$/, '').split('/').find(Boolean) ?? 'start';
  return (ERROR_ROUTES as readonly string[]).includes(first) ? (first as ErrorRoute) : 'andere';
}

function maskNames(text: string, names: readonly string[]): string {
  // Lange zuerst, damit „Anna Lena“ vor „Anna“ greift; dazu die einzelnen Teile eines mehrteiligen Namens.
  const parts = new Set<string>();
  for (const raw of names) {
    const name = raw.normalize('NFC').trim();
    if (name.length < 2) continue;
    parts.add(name);
    for (const part of name.split(/[\s-]+/)) if (part.length >= 3) parts.add(part);
  }
  const sorted = [...parts].sort((a, b) => b.length - a.length).slice(0, 2000);
  if (sorted.length === 0) return text;
  const any = sorted.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  return text.replace(new RegExp(`(?<![\\p{L}\\p{N}])(?:${any})(?![\\p{L}\\p{N}])`, 'giu'), '[Name]');
}

/** Zitate in Fehlertexten können Daten enthalten. Es bleiben nur Bezeichner aus dem Programm (`reading 'foo'`). */
function maskQuotes(text: string): string {
  const QUOTED = /(?<![\p{L}\p{N}])'([^']*)'|"([^"]*)"|`([^`]*)`|„([^“”"]*)[“”"]|“([^”]*)”|‚([^‘’]*)[‘’]|»([^«]*)«|«([^»]*)»/gu;
  const out = text.replace(QUOTED, (all: string, ...rest: unknown[]) => {
    const whole = rest[rest.length - 1] as string;
    const offset = rest[rest.length - 2] as number;
    const inner = (rest.slice(0, 8).find((g) => typeof g === 'string') as string | undefined) ?? '';
    const before = whole.slice(0, offset);
    const identifier = /\b(?:reading|setting|evaluating|execute|property|variable)\s*$/i.test(before) && /^[a-z_$](?:[\w$.]{0,58}\w)?$/.test(inner);
    const platformType = /\bexecute\s+['"`][^'"`]*['"`]\s+on\s*$/.test(before) && /^[A-Z][A-Za-z0-9]{2,39}$/.test(inner);
    return identifier || platformType ? `'${inner}'` : GAP;
  });
  // Ein Zitat ohne Ende (abgeschnittener Text): der Rest entfällt.
  return out.replace(/["`„“”‚»«].*$/su, GAP).replace(/(?<![\p{L}\p{N}_])'[^']*$/su, GAP);
}

/**
 * Bereinigt einen Fehlertext. `names`: Namen, die das Gerät kennt (Pässe, Klassen, Mitspieler); sie werden auch dann ersetzt, wenn
 * sie sonst unauffällig wären. Zweimal angewendet ändert sich nichts mehr.
 */
export function cleanErrorText(input: string, names: readonly string[] = []): string {
  let text = input.normalize('NFC').slice(0, 2000).replace(/\s+/g, ' ');
  text = text.replace(/\b(?:blob:)?[a-z][a-z0-9+.-]{1,20}:\/\/[^\s"'`<>()„“]+/gi, (url) => {
    const file = cleanErrorFile(url);
    // Ohne die Prüfsumme im Namen: Der Text bleibt über Veröffentlichungen hinweg gleich.
    return file ? file.replace(/-[A-Za-z0-9_-]{8}(?=\.[a-z]+$)/, '') : '[Adresse]';
  });
  text = text.replace(/\b(?:data|blob|mailto|tel):[^\s"']+/gi, '[Adresse]');
  text = text.replace(/[^\s@"'<>()[\]]+@[^\s@"'<>()[\]]+/g, '[Mail]');
  text = maskNames(text, names);
  text = text.replace(/#\/[^\s"')]*/g, GAP).replace(/(^|[\s(])\/[^\s"')/]+\/[^\s"')]*/g, `$1${GAP}`).replace(/\?[^\s"')=]+=[^\s"')]*/g, GAP);
  // `1q~…`, `1t~…`: geteilte Inhalte als Text.
  text = text.replace(/(?<![A-Za-z0-9])\d[a-z]~\S*/gi, GAP);
  // JSON-Fehler zitieren den Anfang der Daten, auch mit verschachtelten Anführungszeichen.
  text = text.replace(/["'`„“].*(?=is not valid JSON)/s, `${GAP} `);
  text = maskQuotes(text);
  text = text.replace(/(?:%[0-9a-f]{2})+[^\s"')]*/gi, GAP);
  // Raum-, Klassen- und Spielercodes bestehen aus Emoji.
  text = text.replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\u200d\ufe0e\ufe0f]+/gu, GAP);
  text = text.replace(/([A-Za-z0-9_.-]{1,60}\.(?:mjs|js|css|wasm))(?![A-Za-z0-9_])|[A-Za-z0-9_-]{6,}/g, (word: string, file?: string) => {
    if (file || PLATFORM_WORD.test(word)) return word;
    return /\d/.test(word) || word.length >= 32 || /^[A-Z-]+$/.test(word) || /^[0-9a-f]{8,}$/i.test(word) ? GAP : word;
  });
  text = text.replace(/(?<![A-Za-z0-9])\d(?:[ /.:-]?\d){4,}(?![A-Za-z0-9])/g, GAP);
  text = text.replace(/[^A-Za-zÄÖÜäöüß0-9 .,:;()[\]{}'=!?+*/&|$_…-]/g, ' ');
  text = text.replace(/\[…\](?:[ .,:;/-]*\[…\])+/g, GAP).replace(/\s+/g, ' ').trim();
  return text.slice(0, ERROR_TEXT_MAX).trim();
}

/** Setzt eine Meldung aus Rohangaben zusammen; alles läuft durch die Bereinigung. */
export function makeErrorReport(raw: { name: string; text: string; file: string; hash: string; version: string; device: ErrorDevice }, names: readonly string[] = []): ErrorReport {
  const file = cleanErrorFile(raw.file);
  return {
    name: NAME.test(raw.name) && maskNames(raw.name, names) === raw.name ? raw.name : 'Error',
    text: cleanErrorText(raw.text, names) || 'ohne Text',
    file,
    route: errorRoute(raw.hash),
    version: VERSION.test(raw.version) ? raw.version : 'dev',
    device: raw.device,
  };
}

const FIELDS = ['name', 'text', 'file', 'route', 'version', 'device'] as const;

/** Prüft eine angekommene Meldung streng (genau diese Felder, Längen, Positivlisten) und bereinigt den Text noch einmal; sonst null. */
export function parseErrorReport(value: unknown): ErrorReport | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  const keys = Object.keys(body);
  if (keys.length !== FIELDS.length || !FIELDS.every((field) => typeof body[field] === 'string')) return null;
  const { name, text, file, route, version, device } = body as Record<(typeof FIELDS)[number], string>;
  if (!NAME.test(name) || text.length === 0 || text.length > ERROR_TEXT_MAX || !VERSION.test(version)) return null;
  if (file !== '' && !BUILT_FILE.test(file)) return null;
  if (!(ERROR_ROUTES as readonly string[]).includes(route) || !(ERROR_DEVICES as readonly string[]).includes(device)) return null;
  return { name, text: cleanErrorText(text) || 'ohne Text', file, route: route as ErrorRoute, version, device: device as ErrorDevice };
}

/** Woran derselbe Fehler erkannt wird: Art, Text, Datei und Version – ohne Seite und Geräteart. */
export function errorSignature(report: ErrorReport): string {
  return [report.name, report.text, report.file, report.version].join('\n');
}
