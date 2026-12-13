import { useEffect, useSyncExternalStore } from 'react';
import { askMailbox, MAILBOX_POLL_MS, newMailboxKey, sanitizeLink, type MailboxLink } from './mailboxCore';
import { passBook } from './passes';
import { GAME_SERVER } from './server';
import { keepVoucher, loadPending, retryPendingVouchers, voucherBlocker } from './vouchers';

/*
 * Backzeit-Briefkasten im Browser (Plan `docs/spiele/hausauftraege-backzeit.md`, Abschnitt 9): Verbindung des aktiven
 * Passes in `brett-und-blatt:briefkasten` (in `SCOPED_KEYS`, nur auf diesem Gerät), Abholen beim Start, beim Passwechsel,
 * wenn das Netz zurück ist, beim Zurückkehren in die App und alle fünf Minuten bei offener App. Abgeholte Codes werden
 * aufgehobene Gutscheine und laufen über den vorhandenen Weg (Tagesration, offline, Quittung).
 */

export const MAILBOX_KEY = 'brett-und-blatt:briefkasten';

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

/**
 * Holt den Briefkasten ab und legt neue Codes zu den aufgehobenen Gutscheinen; danach werden alle aufgehobenen
 * eingelöst. Gibt die Zahl der neuen Codes zurück. Ist der Briefkasten weg (gelöst, verfallen) oder gehört einem
 * anderen Gerät, wird die Verbindung hier vergessen.
 */
export function collectMailbox(): Promise<number> {
  if (collecting) return collecting;
  collecting = (async () => {
    const link = loadMailboxLink();
    if (!link || voucherBlocker()) return 0;
    const answer = await askMailbox(GAME_SERVER, link.id, 'abholen', link.key, (...args) => fetch(...args));
    if (answer.kind === 'none' || answer.kind === 'key') {
      saveMailboxLink(null);
      return 0;
    }
    if (answer.kind !== 'ok') return 0;
    const known = new Set(loadPending().map((e) => e.id));
    let fresh = 0;
    for (const code of answer.codes) {
      const entry = keepVoucher(code, true);
      if (entry && !known.has(entry.id)) fresh++;
    }
    if (loadPending().length > 0) await retryPendingVouchers();
    return fresh;
  })().finally(() => {
    collecting = null;
  });
  return collecting;
}

/**
 * Löst die Verbindung: erst noch einmal abholen (damit nichts verloren geht), dann den Briefkasten beim Server löschen.
 * `offline`: ging gerade nicht, die Verbindung bleibt.
 */
export async function disconnectMailbox(): Promise<'done' | 'offline'> {
  const link = loadMailboxLink();
  if (!link) return 'done';
  await collectMailbox();
  const answer = await askMailbox(GAME_SERVER, link.id, 'loesen', link.key, (...args) => fetch(...args));
  if (answer.kind === 'ok' || answer.kind === 'none' || answer.kind === 'key') {
    saveMailboxLink(null);
    return 'done';
  }
  return 'offline';
}

/** Alles, was im Hintergrund wartet: aufgehobene Gutscheine einlösen und den Briefkasten abholen. */
function runBackground(): void {
  if (loadMailboxLink()) void collectMailbox();
  else if (loadPending().length > 0) void retryPendingVouchers();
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
      if (document.visibilityState === 'visible' && loadMailboxLink()) void collectMailbox();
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
