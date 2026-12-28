/**
 * Gruppenstand auf dem Server (Schalter `aufbau-gruppen`): 2 bis 8 Personen auf Einladung, jede mit eigenem Werkort, dazu ein
 * gemeinsamer. Hier stehen Rechte und Ablauf, ohne Bindung an einen Anbieter; der Spieleserver reicht nur Speicher und Uhr herein.
 *
 * Wer dazugehört, weist sich mit einem Schlüssel aus, den nur das eigene Gerät kennt; gespeichert ist sein Prüfwert. Wer keinen
 * passenden hat, erfährt nicht einmal, ob es die Gruppe gibt.
 */
import { overlap, type Region, type WorldVersions } from '@brett-und-blatt/gelaende';
import { ABSENCE_FROM_MS, catchUpWorksite, type PlantSites } from './absence';
import { changedEntries, loadWorksite, saveWorksite, type SavedWorksite } from './save';
import type { Worksite } from './worksite';

const DAY_MS = 24 * 60 * 60 * 1000;
export const GROUP_MAX_MEMBERS = 8;
/** Ein Einladungslink gilt für alle, die noch hineinpassen, bis er abläuft oder ersetzt wird. */
export const GROUP_INVITE_MS = DAY_MS;
/** So lange bleibt der Werkort von jemandem, der aus der Gruppe genommen wurde, für diese Person abrufbar. */
export const GROUP_GONE_MS = 30 * DAY_MS;
/** Ohne Zugriff wird die Gruppe nach rund 13 Monaten gelöscht, wie die Welt-Plätze. */
export const GROUP_TTL_MS = 400 * DAY_MS;
/** Aktive und entfernte Personen zusammen; begrenzt den Speicher bei ständigem Wechsel. */
const MAX_RECORDS = 16;

/** Höchstmaß eines Werkorts in Zeichen und Einträgen; ebenso groß darf eine Anfrage sein. */
export const GROUP_SITE_MAX_CHARS = 4_000_000;
export const GROUP_REQUEST_MAX_CHARS = GROUP_SITE_MAX_CHARS + 100_000;
const MAX_ENTRIES = 4096;
/** Ein Wert des Durable Objects fasst 2 MB. */
const MAX_ENTRY_CHARS = 500_000;

export const GROUP_ID = /^[0-9a-f]{32}$/;
/** Schlüssel eines Mitglieds, Einladung und Kennung einer Sicherung. */
const TOKEN = /^[0-9a-f]{32,64}$/;
const ENTRY_KEY = /^[A-Za-z0-9:,.-]{1,120}$/;

/** Der Werkort, an dem alle bauen; die übrigen heißen wie ihr Mitglied. */
export const SHARED_SITE = 'gemeinsam';

interface Member {
  id: string;
  name: string;
  /** Prüfwert des Schlüssels. */
  key: string;
  joinedAt: number;
  /** Seit wann aus der Gruppe genommen. */
  goneAt?: number;
}

interface SiteRecord {
  /** Kennung des Werkorts selbst (`Worksite.id`). */
  worksite: string;
  revision: number;
  /** Kennung der letzten Sicherung: Kommt sie doppelt an, zählt sie einmal. */
  save: string;
  /** Revision, die diese Sicherung ergab; das Nachholen zählt danach weiter. */
  saved: number;
  at: number;
  /** Bis wann jede Fabrik gerechnet ist. */
  clocks: Record<string, number>;
  /** Dürfen die anderen mitbauen? */
  open: boolean;
  regions: Region[];
}

export interface GroupRecord {
  lead: string;
  members: Member[];
  invite: { key: string; until: number } | null;
  sites: Record<string, SiteRecord>;
  usedAt: number;
}

export interface GroupView {
  you: string;
  lead: string;
  members: { id: string; name: string }[];
  /** Nur für die Leitung: bis wann der laufende Einladungslink gilt. */
  inviteUntil: number | null;
  sites: { site: string; revision: number; at: number; open: boolean; mayBuild: boolean; regions: Region[] }[];
}

