import { CARD_SECTIONS, type CardSection, type CardSections, type ClassCard, type ClassView } from '@brett-und-blatt/online';
import { parseStored } from './damagedBackup';
import { serializeCrest } from '@brett-und-blatt/engine';
import { totalEarned, villageCard } from '@brett-und-blatt/brezelbach';
import { loadBrezelbach } from './brezelbachStore';
import { frameForRoom, onFrameChanged } from './avatarFrameStore';
import { currentCrest, hasCrest, onCrestSaved } from './crestStore';
import { createRoom } from './online';
import { keepNamesOut } from './errorReport';
import { rememberVillage } from './klassendorf';
import { GAME_SERVER } from './server';
import { buildSnapshot } from './passShare';
import { storage } from './storage';
import { ALBUM_KEY, sanitizeAlbum } from './album';
import { loadBook } from './chronikStore';
import { levelStats, ratingOf } from './botRating';

/*
 * Klassen im Browser (#150): Aufrufe an den Spieleserver und die Merkliste dieses Passes.
 * Die Geräte-Kennung (`storage.deviceToken()`) weist das Mitglied aus; sie geht nie in eine Ansicht.
 */

import { requestPassSync } from '@brett-und-blatt/ui/sync';
import { saveClassToolDefault } from '@brett-und-blatt/ui/antwortwerkzeug';
import { SUBTRACTION_METHODS, type SubtractionMethod } from '@brett-und-blatt/engine';

import { CLASSES_KEY, activeClassCodes, brezelbachAllowed, classSubtractionRules, setClassSubtraction, onClassContribution, onClassMaibaumSign, pendingContributions, pendingMaibaumSigns, setClassMaibaum, settleMaibaumSign, setClassBrezelbach, setClassSeasons, setClassShop, setClassStory, settleContribution } from './classFlags';

export { CLASSES_KEY, brezelbachAllowed, setClassSubtraction, onClassFlags, seasonsAllowed, setClassBrezelbach, setClassSeasons, setClassShop, setClassStory, shopAllowed, storyAllowed } from './classFlags';
export interface KnownClass {
  code: string;
  name: string;
  /** Zeitpunkt der letzten Änderung (Hinzufügen oder Entfernen), jüngerer Eintrag gewinnt beim Abgleich. */
  at?: number;
  /** Löschvermerk für den Abgleich über den Ausweis: auf einem anderen Gerät entfernt. */
  removed?: boolean;
}

/** Bereinigt Klassen-Einträge aus dem Speicher oder entfernten Quellen. */
export function sanitizeKnownClasses(value: unknown): KnownClass[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((c): c is KnownClass => !!c && typeof c.code === 'string' && typeof c.name === 'string')
    .map((c) => ({
      code: c.code,
      name: c.name.slice(0, 40),
      ...(typeof c.at === 'number' ? { at: c.at } : {}),
      ...(c.removed ? { removed: true } : {}),
    }))
    .slice(0, MAX_CLASSES);
}

/** Führt die lokale und entfernte Klassenliste zusammen; das jüngere Datum je Code entscheidet. */
export function mergeKnownClasses(remote: KnownClass[], local: KnownClass[]): KnownClass[] {
  const map = new Map<string, KnownClass>();
  for (const item of sanitizeKnownClasses(local)) map.set(item.code, item);
  for (const item of sanitizeKnownClasses(remote)) {
    const existing = map.get(item.code);
    if (!existing) {
      map.set(item.code, item);
    } else {
      const localAt = existing.at ?? 0;
      const remoteAt = item.at ?? 0;
      if (remoteAt >= localAt) {
        map.set(item.code, item);
      }
    }
  }
  return Array.from(map.values()).slice(0, MAX_CLASSES);
}

/** So viele Klassen (samt Löschvermerken) werden gemerkt, gezeigt und abgeglichen (WEB-K-8). */
export const MAX_CLASSES = 50;

