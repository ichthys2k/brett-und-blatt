import type { MailboxQuest, MailboxQuestWire, MailboxState } from './mailbox';
import { validRedeemKey } from './redeem';

/*
 * Quests von zu Hause und Elternschalter über den Backzeit-Briefkasten (Q3, Vorhaben #1648/#1655, Plan
 * `docs/spiele/quests.md`, Gegenstelle `docs/spiele/quests-familie-startseite.md`).
 *
 * Home Assistant unterschreibt (HMAC-SHA256 mit dem Backzeit-Schlüssel, eigene Domäne `QUEST_DOMAIN`, nie mit der der
 * Gutscheine oder des Lobs austauschbar) drei Arten von Nachrichten und wirft sie in den Briefkasten eines Kindes:
 *   - `quest`: ein Angebot (Quest von zu Hause),
 *   - `bestaetigen`: die Eltern bestätigen eine Quest als erledigt,
 *   - `einstellung`: der Elternschalter „erst Aufgabe, dann spielen“ an oder aus.
 * Die App holt sie beim Abholen und quittiert sie; Einstellungen bleiben beim Server stehen, bis die Eltern sie ändern.
 * Jede Unterschrift ist an die Kennung des Briefkastens gebunden und beginnt mit der Art der Nachricht, damit keine in
 * einer anderen gelten kann. Nichts davon enthält einen Namen oder eine Antwort des Kindes.
 */

/** Vorspann jeder Unterschrift dieser Datei; andere Vorspänne: `brett-und-blatt:backzeit:` (Gutscheine), `…:lob:`, `…:wertmarke:`. */
export const QUEST_DOMAIN = 'brett-und-blatt:quest:';
/** Höchstens so viele Angebote und Bestätigungen warten in einem Briefkasten. */
export const QUEST_OPEN_MAX = 10;
export const QUEST_TITLE_MAX = 40;
export const QUEST_TEXT_MAX = 120;
export const QUEST_FROM_MAX = 24;
export const QUEST_ID = /^[a-z0-9-]{3,24}$/;
const QUEST_TPL = /^[a-z0-9]{1,16}$/;
const QUEST_REWARD = /^(?:|stempel:[^\n]{1,24}|backzeit:[1-9][0-9]?)$/;
/** Namen der Einstellungen, die Eltern setzen dürfen. */
export const SETTING_NAMES = ['erst-aufgabe'] as const;
export type SettingName = (typeof SETTING_NAMES)[number];
/** So weit darf die Uhr von Home Assistant der des Servers vorgehen (sonst blockierte eine falsche Uhr spätere Änderungen). */
export const SETTING_SKEW_S = 2 * 24 * 60 * 60;

const enc = new TextEncoder();
const toHex = (bytes: Uint8Array): string => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
function hexBytes(hex: string): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(hex.length / 2));
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}
function sameHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** HMAC-SHA256 über `QUEST_DOMAIN + signed`, gekürzt auf 32 Hex-Zeichen. */
export async function questMac(keyHex: string, signed: string): Promise<string> {
  if (!validRedeemKey(keyHex)) throw new Error('Ungültiger Schlüssel');
  const key = await crypto.subtle.importKey('raw', hexBytes(keyHex.trim().toLowerCase()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return toHex(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(QUEST_DOMAIN + signed)))).slice(0, 32);
}

/** Kurzer Freitext: schon in Normalform (einfache Leerzeichen, keine Steuerzeichen, getrimmt) und nicht länger als `max` Zeichen. */
export function cleanQuestField(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(value)) return null;
  if (value !== value.replace(/\s+/g, ' ').trim()) return null;
  return Array.from(value).length <= max ? value : null;
}

/** Was bei einem Angebot unterschrieben wird (Art, Briefkasten, dann alle Felder in fester Reihenfolge, getrennt durch Zeilenumbrüche). */
export const questOfferSigned = (boxId: string, o: Pick<MailboxQuest, 'id' | 'tpl' | 'n' | 'title' | 'text' | 'from' | 'reward' | 'coop'>): string =>
  ['angebot', boxId, o.id, o.tpl, String(o.n), o.coop ? 'familie' : '', o.reward, o.title, o.text, o.from].join('\n');

/** Was bei einer Bestätigung unterschrieben wird. */
export const questConfirmSigned = (boxId: string, questId: string): string => ['bestaetigt', boxId, questId].join('\n');

/** Was bei einer Einstellung unterschrieben wird (`wert`: `1` an, `0` aus; `zeit`: Unix-Sekunden). */
export const questSettingSigned = (boxId: string, name: string, on: boolean, zeit: number): string => ['einstellung', boxId, name, on ? '1' : '0', String(zeit)].join('\n');

