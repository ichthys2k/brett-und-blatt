import { useSyncExternalStore } from 'react';

/*
 * Belohnungen für Missionen (Hausaufträge, Plan `docs/spiele/hausauftraege-backzeit.md`, Abschnitt 9): Jeder eingelöste
 * Backzeit-Gutschein kommt in eine kleine Liste des Passes (`brett-und-blatt:missionsbelohnungen`, in `SCOPED_KEYS`, nur auf
 * diesem Gerät). Was im Hintergrund gebucht wurde (Briefkasten, aufgehobene Gutscheine), ist „ungesehen“: Brezelbach zeigt
 * es groß an, bis das Kind es einsammelt (`MissionRewards.tsx`), und der Meldungsstapel weist außerhalb des Dorfs darauf hin.
 */

export const MISSION_REWARDS_KEY = 'brett-und-blatt:missionsbelohnungen';
/**
 * Bis 13.12.2026 lag die Liste versehentlich unter `brett-und-blatt:belohnungen` – dem Schalter „Belohnungen nicht
 * anzeigen“ (`rewards.ts`), der im Block `einstellungen` mit dem Pass reist. Eine dort liegende Liste wird einmal übernommen.
 */
const OLD_KEY = 'brett-und-blatt:belohnungen';
/** So viele Einträge behält die Liste. */
export const MISSION_REWARDS_MAX = 20;

export interface MissionReward {
  /** Kennung des Gutscheins. */
  id: string;
  /** Minuten Backzeit laut Gutschein. */
  minutes: number;
  /** Gutgeschriebene Brezeln. */
  pretzels: number;
  /** Zeitpunkt der Buchung (ms). */
  at: number;
  /** Kam aus dem Briefkasten (sonst: gescannter Gutschein). */
  box?: true;
  /** Hat das Kind die Belohnung schon gesehen (eingesammelt)? */
  seen: boolean;
}

/** Liest die gespeicherte Liste; Kaputtes fällt heraus. Rein. */
export function sanitizeMissionRewards(raw: unknown): MissionReward[] {
  if (!Array.isArray(raw)) return [];
  const out: MissionReward[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const e = item as Partial<MissionReward>;
    if (typeof e.id !== 'string' || !/^[0-9a-f]{16}$/.test(e.id) || out.some((o) => o.id === e.id)) continue;
    const minutes = Number(e.minutes);
    const pretzels = Number(e.pretzels);
    const at = Number(e.at);
    if (!Number.isFinite(minutes) || !Number.isFinite(pretzels) || !Number.isFinite(at)) continue;
    out.push({ id: e.id, minutes, pretzels: Math.max(0, pretzels), at, ...(e.box === true ? { box: true as const } : {}), seen: e.seen === true });
  }
  return out.slice(-MISSION_REWARDS_MAX);
}

/** Nimmt eine Belohnung auf (eine Kennung nur einmal). Rein. */
export function addMissionReward(list: readonly MissionReward[], entry: MissionReward): MissionReward[] {
  if (list.some((e) => e.id === entry.id)) return [...list];
  return [...list, entry].slice(-MISSION_REWARDS_MAX);
}

/** Markiert Belohnungen als gesehen. Rein. */
export function markMissionRewardsSeen(list: readonly MissionReward[], ids: readonly string[]): MissionReward[] {
  return list.map((e) => (ids.includes(e.id) ? { ...e, seen: true } : e));
}

/** Noch nicht gesehene Belohnungen und ihre Summen. Rein. */
export function unseenSummary(list: readonly MissionReward[]): { ids: string[]; minutes: number; pretzels: number; count: number } {
  const unseen = list.filter((e) => !e.seen);
  return { ids: unseen.map((e) => e.id), minutes: unseen.reduce((sum, e) => sum + e.minutes, 0), pretzels: unseen.reduce((sum, e) => sum + e.pretzels, 0), count: unseen.length };
}

// ---- Speicher im Browser ----

const listeners = new Set<() => void>();
let cache: { raw: string | null; list: MissionReward[] } | null = null;

function readRaw(): string | null {
  try {
    const old = window.localStorage.getItem(OLD_KEY);
    if (old?.startsWith('[')) {
      if (window.localStorage.getItem(MISSION_REWARDS_KEY) === null) window.localStorage.setItem(MISSION_REWARDS_KEY, old);
      window.localStorage.removeItem(OLD_KEY);
    }
    return window.localStorage.getItem(MISSION_REWARDS_KEY);
  } catch {
    return null;
  }
}

export function loadMissionRewards(): MissionReward[] {
  const raw = readRaw();
  if (cache && cache.raw === raw) return cache.list;
  let list: MissionReward[] = [];
  try {
    list = sanitizeMissionRewards(raw ? JSON.parse(raw) : null);
  } catch {
    list = [];
  }
  cache = { raw, list };
  return list;
}

function saveMissionRewards(list: MissionReward[]): void {
  try {
    window.localStorage.setItem(MISSION_REWARDS_KEY, JSON.stringify(list));
  } catch {
    // Speicher gesperrt: die Liste ist Zugabe, die Backzeit ist trotzdem gebucht.
  }
  cache = null;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === MISSION_REWARDS_KEY) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function useMissionRewards(): MissionReward[] {
  return useSyncExternalStore(subscribe, loadMissionRewards, () => []);
}

export function recordMissionReward(entry: MissionReward): void {
  saveMissionRewards(addMissionReward(loadMissionRewards(), entry));
}

export function seeMissionRewards(ids: readonly string[]): void {
  if (ids.length) saveMissionRewards(markMissionRewardsSeen(loadMissionRewards(), ids));
}
