/*
 * Klassenchat aus festen Bausteinen (Vorhaben #1865, Ersatz für den zurückgestellten Freitext-Chat #1874).
 * Eine Nachricht ist genau ein Textbaustein aus dieser geschlossenen Liste, dazu optional ein Symbol. Im Netz gehen nur
 * die Kennungen, nie Text; angezeigt wird ausschließlich Text aus dieser Liste. Kein Freitext, keine Sprache, keine
 * Direktnachrichten, keine Bilder. Gilt nur in geschlossenen Räumen mit Raumcode (Klasse, private Welt), nie in
 * Taverne, Dorf oder öffentlichen Räumen. Der Verlauf lebt nur im Speicher des Raums (`docs/spiele/lobby-sozial.md`).
 * Reine Daten und Regeln ohne DOM; Symbole zeichnet die Oberfläche aus dem Icon-Modul, nie als Unicode-Emoji.
 * Neue Bausteine nur ANHÄNGEN, Kennungen bleiben stabil; nichts Persönliches, keine Treffen, keine Kontaktdaten.
 */

export type ChatGroup = 'gruss' | 'aufgaben' | 'spiel' | 'danke' | 'pause';

export interface ChatBlockDef {
  /** Stabile Kennung (`a-z`, Ziffern, Bindestrich); nur sie geht durchs Netz. */
  id: string;
  group: ChatGroup;
  text: string;
}

export interface ChatSymbolDef {
  /** Stabile Kennung; die Oberfläche ordnet ihr ein Symbol aus dem Icon-Modul zu. */
  id: string;
  /** Deutscher Name fürs Vorlesen (`aria-label`). */
  label: string;
}

export const CHAT_GROUPS: readonly { id: ChatGroup; label: string }[] = [
  { id: 'gruss', label: 'Grüßen' },
  { id: 'aufgaben', label: 'Schule und Aufgaben' },
  { id: 'spiel', label: 'Spielen' },
  { id: 'danke', label: 'Danke und Lob' },
  { id: 'pause', label: 'Pause und Ende' },
];

export const CHAT_BLOCKS: readonly ChatBlockDef[] = [
  { id: 'hallo', group: 'gruss', text: 'Hallo!' },
  { id: 'morgen', group: 'gruss', text: 'Guten Morgen!' },
  { id: 'schoen-da', group: 'gruss', text: 'Schön, dass ihr da seid!' },
  { id: 'wie-gehts', group: 'gruss', text: 'Wie geht es euch?' },
  { id: 'gut-gehts', group: 'gruss', text: 'Mir geht es gut.' },
  { id: 'tschuess', group: 'gruss', text: 'Tschüss!' },
  { id: 'fertig', group: 'aufgaben', text: 'Ich bin fertig.' },
  { id: 'hilfe-brauchen', group: 'aufgaben', text: 'Ich brauche Hilfe.' },
  { id: 'hilfe-fragen', group: 'aufgaben', text: 'Kannst du mir helfen?' },
  { id: 'aufgabe-wie', group: 'aufgaben', text: 'Wie geht die Aufgabe?' },
  { id: 'nicht-verstanden', group: 'aufgaben', text: 'Ich habe es nicht verstanden.' },
  { id: 'nochmal-erklaeren', group: 'aufgaben', text: 'Kannst du es noch einmal erklären?' },
  { id: 'verstanden', group: 'aufgaben', text: 'Ich habe es verstanden.' },
  { id: 'noch-nicht-fertig', group: 'aufgaben', text: 'Ich bin noch nicht fertig.' },
  { id: 'welche-seite', group: 'aufgaben', text: 'Auf welcher Seite sind wir?' },
  { id: 'spielen-wollen', group: 'spiel', text: 'Wollen wir spielen?' },
  { id: 'gutes-spiel', group: 'spiel', text: 'Gutes Spiel!' },
  { id: 'nochmal', group: 'spiel', text: 'Nochmal!' },
  { id: 'du-dran', group: 'spiel', text: 'Du bist dran!' },
  { id: 'viel-glueck', group: 'spiel', text: 'Viel Glück!' },
  { id: 'komm-her', group: 'spiel', text: 'Komm zu mir!' },
  { id: 'wir-bauen', group: 'spiel', text: 'Wir bauen zusammen.' },
  { id: 'danke', group: 'danke', text: 'Danke!' },
  { id: 'bitte', group: 'danke', text: 'Bitte!' },
  { id: 'gut-gemacht', group: 'danke', text: 'Gut gemacht!' },
  { id: 'toll', group: 'danke', text: 'Das ist toll!' },
  { id: 'lustig', group: 'danke', text: 'Das war lustig!' },
  { id: 'tut-leid', group: 'danke', text: 'Tut mir leid!' },
  { id: 'warte', group: 'pause', text: 'Bitte warte kurz.' },
  { id: 'pause', group: 'pause', text: 'Ich mache eine Pause.' },
  { id: 'bin-zurueck', group: 'pause', text: 'Ich bin wieder da.' },
  { id: 'muss-los', group: 'pause', text: 'Ich muss gleich los.' },
  { id: 'ende', group: 'pause', text: 'Wir sind fertig für heute.' },
];

