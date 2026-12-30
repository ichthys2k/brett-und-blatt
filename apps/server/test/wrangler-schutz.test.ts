import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FEATURES, featuresFromEnv } from '../../../packages/online/src/features';

/*
 * Schutz der gespeicherten Serverdaten: `wrangler deploy` löscht oder verwaist Daten ohne Rückfrage, wenn in `wrangler.jsonc` eine
 * Klasse, ein Binding oder ein Bucket verschwindet. Dagegen hilft auch das Zurückspulen nicht (docs/betreiber.md, „Wiederherstellen“).
 */

/** Bekannte Durable Objects: Binding → Klasse. Neues hier ergänzen; etwas zu streichen heißt, seine Daten aufzugeben. */
const KNOWN_OBJECTS: Record<string, string> = {
  ROOMS: 'GameRoom',
  LOBBY_REGISTRY: 'LobbyRegistry',
  BACKUPS: 'BackupVault',
  TOURNAMENTS: 'TournamentRoom',
  ATTEMPTS: 'AttemptLimiter',
  PASS_LOCKS: 'PassLock',
  SHARES: 'PassShare',
  CLASSES: 'ClassRoom',
  SERIES: 'SeriesRoom',
  ORGS: 'OrgRoom',
  ORG_DESK: 'OrgDesk',
  ACCOUNT_FLOWS: 'AccountFlow',
  ACCOUNT_LOCKS: 'AccountLockBox',
  PACKAGE_SHARES: 'PackageShare',
  PAIRINGS: 'PassPairing',
  AI_BUDGET: 'AiBudget',
  PUBLIC_LIBRARY: 'PublicLibrary',
  FRIENDS: 'FriendBoard',
  REDEEMS: 'RedeemLedger',
  PARTIES: 'PartyRoom',
  WORLD_VAULTS: 'WorldVault',
  BUILD_SITE: 'BuildSite',
  SHARED_MINES: 'MineSite',
  SHARED_WORLDS: 'SharedWorld',
  CITY_WORKS: 'CityWork',
};
/** Auf ausdrücklichen Wunsch des Betreibers gelöscht: Migration → Klassen. */
const DELETED: Record<string, readonly string[]> = {
  // Gruppen im Aufbauspiel, 30.12.2026 (#2577): An ihre Stelle trat die gemeinsame Stadt.
  v25: ['WorkGroup'],
};
/** Bekannte R2-Buckets: Binding → Bucket und Rechtsraum. */
const KNOWN_BUCKETS: Record<string, string> = {
  PACKAGES: 'anki-brett-blatt (eu)',
  VORLESER: 'vorleser-brett-und-blatt (eu)',
};

const WARNING =
  'Achtung, endgültiger Datenverlust: Ohne diesen Eintrag sind die gespeicherten Daten nach dem nächsten Deploy gelöscht oder nicht mehr erreichbar, es gibt keine zweite Kopie und kein Zurückspulen. Nur wenn der Betreiber das wirklich will, die Liste der bekannten Einträge in apps/server/test/wrangler-schutz.test.ts bewusst ändern.';

interface Migration {
  tag: string;
  [change: string]: unknown;
}
interface Config {
  durable_objects?: { bindings: { name: string; class_name: string; script_name?: string }[] };
  r2_buckets?: { binding: string; bucket_name: string; jurisdiction?: string }[];
  migrations?: Migration[];
  exports?: unknown;
  env?: unknown;
}

/** Liest JSONC (Kommentare, Komma vor der schließenden Klammer); Zeichenketten bleiben unangetastet. */
function read(text: string): Config {
  const json = text
    .replace(/("(?:\\.|[^"\\])*")|\/\/.*|\/\*[\s\S]*?\*\//g, (_, string?: string) => string ?? '')
    .replace(/("(?:\\.|[^"\\])*")|,(?=\s*[}\]])/g, (_, string?: string) => string ?? '');
  return JSON.parse(json) as Config;
}