/** Prüft, ob zwei Klassenlisten inhaltlich identisch sind. */
export function sameKnownClasses(a: KnownClass[], b: KnownClass[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((item, i) => item.code === b[i]?.code && item.name === b[i]?.name && !!item.removed === !!b[i]?.removed && item.at === b[i]?.at);
}

/** Alle gemerkten Klassen, die nicht gelöscht wurden (für die Ansicht). */
export function loadClasses(): KnownClass[] {
  try {
    const list = JSON.parse(window.localStorage.getItem(CLASSES_KEY) ?? '[]');
    return Array.isArray(list)
      ? list.filter((c): c is KnownClass => typeof c?.code === 'string' && typeof c?.name === 'string' && !c.removed).slice(0, MAX_CLASSES)
      : [];
  } catch {
    return [];
  }
}

/** Alle gemerkten Klassen inkl. Löschvermerke (für den Abgleich mit dem Pass). */
export function loadAllClassEntries(): KnownClass[] {
  try {
    const list = parseStored(CLASSES_KEY, window.localStorage.getItem(CLASSES_KEY)) ?? [];
    return sanitizeKnownClasses(list);
  } catch {
    return [];
  }
}

export function rememberClass(entry: { code: string; name: string }): void {
  const others = loadAllClassEntries().filter((c) => c.code !== entry.code);
  const updated: KnownClass = { code: entry.code, name: entry.name, at: Date.now(), removed: false };
  try {
    window.localStorage.setItem(CLASSES_KEY, JSON.stringify([updated, ...others].slice(0, MAX_CLASSES)));
  } catch {
    // ohne Speicher gibt es keine Merkliste; die Klasse bleibt auf dem Server
  }
  requestPassSync();
  syncClassToolDefault();
}

/**
 * Öffnet einen Raum für die Klasse (#151): ein nicht öffentlicher Raum, dessen Code nur die Mitglieder der Klasse auf der Klassenseite sehen.
 * Gibt den Raumcode zurück oder eine Fehlermeldung.
 */
export async function openClassRoom(classCode: string): Promise<{ room: string; warning?: string } | { error: string }> {
  let room: string;
  try {
    room = await createRoom({ isPublic: false, classTable: true, classCode });
  } catch {
    return { error: 'Der Tisch ließ sich nicht öffnen. Bitte später noch einmal versuchen.' };
  }
  const reply = await classAct(classCode, 'announceRoom', { room });
  // Auch wenn die Meldung scheitert, ist der Raum offen – die Person kann ihn trotzdem betreten und den Code weitergeben.
  return reply.ok ? { room } : { room, warning: `Der Tisch ist offen, steht aber nicht in der Liste der Klasse: ${reply.error}` };
}

/**
 * Öffnet das Klassendorf (D5 #1906): ein privater Welt-Raum ohne Sprachchat; nur die Leitung. Der Eintrag in der Klasse folgt,
 * sobald die Leitung im Raum ist (Raumleitung), damit niemand vor ihr hineinkommt und die Leitung übernimmt.
 */
export async function openClassVillage(classCode: string): Promise<{ room: string } | { error: string }> {
  let room: string;
  try {
    room = await createRoom({ isPublic: false, world: true, klassendorf: true, classCode });
  } catch {
    return { error: 'Das Klassendorf ließ sich nicht öffnen. Bitte später noch einmal versuchen.' };
  }
  rememberVillage({ room, classCode });
  return { room };
}

export function forgetClass(code: string): void {
  const all = loadAllClassEntries();
  const found = all.find((c) => c.code === code);
  const others = all.filter((c) => c.code !== code);
  const updated: KnownClass = found
    ? { ...found, removed: true, at: Date.now() }
    : { code, name: '', removed: true, at: Date.now() };
  try {
    window.localStorage.setItem(CLASSES_KEY, JSON.stringify([updated, ...others].slice(0, MAX_CLASSES)));
  } catch {
    // nichts zu tun
  }
  requestPassSync();
  syncClassToolDefault();
}

function identity(): { token: string; name: string; avatar: string; crest?: string; frame?: string } {
  const profile = storage.loadProfile();
  return { token: storage.deviceToken(), name: profile?.name ?? '', avatar: profile?.avatar ?? '', ...(hasCrest() ? { crest: serializeCrest(currentCrest()) } : {}), ...(frameForRoom() ? { frame: frameForRoom() } : {}) };
}

export type ClassReply = { ok: true; view: ClassView } | { ok: false; status: number; error: string; view?: ClassView };

export async function createClassOnServer(className: string): Promise<{ code: string } | { error: string }> {
  if (!GAME_SERVER) return { error: 'Es gibt gerade keinen Spieleserver.' };
  try {
    const response = await fetch(`${GAME_SERVER}/klassen`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...identity(), className }) });
    if (response.status === 201) return (await response.json()) as { code: string };
    return { error: response.status === 400 ? 'Der Name der Klasse oder dein Profil ist nicht erlaubt.' : 'Das hat nicht geklappt. Bitte später noch einmal versuchen.' };
  } catch {
    return { error: 'Keine Verbindung zum Spieleserver.' };
  }
}

