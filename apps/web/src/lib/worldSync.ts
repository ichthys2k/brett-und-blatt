import type { WorldSlotData, WorldSlotMeta } from '@brett-und-blatt/online';
import { KLOETZCHEN_DEEP_KEY, KLOETZCHEN_LOCAL_KEY, KLOETZCHEN_OFEN_KEY, docTextFromSlotData, localAllowGuestsBuild, readLocalWorldText, slotDataFromDocText, writeLocalWorldText } from './worldSlots';

/*
 * Automatischer Abgleich der Klötzchenland-Welt mit den zehn Welt-Plätzen eines Passes (#1850).
 *
 * Leitplanke: Die Welt auf dem Gerät wird nur ersetzt, wenn ihr Inhalt nachweislich woanders liegt (auf einem Platz oder für
 * ihren Pass beiseitegelegt), und ein Platz wird nur überschrieben, wenn er noch den Stand hat, auf dem gebaut wurde (`base`).
 * Wurde an beiden Stellen weitergebaut, bleiben beide: Der Stand des Geräts bekommt einen freien Platz.
 */

/** Verbindung der Welt auf diesem Gerät mit einem Platz; je Pass, nur auf diesem Gerät. */
export const WORLD_LINK_KEY = 'brett-und-blatt:welten-platz';
/** Welchem Pass die Welt gehört, die gerade im Gerätespeicher liegt. */
export const WORLD_OWNER_KEY = 'brett-und-blatt:welt-besitz';
/** Beiseitegelegte Welt eines anderen Passes (dahinter seine Nummer). */
export const WORLD_ASIDE_KEY = 'brett-und-blatt:welt-beiseite:';
/** Gezähmte Tiere je Platz: Sie liegen nur auf dem Gerät und nie auf dem Server. */
export const WORLD_ANIMALS_KEY = 'brett-und-blatt:welt-tiere:';
/** Setzt die Welt beim Zurücksetzen (`WorldStage`): Die neue Welt überschreibt den alten Platz nicht. */
export const WORLD_RESET_KEY = `${KLOETZCHEN_LOCAL_KEY}:zurueckgesetzt`;

export interface WorldLink {
  box: string;
  /** `null`: noch keinem Platz zugeordnet. */
  slot: number | null;
  /** Stand des Platzes, auf dem die Welt beruht; `null`: neue Welt auf einem leeren Platz. */
  at: number | null;
  /** Fingerabdruck des zuletzt abgeglichenen Inhalts. */
  print: string | null;
  /** Jüngster Stand aller Plätze, den dieses Gerät gesehen hat: Nur Jüngeres lässt es anderswo weiterspielen. */
  seen: number;
  /** Statt eines Platzes wird eine geteilte Welt gespielt (`sharedWorlds.ts`). */
  shared?: string;
}

export interface WorldSyncServer {
  /** `null`: nicht erreichbar. */
  list(): Promise<WorldSlotMeta[] | null>;
  load(slot: number): Promise<(WorldSlotData & { at: number }) | null>;
  save(slot: number, data: Omit<WorldSlotData, 'world'>, base: number | null): Promise<{ at: number } | 'conflict' | null>;
  /** Hauptschlüssel der Welt-Kiste; leer, solange noch nie gesichert wurde. */
  box(): string;
}

export interface WorldSyncResult {
  /** Die Welt im Gerätespeicher wurde ersetzt: Die Bühne muss neu aufbauen. */
  replaced: boolean;
  /** Ein Hinweis in ganzen Sätzen, falls etwas Besonderes geschah. */
  note?: string;
  offline?: boolean;
}