export interface GroupStorage {
  get(): Promise<GroupRecord | undefined>;
  site(site: string): Promise<SavedWorksite>;
  /** Alles oder nichts, in einem Vorgang. `record: null` löscht die ganze Gruppe. */
  write(change: { record: GroupRecord | null; site?: string; put?: readonly (readonly [string, string])[]; remove?: readonly string[]; dropSites?: readonly string[] }): Promise<void>;
}

export interface GroupDeps {
  now(): number;
  hash(text: string): Promise<string>;
  /** Zufällige Hexadezimalzahl aus `bytes` Bytes. */
  random(bytes: number): string;
  cleanName(raw: string): string | null;
  world: WorldVersions;
  plantSites: PlantSites;
}

export interface GroupReply {
  status: number;
  value: Record<string, unknown>;
}

const ok = (value: Record<string, unknown>, status = 200): GroupReply => ({ status, value });
const refuse = (status: number, error: string, more: Record<string, unknown> = {}): GroupReply => ({ status, value: { error, ...more } });
const MISSING = refuse(404, 'missing');
const DENIED = refuse(403, 'denied');

/** Diese Aktionen gehen auch bei ausgeschaltetem Schalter: Niemand soll auf seinen Daten sitzen bleiben. */
export const groupActionAlwaysAllowed = (action: unknown): boolean => action === 'leave' || action === 'siteDelete';

const active = (g: GroupRecord): Member[] => g.members.filter((m) => m.goneAt === undefined);

function view(g: GroupRecord, you: Member, now: number): GroupView {
  return {
    you: you.id,
    lead: g.lead,
    members: active(g).map(({ id, name }) => ({ id, name })),
    inviteUntil: g.lead === you.id && g.invite && g.invite.until > now ? g.invite.until : null,
    sites: Object.entries(g.sites).map(([site, { revision, at, open, regions }]) => ({ site, revision, at, open, mayBuild: mayBuild(g, you, site), regions })),
  };
}

/** Bauen darf man am eigenen Werkort, am gemeinsamen und dort, wo jemand die anderen mitbauen lässt. */
function mayBuild(g: GroupRecord, member: Member, site: string): boolean {
  if (member.goneAt !== undefined) return false;
  if (site === member.id || site === SHARED_SITE) return true;
  return g.sites[site]?.open === true && active(g).some((m) => m.id === site);
}

/** Wann der Wecker spätestens wieder nachsehen soll. */
export function groupDue(g: GroupRecord): number {
  return Math.min(g.usedAt + GROUP_TTL_MS, ...g.members.flatMap((m) => (m.goneAt === undefined ? [] : [m.goneAt + GROUP_GONE_MS])));
}

/** Löscht Abgelaufenes. Antwort: der verbliebene Stand oder `null`, wenn nichts mehr da ist. */
export async function groupTidy(storage: GroupStorage, now: number): Promise<GroupRecord | null> {
  const g = await storage.get();
  if (!g) return null;
  if (g.usedAt + GROUP_TTL_MS <= now) {
    await storage.write({ record: null });
    return null;
  }
  const over = g.members.filter((m) => m.goneAt !== undefined && m.goneAt + GROUP_GONE_MS <= now).map((m) => m.id);
  return over.length === 0 ? g : drop(storage, g, over);
}

/** Nimmt Personen samt Werkort ganz heraus; mit der letzten geht die Gruppe. */
async function drop(storage: GroupStorage, g: GroupRecord, ids: readonly string[]): Promise<GroupRecord | null> {
  const members = g.members.filter((m) => !ids.includes(m.id));
  if (members.length === 0) {
    await storage.write({ record: null });
    return null;
  }
  const sites = Object.fromEntries(Object.entries(g.sites).filter(([site]) => !ids.includes(site)));
  const next: GroupRecord = { ...g, members, sites };
  if (!active(next).some((m) => m.id === next.lead)) next.lead = active(next)[0]?.id ?? '';
  // Einladen darf nur die Leitung: Ihr Link gilt nicht weiter, wenn sie gegangen ist.
  if (next.lead !== g.lead) next.invite = null;
  await storage.write({ record: next, dropSites: ids });
  return next;
}