/** Eine Aktion in einer Klasse; `view` fragt nur den Stand ab. */
export async function classAct(code: string, action: string, extra: Record<string, unknown> = {}): Promise<ClassReply> {
  if (!GAME_SERVER) return { ok: false, status: 0, error: 'Es gibt gerade keinen Spieleserver.' };
  try {
    const response = await fetch(`${GAME_SERVER}/klassen/${encodeURIComponent(code)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...(action === 'join' || action === 'update' ? identity() : { token: storage.deviceToken() }), ...extra, action }),
    });
    const data = (await response.json().catch(() => ({}))) as { view?: ClassView; error?: string };
    if (data.view) keepNamesOut(data.view);
    if (response.ok && data.view) return { ok: true, view: data.view };
    if (response.ok) return { ok: false, status: 200, error: '' };
    return { ok: false, status: response.status, error: data.error === 'rate' ? 'Zu viele Versuche. Bitte später noch einmal.' : (data.error ?? 'Fehler'), ...(data.view ? { view: data.view } : {}) };
  } catch {
    return { ok: false, status: 0, error: 'Keine Verbindung zum Spieleserver.' };
  }
}

/** Eine Aktion, deren Antwort Daten statt der Klassenansicht enthält (z. B. `getProgress`). */
export async function classData<T>(code: string, action: string, extra: Record<string, unknown> = {}): Promise<T | null> {
  if (!GAME_SERVER) return null;
  try {
    const response = await fetch(`${GAME_SERVER}/klassen/${encodeURIComponent(code)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: storage.deviceToken(), ...extra, action }) });
    return response.ok ? ((await response.json()) as T) : null;
  } catch {
    return null;
  }
}

/**
 * Das Subtraktionsverfahren, das die Klassen dieses Passes vorgeben (#1839): Hat nur eine Klasse eine Vorgabe, gilt sie; geben mehrere
 * verschiedene vor, gilt die Vorgabe der zuletzt besuchten Klasse (`KnownClass.at`; jedes Öffnen einer Klasse führt es nach, siehe `rememberClass`).
 * Das Ergebnis liegt für die Antwort-Werkzeuge bereit (`saveClassToolDefault`) und bleibt offline die zuletzt bekannte Vorgabe.
 */
export function classToolDefault(classes: readonly KnownClass[] = loadClasses(), rules: Record<string, string> = classSubtractionRules(), codes: readonly string[] = activeClassCodes()): { subtractionMethod: SubtractionMethod; from: string } | null {
  let best: { subtractionMethod: SubtractionMethod; from: string; at: number } | null = null;
  for (const c of classes) {
    const method = rules[c.code];
    if (!codes.includes(c.code) || !(SUBTRACTION_METHODS as readonly string[]).includes(method ?? '')) continue;
    const at = c.at ?? 0;
    if (!best || at >= best.at) best = { subtractionMethod: method as SubtractionMethod, from: c.name, at };
  }
  return best ? { subtractionMethod: best.subtractionMethod, from: best.from } : null;
}

/** Gleicht die Vorgabe der Klassen mit dem Speicher der Antwort-Werkzeuge ab. */
export function syncClassToolDefault(): void {
  saveClassToolDefault(classToolDefault());
}

/** Merkt die Vorgabe einer Klasse aus ihrer Ansicht und führt die geltende Vorgabe nach. */
export function noteClassSubtraction(code: string, view: ClassView | null): void {
  setClassSubtraction(code, view?.me && view.subtraction ? view.subtraction : null);
  syncClassToolDefault();
}

const FLAGS_MAX_AGE_MS = 5 * 60_000;
let flagsCheckedAt = 0;

/** Ein Beitrag zum Klassenziel auf einmal (Sekunden), wie ihn der Server annimmt (`CLASS_GOAL_MAX_STEP_SECONDS`). */
const GIVE_STEP_SECONDS = 1800;
let flushing = false;

