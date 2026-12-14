/*
 * Belohnungs-Effekt (Cornelius, 28.11.2026): Verdiente Brezeln erscheinen groß in der Mitte des Bildschirms und fliegen dann
 * in die Kopfzeile zum Vorrat; ein erfüllter Auftrag des Ausrufers bekommt eine eigene, deutlichere Karte. Dieses Modul
 * ist nur der Speicher dazu: eine Warteschlange von Karten und die Brezeln, die der Zähler in der Kopfzeile noch zurückhält,
 * bis sie „angekommen“ sind (`heldPretzels`), damit die Zahl erst beim Eintreffen wächst. Gezeichnet wird in
 * `console/RewardFx.tsx`. Ohne Bildschirm (Tests, Gäste) bleibt nichts hängen: wer nicht abholt, gibt nichts frei – deshalb
 * gibt `RewardFx` alles wieder frei, auch bei Fehlern und nach einer Zeitgrenze.
 */

export interface RewardCard {
  id: number;
  /** `praise`: Lob von zu Hause (#1578), ohne Brezeln. */
  kind: 'bake' | 'quest' | 'praise';
  /** Bild auf der Karte: Brezel (Standard), Stern von Bethlehem oder goldene Brezel. */
  icon?: 'pretzel' | 'star' | 'gold';
  /** Brezeln, die diese Karte zeigt und die der Zähler bis zum Eintreffen zurückhält. */
  pretzels: number;
  title: string;
  /** Zeile unter der Zahl (Backzeit, Zunfttag …). */
  detail?: string;
  /** Beim Auftrag des Ausrufers: was zu tun war. */
  quest?: string;
  /** Bote (#1577): Passbild (Emoji), das die Karte bringt – bei Backzeit aus dem Briefkasten und bei Lob von zu Hause. */
  messenger?: string;
  /** Beim Lob: Stempel (Emoji). */
  stamp?: string;
}

let seq = 0;
let held = 0;
const queue: RewardCard[] = [];
const queueListeners = new Set<() => void>();

/** Brezeln, die der Zähler in der Kopfzeile noch nicht zeigt (sie sind gebucht, aber noch „unterwegs“). */
export const heldPretzels = (): number => held;

/** Legt eine Karte in die Warteschlange und hält ihre Brezeln im Zähler zurück; Karten ohne Brezeln fallen weg (außer Lob). */
export function announceReward(card: Omit<RewardCard, 'id'>): void {
  if (!Number.isFinite(card.pretzels) || card.pretzels < 0) return;
  if (card.pretzels === 0 && card.kind !== 'praise') return;
  held += card.pretzels;
  queue.push({ ...card, id: (seq += 1) });
  for (const listener of queueListeners) listener();
}

/** Die nächste Karte (und nimmt sie aus der Warteschlange). */
export const takeReward = (): RewardCard | undefined => queue.shift();

/** Gibt Brezeln im Zähler frei (sie sind angekommen); nie unter 0. */
export function releasePretzels(count: number): void {
  held = Math.max(0, held - Math.max(0, count));
  if (held < 1e-6) held = 0;
}

/** Gibt alles frei, auch die Karten in der Warteschlange (Notausgang bei Fehlern). */
export function releaseAllPretzels(): void {
  held = 0;
  queue.length = 0;
}

/** Meldung, wenn eine Karte hinzukommt (für `RewardFx`). */
export function onRewardQueue(listener: () => void): () => void {
  queueListeners.add(listener);
  return () => queueListeners.delete(listener);
}

/** Wie viele Karten warten noch. */
export const queuedRewards = (): number => queue.length;
