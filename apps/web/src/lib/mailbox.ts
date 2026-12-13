import { isCardMailboxId } from '@brett-und-blatt/online';
import { parseCode } from '@brett-und-blatt/ui/sync';
import { useEffect, useSyncExternalStore } from 'react';
import { BREZELBACH_KEY } from './brezelbachStore';
import { askMailbox, cardLink, MAILBOX_POLL_MS, newMailboxKey, sanitizeCardSearch, sanitizeLink, shouldSearchCard, type CardSearch, type MailboxLink } from './mailboxCore';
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
async function searchCardMailbox(force: boolean): Promise<string[] | null> {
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
  return answer.codes;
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
      if (answer.kind === 'none' || answer.kind === 'key') saveMailboxLink(null);
      else if (answer.kind === 'ok') fresh += takeCodes(answer.codes);
    }
    const fromCard = await searchCardMailbox(force);
    if (fromCard) fresh += takeCodes(fromCard);
    if (loadPending().length > 0) await retryPendingVouchers();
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
    return 'done';
  }
  const answer = await askMailbox(GAME_SERVER, link.id, 'loesen', link.key, (...args) => fetch(...args));
  if (answer.kind === 'ok' || answer.kind === 'none' || answer.kind === 'key') {
    saveMailboxLink(null);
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
