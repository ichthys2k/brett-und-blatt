import { formatDuration, type Reward } from '@brett-und-blatt/brezelbach';
import { parseRedeemCode } from '@brett-und-blatt/online';
import { useSyncExternalStore } from 'react';
import { loadBrezelbach, updateBrezelbach } from './brezelbachStore';
import { recordMissionReward } from './missionRewards';
import { brezelbachAllowed } from './classFlags';
import { deviceCounterId } from './deviceCounter';
import { passBook } from './passes';
import { passSyncSoon } from './playerPass';
import { announceReward } from './rewardFx';
import { GAME_SERVER } from './server';
import { storage } from './storage';
import { addPending, askServer, newClaim, redeemVoucher, removePending, sanitizePending, type PendingVoucher, type VoucherOutcome } from './voucherCore';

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

/**
 * Legt einen gelesenen Code in die Liste der wartenden Gutscheine (`box`: aus dem Briefkasten von zu Hause).
 * `null`, wenn es kein Gutschein-Code ist.
 */
export function keepVoucher(input: string, box = false): PendingVoucher | null {
  const code = parseRedeemCode(input);
  if (!code) return null;
  const before = loadPending();
  const { list, entry } = addPending(before, code, newClaim(), Date.now(), box);
  if (list.length === before.length && before.some((e) => e.id === entry.id)) return entry;
  savePending(list);
  return entry;
}

/** Zeigt die Gutschrift groß an (wie nach einer Partie). */
function announceVoucher(reward: Reward, box = false): void {
  try {
    // Aus dem Briefkasten bringt das Passtier die Karte als Bote (#1577).
    const avatar = box ? storage.loadProfile()?.avatar : undefined;
    announceReward({ kind: 'bake', pretzels: reward.pretzels, title: 'Gutschein eingelöst!', detail: `${formatDuration(reward.seconds)} Backzeit für deine Hausaufgaben zu Hause`, ...(avatar ? { messenger: avatar } : {}) });
  } catch {
    // Der Effekt ist Zugabe.
  }
}

let running: Promise<unknown> = Promise.resolve();

/**
 * Löst einen wartenden Gutschein ein (nacheinander, nie zwei zugleich). `foreground`: das Kind hat gerade selbst
 * „Einlösen“ getippt – dann fliegen die Brezeln sofort. Sonst (Hintergrund, Briefkasten) wartet die Belohnung als
 * „ungesehen“, bis das Kind sie in Brezelbach einsammelt.
 */
export function redeemPending(entry: PendingVoucher, foreground = false): Promise<VoucherOutcome | { kind: 'guest' | 'class'; keep: true }> {
  const job = running.then(async () => {
    const blocker = voucherBlocker();
    if (blocker) return { kind: blocker, keep: true as const };
    const outcome = await redeemVoucher(entry, { server: GAME_SERVER, fetch: (...args) => fetch(...args), now: Date.now, load: loadBrezelbach, update: (change) => void updateBrezelbach(change), deviceId: deviceCounterId() });
    if (!outcome.keep) savePending(removePending(loadPending(), entry.id));
    if (outcome.kind === 'booked') {
      recordMissionReward({ id: entry.id, minutes: entry.minutes, pretzels: outcome.reward.pretzels, at: Date.now(), ...(entry.box ? { box: true as const } : {}), seen: foreground });
      if (foreground) announceVoucher(outcome.reward, entry.box === true);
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

/** Wertmarken im Beutel (Stufe → Anzahl), für den Laden. */
export function tokenCounts(list: readonly PendingVoucher[]): Record<1 | 2 | 3, number> {
  const out = { 1: 0, 2: 0, 3: 0 };
  for (const entry of list) if (entry.tier) out[entry.tier]++;
  return out;
}

/**
 * Löst eine Wertmarke der Stufe `tier` beim Server ein (genau einmal) und nimmt sie aus dem Beutel.
 * `true`, wenn der Server zugesagt hat; dann darf der Laden das Teil freigeben. Ohne Netz bleibt sie im Beutel.
 */
export async function spendToken(tier: 1 | 2 | 3): Promise<boolean> {
  const job = running.then(async () => {
    for (const entry of loadPending()) {
      if (entry.tier !== tier) continue;
      const answer = await askServer(GAME_SERVER, entry, (...args) => fetch(...args));
      if (answer.kind === 'ok') {
        savePending(removePending(loadPending(), entry.id));
        return true;
      }
      if (answer.kind === 'used' || answer.kind === 'invalid') {
        savePending(removePending(loadPending(), entry.id));
        continue;
      }
      return false;
    }
    return false;
  });
  running = job.catch(() => undefined);
  return job;
}
