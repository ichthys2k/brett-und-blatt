import { petFigureText } from '@brett-und-blatt/engine';
import { liveStock, liveValue } from '@brett-und-blatt/brezelbach';
import { isCardMailboxId, NOTE_STAMP_ICON, type NoteStamp } from '@brett-und-blatt/online';
import { parseCode } from '@brett-und-blatt/ui/sync';
import { useEffect, useSyncExternalStore } from 'react';
import { BREZELBACH_KEY, loadBrezelbach } from './brezelbachStore';
import { deviceCounterId } from './deviceCounter';
import { featureOn, loadFeatures } from './features';
import { currentFigure } from './figureStore';
import { keepHomeNotes } from './homeNotes';
import { clearHomeSettings, keepHomeOffers, setFirstTask } from './homeQuestStore';
import { confirmHomeQuest, homeQuestPraise, homeQuestStand } from './homeQuests';
import { askMailbox, cardLink, MAILBOX_POLL_MS, newMailboxKey, reportDue, sanitizeCardSearch, sanitizeLastReport, sanitizeLink, shouldSearchCard, type CardSearch, type HomeNote, type LastReport, type MailboxAnswer, type MailboxLink } from './mailboxCore';
import { announceReward } from './rewardFx';
import { storage } from './storage';
import { passBook } from './passes';
import { GAME_SERVER } from './server';
import { keepVoucher, loadPending, retryPendingVouchers, voucherBlocker } from './vouchers';

/*
 * Backzeit-Briefkasten im Browser (Plan `docs/spiele/hausauftraege-backzeit.md`, Abschnitt 9): Verbindung des aktiven
 * Passes in `brett-und-blatt:briefkasten` (in `SCOPED_KEYS`, nur auf diesem Gerät), Abholen beim Start, beim Passwechsel,
 * wenn das Netz zurück ist, beim Zurückkehren in die App und alle fünf Minuten bei offener App. Abgeholte Codes werden
 * aufgehobene Gutscheine und laufen über den vorhandenen Weg (Tagesration, offline, Quittung).
 *
 * Briefkasten aus der Rettungskarte (Abschnitt 9.7): Hat der Pass einen Rettungscode und wurde Brezelbach schon benutzt,
 * sieht die App bei denselben Gelegenheiten höchstens alle 30 Minuten nach, ob die Eltern die Rettungskarte im
 * Familienrat gescannt haben (Briefkasten mit der aus dem Code abgeleiteten Kennung). Gibt es ihn, verbindet sie sich
 * von selbst – auf jedem Gerät dieses Passes. Stand der Suche in `brett-und-blatt:briefkasten-karte` (je Pass).
 */

export const MAILBOX_KEY = 'brett-und-blatt:briefkasten';
export const CARD_SEARCH_KEY = 'brett-und-blatt:briefkasten-karte';
/** Was zuletzt an den Briefkasten gemeldet wurde (#1575, #1576), je Pass. */
export const LAST_REPORT_KEY = 'brett-und-blatt:briefkasten-meldung';
/** Wo der Rettungscode des aktiven Passes liegt (`packages/ui/src/sync/vault.ts`); frisch gelesen, falls der Pass wechselt. */
const RESCUE_KEY = 'brett-und-blatt:farbensortierer:sicherung';

const listeners = new Set<() => void>();
let cache: { raw: string | null; link: MailboxLink | null } | null = null;

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(MAILBOX_KEY);
  } catch {
    return null;
  }
}

export function loadMailboxLink(): MailboxLink | null {
  const raw = readRaw();
  if (cache && cache.raw === raw) return cache.link;
  let link: MailboxLink | null = null;
  try {
    link = sanitizeLink(raw ? JSON.parse(raw) : null);
  } catch {
    link = null;
  }
  cache = { raw, link };
  return link;
}

function saveMailboxLink(link: MailboxLink | null): void {
  try {
    if (link) window.localStorage.setItem(MAILBOX_KEY, JSON.stringify(link));
    else window.localStorage.removeItem(MAILBOX_KEY);
  } catch {
    // Speicher gesperrt: dann eben ohne Briefkasten.
  }
  cache = null;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === MAILBOX_KEY) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

/** Verbindung des aktiven Passes mit einem Briefkasten (oder `null`). */
export function useMailboxLink(): MailboxLink | null {
  return useSyncExternalStore(subscribe, loadMailboxLink, () => null);
}