export const CHAT_SYMBOLS: readonly ChatSymbolDef[] = [
  { id: 'herz', label: 'Herz' },
  { id: 'daumen', label: 'Daumen hoch' },
  { id: 'stern', label: 'Stern' },
  { id: 'frage', label: 'Fragezeichen' },
  { id: 'ausruf', label: 'Ausrufezeichen' },
  { id: 'haken', label: 'Haken' },
  { id: 'lachen', label: 'Lachen' },
  { id: 'hilfe', label: 'Hilfe' },
  { id: 'uhr', label: 'Uhr' },
  { id: 'buch', label: 'Buch' },
  { id: 'lampe', label: 'Lampe' },
  { id: 'hand', label: 'Hand' },
];

/** Eine Nachricht im Verlauf, vom Server gebaut: Absender, Name und Zeit setzt er, nie der Client. */
export interface ClassChatEntry {
  from: string;
  /** Mitgliedsname im Raum (`member.name`), nie ein erfundener Name. */
  name: string;
  /** Kennung des Textbausteins; bei einer Freitext-Nachricht (`txt`) leer. */
  id: string;
  /** Freitext der Klassenstadt (Schalter `klassenstadt-freitext`), vom Server geprüft (`chatFilter.ts`); fehlt bei Bausteinen. */
  txt?: string;
  /** Kennung des Symbols, falls eines dabei ist. */
  sym?: string;
  /** Serverzeit in Millisekunden. */
  at: number;
}

const BLOCK_BY_ID: ReadonlyMap<string, ChatBlockDef> = new Map(CHAT_BLOCKS.map((b) => [b.id, b]));
const SYMBOL_BY_ID: ReadonlyMap<string, ChatSymbolDef> = new Map(CHAT_SYMBOLS.map((s) => [s.id, s]));

export function isChatBlockId(v: unknown): v is string {
  return typeof v === 'string' && BLOCK_BY_ID.has(v);
}

export function isChatSymbolId(v: unknown): v is string {
  return typeof v === 'string' && SYMBOL_BY_ID.has(v);
}

/** Text eines Bausteins oder `null` bei unbekannter Kennung. */
export function chatBlockText(id: unknown): string | null {
  return isChatBlockId(id) ? BLOCK_BY_ID.get(id)!.text : null;
}

/** Deutscher Name eines Symbols oder `null` bei unbekannter Kennung. */
export function chatSymbolLabel(id: unknown): string | null {
  return isChatSymbolId(id) ? SYMBOL_BY_ID.get(id)!.label : null;
}

/** Bausteine einer Gruppe in Listenreihenfolge. */
export function chatBlocksOfGroup(group: ChatGroup): ChatBlockDef[] {
  return CHAT_BLOCKS.filter((b) => b.group === group);
}

/** Ereignis `chat` im Weltformat: nur Baustein und optional ein Symbol, Absender muss stimmen, nie gerichtet. */
export function chatEventValid(e: Record<string, unknown>, senderId: string, directed: boolean): boolean {
  if (e.by !== senderId || directed) return false;
  // Freitext (nur mit Schalter, der Raum prüft Text und Erlaubnis selbst): kein Baustein, kein Symbol.
  if (e.txt !== undefined) return typeof e.txt === 'string' && e.txt.length <= 400 && e.id === undefined && e.sym === undefined;
  return isChatBlockId(e.id) && (e.sym === undefined || isChatSymbolId(e.sym));
}

/** Frühester Abstand zweier Nachrichten eines Absenders (ms). */
export const CHAT_MIN_INTERVAL_MS = 1500;
/** Höchstens so viele Nachrichten je Fenster (Spam-Bremse). */
export const CHAT_PER_WINDOW = 10;
export const CHAT_WINDOW_MS = 30_000;
/** So viele Nachrichten hält der Raum im Speicher und zeigt sie Nachzüglern. */
export const CHAT_HISTORY_MAX = 50;

/** Ratenbegrenzung je Absender wie `phraseTake`: `true`, wenn die Nachricht durchgehen darf (und vorgemerkt wird). */
export function chatTake(times: number[], now: number): boolean {
  while (times.length > 0 && now - times[0] >= CHAT_WINDOW_MS) times.shift();
  const last = times[times.length - 1];
  if (last !== undefined && now - last < CHAT_MIN_INTERVAL_MS) return false;
  if (times.length >= CHAT_PER_WINDOW) return false;
  times.push(now);
  return true;
}

/** Hängt eine Nachricht an den Verlauf und kürzt auf `CHAT_HISTORY_MAX` (neueste bleiben). */
export function pushChatEntry(log: ClassChatEntry[], entry: ClassChatEntry): void {
  log.push(entry);
  if (log.length > CHAT_HISTORY_MAX) log.splice(0, log.length - CHAT_HISTORY_MAX);
}