export const NOTE_KEPT_BOTH = (slot: number): string => `Diese Welt wurde auch auf einem anderen Gerät verändert. Beide bleiben: Deine liegt jetzt auf Platz ${slot + 1}.`;
export const NOTE_FOLLOWED = (slot: number): string => `Du hast auf einem anderen Gerät zuletzt auf Platz ${slot + 1} gebaut. Hier geht es dort weiter.`;
export const NOTE_MORE = (slot: number): string => `Die Welt dieses Geräts liegt jetzt auf Platz ${slot + 1}. Weitere Welten deines Passes findest du unter „Welt-Plätze“.`;
export const NOTE_FULL = 'Alle zehn Plätze sind belegt. Diese Welt wird erst wieder gesichert, wenn du einen Platz löschst.';
export const NOTE_TOO_BIG = 'Diese Welt lässt sich nicht automatisch sichern. Sie bleibt auf diesem Gerät.';
const NOTE_NOT_LOADED = 'Die gesicherte Welt ließ sich gerade nicht laden.';

type Data = Omit<WorldSlotData, 'world'>;

const sorted = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(sorted)
    : value && typeof value === 'object'
      ? Object.fromEntries(Object.entries(value as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, sorted(v)]))
      : value;

const trimmed = (kisten: Data['kisten']): [string, unknown][] =>
  Object.entries(kisten ?? {}).flatMap(([key, slots]) => {
    const list = [...slots];
    while (list.length > 0 && !list[list.length - 1]) list.pop();
    return list.length > 0 ? [[key, list] as [string, unknown]] : [];
  });

const isEmpty = (d: Data): boolean => Object.keys(d.chunks).length === 0 && trimmed(d.kisten).length === 0 && !d.oefen && !d.werkbaenke;

export function worldPrint(d: Data): string {
  const text = JSON.stringify(sorted({ seed: d.seed, gen: d.gen, chunks: d.chunks, kisten: Object.fromEntries(trimmed(d.kisten)), oefen: d.oefen ?? null, werkbaenke: d.werkbaenke ?? null, modus: d.modus ?? null }));
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < text.length; i += 1) {
    a = Math.imul(a ^ text.charCodeAt(i), 0x01000193);
    b = Math.imul(b ^ text.charCodeAt(text.length - 1 - i), 0x85ebca6b);
  }
  return `${text.length}.${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}`;
}

const store = () => window.localStorage;

export function loadWorldLink(): WorldLink | null {
  try {
    const v = JSON.parse(store().getItem(WORLD_LINK_KEY) ?? 'null') as Partial<WorldLink> | null;
    if (!v || typeof v.box !== 'string') return null;
    return { box: v.box, slot: Number.isInteger(v.slot) ? v.slot! : null, at: typeof v.at === 'number' ? v.at : null, print: typeof v.print === 'string' ? v.print : null, seen: typeof v.seen === 'number' ? v.seen : 0, ...(typeof v.shared === 'string' ? { shared: v.shared } : {}) };
  } catch {
    return null;
  }
}
const saveLink = (link: WorldLink) => store().setItem(WORLD_LINK_KEY, JSON.stringify(link));

/** Die Welt des Geräts: `data` `null` heißt, es gibt keine; `broken`, es gibt eine, die sich nicht sichern lässt. */
function local(): { text: string | null; data: Data | null; print: string | null; empty: boolean; broken: boolean } {
  const text = readLocalWorldText();
  const parsed = slotDataFromDocText(text);
  if (!parsed || 'error' in parsed) return { text, data: null, print: null, empty: !text, broken: Boolean(text) };
  return { text, data: parsed, print: worldPrint(parsed), empty: isEmpty(parsed), broken: false };
}

function clearLocalWorld(): void {
  for (const key of [KLOETZCHEN_LOCAL_KEY, KLOETZCHEN_DEEP_KEY, KLOETZCHEN_OFEN_KEY, `${KLOETZCHEN_LOCAL_KEY}:raum`]) store().removeItem(key);
}

/**
 * Gehört die Welt im Speicher einem anderen Pass, wird sie für ihn beiseitegelegt; liegt für diesen Pass eine bereit, kommt
 * sie zurück. `foreign`: Was jetzt da liegt, ist nicht die Welt dieses Passes (sie ist sicher beiseitegelegt).
 */