/** Prüft ein eingeworfenes Angebot `{ id, vorlage, soll, titel, text, von, belohnung, koop, mac }`. `null`: Form oder Unterschrift falsch. */
export async function verifyQuestOffer(raw: unknown, boxId: string, keyHex: string): Promise<Omit<MailboxQuest, 'at'> | null> {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Partial<MailboxQuestWire> & { mac?: unknown };
  const title = cleanQuestField(o.titel, QUEST_TITLE_MAX);
  const text = cleanQuestField(o.text ?? '', QUEST_TEXT_MAX);
  const from = cleanQuestField(o.von ?? '', QUEST_FROM_MAX);
  const reward = o.belohnung ?? '';
  if (typeof o.id !== 'string' || !QUEST_ID.test(o.id) || typeof o.vorlage !== 'string' || !QUEST_TPL.test(o.vorlage)) return null;
  if (typeof o.soll !== 'number' || !Number.isInteger(o.soll) || o.soll < 1 || o.soll > 500) return null;
  if (!title || text === null || from === null || typeof reward !== 'string' || !QUEST_REWARD.test(reward)) return null;
  if (o.koop !== undefined && typeof o.koop !== 'boolean') return null;
  if (typeof o.mac !== 'string' || !/^[0-9a-f]{32}$/.test(o.mac)) return null;
  const quest = { id: o.id, tpl: o.vorlage, n: o.soll, title, text, from, reward, coop: o.koop === true };
  return sameHex(await questMac(keyHex, questOfferSigned(boxId, quest)), o.mac) ? quest : null;
}

/** Prüft eine Bestätigung `{ quest, mac }`; gibt die Kennung der Quest zurück. */
export async function verifyQuestConfirm(raw: unknown, boxId: string, keyHex: string): Promise<string | null> {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as { quest?: unknown; mac?: unknown };
  if (typeof o.quest !== 'string' || !QUEST_ID.test(o.quest) || typeof o.mac !== 'string' || !/^[0-9a-f]{32}$/.test(o.mac)) return null;
  return sameHex(await questMac(keyHex, questConfirmSigned(boxId, o.quest)), o.mac) ? o.quest : null;
}

/** Prüft eine Einstellung `{ name, wert, zeit, mac }`. `now`: Zeit des Servers in ms. */
export async function verifyQuestSetting(raw: unknown, boxId: string, keyHex: string, now: number): Promise<{ name: SettingName; on: boolean; zeit: number } | null> {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as { name?: unknown; wert?: unknown; zeit?: unknown; mac?: unknown };
  if (typeof o.name !== 'string' || !(SETTING_NAMES as readonly string[]).includes(o.name)) return null;
  if (o.wert !== 0 && o.wert !== 1) return null;
  if (typeof o.zeit !== 'number' || !Number.isInteger(o.zeit) || o.zeit < 1 || o.zeit > now / 1000 + SETTING_SKEW_S) return null;
  if (typeof o.mac !== 'string' || !/^[0-9a-f]{32}$/.test(o.mac)) return null;
  const on = o.wert === 1;
  return sameHex(await questMac(keyHex, questSettingSigned(boxId, o.name, on, o.zeit)), o.mac) ? { name: o.name as SettingName, on, zeit: o.zeit } : null;
}

/** Legt ein geprüftes Angebot ab: neu → `ok`, schon da → `again`, voll → `full`. Rein. */
export function addQuestOffer(state: MailboxState, offer: Omit<MailboxQuest, 'at'>, now: number): { outcome: 'ok' | 'again' | 'full'; state: MailboxState } {
  const quests = state.quests ?? [];
  if (quests.some((q) => q.id === offer.id)) return { outcome: 'again', state };
  if (quests.length >= QUEST_OPEN_MAX) return { outcome: 'full', state };
  return { outcome: 'ok', state: { ...state, quests: [...quests, { ...offer, at: now }], touched: now } };
}

/** Legt eine geprüfte Bestätigung ab (auch für eine Quest, deren Angebot noch wartet). Rein. */
export function addQuestConfirmation(state: MailboxState, questId: string, now: number): { outcome: 'ok' | 'again' | 'full'; state: MailboxState } {
  const confirmed = state.confirmed ?? [];
  if (confirmed.includes(questId)) return { outcome: 'again', state };
  if (confirmed.length >= QUEST_OPEN_MAX) return { outcome: 'full', state };
  return { outcome: 'ok', state: { ...state, confirmed: [...confirmed, questId], touched: now } };
}

/** Setzt eine Einstellung der Eltern; nur eine neuere Nachricht überschreibt (`again`: gleich oder älter). Rein. */
export function applyQuestSetting(state: MailboxState, name: SettingName, on: boolean, zeit: number, now: number): { outcome: 'ok' | 'again'; state: MailboxState } {
  const current = state.settings?.erstAufgabe;
  if (name !== 'erst-aufgabe' || (current && current.zeit >= zeit)) return { outcome: 'again', state };
  return { outcome: 'ok', state: { ...state, settings: { ...state.settings, erstAufgabe: { on, zeit } }, touched: now } };
}

/** Entfernt quittierte Angebote und Bestätigungen. `null`: es ändert sich nichts. Rein. */
export function ackQuestItems(state: MailboxState, ack: { quests?: readonly string[]; confirmed?: readonly string[] }): MailboxState | null {
  const quests = state.quests ?? [];
  const confirmed = state.confirmed ?? [];
  const restQuests = quests.filter((q) => !ack.quests?.includes(q.id));
  const restConfirmed = confirmed.filter((id) => !ack.confirmed?.includes(id));
  if (restQuests.length === quests.length && restConfirmed.length === confirmed.length) return null;
  const { quests: _q, confirmed: _c, ...rest } = state;
  return { ...rest, ...(restQuests.length ? { quests: restQuests } : {}), ...(restConfirmed.length ? { confirmed: restConfirmed } : {}) };
}

/** Das Angebot in der Form der Antworten an die App. */
export const questWire = (q: MailboxQuest): MailboxQuestWire => ({ id: q.id, vorlage: q.tpl, soll: q.n, titel: q.title, text: q.text, von: q.from, belohnung: q.reward, koop: q.coop });