/** Alle Verstöße als deutsche Sätze; leer heißt: Der Deploy gefährdet keine Daten. */
function problems(config: Config): string[] {
  const out: string[] = [];
  const migrations = config.migrations ?? [];
  const created: string[] = [];
  migrations.forEach((m, i) => {
    if (m.tag !== `v${i + 1}`) out.push(`Migration ${i + 1} heißt „${m.tag}“ statt „v${i + 1}“: Tags laufen lückenlos und ohne Dopplung, neue kommen ans Ende.`);
    for (const change of Object.keys(m)) {
      if (change === 'tag') continue;
      if (change === 'new_sqlite_classes') created.push(...(m[change] as string[]));
      else if (change !== 'deleted_classes' || JSON.stringify(m[change]) !== JSON.stringify(DELETED[m.tag])) out.push(`Migration „${m.tag}“ enthält „${change}“. ${WARNING}`);
    }
  });
  for (const name of new Set(created.filter((c, i) => created.indexOf(c) !== i))) out.push(`Klasse ${name} wird in zwei Migrationen angelegt.`);
  // `exports` ist der neuere Weg, Klassen anzulegen und zu löschen, `env` könnte die geprüften Angaben überschreiben.
  if (config.exports !== undefined) out.push(`„exports“ kann Klassen löschen und wird hier nicht geprüft. ${WARNING}`);
  if (config.env !== undefined) out.push('„env“ kann Bindings überschreiben und wird hier nicht geprüft.');

  const bindings = config.durable_objects?.bindings ?? [];
  const objects = new Map(bindings.map((b) => [b.name, b.class_name]));
  for (const b of bindings) {
    if (!created.includes(b.class_name)) out.push(`Binding ${b.name}: Klasse ${b.class_name} wird in keiner Migration angelegt.`);
    if (!(b.name in KNOWN_OBJECTS)) out.push(`Binding ${b.name} ist neu: bitte in KNOWN_OBJECTS eintragen, damit es geschützt ist.`);
  }
  for (const [name, className] of Object.entries(KNOWN_OBJECTS)) {
    if (objects.get(name) !== className) out.push(`Binding ${name} → ${className} fehlt oder zeigt auf eine andere Klasse. ${WARNING}`);
    if (!created.includes(className)) out.push(`Klasse ${className} fehlt in den Migrationen. ${WARNING}`);
  }

  const buckets = new Map((config.r2_buckets ?? []).map((b) => [b.binding, `${b.bucket_name} (${b.jurisdiction ?? 'ohne'})`]));
  for (const name of buckets.keys()) if (!(name in KNOWN_BUCKETS)) out.push(`Bucket ${name} ist neu: bitte in KNOWN_BUCKETS eintragen, damit er geschützt ist.`);
  for (const [name, bucket] of Object.entries(KNOWN_BUCKETS)) if (buckets.get(name) !== bucket) out.push(`Bucket ${name} → ${bucket} fehlt oder zeigt woandershin. ${WARNING}`);
  return out;
}

const text = fs.readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8');
const changed = (change: (c: Required<Pick<Config, 'migrations' | 'r2_buckets' | 'durable_objects'>> & Config) => void): string => {
  const config = read(text) as Required<Pick<Config, 'migrations' | 'r2_buckets' | 'durable_objects'>> & Config;
  change(config);
  return problems(config).join('\n');
};

describe('wrangler.jsonc: Schutz der gespeicherten Daten', () => {
  it('gefährdet keine gespeicherten Daten', () => {
    expect(problems(read(text)).join('\n')).toBe('');
  });

  it('lehnt Löschen, Umbenennen und Übertragen von Klassen ab', () => {
    for (const change of ['deleted_classes', 'renamed_classes', 'transferred_classes']) {
      expect(changed((c) => c.migrations.push({ tag: `v${c.migrations.length + 1}`, [change]: ['ClassRoom'] }))).toContain('endgültiger Datenverlust');
    }
    expect(changed((c) => (c.exports = { ClassRoom: { state: 'deleted' } }))).toContain('exports');
  });

  it('lehnt Lücken und Dopplungen in den Tags ab', () => {
    expect(changed((c) => c.migrations.push({ tag: 'v99' }))).toContain('v99');
    expect(changed((c) => c.migrations.push({ tag: 'v1' }))).toContain('ohne Dopplung');
  });

  it('lehnt ein Binding ohne angelegte Klasse ab', () => {
    expect(changed((c) => c.durable_objects.bindings.push({ name: 'NEU', class_name: 'Neu' }))).toContain('in keiner Migration');
  });

  it('lehnt das Entfernen von Klasse, Binding und Bucket ab und nennt den Ausweg', () => {
    expect(changed((c) => c.durable_objects.bindings.shift())).toMatch(/ROOMS.*wrangler-schutz\.test\.ts/s);
    expect(changed((c) => c.migrations.splice(-2))).toContain('CityWork');
    expect(changed((c) => c.r2_buckets.shift())).toContain('PACKAGES');
    expect(changed((c) => (c.r2_buckets[0]!.bucket_name = 'anders'))).toContain('PACKAGES');
  });
});

describe('wrangler.jsonc: eingeschaltete Freigaben', () => {
  it('kein eingeschalteter Schalter ist im Text noch als nicht freigegeben beschrieben', () => {
    const value = (read(text) as unknown as { vars: { FREIGABEN: string } }).vars.FREIGABEN;
    for (const name of featuresFromEnv(value)) expect(`${name}: ${FEATURES[name].detail}`).not.toContain('Freigabe ausstehend');
  });
});
