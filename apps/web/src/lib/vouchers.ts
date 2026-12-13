import { formatDuration, type Reward } from '@brett-und-blatt/brezelbach';
import { parseRedeemCode } from '@brett-und-blatt/online';
import { useEffect, useSyncExternalStore } from 'react';
import { loadBrezelbach, updateBrezelbach } from './brezelbachStore';
import { brezelbachAllowed } from './classFlags';
import { deviceCounterId } from './deviceCounter';
import { passBook } from './passes';
import { passSyncSoon } from './playerPass';
import { announceReward } from './rewardFx';
import { GAME_SERVER } from './server';
import { addPending, newClaim, redeemVoucher, removePending, sanitizePending, type PendingVoucher, type VoucherOutcome } from './voucherCore';

/*
 * Backzeit-Gutscheine im Browser (Plan `docs/spiele/hausauftraege-backzeit.md`): wartende Gutscheine des aktiven Passes
 * in `brett-und-blatt:gutscheine` (in `SCOPED_KEYS`, nur auf diesem Gerät), Einlösen über den Spieleserver, Buchung
 * in Brezelbach. Die Logik liegt in `voucherCore.ts`.
 */

export const VOUCHERS_KEY = 'brett-und-blatt:gutscheine';

const listeners = new Set<() => void>();
let cache: { raw: string | null; list: PendingVoucher[] } | null = null;

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(VOUCHERS_KEY);
  } catch {
    return null;
  }
}

export function loadPending(): PendingVoucher[] {
  const raw = readRaw();
  if (cache && cache.raw === raw) return cache.list;
  let list: PendingVoucher[] = [];
  try {
    list = sanitizePending(raw ? JSON.parse(raw) : null);
  } catch {
    list = [];
  }
  cache = { raw, list };
  return list;
}

function savePending(list: PendingVoucher[]): void {
  try {
    if (list.length === 0) window.localStorage.removeItem(VOUCHERS_KEY);
    else window.localStorage.setItem(VOUCHERS_KEY, JSON.stringify(list));
  } catch {
    // Speicher gesperrt: der Gutschein bleibt nur bis zum Neuladen.
  }
  cache = null;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === VOUCHERS_KEY) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

/** Wartende Gutscheine des aktiven Passes (für die Oberfläche). */
export function usePendingVouchers(): PendingVoucher[] {
  return useSyncExternalStore(subscribe, loadPending, () => []);
}

/** Darf dieser Pass gerade Gutscheine einlösen? `null` = ja, sonst der Grund. */
export function voucherBlocker(): 'guest' | 'class' | null {
  if (passBook.activeIsGuest()) return 'guest';
  if (!brezelbachAllowed()) return 'class';
  return null;
}

/** Legt einen gelesenen Code in die Liste der wartenden Gutscheine. `null`, wenn es kein Gutschein-Code ist. */
export function keepVoucher(input: string): PendingVoucher | null {
  const code = parseRedeemCode(input);
  if (!code) return null;
  const { list, entry } = addPending(loadPending(), code, newClaim(), Date.now());
  savePending(list);
  return entry;
}

/** Zeigt die Gutschrift groß an (wie nach einer Partie). */
function announceVoucher(reward: Reward): void {
  try {
    announceReward({ kind: 'bake', pretzels: reward.pretzels, title: 'Gutschein eingelöst!', detail: `${formatDuration(reward.seconds)} Backzeit für deine Hausaufgaben zu Hause` });
  } catch {
    // Der Effekt ist Zugabe.
  }
}

let running: Promise<unknown> = Promise.resolve();

/** Löst einen wartenden Gutschein ein (nacheinander, nie zwei zugleich). */
export function redeemPending(entry: PendingVoucher): Promise<VoucherOutcome | { kind: 'guest' | 'class'; keep: true }> {
  const job = running.then(async () => {
    const blocker = voucherBlocker();
    if (blocker) return { kind: blocker, keep: true as const };
    const outcome = await redeemVoucher(entry, { server: GAME_SERVER, fetch: (...args) => fetch(...args), now: Date.now, load: loadBrezelbach, update: (change) => void updateBrezelbach(change), deviceId: deviceCounterId() });
    if (!outcome.keep) savePending(removePending(loadPending(), entry.id));
    if (outcome.kind === 'booked') {
      announceVoucher(outcome.reward);
      passSyncSoon();
    }
    return outcome;
  });
  running = job.catch(() => undefined);
  return job;
}

/** Versucht alle wartenden Gutscheine; hört bei fehlendem Netz oder abgeschaltetem Server auf. */
export async function retryPendingVouchers(): Promise<void> {
  for (const entry of loadPending()) {
    const outcome = await redeemPending(entry);
    if (outcome.kind === 'offline' || outcome.kind === 'off' || outcome.kind === 'rate' || outcome.kind === 'guest' || outcome.kind === 'class') return;
  }
}

/** Beim Start und sobald das Netz zurück ist: wartende Gutscheine einlösen. Gibt das Abmelden zurück. */
export function watchPendingVouchers(): () => void {
  const run = () => {
    if (loadPending().length > 0) void retryPendingVouchers();
  };
  run();
  window.addEventListener('online', run);
  return () => window.removeEventListener('online', run);
}

/** Für `App`: wartende Gutscheine im Hintergrund einlösen (beim Start, beim Passwechsel und wenn das Netz zurück ist). */
export function usePendingVoucherWatch(): void {
  const passId = passBook.activeId();
  useEffect(() => watchPendingVouchers(), [passId]);
}