/** Legt eine Gruppe an; `taken`, wenn es unter dieser Kennung schon eine gibt. */
export async function groupCreate(storage: GroupStorage, body: Record<string, unknown>, deps: GroupDeps): Promise<GroupReply | 'taken'> {
  if (await storage.get()) return 'taken';
  const person = await newcomer(body, deps);
  if (!person) return refuse(400, 'body');
  const g: GroupRecord = { lead: person.id, members: [person], invite: null, sites: {}, usedAt: deps.now() };
  await storage.write({ record: g });
  return ok({ group: view(g, person, deps.now()) }, 201);
}

async function newcomer(body: Record<string, unknown>, deps: GroupDeps): Promise<Member | null> {
  const name = typeof body.name === 'string' && body.name.length <= 80 ? deps.cleanName(body.name) : null;
  if (!name || typeof body.key !== 'string' || !TOKEN.test(body.key)) return null;
  return { id: deps.random(4), name, key: await deps.hash(body.key), joinedAt: deps.now() };
}

/** Führt eine Aktion aus. Den Schalter prüft der Aufrufer vorher. */
export async function groupAct(storage: GroupStorage, body: Record<string, unknown>, deps: GroupDeps): Promise<GroupReply> {
  const now = deps.now();
  const g = await groupTidy(storage, now);
  if (!g || typeof body.key !== 'string' || !TOKEN.test(body.key)) return MISSING;
  const key = await deps.hash(body.key);
  const you = g.members.find((m) => m.key === key);
  if (body.action === 'join') return join(storage, g, you, body, deps);
  if (!you) return MISSING;

  // Wer herausgenommen wurde, kommt nur noch an den eigenen Werkort: holen oder löschen.
  const gone = you.goneAt !== undefined;
  if (gone && !['siteLoad', 'siteDelete', 'leave'].includes(String(body.action))) return DENIED;
  if (!gone && now - g.usedAt >= DAY_MS) {
    g.usedAt = now;
    await storage.write({ record: g });
  }
  const isLead = g.lead === you.id;
  const other = active(g).find((m) => m.id === body.member && m.id !== you.id);
  const save = async (value: Record<string, unknown> = {}): Promise<GroupReply> => {
    await storage.write({ record: g });
    return ok({ ...value, group: view(g, you, now) });
  };

  switch (body.action) {
    case 'view':
      return ok({ group: view(g, you, now) });
    case 'rename': {
      const name = typeof body.name === 'string' && body.name.length <= 80 ? deps.cleanName(body.name) : null;
      if (!name) return refuse(400, 'name');
      you.name = name;
      return save();
    }
    case 'invite': {
      if (!isLead) return DENIED;
      const invite = deps.random(16);
      g.invite = { key: await deps.hash(invite), until: now + GROUP_INVITE_MS };
      return save({ invite });
    }
    case 'uninvite':
      if (!isLead) return DENIED;
      g.invite = null;
      return save();
    case 'lead':
      if (!isLead) return DENIED;
      if (!other) return refuse(404, 'member');
      g.lead = other.id;
      g.invite = null;
      return save();
    case 'remove':
      if (!isLead) return DENIED;
      if (!other) return refuse(404, 'member');
      other.goneAt = now;
      // Sonst käme die Person mit demselben Link gleich wieder herein.
      g.invite = null;
      return save();
    case 'leave':
      await drop(storage, g, [you.id]);
      return ok({ left: true });
    case 'siteOpen': {
      const record = g.sites[you.id];
      if (!record) return refuse(404, 'site');
      if (typeof body.open !== 'boolean') return refuse(400, 'body');
      record.open = body.open;
      return save();
    }
    case 'siteDelete':
      delete g.sites[you.id];
      await storage.write({ record: g, dropSites: [you.id] });
      return ok(gone ? {} : { group: view(g, you, now) });
    case 'siteLoad': {
      const site = String(body.site);
      if (gone && site !== you.id) return DENIED;
      const record = Object.hasOwn(g.sites, site) ? g.sites[site]! : null;
      if (!record) return refuse(404, 'site');
      // Ohne Nachholen: für Herausgenommene (ihr Werkort ruht) und als Ausweg, falls das Rechnen einmal scheitert.
      const caughtUp = gone || body.catchUp === false ? null : await catchUpSite(storage, g, site, record, deps);
      if (caughtUp) return ok(caughtUp);
      if (body.revision === record.revision) return ok({ revision: record.revision, unchanged: true });
      return ok({ revision: record.revision, entries: await storage.site(site) });
    }
    case 'siteSave':
      return saveSite(storage, g, you, body, deps);
    default:
      return refuse(400, 'action');
  }
}