export type ConnectOutcome = { kind: 'connected' | 'already' | 'bound' | 'offline' | 'off' | 'rate' | 'guest' | 'class' | 'other' };

/**
 * Verbindet den aktiven Pass mit einem Briefkasten. `already`: dieser Pass ist schon mit genau diesem verbunden;
 * `other`: dieser Pass ist schon mit einem anderen verbunden (erst lösen); `bound`: ein anderes Gerät war schneller.
 */
export async function connectMailbox(id: string): Promise<ConnectOutcome> {
  const blocker = voucherBlocker();
  if (blocker) return { kind: blocker };
  const current = loadMailboxLink();
  if (current && current.id !== id) return { kind: 'other' };
  const key = current?.key ?? newMailboxKey();
  const answer = await askMailbox(GAME_SERVER, id, 'binden', key, (...args) => fetch(...args));
  if (answer.kind === 'ok') {
    saveMailboxLink({ id, key, since: current?.since ?? Date.now() });
    void collectMailbox();
    return { kind: current ? 'already' : 'connected' };
  }
  if (answer.kind === 'bound' || answer.kind === 'off' || answer.kind === 'rate') return { kind: answer.kind };
  return { kind: 'offline' };
}

let collecting: Promise<number> | null = null;

function loadCardSearch(): CardSearch {
  try {
    return sanitizeCardSearch(JSON.parse(window.localStorage.getItem(CARD_SEARCH_KEY) ?? 'null'));
  } catch {
    return sanitizeCardSearch(null);
  }
}

function saveCardSearch(search: CardSearch): void {
  try {
    window.localStorage.setItem(CARD_SEARCH_KEY, JSON.stringify(search));
  } catch {
    // ohne Speicher sucht die App eben beim nächsten Mal wieder
  }
}

/** Rettungscode des aktiven Passes, wenn Brezelbach schon benutzt wurde (sonst sucht die App keinen Briefkasten). */
function rescueCodeForCard(): string | null {
  try {
    if (window.localStorage.getItem(BREZELBACH_KEY) === null) return null;
    const raw = JSON.parse(window.localStorage.getItem(RESCUE_KEY) ?? 'null') as { code?: unknown } | null;
    return typeof raw?.code === 'string' ? parseCode(raw.code) : null;
  } catch {
    return null;
  }
}

/** Legt abgeholte Codes zu den aufgehobenen Gutscheinen; gibt die Zahl der neuen zurück. */
function takeCodes(codes: readonly string[]): number {
  const known = new Set(loadPending().map((e) => e.id));
  let fresh = 0;
  for (const code of codes) {
    const entry = keepVoucher(code, true);
    if (entry && !known.has(entry.id)) fresh++;
  }
  return fresh;
}

/**
 * Sieht nach, ob es den Briefkasten aus der Rettungskarte gibt (`force`: ohne die 30-Minuten-Pause). Gibt es ihn, wird er
 * die Verbindung dieses Passes; ein bisheriger Briefkasten mit Zufallskennung wird dabei geleert und gelöst (Home
 * Assistant wirft dann ohnehin in den neuen ein). Gibt die abgeholten Codes zurück oder `null`.
 */
async function searchCardMailbox(force: boolean): Promise<Extract<MailboxAnswer, { kind: 'ok' }> | null> {
  const code = rescueCodeForCard();
  if (!code) return null;
  const now = Date.now();
  const card = await cardLink(code, now);
  const current = loadMailboxLink();
  if (current?.id === card.id) return null;
  const search = loadCardSearch();
  if (search.off === card.id || (!force && !shouldSearchCard(search, card.id, now))) return null;
  const answer = await askMailbox(GAME_SERVER, card.id, 'abholen', card.key, (...args) => fetch(...args));
  if (answer.kind === 'offline' || answer.kind === 'rate' || answer.kind === 'off') return null;
  saveCardSearch({ ...search, id: card.id, checked: now });
  if (answer.kind !== 'ok') return null;
  if (current && !isCardMailboxId(current.id)) await askMailbox(GAME_SERVER, current.id, 'loesen', current.key, (...args) => fetch(...args));
  saveMailboxLink(card);
  return answer;
}

/**
 * Lob von zu Hause (#1578): neue Lobe im Pass ablegen, mit dem Passtier als Boten zeigen und erst danach beim Server
 * quittieren (dann löscht er sie). Klappt das Speichern nicht, bleiben sie beim Server und kommen beim nächsten Mal wieder.
 */
