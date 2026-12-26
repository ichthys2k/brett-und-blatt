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
  /** `praise`: Lob von zu Hause (#1578), `sticker`: neue Sticker fürs Stickerbuch – beide ohne Brezeln. */
  kind: 'bake' | 'quest' | 'praise' | 'sticker';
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

/*
 * In 3D erscheint nie eine Karte (Cornelius, 25.12.2026): Sie verdeckt das ganze Spielfeld. Gutgeschrieben wird trotzdem;
 * Karten mit Mutscheln fallen ersatzlos weg (der Zähler zeigt sie sofort), ein Lob von zu Hause wartet, bis 3D vorbei ist.
 */
let quiet = 0;

/** Die 3D-Bretter in der Partie (Tisch-Baukasten und Schach); die 3D-Welten melden sich über `quietRewards`. */
const BOARDS_3D = '.bub-3d-table, .ch-3d-board';

export const rewardsQuiet = (): boolean => quiet > 0 || (typeof document !== 'undefined' && document.querySelector(BOARDS_3D) !== null);

const notify = (): void => {
  for (const listener of queueListeners) listener();
};

/** Schaltet die Karten stumm, bis die zurückgegebene Funktion läuft; wartende Mutschel-Karten fallen sofort weg. */
export function quietRewards(): () => void {
  quiet += 1;
  const waiting = queue.filter((card) => card.kind === 'praise');
  queue.length = 0;
  queue.push(...waiting);
  held = 0;
  notify();
  let done = false;
  return () => {
    if (done) return;
    done = true;
    quiet -= 1;
    notify();
  };
}

/** Legt eine Karte in die Warteschlange und hält ihre Brezeln im Zähler zurück; Karten ohne Brezeln fallen weg (außer Lob). */
export function announceReward(card: Omit<RewardCard, 'id'>): void {
  if (!Number.isFinite(card.pretzels) || card.pretzels < 0) return;
  if (card.pretzels === 0 && card.kind !== 'praise' && card.kind !== 'sticker') return;
  if (card.kind !== 'praise' && rewardsQuiet()) return;
  held += card.pretzels;
  queue.push({ ...card, id: (seq += 1) });
  notify();
}

/** Die nächste Karte (und nimmt sie aus der Warteschlange). */
export const takeReward = (): RewardCard | undefined => (rewardsQuiet() ? undefined : queue.shift());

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
