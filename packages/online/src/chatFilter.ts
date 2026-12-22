/*
 * Freitext im Klassenchat der Klassenstadt (Konzept #1874, Etappe F1): reine Prüfung vor dem Senden, ohne DOM. Der Server
 * prüft jede Nachricht selbst; die Oberfläche nutzt dieselbe Funktion für eine Rückmeldung vor dem Senden. Gilt nur in
 * geschlossenen Räumen einer Klasse und nur mit dem Schalter `klassenstadt-freitext` (`features.ts`).
 *
 * Abgewiesen werden: zu lange Texte, Links, E-Mail-Adressen und Telefonnummern (Kontaktdaten), Steuerzeichen und eine kurze
 * Liste grober Schimpfwörter. Die Liste ist bewusst klein und ersetzt weder Aufsicht noch Melden; sie fängt das Offensichtliche.
 */

/** Höchstlänge einer Nachricht in Zeichen. */
export const CHAT_TEXT_MAX = 140;
/** So lange bleiben Freitext-Nachrichten im Verlauf (ms); danach sieht sie niemand mehr, auch Nachzügler nicht. */
export const CHAT_TEXT_KEEP_MS = 24 * 60 * 60 * 1000;

export type ChatTextRefusal = 'empty' | 'long' | 'contact' | 'link' | 'rude';

export const CHAT_TEXT_REFUSAL_MESSAGES: Record<ChatTextRefusal, string> = {
  empty: 'Schreib erst etwas.',
  long: `Bitte kürzer: höchstens ${CHAT_TEXT_MAX} Zeichen.`,
  contact: 'Keine Telefonnummern oder E-Mail-Adressen im Chat.',
  link: 'Keine Links im Chat.',
  rude: 'Bitte freundlich bleiben.',
};

/** Wortstämme grober Schimpfwörter (kleingeschrieben, ohne Umlaute und Sonderzeichen verglichen). */
const RUDE_STEMS_RAW: readonly string[] = ['scheiss', 'scheis', 'arschloch', 'wichser', 'fotze', 'hurensohn', 'hure', 'fick', 'schlampe', 'nutte', 'missgeburt', 'spast', 'behindert', 'vollidiot', 'depp', 'trottel', 'halt die fresse', 'halts maul', 'halt dein maul', 'verpiss', 'kacke', 'nazi', 'neger', 'fuck', 'shit', 'bitch'];

/** Wie die Schreibweise verglichen wird: kleingeschrieben, ä/ö/ü/ß aufgelöst, Wiederholungen und Trenner entfernt. */
function fold(text: string): string {
  return text
    .toLowerCase()
    .replace(/ä/g, 'a')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/ß/g, 'ss')
    .replace(/[0@]/g, (c) => (c === '0' ? 'o' : 'a'))
    .replace(/[^a-z ]/g, '')
    .replace(/(.)\1+/g, '$1');
}

const RUDE_STEMS: readonly string[] = RUDE_STEMS_RAW.map(fold);

/** Bringt einen Text in Normalform: einfache Leerzeichen, keine Steuerzeichen, getrimmt. */
export function normalizeChatText(raw: string): string {
  // eslint-disable-next-line no-control-regex
  return raw.normalize('NFC').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, ' ').replace(/\s+/g, ' ').trim();
}

export type ChatTextCheck = { ok: true; text: string } | { ok: false; reason: ChatTextRefusal };

export function checkChatText(raw: unknown): ChatTextCheck {
  if (typeof raw !== 'string') return { ok: false, reason: 'empty' };
  const text = normalizeChatText(raw);
  if (text.length === 0) return { ok: false, reason: 'empty' };
  if (Array.from(text).length > CHAT_TEXT_MAX) return { ok: false, reason: 'long' };
  if (/\S+\s*(?:@|\(at\)|\[at\])\s*\S+/i.test(text)) return { ok: false, reason: 'contact' };
  if (/(https?:|www\.|\b[\w-]+\.(?:com|de|net|org|info|io|me|ly|gg|tv|ru|xyz|app|link)\b)/i.test(text)) return { ok: false, reason: 'link' };
  // Telefonnummern und andere Zahlenfolgen: sechs oder mehr Ziffern, auch mit Trennern dazwischen.
  if (/(?:\d[\s./()-]*){6,}/.test(text)) return { ok: false, reason: 'contact' };
  const folded = fold(text);
  if (RUDE_STEMS.some((stem) => folded.includes(stem))) return { ok: false, reason: 'rude' };
  return { ok: true, text };
}