async function takeNotes(link: MailboxLink, notes: readonly HomeNote[]): Promise<void> {
  if (!notes.length) return;
  const { fresh, saved } = keepHomeNotes(notes);
  for (const note of fresh) announceNote(note);
  if (saved) await askMailbox(GAME_SERVER, link.id, 'quittieren', link.key, (...args) => fetch(...args), { lob: notes.map((n) => n.id) });
}

/**
 * Quests von zu Hause, Bestätigungen und Elternschalter (Q3, #1655): Angebote ablegen, Bestätigungen anwenden (das Lob zum Abschluss
 * ist das vorhandene Lob von zu Hause), den Schalter übernehmen; erst danach quittieren (dann löscht der Briefkasten sie).
 */
async function takeHome(link: MailboxLink, got: Pick<Extract<MailboxAnswer, { kind: 'ok' }>, 'quests' | 'confirmed' | 'settings'>): Promise<void> {
  if (got.settings.firstTask !== undefined) setFirstTask(got.settings.firstTask);
  const { ack } = keepHomeOffers(got.quests);
  for (const id of got.confirmed) {
    if (confirmHomeQuest(id) !== 'done') continue;
    const praise = homeQuestPraise(id);
    if (!praise) continue;
    const { fresh } = keepHomeNotes([praise]);
    for (const note of fresh) announceNote(note);
  }
  if (ack.length || got.confirmed.length) await askMailbox(GAME_SERVER, link.id, 'quittieren', link.key, (...args) => fetch(...args), { ...(ack.length ? { quests: ack } : {}), ...(got.confirmed.length ? { bestaetigt: got.confirmed } : {}) });
}

function announceNote(note: HomeNote): void {
  try {
    const stamp = note.stamp ? NOTE_STAMP_ICON[note.stamp as NoteStamp] : undefined;
    announceReward({ kind: 'praise', pretzels: 0, title: 'Lob von zu Hause!', ...(note.text ? { detail: note.text } : {}), ...(stamp ? { stamp } : {}), ...messenger() });
  } catch {
    // Der Effekt ist Zugabe; das Lob steht ohnehin im Pass.
  }
}

/** Passbild als Bote (#1577), wenn der Pass eines hat. */
export function messenger(): { messenger?: string } {
  const avatar = storage.loadProfile()?.avatar;
  return avatar ? { messenger: avatar } : {};
}

/** Aussehen des Tierbegleiters als Text (nur das Tier, nichts vom Kind); `null` ohne Begleiter oder bei Fehlern. */
function petLook(): string | null {
  try {
    return petFigureText(currentFigure());
  } catch {
    return null;
  }
}

function loadLastReport(): LastReport | null {
  try {
    return sanitizeLastReport(JSON.parse(window.localStorage.getItem(LAST_REPORT_KEY) ?? 'null'));
  } catch {
    return null;
  }
}

/**
 * Passbild, Aussehen des Tierbegleiters und Dorfstand an den verbundenen Briefkasten melden (#1575, #1576), damit der Familienbildschirm das Passtier und
 * den Stand zeigen kann. Nur mit dem Schalter `briefkasten-pass` (Datenschutz-Freigabe), gedrosselt über `reportDue`.
 */
async function reportToMailbox(link: MailboxLink): Promise<void> {
  await loadFeatures();
  if (!featureOn('briefkasten-pass')) return;
  const now = Date.now();
  let pretzels: number | null = null;
  let perMinute: number | null = null;
  try {
    if (window.localStorage.getItem(BREZELBACH_KEY) !== null) {
      const stock = liveStock(loadBrezelbach(), deviceCounterId(), now);
      pretzels = Math.max(0, liveValue(stock, now));
      perMinute = Math.max(0, stock.rate * 60);
    }
  } catch {
    pretzels = perMinute = null;
  }
  const due = reportDue(loadLastReport(), link.id, { avatar: storage.loadProfile()?.avatar ?? null, figure: petLook(), pretzels, perMinute, stand: homeQuestStand() }, now);
  if (!due) return;
  const answer = await askMailbox(GAME_SERVER, link.id, 'melden', link.key, (...args) => fetch(...args), due);
  if (answer.kind !== 'ok') return;
  try {
    const last: LastReport = { box: link.id, at: now, ...(due.bild ? { avatar: due.bild } : {}), ...(due.figur ? { figure: due.figur } : {}), ...(due.dorf ? { pretzels: due.dorf.brezeln, perMinute: due.dorf.proMinute } : {}), ...(due.stand ? { stand: due.stand } : {}) };
    window.localStorage.setItem(LAST_REPORT_KEY, JSON.stringify(last));
  } catch {
    // dann eben beim nächsten Mal noch einmal
  }
}