/** Klassen, die eben erst einen Beitrag abgelehnt haben (kein Ziel): so lange wird nicht erneut angefragt. */
const refusedGive = new Map<string, number>();
const GIVE_PAUSE_MS = 5 * 60_000;

/**
 * Sendet die gemerkten Beiträge zum Klassenziel (#857). Eine Klasse ohne Ziel oder ohne Brezelbach lehnt ab (Status 409):
 * der Beitrag wird dann verworfen; ohne Verbindung bleibt er für später.
 */
export async function flushClassContributions(): Promise<void> {
  if (flushing || typeof window === 'undefined' || !GAME_SERVER) return;
  flushing = true;
  try {
    for (const [code, pending] of Object.entries(pendingContributions())) {
      let left = pending;
      if (Date.now() - (refusedGive.get(code) ?? -Infinity) < GIVE_PAUSE_MS) {
        settleContribution(code, left);
        continue;
      }
      while (left > 0) {
        const step = Math.min(GIVE_STEP_SECONDS, left);
        const reply = await classAct(code, 'give', { seconds: step });
        if (reply.ok || reply.status === 409 || reply.status === 200) {
          settleContribution(code, step);
          left -= step;
          if (!reply.ok && reply.status === 409) {
            refusedGive.set(code, Date.now());
            settleContribution(code, left);
            left = 0;
          }
        } else if (reply.status === 404) {
          settleContribution(code, left);
          left = 0;
        } else {
          break;
        }
      }
    }
  } finally {
    flushing = false;
  }
}

if (typeof window !== 'undefined') onClassContribution(() => void flushClassContributions());

let flushingSigns = false;

/**
 * Sendet die gemerkten Zunftschilder des Klassen-Maibaums (#987): nur die Nummer der Zunft (0 bis 5), nichts weiter. Lehnt der
 * Server ab (409: Klasse ohne Brezelbach oder nicht im Mai), wird das Schild verworfen; ohne Verbindung bleibt es für später.
 */
export async function flushClassMaibaumSigns(): Promise<void> {
  if (flushingSigns || typeof window === 'undefined' || !GAME_SERVER) return;
  flushingSigns = true;
  try {
    for (const [code, mask] of Object.entries(pendingMaibaumSigns())) {
      for (let guild = 0; guild < 6; guild++) {
        if ((mask & (1 << guild)) === 0) continue;
        const reply = await classAct(code, 'maibaum', { guild });
        if (reply.ok) {
          setClassMaibaum(code, reply.view.maibaum ?? null);
          settleMaibaumSign(code, guild);
        } else if (reply.status === 409 || reply.status === 200 || reply.status === 404 || reply.status === 400) {
          settleMaibaumSign(code, guild);
        } else {
          break;
        }
      }
    }
  } finally {
    flushingSigns = false;
  }
}

if (typeof window !== 'undefined') onClassMaibaumSign(() => void flushClassMaibaumSigns());

/** Fragt bei den Klassen des Passes nach dem Schalter (höchstens alle fünf Minuten, `force` sofort). */
export async function refreshClassFlags(force = false): Promise<void> {
  if (typeof window === 'undefined' || !GAME_SERVER) return;
  const now = Date.now();
  if (!force && now - flagsCheckedAt < FLAGS_MAX_AGE_MS) return;
  flagsCheckedAt = now;
  for (const c of loadClasses()) {
    try {
      const reply = await classAct(c.code, 'view');
      if (reply.ok) {
        setClassBrezelbach(c.code, reply.view.brezelbach !== false);
        setClassSeasons(c.code, reply.view.seasons !== false);
        setClassStory(c.code, reply.view.story !== false);
        setClassShop(c.code, reply.view.shop !== false);
        setClassMaibaum(c.code, reply.view.maibaum ?? null);
        noteClassSubtraction(c.code, reply.view);
        void import('./questCoop').then((m) => m.noteClassCoop(c.code, reply.view), () => undefined);
        if (reply.view.me) void import('./classPresence').then((m) => m.reportPresence(c.code));
      }
      void flushClassContributions();
      void flushClassMaibaumSigns();
    } catch {
      // stiller Hintergrund-Abgleich
    }
  }
}