function takeOver(pass: string): { foreign: boolean; restored: boolean } {
  const owner = store().getItem(WORLD_OWNER_KEY);
  let foreign = false;
  // Ohne eingetragenen Pass (`''`) gehört die Welt noch niemandem: Sie geht an den ersten Eintrag über.
  if (owner && pass && owner !== pass) {
    const now = local();
    if (now.text && !now.empty) store().setItem(`${WORLD_ASIDE_KEY}${owner}`, now.text);
    foreign = true;
  }
  const mine = store().getItem(`${WORLD_ASIDE_KEY}${pass}`);
  let restored = false;
  if (mine) {
    const data = slotDataFromDocText(mine);
    clearLocalWorld();
    writeLocalWorldText(mine, data && !('error' in data) ? data.gen : 1);
    store().removeItem(`${WORLD_ASIDE_KEY}${pass}`);
    foreign = false;
    restored = true;
  }
  if (pass) store().setItem(WORLD_OWNER_KEY, pass);
  return { foreign, restored };
}

const animalsKey = (box: string, slot: number) => `${WORLD_ANIMALS_KEY}${box.slice(0, 8)}:${slot}`;
const animalsIn = (text: string | null): unknown => {
  try {
    return text ? (JSON.parse(text) as { tiere?: unknown }).tiere : undefined;
  } catch {
    return undefined;
  }
};

/** Setzt den Inhalt eines Platzes in den Gerätespeicher; die Tiere bleiben bei ihrem Platz. */
function swapIn(data: WorldSlotData, box: string, slot: number | null): string {
  const link = loadWorldLink();
  const text = readLocalWorldText();
  const same = slot !== null && link?.box === box && link.slot === slot;
  const current = animalsIn(text);
  if (!same && current && link && link.slot !== null) store().setItem(animalsKey(link.box, link.slot), JSON.stringify(current));
  let next = docTextFromSlotData(data, localAllowGuestsBuild(text));
  const kept = same ? current : slot === null ? undefined : (JSON.parse(store().getItem(animalsKey(box, slot)) ?? 'null') as unknown);
  if (kept) next = JSON.stringify({ ...(JSON.parse(next) as object), tiere: kept });
  // Dasselbe Blatt der Geländekarte behalten, solange es derselbe Platz ist.
  writeLocalWorldText(next, data.gen, same || slot === null ? undefined : slot);
  return next;
}

export interface WorldSyncOptions {
  pass: string;
  /** Darf die Welt des Geräts jetzt ersetzt werden? Während des Spielens nicht. */
  mayReplace?: () => boolean;
}