/**
 * Holt den Briefkasten ab und legt neue Codes zu den aufgehobenen Gutscheinen; danach werden alle aufgehobenen
 * eingelöst. Gibt die Zahl der neuen Codes zurück. Ist der Briefkasten weg (gelöst, verfallen) oder gehört einem
 * anderen Gerät, wird die Verbindung hier vergessen. Dazu, falls fällig, die Suche nach dem Briefkasten aus der
 * Rettungskarte (`force`: sofort, etwa bei „Jetzt nachsehen“).
 */
export function collectMailbox(force = false): Promise<number> {
  if (collecting) return collecting;
  collecting = (async () => {
    if (voucherBlocker()) return 0;
    let fresh = 0;
    const link = loadMailboxLink();
    if (link) {
      const answer = await askMailbox(GAME_SERVER, link.id, 'abholen', link.key, (...args) => fetch(...args));
      if (answer.kind === 'none' || answer.kind === 'key') {
        saveMailboxLink(null);
        clearHomeSettings();
      } else if (answer.kind === 'ok') {
        fresh += takeCodes(answer.codes);
        await takeNotes(link, answer.notes);
        await takeHome(link, answer);
      }
    }
    const fromCard = await searchCardMailbox(force);
    if (fromCard) {
      fresh += takeCodes(fromCard.codes);
      const card = loadMailboxLink();
      if (card) {
        await takeNotes(card, fromCard.notes);
        await takeHome(card, fromCard);
      }
    }
    if (loadPending().length > 0) await retryPendingVouchers();
    const current = loadMailboxLink();
    if (current) await reportToMailbox(current);
    return fresh;
  })().finally(() => {
    collecting = null;
  });
  return collecting;
}

/**
 * Löst die Verbindung: erst noch einmal abholen (damit nichts verloren geht), dann den Briefkasten beim Server löschen.
 * Beim Briefkasten aus der Rettungskarte hört nur dieses Gerät auf abzuholen; der Briefkasten bleibt für die anderen
 * Geräte des Passes (abschalten können ihn die Eltern im Familienrat). `offline`: ging gerade nicht, die Verbindung bleibt.
 */
export async function disconnectMailbox(): Promise<'done' | 'offline'> {
  const link = loadMailboxLink();
  if (!link) return 'done';
  await collectMailbox();
  if (isCardMailboxId(link.id)) {
    saveCardSearch({ ...loadCardSearch(), id: link.id, checked: Date.now(), off: link.id });
    saveMailboxLink(null);
    clearHomeSettings();
    return 'done';
  }
  const answer = await askMailbox(GAME_SERVER, link.id, 'loesen', link.key, (...args) => fetch(...args));
  if (answer.kind === 'ok' || answer.kind === 'none' || answer.kind === 'key' || answer.kind === 'off') {
    saveMailboxLink(null);
    clearHomeSettings();
    return 'done';
  }
  return 'offline';
}

/** Hat dieses Gerät das Abholen aus dem Briefkasten der Rettungskarte abgeschaltet? Dann kann es wieder einschalten. */
export function cardMailboxPaused(): boolean {
  return loadCardSearch().off !== undefined;
}

/** Schaltet das Abholen aus dem Briefkasten der Rettungskarte wieder ein und sieht sofort nach. */
export function resumeCardMailbox(): Promise<number> {
  const { off: _off, ...rest } = loadCardSearch();
  saveCardSearch({ ...rest, checked: 0 });
  return collectMailbox(true);
}

/** Alles, was im Hintergrund wartet: aufgehobene Gutscheine einlösen und den Briefkasten abholen. */
function runBackground(): void {
  void collectMailbox();
}

/**
 * Für `App`: beim Start, beim Passwechsel, wenn das Netz zurück ist, beim Zurückkehren in die App und alle fünf Minuten
 * bei sichtbarer App den Briefkasten abholen und aufgehobene Gutscheine einlösen.
 */
export function useBackzeitWatch(): void {
  const passId = passBook.activeId();
  useEffect(() => {
    runBackground();
    const onVisible = () => {
      if (document.visibilityState === 'visible') runBackground();
    };
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void collectMailbox();
    }, MAILBOX_POLL_MS);
    window.addEventListener('online', runBackground);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('online', runBackground);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [passId]);
}