const HIDE_KEY = 'brett-und-blatt:klassen-ausblenden';
/** Teile, die dieses Mitglied den anderen nicht zeigen will (dieser Pass, nur weglassen). */
export function hiddenSections(): CardSection[] {
  try {
    const list = JSON.parse(window.localStorage.getItem(HIDE_KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((x): x is CardSection => (CARD_SECTIONS as readonly string[]).includes(x)) : [];
  } catch {
    return [];
  }
}
export function setSectionHidden(section: CardSection, hidden: boolean): void {
  const next = hiddenSections().filter((x) => x !== section);
  if (hidden) next.push(section);
  try {
    window.localStorage.setItem(HIDE_KEY, JSON.stringify(next));
  } catch {
    // ohne Speicher gilt die Wahl nur bis zum Schließen
  }
  updateClassCardsSoon(0);
}

/** Die eigene Klassenkarte: nur, was die Klasse erlaubt und das Mitglied nicht ausgeblendet hat. */
export function buildClassCard(allowed: Record<CardSection, boolean>): Omit<ClassCard, 'at'> {
  const hidden = hiddenSections();
  const card: Omit<ClassCard, 'at'> = {};

  const shareSections = (['stamps', 'trophies', 'favorites'] as const).filter((section) => allowed[section] && !hidden.includes(section));
  if (shareSections.length > 0) {
    const snapshot = buildSnapshot(shareSections);
    if (snapshot?.stamps && allowed.stamps && !hidden.includes('stamps')) card.stamps = snapshot.stamps;
    if (snapshot?.trophies && allowed.trophies && !hidden.includes('trophies')) {
      const counts = new Map<string, number>();
      for (const trophy of snapshot.trophies) counts.set(trophy.gameId, (counts.get(trophy.gameId) ?? 0) + 1);
      card.trophies = [...counts].map(([gameId, count]) => ({ gameId, count }));
    }
    if (snapshot?.favorites && allowed.favorites && !hidden.includes('favorites')) card.favorites = snapshot.favorites;
  }

  if (allowed.album && !hidden.includes('album')) {
    try {
      const raw = typeof window !== 'undefined' ? window.localStorage.getItem(ALBUM_KEY) : null;
      const album = sanitizeAlbum(raw ? JSON.parse(raw) : null);
      const entries = Object.entries(album).flatMap(([gameId, ch]) => {
        const count = Object.keys(ch.found ?? {}).length;
        return count > 0 ? [{ gameId, count }] : [];
      });
      if (entries.length > 0) card.album = entries;
    } catch {
      // ohne Album
    }
  }

  if (allowed.botRating && !hidden.includes('botRating')) {
    try {
      const book = loadBook();
      const allGames = new Set<string>();
      for (const games of Object.values(book.counts)) {
        for (const [id, buckets] of Object.entries(games)) {
          if (Object.keys(buckets).some((k) => k.startsWith('bots/'))) allGames.add(id);
        }
      }
      const botRatings = [...allGames].flatMap((gameId) => {
        const stats = levelStats(book, gameId);
        const games = stats.easy.played + stats.medium.played + stats.hard.played;
        const wins = stats.easy.won + stats.medium.won + stats.hard.won;
        if (games === 0) return [];
        const r = ratingOf(stats);
        return [{ gameId, games, ...(r.rating !== null ? { rating: r.rating } : {}), wins }];
      });
      if (botRatings.length > 0) card.botRating = botRatings;
    } catch {
      // ohne Bot-Wertung
    }
  }

  if (allowed.brezelbach && !hidden.includes('brezelbach') && brezelbachAllowed()) {
    try {
      const state = loadBrezelbach();
      if (totalEarned(state) > 0) card.village = villageCard(state);
    } catch {
      // ohne Dorf
    }
  }

  return card;
}

let updateCardsTimer: ReturnType<typeof setTimeout> | null = null;
const lastSentCardPerClass = new Map<string, string>();

/** Merkt sich die gesendete Karte, um doppeltes Senden zu vermeiden. */
export function markCardSent(code: string, card: Omit<ClassCard, 'at'>): void {
  lastSentCardPerClass.set(code, JSON.stringify(card));
}

/** Führt die Klassenkarte in allen bekannten Klassen nach, wenn sich der Spielstand geändert hat (#151). */
export function updateClassCardsSoon(delayMs = 1200): void {
  if (typeof window === 'undefined' || !GAME_SERVER) return;
  if (updateCardsTimer) clearTimeout(updateCardsTimer);
  updateCardsTimer = setTimeout(() => {
    updateCardsTimer = null;
    void updateClassCardsNow();
  }, delayMs);
}

export async function updateClassCardsNow(): Promise<void> {
  const classes = loadClasses();
  if (classes.length === 0) return;
  // Der Server entscheidet je Klasse, was auf die Karte darf (`sections`); das Gerät legt alles Mögliche bereit.
  const card = buildClassCard(Object.fromEntries(CARD_SECTIONS.map((section) => [section, true])) as CardSections);
  const cardKey = JSON.stringify(card);

  for (const c of classes) {
    if (lastSentCardPerClass.get(c.code) === cardKey) continue;
    try {
      const reply = await classAct(c.code, 'card', { card });
      if (reply.ok) {
        lastSentCardPerClass.set(c.code, cardKey);
      } else if (reply.status === 404) {
        forgetClass(c.code);
      }
    } catch {
      // stiller Hintergrund-Abgleich
    }
  }
}

/**
 * Nach jedem Partieende oder Fund werden die Klassenkarten aller gemerkten Klassen nachgeführt (#151).
 * Angemeldet wird beim Start der App (`main.tsx`), nicht beim Laden dieses Moduls: Sonst entsteht der
 * Importkreis passRecorder → playerPass → classes → passRecorder, und im Dev-Server bleibt die Seite leer (#361).
 */
export function startClassCardSync(onGameRecorded: (listener: () => void) => () => void): () => void {
  return onGameRecorded(() => updateClassCardsSoon());
}

/** Aktualisiert Name, Bild und Wappen bei allen Klassen, in denen man Mitglied ist (#150). */
export function updateClassesAfterProfileChange(): void {
  const classes = loadClasses();
  if (classes.length === 0) return;
  for (const item of classes) {
    void classAct(item.code, 'update').catch(() => undefined);
  }
}

/**
 * Ausweise, die die Leitung angelegt hat (`createChildPass`), tragen die Klasse nicht in der Merkliste; wer sich per Klassen-Login anmeldet, hat sie
 * erst nach dem Öffnen der Klassenseite. Darum fragt das Gerät bei den Klassen, die es vom Login kennt, mit dem eigenen Schlüssel nach
 * und merkt sich nur die, in denen dieser Pass Mitglied ist (`view.me`). Andere Profile am Gerät landen so nie in einer fremden Klasse.
 */
export async function rememberDeviceClassesOfMe(): Promise<void> {
  let device: unknown;
  try {
    device = JSON.parse(window.localStorage.getItem('brett-und-blatt:geraet-klassen') ?? '[]');
  } catch {
    return;
  }
  if (!Array.isArray(device)) return;
  const known = new Set(loadAllClassEntries().map((c) => c.code));
  for (const item of device.slice(0, 10)) {
    const code = (item as { code?: unknown })?.code;
    if (typeof code !== 'string' || known.has(code) || (item as { school?: unknown }).school === true) continue;
    const reply = await classAct(code, 'view').catch(() => null);
    if (reply?.ok && reply.view.me) rememberClass({ code, name: reply.view.name });
  }
}

let startSynced = false;
/**
 * Einmal je Sitzung nach dem Passabgleich (der die Merkliste der Klassen bringt, z. B. nach der Klassen-Anmeldung auf einem neuen Gerät):
 * Name, Bild und Wappen sowie die Klassenkarte (Stempel usw.) an alle gemerkten Klassen schicken, auch wenn die Klassenseite nicht geöffnet wird.
 * Sonst kamen Stempel und geänderte Namen erst nach dem nächsten Spiel oder Öffnen der Klassenseite an. Gesendet wird dasselbe wie sonst.
 */
export async function syncClassesOnStart(): Promise<void> {
  if (startSynced || typeof window === 'undefined' || !GAME_SERVER) return;
  startSynced = true;
  await rememberDeviceClassesOfMe();
  const classes = loadClasses();
  if (classes.length === 0) return;
  await Promise.all(classes.map((item) => classAct(item.code, 'update').catch(() => undefined)));
  await updateClassCardsNow();
}

onCrestSaved(updateClassesAfterProfileChange);
onFrameChanged(updateClassesAfterProfileChange);