/** Ein Abgleich. Wirft nur, wenn der Gerätespeicher voll ist; dann bleibt alles, wie es war. */
export async function syncWorld(server: WorldSyncServer, options: WorldSyncOptions): Promise<WorldSyncResult> {
  const mayReplace = options.mayReplace ?? (() => true);
  const slots = await server.list();
  if (!slots) return { replaced: false, offline: true };
  const owner = store().getItem(WORLD_OWNER_KEY);
  if (((owner && options.pass && owner !== options.pass) || store().getItem(`${WORLD_ASIDE_KEY}${options.pass}`)) && !mayReplace()) return { replaced: false };
  const took = takeOver(options.pass);
  let replaced = took.restored;
  const result = (note?: string): WorldSyncResult => ({ replaced, ...(note ? { note } : {}) });

  const now = local();
  if (now.broken) return result(NOTE_TOO_BIG);
  // Eine geteilte Welt gehört auf keinen Platz; sie gleicht `syncShared` ab.
  if (loadWorldLink()?.shared) return result();
  const box = server.box();
  const stored = loadWorldLink();
  let link = stored && stored.box === box ? stored : null;
  if (store().getItem(WORLD_RESET_KEY) !== null) {
    link = { box, slot: null, at: null, print: now.print, seen: 0 };
    saveLink(link);
    store().removeItem(WORLD_RESET_KEY);
  }
  const clean = Boolean(link && now.print !== null && link.print === now.print);
  const newest = slots.reduce<WorldSlotMeta | undefined>((best, m) => (!best || m.at > best.at ? m : best), undefined);

  const newestAt = newest?.at ?? 0;

  const upload = async (slot: number, base: number | null): Promise<boolean | 'conflict'> => {
    const reply = await server.save(slot, now.data!, base);
    if (reply === 'conflict') return 'conflict';
    if (!reply) return false;
    saveLink({ box: server.box(), slot, at: reply.at, print: now.print, seen: Math.max(newestAt, reply.at) });
    return true;
  };
  /** Auf einen freien Platz. `null`: alle belegt. */
  const uploadFree = async (): Promise<number | false | null> => {
    const taken = new Set(slots.map((m) => m.slot));
    for (let slot = 0; slot < WORLD_SLOTS; slot += 1) {
      if (taken.has(slot)) continue;
      const done = await upload(slot, null);
      if (done === true) return slot;
      if (done === false) return false;
    }
    return null;
  };
  const keepBoth = async (): Promise<WorldSyncResult> => {
    const slot = await uploadFree();
    return result(slot === null ? NOTE_FULL : slot === false ? undefined : NOTE_KEPT_BOTH(slot));
  };
  const download = async (meta: WorldSlotMeta): Promise<WorldSyncResult> => {
    if (!mayReplace()) return result();
    const loaded = await server.load(meta.slot);
    if (!loaded) return result(NOTE_NOT_LOADED);
    // Wurde inzwischen weitergebaut, bleibt das Gerät, wie es ist; der nächste Abgleich sieht beides.
    if (!mayReplace() || readLocalWorldText() !== now.text) return result();
    const text = swapIn(loaded, box, meta.slot);
    const written = slotDataFromDocText(text);
    saveLink({ box, slot: meta.slot, at: loaded.at, print: written && !('error' in written) ? worldPrint(written) : null, seen: Math.max(newestAt, loaded.at) });
    replaced = true;
    return result();
  };
  const detach = () => saveLink({ box, slot: null, at: null, print: now.print, seen: newestAt });

  if (took.foreign) {
    const target = (link && slots.find((m) => m.slot === link.slot)) ?? newest;
    if (target) return download(target);
    // Für diesen Pass liegt noch nichts auf dem Server: Die Welt bleibt sichtbar, gehört aber erst nach eigenem Bauen auf einen Platz.
    detach();
    return result();
  }

  if (link && link.slot !== null) {
    const meta = slots.find((m) => m.slot === link.slot);
    const changed = !clean && !now.empty;
    if (meta) {
      if (!now.text) return download(meta);
      if (meta.at !== link.at) return clean || now.empty ? download(meta) : keepBoth();
      if (changed) return (await upload(link.slot, link.at)) === 'conflict' ? keepBoth() : result();
      // Unverändert: auf einem anderen Gerät zuletzt woanders weitergebaut? Dann dorthin.
      if (clean && newest && newest.slot !== link.slot && newest.at > link.seen && mayReplace()) {
        const done = await download(newest);
        return done.replaced && !done.note ? { ...done, note: NOTE_FOLLOWED(newest.slot) } : done;
      }
      if (!clean && now.empty && link.print !== null) detach();
      return result();
    }
    if (link.at === null) {
      if (changed) return (await upload(link.slot, null)) === 'conflict' ? keepBoth() : result();
      return result();
    }
    // Der Platz wurde gelöscht: Die Welt bleibt auf dem Gerät und kommt erst nach neuem Bauen wieder auf einen Platz.
    if (changed) await uploadFree();
    else detach();
    return result();
  }

  if (link) {
    if (!clean && !now.empty) {
      const slot = await uploadFree();
      return result(slot === null ? NOTE_FULL : undefined);
    }
    return result();
  }

  // Auf diesem Gerät noch nie abgeglichen.
  if (!newest) {
    if (now.data && !now.empty) {
      const slot = await uploadFree();
      return result(slot === null ? NOTE_FULL : undefined);
    }
    return result();
  }
  if (now.data && !now.empty) {
    // Liegt genau diese Welt schon auf einem Platz (früher von Hand gesichert oder geladen)? Dann keine zweite Fassung.
    let known: (WorldSlotData & { at: number }) | null = null;
    let knownSlot = 0;
    for (const meta of [...slots].sort((a, b) => b.at - a.at)) {
      const loaded = await server.load(meta.slot);
      if (!loaded) return result(NOTE_NOT_LOADED);
      const data = slotDataFromDocText(docTextFromSlotData(loaded));
      if (data && !('error' in data) && worldPrint(data) === now.print) {
        known = loaded;
        knownSlot = meta.slot;
        break;
      }
    }
    if (known) {
      // Sie liegt schon sicher auf dem Server; wurde woanders später weitergebaut, geht es dort weiter.
      saveLink({ box, slot: knownSlot, at: known.at, print: now.print, seen: newestAt });
      return knownSlot === newest.slot ? result() : download(newest);
    }
    // Eine eigene Welt dieses Geräts wird nie ungefragt gegen eine andere getauscht: Sie bekommt einen freien Platz.
    const slot = await uploadFree();
    return result(slot === null ? NOTE_FULL : slot === false ? undefined : NOTE_MORE(slot));
  }
  return download(newest);
}