async function join(storage: GroupStorage, g: GroupRecord, known: Member | undefined, body: Record<string, unknown>, deps: GroupDeps): Promise<GroupReply> {
  const now = deps.now();
  if (known && known.goneAt === undefined) return ok({ group: view(g, known, now) });
  const invited = g.invite !== null && g.invite.until > now && typeof body.invite === 'string' && TOKEN.test(body.invite) && (await deps.hash(body.invite)) === g.invite.key;
  if (!invited) return MISSING;
  if (active(g).length >= GROUP_MAX_MEMBERS || (!known && g.members.length >= MAX_RECORDS)) return refuse(409, 'full');
  const person = await newcomer(body, deps);
  if (!person) return refuse(400, 'body');
  // Wer zurückkommt, bekommt den alten Werkort wieder.
  const member = known ? Object.assign(known, { name: person.name, joinedAt: now }) : person;
  delete member.goneAt;
  if (!known) {
    while (g.members.some((m) => m.id === member.id)) member.id = deps.random(4);
    g.members.push(member);
  }
  g.usedAt = now;
  await storage.write({ record: g });
  return ok({ group: view(g, member, now) });
}

/**
 * Lässt die Fabriken eines Werkorts beim Laden nachholen, was sie seit dem letzten Stand geschafft haben, und sichert das Ergebnis.
 * Nur beim Laden, nie im Wecker: So kostet eine Gruppe, die niemand besucht, nichts. Antwort: `null`, wenn sich nichts ändert.
 */
async function catchUpSite(storage: GroupStorage, g: GroupRecord, site: string, record: SiteRecord, deps: GroupDeps): Promise<Record<string, unknown> | null> {
  const now = deps.now();
  if (!Object.entries(record.clocks).some(([plant, at]) => now - at >= ABSENCE_FROM_MS && deps.plantSites(plant))) return null;
  const before = await storage.site(site);
  const read = loadWorksite(before, deps.world);
  const done = read.ok ? catchUpWorksite(read.worksite, now, deps.plantSites) : null;
  if (!done) return null;
  const worksite = { ...done.worksite, revision: record.revision + 1 };
  const entries = saveWorksite(worksite);
  g.sites[site] = { ...record, revision: worksite.revision, clocks: clocks(worksite) };
  await storage.write({ record: g, site, ...changedEntries(before, entries) });
  return { revision: worksite.revision, entries, absence: done.absence };
}

/**
 * Die Uhr der Fabriken führt der Server: nie voraus und nie zurück hinter den gespeicherten Stand, sonst zählte dieselbe Zeit
 * zweimal. Eine Fabrik ohne Uhrzeit rechnet ab jetzt.
 */
function serverTime(worksite: Worksite, before: Record<string, number>, deps: GroupDeps): Worksite {
  const now = deps.now();
  const known = new Map(Object.entries(before));
  return {
    ...worksite,
    plants: worksite.plants.map((plant) => ({ ...plant, computedUntil: Math.max(Math.min(plant.computedUntil ?? now, now), known.get(plant.id) ?? 0) })),
  };
}

const clocks = (worksite: Worksite): Record<string, number> => Object.fromEntries(worksite.plants.flatMap(({ id, computedUntil }) => (computedUntil === null ? [] : [[id, computedUntil]])));

