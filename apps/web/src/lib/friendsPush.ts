/*
 * Mitteilung bei Freundes-Einladungen (#2383), Browser-Seite; Schalter `freunde-mitteilung`. Zustimmung je Gerät
 * (Standard aus), eigene Zustimmung neben den übrigen Hinweisen. Der Server bekommt nur das Push-Abo unter einer
 * Kennung je Freundschaft, die nur die beiden ableiten können (`rings` in `friends-crypto.ts`).
 */
import { useSyncExternalStore } from 'react';
import { featureOn, knownCodes, loadFeatures } from './features';
import type { Friend } from './friendsCore';
import { friendKeys } from './friendsCrypto';
import { deviceSubscription, loadPushWish, requestSubscription, type EnableResult } from './push';
import { GAME_SERVER } from './server';

export const FRIEND_PUSH_KEY = 'brett-und-blatt:freunde-mitteilung';
/** `abmelden`: ausgeschaltet, der Server hat es aber noch nicht erfahren (ohne Netz). */
type Wish = 'an' | 'abmelden' | null;

/** An, global oder über die eigene Testliste für eine der eigenen Klassen bzw. Schulen. */
const ringOn = () => featureOn('freunde-mitteilung', ...knownCodes());
/** Für die Testliste: nur die Codes, die darauf stehen; ist der Schalter global an, geht keiner mit. */
const testCodes = () => {
  if (featureOn('freunde-mitteilung')) return {};
  return { codes: knownCodes().filter((code) => featureOn('freunde-mitteilung', code)) };
};

const listeners = new Set<() => void>();
export function friendPushWish(): Wish {
  try {
    const value = window.localStorage.getItem(FRIEND_PUSH_KEY);
    return value === 'an' || value === 'abmelden' ? value : null;
  } catch {
    return null;
  }
}
function saveWish(wish: Wish): void {
  try {
    if (wish) window.localStorage.setItem(FRIEND_PUSH_KEY, wish);
    else window.localStorage.removeItem(FRIEND_PUSH_KEY);
  } catch {
    // Speicher gesperrt.
  }
  listeners.forEach((fn) => fn());
}
export const useFriendPush = (): boolean =>
  useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    () => friendPushWish() === 'an',
  );

async function call(slot: string, method: 'PUT' | 'DELETE' | 'POST', body?: unknown): Promise<boolean> {
  if (!GAME_SERVER) return false;
  try {
    const response = await fetch(`${GAME_SERVER}/freunde/klingel/${slot}`, { method, headers: { 'Content-Type': 'application/json' }, ...(body && Object.keys(body).length > 0 ? { body: JSON.stringify(body) } : {}) });
    return response.ok;
  } catch {
    return false;
  }
}

const ownRing = async (f: Friend) => (await friendKeys(f.secret)).rings[f.side];

/** Abo bei allen Freunden melden bzw. eine offene Abmeldung nachholen; entfernte Freunde werden abgemeldet. */
export async function syncFriendPush(friends: readonly Friend[]): Promise<boolean> {
  const wish = friendPushWish();
  if (!wish) return false;
  if (wish === 'abmelden') return disableFriendPush(friends);
  await loadFeatures();
  await Promise.all(friends.filter((f) => f.deleted).map(forgetRing));
  if (!ringOn()) return false;
  const message = await deviceSubscription();
  if (!message) return false;
  const sent = await Promise.all(friends.filter((f) => !f.deleted).map(async (f) => call(await ownRing(f), 'PUT', { subscription: message.subscription, ...testCodes() })));
  return sent.every(Boolean);
}

/** Einschalten – **nur aus einem Knopfdruck aufrufen** (Berechtigungsfrage). */
export async function enableFriendPush(friends: readonly Friend[]): Promise<EnableResult> {
  await loadFeatures();
  if (!ringOn()) return { ok: false, reason: 'unavailable' };
  const result = await requestSubscription();
  if (!result.ok) return result;
  saveWish('an');
  return (await syncFriendPush(friends)) ? result : { ok: false, reason: 'error' };
}

/** Ausschalten: nur die Abos dieses Geräts löschen. Das Abo im Browser endet nur, wenn es niemand sonst braucht. */
export async function disableFriendPush(friends: readonly Friend[]): Promise<boolean> {
  saveWish('abmelden');
  let subscription: PushSubscription | null = null;
  try {
    subscription = (await (await navigator.serviceWorker?.ready)?.pushManager.getSubscription()) ?? null;
  } catch {
    // Ohne Service Worker gibt es auch kein Abo.
  }
  if (subscription) {
    const { endpoint } = subscription;
    const gone = await Promise.all(friends.map(async (f) => call(await ownRing(f), 'DELETE', { endpoint })));
    if (!gone.every(Boolean)) return false;
    if (!loadPushWish()) await subscription.unsubscribe().catch(() => false);
  }
  saveWish(null);
  return true;
}

/** Freund entfernt: alle eigenen Abos zu dieser Freundschaft löschen (auch die anderer Geräte). */
export async function forgetRing(friend: Friend): Promise<void> {
  await loadFeatures();
  if (friendPushWish() || ringOn()) await call(await ownRing(friend), 'DELETE');
}

/** Beim Einladen: dem Freund eine Mitteilung schicken lassen (ohne Inhalt; der Server sagt nicht, ob er eine bekommt). */
export async function ringFriend(friend: Friend): Promise<void> {
  await loadFeatures();
  if (!ringOn()) return;
  await call((await friendKeys(friend.secret)).rings[friend.side === 'a' ? 'b' : 'a'], 'POST', testCodes());
}