/** Ein hier selbst geschriebener Stand (Kopie) zieht das Gerät nicht auf den anderen Platz. */
export function markWorldSeen(at: number): void {
  const link = loadWorldLink();
  if (link && at > link.seen) saveLink({ ...link, seen: at });
}

/** Zehn Plätze je Pass (`WORLD_SLOTS_PER_PASS` am Server). */
export const WORLD_SLOTS = 10;

/** Ist die Welt des Geräts sicher auf einem Platz (oder leer)? Erst dann darf eine andere sie ersetzen. */
export function localWorldSafe(): boolean {
  const now = local();
  if (now.broken) return false;
  if (now.empty) return true;
  const link = loadWorldLink();
  return Boolean(link && link.print === now.print);
}

/** Muss überhaupt etwas hochgeladen werden? Ohne Netz zu fragen. */
export function localWorldChanged(): boolean {
  return store().getItem(WORLD_RESET_KEY) !== null || !localWorldSafe();
}

/** Spielt ab jetzt den Platz `slot`. Vorher muss `localWorldSafe` gelten. */
export function playSlot(data: WorldSlotData & { at: number }, box: string, slot: number, seen: number): void {
  const text = swapIn(data, box, slot);
  const written = slotDataFromDocText(text);
  saveLink({ box, slot, at: data.at, print: written && !('error' in written) ? worldPrint(written) : null, seen: Math.max(seen, data.at) });
}

/** Beginnt auf dem leeren Platz `slot` eine neue Welt. Vorher muss `localWorldSafe` gelten. */
export function newWorldOnSlot(box: string, slot: number, seen: number): void {
  const link = loadWorldLink();
  const animals = animalsIn(readLocalWorldText());
  if (animals && link && link.slot !== null) store().setItem(animalsKey(link.box, link.slot), JSON.stringify(animals));
  store().removeItem(animalsKey(box, slot));
  clearLocalWorld();
  saveLink({ box, slot, at: null, print: null, seen });
}

/** Eine Welt von außerhalb (Klassenwelt, zweite Kiste): Sie belegt erst nach eigenem Bauen einen Platz. */
export function playElsewhere(data: WorldSlotData, box: string, shared?: string): void {
  const link = loadWorldLink();
  // Dieselbe geteilte Welt neu laden: Tiere und Geländekarte bleiben; sonst wie ein Wechsel.
  const same = shared !== undefined && link?.shared === shared;
  const animals = animalsIn(readLocalWorldText());
  if (!same && link?.shared && animals) store().setItem(`${WORLD_ANIMALS_KEY}geteilt:${link.shared}`, JSON.stringify(animals));
  let text = swapIn(data, box, null);
  const kept = same ? animals : shared ? (JSON.parse(store().getItem(`${WORLD_ANIMALS_KEY}geteilt:${shared}`) ?? 'null') as unknown) : undefined;
  if (kept) {
    text = JSON.stringify({ ...(JSON.parse(text) as object), tiere: kept });
    writeLocalWorldText(text, data.gen);
  }
  const written = slotDataFromDocText(text);
  saveLink({ box, slot: null, at: null, print: written && !('error' in written) ? worldPrint(written) : null, seen: 0, ...(shared ? { shared } : {}) });
}