/** Liest `put` und `remove` einer Sicherung; `null` bei falscher Form. */
function parseChanges(body: Record<string, unknown>): { put: [string, string][]; remove: string[] } | null {
  const { put, remove } = body;
  if (typeof put !== 'object' || put === null || Array.isArray(put) || !Array.isArray(remove)) return null;
  const entries = Object.entries(put as Record<string, unknown>);
  if (entries.length > MAX_ENTRIES || remove.length > MAX_ENTRIES) return null;
  if (!entries.every(([key, text]) => ENTRY_KEY.test(key) && typeof text === 'string' && text.length <= MAX_ENTRY_CHARS)) return null;
  if (!remove.every((key) => typeof key === 'string' && ENTRY_KEY.test(key))) return null;
  return { put: entries as [string, string][], remove: remove as string[] };
}

/**
 * Sichert Änderungen an einem Werkort. `base` ist die Revision, auf der sie beruhen (`null`: noch keiner da). Ist inzwischen eine
 * andere gespeichert, wird nichts geschrieben: Das Gerät lädt neu und führt seine Taten noch einmal aus.
 */
async function saveSite(storage: GroupStorage, g: GroupRecord, you: Member, body: Record<string, unknown>, deps: GroupDeps): Promise<GroupReply> {
  const { site, base, save } = body;
  if (typeof site !== 'string' || typeof save !== 'string' || !TOKEN.test(save)) return refuse(400, 'body');
  if (!mayBuild(g, you, site)) return DENIED;
  const record = Object.hasOwn(g.sites, site) ? g.sites[site]! : null;
  if (record?.save === save) return ok({ revision: record.saved, repeated: true });
  if (base !== (record?.revision ?? null)) return refuse(409, 'revision', { revision: record?.revision ?? null });
  const changes = parseChanges(body);
  if (!changes) return refuse(400, 'body');

  const before = record ? await storage.site(site) : {};
  const after: SavedWorksite = { ...before };
  for (const key of changes.remove) delete after[key];
  for (const [key, text] of changes.put) after[key] = text;
  const entries = Object.entries(after);
  if (entries.length > MAX_ENTRIES || entries.reduce((sum, [key, text]) => sum + key.length + text.length, 0) > GROUP_SITE_MAX_CHARS) return refuse(413, 'size');

  const read = loadWorksite(after, deps.world);
  if (!read.ok) return refuse(read.reason === 'newer' ? 409 : 400, read.reason);
  const worksite = serverTime(read.worksite, record?.clocks ?? {}, deps);
  if (record && (worksite.revision !== record.revision + 1 || worksite.id !== record.worksite)) return refuse(400, 'broken');
  // Übernommene Fabriken stehen außerhalb der Kapitel und bleiben auf dem Gerät.
  if (worksite.plants.some((plant) => plant.origin !== null)) return refuse(400, 'adopted');
  // Grube und Wald eines Werkorts dürfen übereinanderliegen, die von zweien nicht.
  const regions = [...worksite.pits, ...worksite.groves].map((part) => part.region);
  for (const [name, neighbour] of Object.entries(g.sites)) {
    if (name === site) continue;
    if (neighbour.worksite === worksite.id) return refuse(409, 'twin');
    // Alle in der Gruppe sehen dasselbe Gelände, also gibt es jede Kachel nur einmal.
    if (neighbour.regions.some((a) => regions.some((b) => overlap(a, b)))) return refuse(409, 'overlap', { site: name });
  }
  g.sites[site] = { worksite: worksite.id, revision: worksite.revision, save, saved: worksite.revision, at: deps.now(), clocks: clocks(worksite), open: record?.open ?? false, regions };
  // Neu geschrieben statt durchgereicht: Felder, die das Format nicht kennt, landen so nicht auf dem Server.
  const { put, remove } = changedEntries(before, saveWorksite(worksite));
  await storage.write({ record: g, site, put, remove });
  return ok({ revision: worksite.revision });
}
