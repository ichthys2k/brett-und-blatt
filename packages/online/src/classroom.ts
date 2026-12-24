import { ROOM_EMOJIS, parseRoomCode } from './codes';
import type { OrgRole } from './org-roles';
import { DEFAULT_CARD_SECTIONS, parseSections, sanitizeCard, type CardSections, type ClassCard } from './classcard';
import { cleanAvatar, cleanName, crestField } from './names';
import { frameField } from './protocol';
import { SUBTRACTION_METHODS, parsePetCode, type SubtractionMethod } from '@brett-und-blatt/engine';
import { CLASS_GOAL_MAX_DAY_SECONDS, CLASS_GOAL_MAX_STEP_SECONDS, classGoalById, type ClassGoalView } from './classgoal';
import { plainKey } from './own';

/*
 * Klassen (Vorhaben #135, Schritt #150) – Logik ohne Anbieterbindung.
 *
 * Eine Klasse ist eine dauerhafte Gruppe von Pässen (Schulklasse, AG, Verein, Familie). Der Code besteht aus sechs Emoji aus 16
 * (16,7 Millionen Möglichkeiten), weil eine Klasse monatelang lebt. Geheim ist nur die Geräte-Kennung (`token`), mit der jedes Mitglied
 * sich ausweist; nach außen gibt es eine zufällige öffentliche Kennung (`id`) je Mitglied.
 */

export const CLASS_CODE_LENGTH = 6;
export const CLASS_MAX_MEMBERS = 60;
export const CLASS_MAX_PENDING = 30;
export const CLASS_NAME_MAX = 30;
/** Ohne Aktivität wird eine Klasse nach einem Jahr gelöscht. */
export const CLASS_TTL_MS = 365 * 24 * 60 * 60 * 1000;

export function randomClassCode(randomInt: (n: number) => number): string {
  let code = '';
  for (let i = 0; i < CLASS_CODE_LENGTH; i++) code += ROOM_EMOJIS[randomInt(ROOM_EMOJIS.length)];
  return code;
}

/** Liest einen Klassencode aus einer Eingabe oder einem Link; null, wenn es keiner ist. */
export function parseClassCode(input: string): string | null {
  const fromLink = /#\/klasse\/([^/?#\s]+)/.exec(input)?.[1];
  const text = fromLink ? decodeURIComponent(fromLink) : input;
  const known = new Set<string>(ROOM_EMOJIS);
  const parts = Array.from(text.normalize('NFC').replace(/[\s︎️‍]/g, ''));
  if (parts.length !== CLASS_CODE_LENGTH || !parts.every((p) => known.has(p))) return null;
  return parts.join('');
}

/** Ein Paket der Klasse (#101, L7): die Leitung legt ein geteiltes Anki-Paket (`/pakete/…`) in die Klasse; der Schlüssel geht nur an Mitglieder. */
export interface ClassPack {
  id: string;
  name: string;
  /** Linkschlüssel des geteilten Pakets (43 Zeichen). Der Server gibt ihn nur an Mitglieder weiter und könnte das Paket damit lesen. */
  key: string;
  at: number;
  /** Zeitfenster (#1052, ms nach Serveruhr): vorher bzw. ab dann sehen Mitglieder ohne Leitung das Paket samt Schlüssel nicht. Fehlt: unbegrenzt. */
  from?: number;
  until?: number;
  /** Von einem Werkzeug-Zugang eingestellt (#1145): dessen Kennung. Nur dieser Zugang darf das Zeitfenster ändern (und die Leitung). */
  tool?: string;
}
/**
 * Aufgabe der Klasse (#798, H8): Stoff (ein Paket der Klasse), Spiel und Frist, z. B. „bis Freitag: Schatzleiter mit Stapel Römer“.
 * Reine Ansage der Leitung; der Server prüft nichts am Spielergebnis. Die Aufgabe bleibt nach der Frist noch `CLASS_TASK_GRACE_MS` sichtbar.
 */
export interface ClassTask {
  id: string;
  /** Kennung eines Pakets der Klasse (`ClassPack.id`); die Aufgabe fällt mit dem Paket weg. */
  pack: string;
  /** Kennung des Spiels (Ordnername). */
  game: string;
  /** Frist in ms nach Serveruhr. */
  due: number;
  /** Kurzer Hinweis der Leitung (optional). */
  note?: string;
  /** Aufgabenpaket (#1901): ab wann die Aufgabe freigeschaltet ist (ms nach Serveruhr); fehlt = sofort. */
  from?: number;
  /** Aufgabenpaket (#1901): so viele Aufgaben sollen bearbeitet werden (1–200); fehlt = frei. */
  count?: number;
  /** Aufgabenpaket (#1901): Niveau der Aufgaben (g, m, e); fehlt = alle. */
  level?: ClassTaskLevel;
  /** Aufgabenpaket (#1901): `false` sperrt Hinweise bei dieser Aufgabe; fehlt = erlaubt. */
  hints?: false;
  at: number;
}
export type ClassTaskLevel = 'g' | 'm' | 'e';
export const CLASS_TASK_COUNT_MAX = 200;
export const CLASS_MAX_TASKS = 10;
export const CLASS_TASK_NOTE_MAX = 80;
/** So lange bleibt eine abgelaufene Aufgabe noch in der Liste (eine Woche). */
export const CLASS_TASK_GRACE_MS = 7 * 86_400_000;
const GAME_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;

/**
 * Werkzeug-Zugang (#1145): Eine Leitung erlaubt einem Programm auf ihrem Rechner, Pakete in diese eine Klasse zu legen und deren
 * Zeitfenster zu setzen – sonst nichts. Gespeichert wird nur der Prüfwert (SHA-256, hex) des Zugangsgeheimnisses.
 */
export interface ClassTool {
  id: string;
  hash: string;
  label: string;
  /** Mitglieds-Kennung der Leitung, die ihn angelegt hat; verliert sie die Leitung, gilt der Zugang nicht mehr. */
  by: string;
  at: number;
  used?: number;
}
export const CLASS_MAX_TOOLS = 3;
export const CLASS_TOOL_LABEL_MAX = 40;
const TOOL_HASH = /^[0-9a-f]{64}$/;
export const CLASS_MAX_PACKS = 12;
export const CLASS_PACK_NAME_MAX = 40;
/** Höchstens so viele KI-Anfragen je Schüler und Woche (#1057, Entscheidung Cornelius). */
export const CLASS_AI_PER_WEEK_MAX = 3;
/** Wie weit ein Zeitfenster höchstens in die Zukunft reicht (#1052): zwei Jahre. */
export const CLASS_PACK_WINDOW_MAX_MS = 2 * 366 * 86_400_000;

/** Wo ein Paket in seinem Zeitfenster steht (#1052): `planned` vor `from`, `ended` ab `until`, sonst `visible`. */
export type ClassPackPhase = 'planned' | 'visible' | 'ended';
export function classPackPhase(pack: Pick<ClassPack, 'from' | 'until'>, now: number): ClassPackPhase {
  if (pack.until !== undefined && now >= pack.until) return 'ended';
  if (pack.from !== undefined && now < pack.from) return 'planned';
  return 'visible';
}
/**
 * Arbeitsblatt der Klasse (#2247, Weg C; Schalter `blatt-abgabe`): die Leitung gibt ein weitergegebenes Blatt an die Klasse,
 * Mitglieder geben ihre Antworten verschlüsselt ab. `key` ist der Linkschlüssel des verschlüsselt abgelegten Blatts; wie bei den
 * Paketen der Klasse geht er nur an Mitglieder, der Server könnte das Blatt damit aber lesen. Die Antworten selbst liegen nicht
 * hier, sondern je Kind in einem eigenen Speichereintrag (`sheetStorageKey`), verschlüsselt für die Leitung.
 */
export interface ClassSheet {
  id: string;
  name: string;
  key: string;
  version: 'A' | 'B';
  at: number;
  /** Wer abgegeben hat: öffentliche Mitglieds-Kennung → Zeitpunkt (nur für die Löschfrist, wird nie ausgeliefert). */
  done?: Record<string, number>;
}
/** Ein Blatt der Klasse in der Sicht eines Mitglieds. */
export interface ClassSheetView {
  id: string;
  name: string;
  key: string;
  version: 'A' | 'B';
  at: number;
  /** Habe ich abgegeben? */
  submitted: boolean;
  /** Nur für die Leitung: Kennungen der Mitglieder mit Abgabe. */
  by?: string[];
}
export const CLASS_MAX_SHEETS = 10;
/** Größe einer verschlüsselten Abgabe (Base64-Zeichen); 10 Blätter × 60 Kinder × 30 000 ≈ 18 MB je Klasse. */
export const SHEET_BLOB_MAX_CHARS = 30_000;
/** So lange bleibt eine Abgabe höchstens auf dem Server. */
export const SHEET_SUBMISSION_TTL_MS = 90 * 86_400_000;
export const sheetStorageKey = (sheetId: string, memberId: string): string => `abgabe:${sheetId}:${memberId}`;

/** Größe des verschlüsselten Lernstands je Mitglied (Base64-Zeichen). */
export const PROGRESS_MAX_CHARS = 60_000;
const SHARE_KEY = /^[A-Za-z0-9_-]{43}$/;
/** Öffentlicher Schlüssel (P-256, 65 Byte roh) als Base64url. */
const PUBLIC_KEY = /^[A-Za-z0-9_-]{86,90}$/;
const PROGRESS_BLOB = /^[A-Za-z0-9_-]+$/;

/** Ein Raum, den ein Mitglied „für die Klasse“ geöffnet hat (#151). Nur Raumcode und Zeit; Name und Bild kommen aus dem Mitglied. */
export interface ClassRoomEntry {
  /** Raumcode (vier Emoji). */
  code: string;
  /** Öffentliche Kennung des Mitglieds, das den Raum geöffnet hat. */
  by: string;
  at: number;
  /** Klassendorf (D5 #1906): der Raum ist das geschlossene Dorf der Klasse, geöffnet von der Leitung. Höchstens eines je Klasse. */
  dorf?: true;
}
/** So lange bleibt ein Raum der Klasse in der Liste (ein Raum lebt höchstens 24 h; die Klasse zeigt ihn kürzer). */
export const CLASS_ROOM_TTL_MS = 6 * 60 * 60 * 1000;
export const CLASS_MAX_ROOMS = 16;

export interface ClassMember {
  id: string;
  name: string;
  avatar: string;
  crest?: string;
  /** Avatar-Rahmen (#572); wird gespeichert, aber nur ausgeliefert, solange die Klasse Rahmen zeigt (`ClassState.frames`). */
  frame?: string;
  lead: boolean;
  joinedAt: number;
  /** Beitrag zum Klassenziel von Brezelbach (#857): nur wachsende Sekunden Backzeit; fällt beim Verlassen weg (die Summe bleibt). */
  give?: number;
  /** Heutiger Beitrag (Tag UTC `JJJJ-MM-TT`, Sekunden), begrenzt auf die Tagesration. */
  giveDay?: { day: string; seconds: number };
  /** Beitrag zu gemeinsamen Quests (Q6, #1658): je Quest nur eine wachsende Zahl; wird nie ausgeliefert und fällt beim Verlassen weg (die Summe bleibt). */
  coop?: Record<string, number>;
  /** Nur Leitungen: öffentlicher Schlüssel, mit dem Mitglieder ihren Lernstand für sie verschlüsseln (#224). */
  key?: string;
  /** Leitung, die über die Schule der Klasse ernannt wurde (#743): ihre Rolle in der Schule wird beim Umgang mit den Ausweisen geprüft. */
  viaSchool?: boolean;
  /** Wann das Mitglied zuletzt seinen (verschlüsselten) Lernstand abgelegt hat. */
  progressAt?: number;
  /** Passtier (`<Art>.<Fell>.<Muster>`, #1771) und letzte Anmeldung: nur mit Schalter `stillarbeit-klassentiere`, nur für die Leitung sichtbar. */
  pet?: string;
  seenAt?: number;
  /** Spielstand-Schnappschuss für die anderen Mitglieder (#151). */
  card?: ClassCard;
  /**
   * Klassen-Login (#733): Anmeldekennung (16 Hex-Zeichen), die die Leitung für einen Klassenausweis vergibt. Mit ihr findet ein
   * Gerät das Schloss des Kindes (`klasse:<Code>:<Kennung>`, Geheimzahl: vier Emoji). Nur in der öffentlichen Gesichterliste.
   */
  login?: string;
}
/** Eine gemeinsame Quest der Klasse (Q6, #1658). `spec` ist die Quest als Text der Quest-Bibliothek (Vorlage, Soll, Titel), die Geräte selbst prüfen; der Server liest sie nicht. */
export interface ClassCoop {
  id: string;
  spec: string;
  /** Soll der ganzen Klasse (Summe der Beiträge). */
  target: number;
  startedAt: number;
  reachedAt?: number;
  /** Beiträge von Mitgliedern, die gegangen sind (ohne Zuordnung). */
  left: number;
}
export const CLASS_MAX_COOP = 5;
export const CLASS_COOP_TARGET_MAX = 500;
export const CLASS_COOP_SPEC_MAX = 700;
export const CLASS_COOP_ID = /^[a-z0-9-]{3,24}$/;
const COOP_SPEC = /^[A-Za-z0-9~_.-]+$/;

/** Die gemeinsame Quest, wie ein Mitglied sie sieht: nur die Summe, nie der Beitrag eines Kindes. */
export interface ClassCoopView {
  id: string;
  spec: string;
  target: number;
  sum: number;
  reachedAt?: number;
}
export interface ClassPending {
  id: string;
  name: string;
  avatar: string;
  crest?: string;
  frame?: string;
  at: number;
}
export interface ClassState {
  code: string;
  name: string;
  /** Darf man gerade beitreten? */
  open: boolean;
  /** Müssen Beitritte bestätigt werden? */
  approval: boolean;
  /** Was die Klassenkarten zeigen dürfen (Vorgabe der Leitung). Alte Klassen ohne Angabe zeigen alles. */
  sections?: CardSections;
  /** Rangliste je Spiel anzeigen (Vorgabe der Leitung, Standard aus). */
  leaderboard?: boolean;
  /** Rahmen und Titel der Mitglieder anzeigen (#575, Vorgabe der Leitung, Standard aus). Aus: der Server liefert keinen `frame` aus. */
  frames?: boolean;
  /** Brezelbach (#856): `false`, wenn die Leitung es für die Klasse abgeschaltet hat; fehlt oder `true` heißt erlaubt (Standard). */
  brezelbach?: boolean;
  /** Jahreszeiten-Events von Brezelbach (#886): `false`, wenn die Leitung sie für die Klasse abgeschaltet hat; Standard erlaubt. */
  seasons?: boolean;
  /** Weihnachtsgeschichte im Dorf (#893): `false`, wenn die Leitung nur sie abgeschaltet hat; Standard erlaubt. */
  story?: boolean;
  /** Figuren-Laden im Baukasten (#1603): `false`, wenn die Leitung ihn für die Klasse abgeschaltet hat; Standard erlaubt. */
  shop?: boolean;
  /** Gemeinsames Klassenziel von Brezelbach (#857); `left`: Beiträge von Mitgliedern, die gegangen sind (ohne Zuordnung). */
  goal?: { id: string; startedAt: number; reachedAt?: number; left: number };
  /** Gemeinsame Quests der Klasse (Q6, #1658): die Leitung legt sie an, alle anderen zählen mit; nach außen nur die Summe. */
  coop?: ClassCoop[];
  /** Klassen-Maibaum (#987): welche der sechs Zunftschilder dieses Jahres hängen (Bit je Zunft); `by`: wer es angehängt hat (Mitglieds-Kennung je Zunft, nur zur Anzeige in der Klasse; fällt weg, wenn das Mitglied geht). */
  maibaum?: { year: number; mask: number; by?: Record<string, string> };
  /** Pakete der Klasse (#224). */
  packs?: ClassPack[];
  /** Werkzeug-Zugänge (#1145). */
  tools?: ClassTool[];
  /** Aufgaben der Klasse (#798). */
  tasks?: ClassTask[];
  /** Arbeitsblätter der Klasse mit Abgabe (#2247, Weg C). */
  sheets?: ClassSheet[];
  /** Räume, die Mitglieder für die Klasse geöffnet haben (#151). */
  rooms?: ClassRoomEntry[];
  /** Darf die Leitung den Lernstand der Mitglieder sehen? Nur wenn die Leitung es einschaltet; gesendet wird erst nach der Einwilligung des Mitglieds. */
  learning?: boolean;
  /** Dürfen Geräte anonym melden, welche Karten der Klassenpakete bei ihnen fällig sind (für das Klassenspiel)? Nur wenn die Leitung es einschaltet und das Mitglied zustimmt. */
  dueCards?: boolean;
  /** KI-Anfragen je Schüler und Woche über den Plattform-Schlüssel (#1057), 0–3; fehlt oder 0: aus. Die Leitung stellt es ein. */
  aiPerWeek?: number;
  /** Subtraktionsverfahren der Klasse (#1839): gilt für alle Mitglieder in allen Antwort-Werkzeugen, außer ein Übungslink legt eines fest. Fehlt: keine Vorgabe. */
  subtraction?: SubtractionMethod;
  createdAt: number;
  lastActive: number;
  /** Mitglieder nach Geräte-Kennung. */
  members: Record<string, ClassMember>;
  pending: Record<string, ClassPending>;
  /** Anmeldewünsche an Klassengeräten (#735): Kind wählt „Lehrkraft fragen“, die Leitung bestätigt. Kurzlebig. */
  loginRequests?: ClassLoginRequest[];
  /** Schule, zu der die Klasse gehört (#741): Code der Organisation und Name. Lösen kann nur die Schule. */
  school?: { code: string; name: string };
  /** Offener Antrag bei einer Schule (#741). */
  schoolRequest?: { code: string; name: string; at: number };
  /** Klassenausweise der Leitungen (#743): Angaben zum verschlüsselten Block (er selbst liegt im Speicher des Servers, nie in der Sicht). */
  passes?: ClassPassesMeta;
  /** Der Block wurde gelöscht, weil eine Leitung ging; irgendeine Leitung mit Ausweisen legt ihn neu ab. */
  passesStale?: boolean;
}

export interface ClassPassesMeta {
  /** Zähler; Schreiben verlangt den zuletzt gelesenen Stand. */
  v: number;
  at: number;
  /** Öffentliche Kennung der Leitung, die ihn zuletzt abgelegt hat. */
  by: string;
  /** Empfänger: Kennung und öffentlicher Schlüssel der Leitungen, für die der Block eingepackt ist. */
  leads: { id: string; key: string }[];
}

export interface ClassLoginRequest {
  /** Anmeldekennung des Kindes (`ClassMember.login`). */
  login: string;
  /** Kurzcode des Kopplungsvorgangs (#732), über den die Leitung den Pass schickt. */
  pairing: string;
  at: number;
}

/** Was ein Mitglied von der Klasse sieht – nie eine Geräte-Kennung. */
export interface ClassView {
  code: string;
  name: string;
  open: boolean;
  approval: boolean;
  me: string | null;
  lead: boolean;
  /** Ich warte auf Bestätigung. */
  waiting: boolean;
  sections: CardSections;
  /** Rangliste je Spiel anzeigen (Vorgabe der Leitung, Standard aus). */
  leaderboard: boolean;
  /** Zeigt die Klasse Rahmen und Titel (#575)? Nur dann enthalten die Mitglieder einen `frame`. */
  frames: boolean;
  /** Darf die Klasse Brezelbach spielen (#856)? Aus: keine Backzeit, keine Kachel, nur ein Hinweis. */
  brezelbach: boolean;
  /** Dürfen die Jahreszeiten-Events (Weihnachtsbäckerei) laufen (#886)? */
  seasons: boolean;
  /** Darf die Weihnachtsgeschichte im Dorf erzählt werden (#893)? Aus: nur die weltliche Saison. */
  story: boolean;
  /** Darf der Figuren-Laden benutzt werden (#1603)? Aus: Die Figur bleibt, wie sie ist; nichts wird verkauft. */
  shop: boolean;
  /** Das Klassenziel von Brezelbach, nur für Mitglieder und nur, solange die Klasse Brezelbach erlaubt (#857). */
  goal?: ClassGoalView;
  /** Der Klassen-Maibaum dieses Jahres (#987), nur für Mitglieder und nur, solange die Klasse Brezelbach erlaubt. */
  maibaum?: ClassMaibaumView;
  /** Gemeinsame Quests (Q6, #1658), nur für Mitglieder; nur Summen, keine Beiträge je Kind, keine Namen. */
  coop?: ClassCoopView[];
  /** Pakete der Klasse, nur für Mitglieder. */
  packs: ClassPack[];
  /** Aufgaben der Klasse (#798), nur für Mitglieder; die Leitung sieht auch lange abgelaufene. Nach Frist aufsteigend. */
  tasks: ClassTask[];
  /** Arbeitsblätter der Klasse (#2247, Weg C), nur für Mitglieder und nur mit Schalter `blatt-abgabe`; sonst fehlt das Feld. */
  sheets?: ClassSheetView[];
  /** Nur für die Leitung (#1145): Werkzeug-Zugänge, ohne Prüfwert. */
  tools?: { id: string; label: string; by: string; at: number; used?: number }[];
  /** Offene Räume der Klasse (neueste zuerst), nur für Mitglieder; `mine`: den Raum hat dieses Mitglied geöffnet. */
  rooms: { code: string; by: string; name: string; avatar: string; at: number; mine: boolean; dorf?: true }[];
  /** Sieht die Leitung den Lernstand? */
  learning: boolean;
  /** Melden Geräte anonym fällige Karten? */
  dueCards: boolean;
  /** KI-Anfragen je Schüler und Woche (#1057), 0 = aus. */
  aiPerWeek: number;
  /** Vorgabe der Leitung für das Subtraktionsverfahren (#1839), nur für Mitglieder; fehlt: keine Vorgabe. */
  subtraction?: SubtractionMethod;
  /** Öffentliche Schlüssel der Leitungen, nur für Mitglieder und nur bei eingeschaltetem Lernstand oder Blättern mit Abgabe. */
  leadKeys: { id: string; key: string }[];
  members: (Pick<ClassMember, 'id' | 'name' | 'avatar' | 'crest' | 'frame' | 'lead' | 'card'> & { progressAt?: number; pet?: string; seenAt?: number })[];
  /** Nur für die Leitung. */
  pending: Pick<ClassPending, 'id' | 'name' | 'avatar'>[];
  /** Nur für die Leitung (#735): offene Anmeldewünsche an Klassengeräten. */
  loginRequests?: { login: string; name: string; avatar: string; pairing: string; at: number }[];
  /** Schule der Klasse (#741), für alle Mitglieder. */
  school?: { code: string; name: string };
  /** Nur für die Leitung: offener Antrag bei einer Schule. */
  schoolRequest?: { code: string; name: string; at: number };
  /** Nur für die Leitung (#743): Stand der geteilten Klassenausweise. */
  passes?: ClassPassesView;
}

/** Was eine Leitung über den Ausweis-Block weiß; der Block selbst kommt nur mit der Aktion `passes`. */
export interface ClassPassesView {
  /** Stand des Blocks (0: noch keiner abgelegt). */
  v: number;
  at: number;
  /** Leitungen mit Schlüssel, für die der nächste Block eingepackt werden muss. */
  recipients: { id: string; key: string }[];
  /** Davon stehen diese im abgelegten Block noch nicht (oder mit anderem Schlüssel): neu ablegen. */
  missing: string[];
  /** Leitungen ohne Schlüssel: sie haben die Klasse noch nicht geöffnet. */
  waitingKey: string[];
  /** Leitungen, deren Zugriff ruht, weil sie keine Lehrkraft der Schule mehr sind. */
  blocked: string[];
  /** Der Block wurde gelöscht und muss neu abgelegt werden. */
  stale: boolean;
}

const randomId = (): string => Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(16).padStart(2, '0')).join('');
const validToken = (token: unknown): token is string => typeof token === 'string' && token.length >= 8 && token.length <= 128 && plainKey(token);

export function cleanClassName(raw: unknown): string | null {
  return typeof raw === 'string' ? cleanName(raw, CLASS_NAME_MAX) : null;
}

export function createClass(code: string, className: unknown, who: { token: unknown; name: unknown; avatar?: unknown; crest?: unknown; frame?: unknown }, now: number): ClassState | string {
  const name = cleanClassName(className);
  const own = typeof who.name === 'string' ? cleanName(who.name) : null;
  if (!name || !own || !validToken(who.token)) return 'Name der Klasse oder Profil fehlt.';
  return {
    code,
    name,
    open: true,
    approval: false,
    createdAt: now,
    lastActive: now,
    members: { [who.token]: { id: randomId(), name: own, avatar: cleanAvatar(typeof who.avatar === 'string' ? who.avatar : ''), ...crestField(who.crest), ...frameField(who.frame), lead: true, joinedAt: now } },
    pending: {},
  };
}

const leads = (state: ClassState): number => Object.values(state.members).filter((m) => m.lead).length;
const byId = <T extends { id: string }>(table: Record<string, T>, id: unknown): [string, T] | null => Object.entries(table).find(([, item]) => item.id === id) ?? null;

export type Outcome = { error: string } | { ok: true };
const fail = (error: string): Outcome => ({ error });
const ok: Outcome = { ok: true };

/** Beitritt: sofort Mitglied oder auf der Warteliste, je nach Einstellung der Leitung. */
export function joinClass(state: ClassState, who: { token: unknown; name: unknown; avatar?: unknown; crest?: unknown; frame?: unknown }, now: number): Outcome {
  if (!validToken(who.token)) return fail('Ungültige Anmeldung.');
  const name = typeof who.name === 'string' ? cleanName(who.name) : null;
  if (!name) return fail('Bitte zuerst einen Namen wählen.');
  if (state.members[who.token]) return ok;
  if (!state.open) return fail('Der Beitritt ist gerade geschlossen.');
  const entry = { name, avatar: cleanAvatar(typeof who.avatar === 'string' ? who.avatar : ''), ...crestField(who.crest), ...frameField(who.frame) };
  if (state.approval) {
    if (!state.pending[who.token] && Object.keys(state.pending).length >= CLASS_MAX_PENDING) return fail('Es warten schon zu viele auf Bestätigung.');
    state.pending[who.token] = { id: randomId(), ...entry, at: now };
    state.lastActive = now;
    return ok;
  }
  if (Object.keys(state.members).length >= CLASS_MAX_MEMBERS) return fail('Die Klasse ist voll.');
  state.members[who.token] = { id: randomId(), ...entry, lead: false, joinedAt: now };
  state.lastActive = now;
  return ok;
}

/** Die Leitung trägt ein Mitglied ein, etwa ein Kind mit Klassenausweis (#152); Beitrittssperre und Bestätigung gelten dafür nicht. */
export function enrollMember(state: ClassState, leaderToken: unknown, who: { token: unknown; name: unknown; avatar?: unknown }, now: number): Outcome {
  const denied = mustLead(state, leaderToken);
  if (denied) return denied;
  if (!validToken(who.token)) return fail('Ungültige Kennung.');
  const name = typeof who.name === 'string' ? cleanName(who.name) : null;
  if (!name) return fail('Der Name ist nicht erlaubt.');
  if (state.members[who.token]) return ok;
  if (Object.keys(state.members).length >= CLASS_MAX_MEMBERS) return fail('Die Klasse ist voll.');
  state.members[who.token] = { id: randomId(), name, avatar: cleanAvatar(typeof who.avatar === 'string' ? who.avatar : ''), lead: false, joinedAt: now };
  state.lastActive = now;
  return ok;
}

/** Ändert Name, Bild und Wappen eines Mitglieds (nach Änderungen am Profil). */
export function updateMember(state: ClassState, token: unknown, who: { name?: unknown; avatar?: unknown; crest?: unknown; frame?: unknown }, now: number): Outcome {
  const member = validToken(token) ? state.members[token] : undefined;
  if (!member) return fail('Du bist nicht in dieser Klasse.');
  const name = typeof who.name === 'string' ? cleanName(who.name) : null;
  if (name) member.name = name;
  if (typeof who.avatar === 'string') member.avatar = cleanAvatar(who.avatar) || member.avatar;
  if ('crest' in who) {
    const { crest } = crestField(who.crest);
    if (crest) member.crest = crest;
    else delete member.crest;
  }
  if ('frame' in who) {
    const { frame } = frameField(who.frame);
    if (frame) member.frame = frame;
    else delete member.frame;
  }
  state.lastActive = now;
  return ok;
}

export function leaveClass(state: ClassState, token: unknown): Outcome {
  if (!validToken(token)) return fail('Ungültige Anmeldung.');
  delete state.pending[token];
  const member = state.members[token];
  if (!member) return ok;
  if (member.lead && leads(state) === 1 && Object.keys(state.members).length > 1) return fail('Du bist die einzige Leitung. Ernenne zuerst jemand anderen oder löse die Klasse auf.');
  if (member.lead) dropPasses(state);
  keepGiven(state, member);
  keepCoop(state, member);
  releaseSigns(state, member);
  delete state.members[token];
  return ok;
}

const mustLead = (state: ClassState, token: unknown): Outcome | null => (validToken(token) && state.members[token]?.lead ? null : fail('Das darf nur die Leitung.'));

export function decide(state: ClassState, token: unknown, id: unknown, accept: boolean, now: number): Outcome {
  const denied = mustLead(state, token);
  if (denied) return denied;
  const found = byId(state.pending, id);
  if (!found) return fail('Diese Anfrage gibt es nicht (mehr).');
  const [key, entry] = found;
  delete state.pending[key];
  if (accept) {
    if (Object.keys(state.members).length >= CLASS_MAX_MEMBERS) return fail('Die Klasse ist voll.');
    state.members[key] = { id: entry.id, name: entry.name, avatar: entry.avatar, ...(entry.crest ? { crest: entry.crest } : {}), ...(entry.frame ? { frame: entry.frame } : {}), lead: false, joinedAt: now };
  }
  state.lastActive = now;
  return ok;
}

export function removeMember(state: ClassState, token: unknown, id: unknown): Outcome {
  const denied = mustLead(state, token);
  if (denied) return denied;
  const found = byId(state.members, id);
  if (!found) return fail('Dieses Mitglied gibt es nicht.');
  if (found[1].lead) return fail('Eine Leitung kann nur selbst gehen oder die Klasse auflösen.');
  keepGiven(state, found[1]);
  keepCoop(state, found[1]);
  releaseSigns(state, found[1]);
  delete state.members[found[0]];
  return ok;
}

/** Geräte-Kennung des Mitglieds mit dieser öffentlichen Kennung (für die Prüfung in der Schule, #743). */
/**
 * Passtier und Anmeldezeit eines Mitglieds merken (#1771, nur mit Schalter; der Server prüft ihn vorher). Gespeichert wird nur der
 * streng geprüfte Tiertext und die Uhrzeit, nie ein Name oder die Figur. Ein ungültiger Tiertext wird nur als Anmeldung gezählt.
 */
export function markSeen(state: ClassState, token: unknown, pet: unknown, now: number): Outcome {
  const member = validToken(token) ? state.members[token] : undefined;
  if (!member) return fail('Du bist nicht in dieser Klasse.');
  const parsed = parsePetCode(pet);
  if (parsed) member.pet = `${parsed.kind}.${parsed.fur}.${parsed.pattern}`;
  else delete member.pet;
  member.seenAt = now;
  return ok;
}

/** Vergisst alle Passtiere und Anmeldezeiten (Schalter aus); `true`, wenn etwas zu löschen war. */
export function clearSeen(state: ClassState): boolean {
  let changed = false;
  for (const member of Object.values(state.members)) {
    if (member.pet !== undefined || member.seenAt !== undefined) changed = true;
    delete member.pet;
    delete member.seenAt;
  }
  return changed;
}

export const tokenOfMember = (state: ClassState, id: unknown): string | null => byId(state.members, id)?.[0] ?? null;

/**
 * Leitung ernennen oder entziehen. `viaSchool`: Der Worker hat geprüft, dass das Mitglied Lehrkraft der Schule der Klasse ist (#743);
 * dann merkt sich die Klasse das. Wird eine Leitung entzogen, ist der Ausweis-Block nicht mehr sicher und fällt weg.
 */
export function setLead(state: ClassState, token: unknown, id: unknown, lead: boolean, viaSchool = false): Outcome {
  const denied = mustLead(state, token);
  if (denied) return denied;
  const found = byId(state.members, id);
  if (!found) return fail('Dieses Mitglied gibt es nicht.');
  if (!lead && found[1].lead && leads(state) === 1) return fail('Es muss mindestens eine Leitung geben.');
  if (lead && !found[1].lead && state.school && !viaSchool) return fail('Nur Lehrkräfte der Schule können Mitleitung werden.');
  const wasLead = found[1].lead;
  found[1].lead = lead;
  if (lead && !wasLead) {
    if (state.school) found[1].viaSchool = true;
    else delete found[1].viaSchool;
  }
  if (!lead) {
    delete found[1].key;
    delete found[1].viaSchool;
    if (wasLead) dropPasses(state);
  }
  return ok;
}

export function configureClass(state: ClassState, token: unknown, change: { name?: unknown; open?: unknown; approval?: unknown; sections?: unknown; leaderboard?: unknown; frames?: unknown; brezelbach?: unknown; seasons?: unknown; story?: unknown; shop?: unknown; learning?: unknown; dueCards?: unknown; aiPerWeek?: unknown; subtraction?: unknown }, now: number): Outcome {
  const denied = mustLead(state, token);
  if (denied) return denied;
  if (change.name !== undefined) {
    const name = cleanClassName(change.name);
    if (!name) return fail('Der Name der Klasse ist nicht erlaubt.');
    state.name = name;
  }
  if (typeof change.open === 'boolean') state.open = change.open;
  if (typeof change.approval === 'boolean') state.approval = change.approval;
  if (typeof change.leaderboard === 'boolean') state.leaderboard = change.leaderboard;
  if (typeof change.frames === 'boolean') state.frames = change.frames;
  if (typeof change.seasons === 'boolean') state.seasons = change.seasons;
  if (typeof change.story === 'boolean') state.story = change.story;
  if (typeof change.shop === 'boolean') state.shop = change.shop;
  if (typeof change.brezelbach === 'boolean') {
    state.brezelbach = change.brezelbach;
    // Abgeschaltet: auch das Dorf fällt aus den vorhandenen Karten.
    if (!change.brezelbach) for (const member of Object.values(state.members)) if (member.card?.village) delete member.card.village;
  }
  if (typeof change.learning === 'boolean') {
    state.learning = change.learning;
    // Wird der Lernstand ausgeschaltet, fällt alles Abgelegte weg (der Server löscht die Daten, siehe `ClassRoom`).
    if (!change.learning) for (const member of Object.values(state.members)) delete member.progressAt;
  }
  if (typeof change.dueCards === 'boolean') state.dueCards = change.dueCards;
  if (change.aiPerWeek !== undefined) {
    if (typeof change.aiPerWeek !== 'number' || !Number.isInteger(change.aiPerWeek) || change.aiPerWeek < 0 || change.aiPerWeek > CLASS_AI_PER_WEEK_MAX) return fail(`Höchstens ${CLASS_AI_PER_WEEK_MAX} KI-Anfragen je Woche.`);
    if (change.aiPerWeek === 0) delete state.aiPerWeek;
    else state.aiPerWeek = change.aiPerWeek;
  }
  // Subtraktionsverfahren (#1839): ein Verfahren aus der Liste der Engine oder `null` für „keine Vorgabe“.
  if (change.subtraction !== undefined) {
    if (change.subtraction === null) delete state.subtraction;
    else if ((SUBTRACTION_METHODS as readonly unknown[]).includes(change.subtraction)) state.subtraction = change.subtraction as SubtractionMethod;
    else return fail('Dieses Subtraktionsverfahren gibt es nicht.');
  }
  const sections = parseSections(change.sections);
  if (sections && Object.keys(sections).length > 0) {
    state.sections = { ...sectionsOf(state), ...sections };
    // Was die Klasse nicht mehr zeigen will, fällt aus den vorhandenen Karten.
    for (const member of Object.values(state.members)) if (member.card) member.card = sanitizeCard(member.card, state.sections, member.card.at) ?? undefined;
  }
  state.lastActive = now;
  return ok;
}

export const mayDissolve = (state: ClassState, token: unknown): boolean => validToken(token) && state.members[token]?.lead === true;

/** Ist dieses Gerät eine Mitleitung, die die Lehrkraft-Rolle in der Schule verloren hat (#743)? Dann ruhen alle Leitungsrechte (SRV-A-7). */
export const isBlockedLead = (state: ClassState, token: unknown, blocked: readonly string[]): boolean => {
  const member = validToken(token) ? state.members[token] : undefined;
  return !!member && member.lead === true && blocked.includes(member.id);
};
export const isClassExpired = (state: ClassState, now: number): boolean => now >= state.lastActive + CLASS_TTL_MS;

/** Was die Karten zeigen dürfen; ist Brezelbach abgeschaltet (#856), fehlt auch der Brezelbach-Abschnitt. */
export const sectionsOf = (state: ClassState): CardSections => ({ ...DEFAULT_CARD_SECTIONS, ...state.sections, ...(state.brezelbach === false ? { brezelbach: false } : {}) });

/** Legt die eigene Klassenkarte ab; die Klasse bestimmt, was sie enthalten darf. */
export function putCard(state: ClassState, token: unknown, card: unknown, now: number): Outcome {
  const member = validToken(token) ? state.members[token] : undefined;
  if (!member) return fail('Du bist nicht in dieser Klasse.');
  const clean = sanitizeCard(card, sectionsOf(state), now);
  if (!clean) return fail('Ungültige Karte.');
  member.card = clean;
  state.lastActive = now;
  return ok;
}

/** Die Sicht für ein Gerät. Ein Fremder sieht nur Name und Zustand, nicht die Mitglieder. */
export function classView(state: ClassState, token: unknown, now = Date.now(), blocked: readonly string[] = [], companions = false, sheetsOn = false): ClassView {
  const member = validToken(token) ? state.members[token] : undefined;
  const lead = member?.lead === true;
  const waiting = validToken(token) && !!state.pending[token];
  return {
    code: state.code,
    name: state.name,
    open: state.open,
    approval: state.approval,
    sections: sectionsOf(state),
    leaderboard: state.leaderboard === true,
    frames: state.frames === true,
    brezelbach: state.brezelbach !== false,
    seasons: state.seasons !== false,
    story: state.story !== false,
    shop: state.shop !== false,
    ...(member && state.brezelbach !== false ? goalView(state, member) : {}),
    ...(member && state.brezelbach !== false ? maibaumView(state) : {}),
    ...(member && state.coop?.length ? { coop: state.coop.map((q) => coopView(state, q)) } : {}),
    // Zeitfenster (#1052): Mitglieder ohne Leitung bekommen nur Pakete im Fenster (samt Schlüssel), die Leitung alle.
    packs: member
      ? (state.packs ?? [])
          .filter((pack) => lead || classPackPhase(pack, now) === 'visible')
          .map(({ id, name, key, at, from, until }) => ({ id, name, key, at, ...(from !== undefined ? { from } : {}), ...(until !== undefined ? { until } : {}) }))
      : [],
    tasks: member ? (state.tasks ?? []).filter((task) => lead || now < task.due + CLASS_TASK_GRACE_MS).sort((a, b) => a.due - b.due).map((task) => ({ ...task })) : [],
    rooms: member ? liveClassRooms(state, now).flatMap((room) => {
      const by = Object.values(state.members).find((m) => m.id === room.by);
      return by ? [{ code: room.code, by: by.id, name: by.name, avatar: by.avatar, at: room.at, mine: by.id === member.id, ...(room.dorf ? { dorf: true as const } : {}) }] : [];
    }) : [],
    learning: state.learning === true,
    dueCards: state.dueCards === true,
    aiPerWeek: state.aiPerWeek ?? 0,
    ...(member && state.subtraction ? { subtraction: state.subtraction } : {}),
    ...(member && sheetsOn && state.sheets?.length
      ? { sheets: state.sheets.map(({ id, name, key, version, at, done }) => ({ id, name, key, version, at, submitted: done?.[member.id] !== undefined, ...(lead ? { by: Object.keys(done ?? {}) } : {}) })) }
      : {}),
    leadKeys: member && (state.learning || (sheetsOn && state.sheets?.length)) ? Object.values(state.members).flatMap((m) => (m.lead && m.key ? [{ id: m.id, key: m.key }] : [])) : [],
    me: member?.id ?? null,
    lead,
    waiting,
    members: member ? Object.values(state.members).map(({ id, name, avatar, crest, frame, lead: l, card, progressAt, pet, seenAt }) => ({ id, name, avatar, ...(crest ? { crest } : {}), ...(frame && state.frames === true ? { frame } : {}), lead: l, ...(card ? { card } : {}), ...(lead && progressAt ? { progressAt } : {}), ...(lead && companions && pet && seenAt ? { pet, seenAt } : {}) })) : [],
    pending: lead ? Object.values(state.pending).map(({ id, name, avatar }) => ({ id, name, avatar })) : [],
    ...(lead ? { tools: liveTools(state).map(({ id, label, by, at, used }) => ({ id, label, by: Object.values(state.members).find((m) => m.id === by)?.name ?? '', at, ...(used ? { used } : {}) })) } : {}),
    ...(lead ? { loginRequests: liveLoginRequests(state, now) } : {}),
    ...(member && state.school ? { school: { ...state.school } } : {}),
    ...(lead && state.schoolRequest ? { schoolRequest: { ...state.schoolRequest } } : {}),
    ...(lead ? { passes: passesView(state, blocked) } : {}),
  };
}

// ---------------------------------------------------------------- Klassenziel von Brezelbach (#857)

/** Ein gehendes Mitglied lässt seinen Beitrag in der Summe, ohne Zuordnung. */
function keepGiven(state: ClassState, member: ClassMember): void {
  if (state.goal && member.give) state.goal.left += member.give;
}

/** Was das Ziel der Klasse braucht: Zeit je Mitglied mal Zahl der Mitglieder. */
export function classGoalTarget(state: ClassState): number {
  const def = classGoalById(state.goal?.id);
  return def ? def.perMemberSeconds * Math.max(1, Object.keys(state.members).length) : 0;
}

/** Beitrag der ganzen Klasse in Sekunden. */
export function classGoalSum(state: ClassState): number {
  return (state.goal?.left ?? 0) + Object.values(state.members).reduce((sum, m) => sum + (m.give ?? 0), 0);
}

function goalView(state: ClassState, member: ClassMember): { goal?: ClassGoalView } {
  if (!state.goal || !classGoalById(state.goal.id)) return {};
  return { goal: { id: state.goal.id, sum: classGoalSum(state), target: classGoalTarget(state), ...(state.goal.reachedAt ? { reachedAt: state.goal.reachedAt } : {}), mine: member.give ?? 0 } };
}

/** Die Leitung wählt das (nächste) Klassenziel; die Beiträge beginnen von vorn. */
export function setClassGoal(state: ClassState, token: unknown, goalId: unknown, now: number): Outcome {
  const denied = mustLead(state, token);
  if (denied) return denied;
  if (!classGoalById(goalId)) return fail('Dieses Klassenziel gibt es nicht.');
  state.goal = { id: String(goalId), startedAt: now, left: 0 };
  for (const member of Object.values(state.members)) delete member.give;
  state.lastActive = now;
  return ok;
}

/**
 * Ein Mitglied trägt gutgeschriebene Backzeit zum Klassenziel bei. Grenzen gegen Schummeln: höchstens
 * `CLASS_GOAL_MAX_STEP_SECONDS` je Beitrag und `CLASS_GOAL_MAX_DAY_SECONDS` je Tag (UTC); ganze Sekunden.
 * Ist das Ziel erreicht, zählt nichts mehr, bis die Leitung ein neues wählt.
 */
export function giveToGoal(state: ClassState, token: unknown, seconds: unknown, now: number): Outcome {
  const member = validToken(token) ? state.members[token] : undefined;
  if (!member) return fail('Du bist nicht in dieser Klasse.');
  if (state.brezelbach === false) return fail('Mutschelland ist in dieser Klasse ausgeschaltet.');
  if (!state.goal || !classGoalById(state.goal.id)) return fail('Die Klasse hat noch kein Ziel.');
  if (typeof seconds !== 'number' || !Number.isInteger(seconds) || seconds < 1 || seconds > CLASS_GOAL_MAX_STEP_SECONDS) return fail('Ungültiger Beitrag.');
  if (state.goal.reachedAt) return ok;
  const day = new Date(now).toISOString().slice(0, 10);
  const today = member.giveDay?.day === day ? member.giveDay.seconds : 0;
  const allowed = Math.min(seconds, CLASS_GOAL_MAX_DAY_SECONDS - today);
  if (allowed <= 0) return ok;
  member.give = (member.give ?? 0) + allowed;
  member.giveDay = { day, seconds: today + allowed };
  if (classGoalSum(state) >= classGoalTarget(state)) state.goal.reachedAt = now;
  state.lastActive = now;
  return ok;
}

// ---------------------------------------------------------------- Gemeinsame Quests (Q6, #1658)

/** Ein gehendes Mitglied lässt seine Beiträge in der Summe, ohne Zuordnung. */
function keepCoop(state: ClassState, member: ClassMember): void {
  for (const quest of state.coop ?? []) quest.left += member.coop?.[quest.id] ?? 0;
}

/** Summe der Klasse für eine gemeinsame Quest. */
export function classCoopSum(state: ClassState, quest: ClassCoop): number {
  return quest.left + Object.values(state.members).reduce((sum, m) => sum + (m.coop?.[quest.id] ?? 0), 0);
}

function coopView(state: ClassState, quest: ClassCoop): ClassCoopView {
  return { id: quest.id, spec: quest.spec, target: quest.target, sum: Math.min(quest.target, classCoopSum(state, quest)), ...(quest.reachedAt ? { reachedAt: quest.reachedAt } : {}) };
}

/** Die Leitung legt eine gemeinsame Quest an (höchstens `CLASS_MAX_COOP`). Die Beiträge beginnen bei 0. */
export function addClassCoop(state: ClassState, token: unknown, quest: { id?: unknown; spec?: unknown; target?: unknown }, now: number): Outcome {
  const denied = mustLead(state, token);
  if (denied) return denied;
  if (typeof quest.id !== 'string' || !CLASS_COOP_ID.test(quest.id)) return fail('Ungültige Kennung der Quest.');
  if (typeof quest.spec !== 'string' || quest.spec.length < 3 || quest.spec.length > CLASS_COOP_SPEC_MAX || !COOP_SPEC.test(quest.spec)) return fail('Ungültige Quest.');
  if (typeof quest.target !== 'number' || !Number.isInteger(quest.target) || quest.target < 1 || quest.target > CLASS_COOP_TARGET_MAX) return fail('Ungültiges Ziel.');
  const list = state.coop ?? [];
  if (list.some((q) => q.id === quest.id)) return fail('Diese Quest gibt es schon.');
  if (list.length >= CLASS_MAX_COOP) return fail(`Höchstens ${CLASS_MAX_COOP} gemeinsame Quests.`);
  state.coop = [...list, { id: quest.id, spec: quest.spec, target: quest.target, startedAt: now, left: 0 }];
  state.lastActive = now;
  return ok;
}

/** Die Leitung nimmt eine gemeinsame Quest weg; ihre Beiträge fallen mit weg. */
export function removeClassCoop(state: ClassState, token: unknown, id: unknown): Outcome {
  const denied = mustLead(state, token);
  if (denied) return denied;
  const list = state.coop ?? [];
  if (!list.some((q) => q.id === id)) return ok;
  state.coop = list.filter((q) => q.id !== id);
  if (state.coop.length === 0) delete state.coop;
  for (const member of Object.values(state.members)) {
    if (member.coop) {
      delete member.coop[id as string];
      if (Object.keys(member.coop).length === 0) delete member.coop;
    }
  }
  return ok;
}

/**
 * Ein Mitglied meldet, wie viel es selbst zu einer gemeinsamen Quest beigetragen hat (die eigene Gesamtzahl, nicht den Zuwachs).
 * Der Server behält das Maximum: Wiederholen schadet nie, die Zahl wächst nur. Die Leitung zählt nicht mit. Mehr als das
 * Soll der Klasse zählt nicht. Nach außen geht nur die Summe (`ClassView.coop`), nie die Zahl eines Mitglieds.
 */
export function reportCoop(state: ClassState, token: unknown, id: unknown, count: unknown, now: number): Outcome {
  const member = validToken(token) ? state.members[token] : undefined;
  if (!member) return fail('Du bist nicht in dieser Klasse.');
  if (member.lead) return fail('Die Leitung zählt nicht mit.');
  const quest = state.coop?.find((q) => q.id === id);
  if (!quest) return fail('Diese Quest gibt es nicht (mehr).');
  if (typeof count !== 'number' || !Number.isInteger(count) || count < 0 || count > CLASS_COOP_TARGET_MAX) return fail('Ungültiger Beitrag.');
  const next = Math.min(count, quest.target);
  if (next > (member.coop?.[quest.id] ?? 0)) member.coop = { ...member.coop, [quest.id]: next };
  if (!quest.reachedAt && classCoopSum(state, quest) >= quest.target) quest.reachedAt = now;
  state.lastActive = now;
  return ok;
}

// ---------------------------------------------------------------- Klassen-Maibaum (#987)

/** Der Klassen-Maibaum in der Sicht eines Mitglieds: `mask` hat ein Bit je Zunft (0 bis 5), die schon ein Schild angehängt hat. */
export interface ClassMaibaumView {
  year: number;
  mask: number;
  /** Wer welches Schild angehängt hat (nur für Mitglieder derselben Klasse sichtbar); Zunft 0 bis 5. */
  hangers: { guild: number; name: string; avatar: string }[];
}

/** Zahl der Zunftschilder am Maibaum. */
export const CLASS_MAIBAUM_SIGNS = 6;
/** Alle Schilder gehängt. */
export const CLASS_MAIBAUM_FULL = (1 << CLASS_MAIBAUM_SIGNS) - 1;

const utcYear = (now: number): number => new Date(now).getUTCFullYear();
/** Das Maifest läuft nach der Uhr des Servers im Mai (UTC), damit niemand mit der Gerätezeit schummelt. */
const isMay = (now: number): boolean => new Date(now).getUTCMonth() === 4;

function maibaumView(state: ClassState): { maibaum?: ClassMaibaumView } {
  const tree = state.maibaum;
  // Der Baum eines früheren Jahres bleibt stehen, bis im neuen Mai das erste Schild hängt: er zeigt das Jahr mit.
  if (!tree || !Number.isInteger(tree.mask) || tree.mask < 1) return {};
  const byId = new Map(Object.values(state.members).map((m) => [m.id, m]));
  const hangers = Object.entries(tree.by ?? {}).flatMap(([guild, id]) => {
    const member = byId.get(id);
    return member ? [{ guild: Number(guild), name: member.name, avatar: member.avatar }] : [];
  }).sort((a, b) => a.guild - b.guild);
  return { maibaum: { year: tree.year, mask: tree.mask & CLASS_MAIBAUM_FULL, hangers } };
}

/** Ein gehendes Mitglied lässt seine Schilder am Baum hängen, aber ohne seinen Namen. */
function releaseSigns(state: ClassState, member: ClassMember): void {
  const by = state.maibaum?.by;
  if (!by) return;
  for (const [guild, id] of Object.entries(by)) if (id === member.id) delete by[guild];
}

/**
 * Ein Mitglied hängt das Schild einer Zunft an den Klassen-Maibaum (nur im Mai, Servertag). Der Server merkt sich das Bit der
 * Zunft und die Mitglieds-Kennung des Anhängers (Anzeige nur innerhalb der Klasse; sie fällt weg, wenn das Mitglied geht).
 * Ein neues Jahr beginnt mit einem leeren Baum. Doppelte Schilder zählen nicht.
 */
export function hangMaibaumSign(state: ClassState, token: unknown, guild: unknown, now: number): Outcome {
  const member = validToken(token) ? state.members[token] : undefined;
  if (!member) return fail('Du bist nicht in dieser Klasse.');
  if (state.brezelbach === false) return fail('Mutschelland ist in dieser Klasse ausgeschaltet.');
  if (typeof guild !== 'number' || !Number.isInteger(guild) || guild < 0 || guild >= CLASS_MAIBAUM_SIGNS) return fail('Ungültiges Schild.');
  if (!isMay(now)) return fail('Der Maibaum wird nur im Mai geschmückt.');
  const year = utcYear(now);
  const tree = state.maibaum && state.maibaum.year === year ? state.maibaum : { year, mask: 0 };
  // Das erste Schild einer Zunft zählt; der Name des Mitglieds wird nur für die Anzeige in der Klasse gemerkt.
  if ((tree.mask & (1 << guild)) === 0) tree.by = { ...tree.by, [guild]: member.id };
  tree.mask |= 1 << guild;
  state.maibaum = tree;
  state.lastActive = now;
  return ok;
}

// ---------------------------------------------------------------- Offene Räume der Klasse (#151)

/** Die noch frischen Räume der Klasse, neueste zuerst. */
export function liveClassRooms(state: ClassState, now: number): ClassRoomEntry[] {
  return (state.rooms ?? []).filter((room) => now - room.at < CLASS_ROOM_TTL_MS).sort((a, b) => b.at - a.at);
}

/** Ein Mitglied meldet einen Raum, den es für die Klasse geöffnet hat. Der Raum bleibt nicht öffentlich; nur Mitglieder sehen den Code hier. */
export function announceClassRoom(state: ClassState, token: unknown, roomCode: unknown, now: number, village = false): Outcome {
  const member = validToken(token) ? state.members[token] : undefined;
  if (!member) return fail('Du bist nicht in dieser Klasse.');
  const code = typeof roomCode === 'string' ? parseRoomCode(roomCode) : null;
  if (!code) return fail('Ungültiger Tischcode.');
  // Klassendorf (D5 #1906): nur die Leitung öffnet es; ein neues ersetzt das alte.
  if (village && !member.lead) return fail('Das Klassendorf öffnet nur die Leitung.');
  const rooms = liveClassRooms(state, now).filter((room) => room.code !== code && !(village && room.dorf));
  rooms.unshift({ code, by: member.id, at: now, ...(village ? { dorf: true as const } : {}) });
  state.rooms = rooms.slice(0, CLASS_MAX_ROOMS);
  state.lastActive = now;
  return ok;
}

/** Den eigenen Raum aus der Liste nehmen; die Leitung darf jeden nehmen. */
export function closeClassRoom(state: ClassState, token: unknown, roomCode: unknown): Outcome {
  const member = validToken(token) ? state.members[token] : undefined;
  if (!member) return fail('Du bist nicht in dieser Klasse.');
  const rooms = state.rooms ?? [];
  const found = rooms.find((room) => room.code === roomCode);
  if (!found) return fail('Diesen Tisch gibt es in der Liste nicht.');
  if (found.by !== member.id && !member.lead) return fail('Das darf nur, wer den Tisch eröffnet hat, oder die Leitung.');
  state.rooms = rooms.filter((room) => room !== found);
  return ok;
}

// ---------------------------------------------------------------- Klassenausweise der Leitungen (#743)

/** Höchstens so viele Leitungen bekommen den Ausweis-Block (Klassenleitung plus fünf). */
export const PASSES_MAX_RECIPIENTS = 6;
export const PASSES_MAX_CHARS = PROGRESS_MAX_CHARS;

/** Wer den nächsten Block bekommt: Leitungen mit Schlüssel, nicht gesperrt, die ersten sechs nach Beitritt. */
export function passRecipients(state: ClassState, blocked: readonly string[] = []): { id: string; key: string }[] {
  return Object.values(state.members)
    .filter((m) => m.lead && m.key && !blocked.includes(m.id))
    .sort((a, b) => a.joinedAt - b.joinedAt || a.id.localeCompare(b.id))
    .slice(0, PASSES_MAX_RECIPIENTS)
    .map((m) => ({ id: m.id, key: m.key! }));
}

/** Kennungen der Empfänger aus der äußeren Hülle eines Blocks (der Inhalt bleibt verschlüsselt); null, wenn sie nicht stimmt. */
export function passEnvelopeRecipients(blob: string): string[] | null {
  try {
    const padded = blob.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(blob.length / 4) * 4, '=');
    const parsed = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(padded), (c) => c.charCodeAt(0)))) as { v?: unknown; i?: unknown; c?: unknown; to?: unknown };
    if (parsed.v !== 1 || typeof parsed.i !== 'string' || typeof parsed.c !== 'string' || !parsed.to || typeof parsed.to !== 'object') return null;
    const ids = Object.keys(parsed.to);
    return ids.every((id) => /^[0-9a-f]{8}$/.test(id)) ? ids : null;
  } catch {
    return null;
  }
}

/** Was eine Leitung über den Block weiß (ohne den Block). */
export function passesView(state: ClassState, blocked: readonly string[] = []): ClassPassesView {
  const recipients = passRecipients(state, blocked);
  const stored = state.passes;
  return {
    v: stored?.v ?? 0,
    at: stored?.at ?? 0,
    recipients,
    missing: recipients.filter((r) => !stored?.leads.some((l) => l.id === r.id && l.key === r.key)).map((r) => r.id),
    waitingKey: Object.values(state.members).filter((m) => m.lead && !m.key).map((m) => m.id),
    blocked: Object.values(state.members).filter((m) => m.lead && blocked.includes(m.id)).map((m) => m.id),
    stale: state.passesStale === true,
  };
}

/** Darf dieses Gerät den Ausweis-Block abrufen? Nur eine Leitung, die nicht gesperrt ist. */
export function mayReadPasses(state: ClassState, token: unknown, blocked: readonly string[] = []): Outcome {
  const denied = mustLead(state, token);
  if (denied) return denied;
  if (blocked.includes(state.members[token as string]!.id)) return fail('Dein Zugriff auf die Ausweise ruht: Du bist keine Lehrkraft der Schule mehr.');
  return ok;
}

/**
 * Einen Ausweis-Block ablegen. `base` ist der zuletzt gelesene Stand (sonst Fehler `stale`: neu lesen und zusammenführen).
 * Der Block muss genau für die aktuellen Empfänger eingepackt sein: niemand wird still ausgelassen, kein Fremder hineingepackt.
 */
export function storePasses(state: ClassState, token: unknown, blob: unknown, base: unknown, blocked: readonly string[], now: number): Outcome {
  const denied = mayReadPasses(state, token, blocked);
  if ('error' in denied) return denied;
  if (typeof blob !== 'string' || blob.length === 0 || blob.length > PASSES_MAX_CHARS || !PROGRESS_BLOB.test(blob)) return fail('Ungültiger Block.');
  if (base !== (state.passes?.v ?? 0)) return fail('stale');
  const recipients = passRecipients(state, blocked);
  const inside = passEnvelopeRecipients(blob);
  if (!inside || inside.length !== recipients.length || !recipients.every((r) => inside.includes(r.id))) return fail('Der Block ist nicht für alle Leitungen der Klasse eingepackt.');
  state.passes = { v: (state.passes?.v ?? 0) + 1, at: now, by: state.members[token as string]!.id, leads: recipients };
  delete state.passesStale;
  state.lastActive = now;
  return ok;
}

/** Der Block ist nicht mehr sicher (eine Leitung ging): Angaben streichen; der Worker löscht den Block selbst. */
export function dropPasses(state: ClassState): void {
  if (state.passes) state.passesStale = true;
  delete state.passes;
}

// ---------------------------------------------------------------- Pakete und Lernstand (#224)

/** Die Leitung legt ein geteiltes Paket in die Klasse. */
export function addClassPack(state: ClassState, token: unknown, pack: { name?: unknown; key?: unknown }, now: number): Outcome {
  const denied = mustLead(state, token);
  if (denied) return denied;
  return putPack(state, pack, now);
}

function putPack(state: ClassState, pack: { name?: unknown; key?: unknown }, now: number): Outcome {
  const name = typeof pack.name === 'string' ? cleanName(pack.name, CLASS_PACK_NAME_MAX) : null;
  if (!name || typeof pack.key !== 'string' || !SHARE_KEY.test(pack.key)) return fail('Name oder Link des Pakets fehlt.');
  const packs = state.packs ?? [];
  const same = packs.find((p) => p.key === pack.key);
  if (same) {
    // Gleicher Link: nur Name und Zeit nachführen.
    same.name = name;
    same.at = now;
  } else {
    if (packs.length >= CLASS_MAX_PACKS) return fail(`Eine Klasse kann höchstens ${CLASS_MAX_PACKS} Pakete haben.`);
    packs.push({ id: randomId(), name, key: pack.key, at: now });
  }
  state.packs = packs;
  state.lastActive = now;
  return ok;
}

export function removeClassPack(state: ClassState, token: unknown, id: unknown): Outcome {
  const denied = mustLead(state, token);
  if (denied) return denied;
  const packs = state.packs ?? [];
  if (!packs.some((p) => p.id === id)) return fail('Dieses Paket gibt es nicht.');
  state.packs = packs.filter((p) => p.id !== id);
  if (state.tasks) state.tasks = state.tasks.filter((task) => task.pack !== id);
  return ok;
}

/** Die Leitung stellt eine Aufgabe: Paket der Klasse, Spiel und Frist in der Zukunft (höchstens ein Jahr). */
export function addClassTask(state: ClassState, token: unknown, task: { pack?: unknown; game?: unknown; due?: unknown; note?: unknown; from?: unknown; count?: unknown; level?: unknown; hints?: unknown }, now: number): Outcome {
  const denied = mustLead(state, token);
  if (denied) return denied;
  if (!(state.packs ?? []).some((p) => p.id === task.pack)) return fail('Dieses Paket gibt es nicht.');
  if (typeof task.game !== 'string' || !GAME_ID.test(task.game)) return fail('Das Spiel fehlt.');
  if (typeof task.due !== 'number' || !Number.isSafeInteger(task.due) || task.due <= now) return fail('Die Frist muss in der Zukunft liegen.');
  if (task.due > now + 366 * 86_400_000) return fail('Die Frist liegt zu weit in der Zukunft.');
  const note = typeof task.note === 'string' ? cleanName(task.note, CLASS_TASK_NOTE_MAX) : null;
  // Aufgabenpaket (#1901): alles optional; ungültige Angaben werden abgelehnt, nicht stillschweigend geändert.
  if (task.from !== undefined && task.from !== null && (typeof task.from !== 'number' || !Number.isSafeInteger(task.from) || task.from >= task.due)) return fail('Die Freischaltung muss vor der Frist liegen.');
  if (task.count !== undefined && task.count !== null && (typeof task.count !== 'number' || !Number.isInteger(task.count) || task.count < 1 || task.count > CLASS_TASK_COUNT_MAX)) return fail(`Die Anzahl muss zwischen 1 und ${CLASS_TASK_COUNT_MAX} liegen.`);
  if (task.level !== undefined && task.level !== null && task.level !== 'g' && task.level !== 'm' && task.level !== 'e') return fail('Das Niveau ist unbekannt.');
  const tasks = (state.tasks ?? []).filter((t) => now < t.due + CLASS_TASK_GRACE_MS);
  if (tasks.length >= CLASS_MAX_TASKS) return fail(`Eine Klasse kann höchstens ${CLASS_MAX_TASKS} Aufgaben haben.`);
  tasks.push({
    id: randomId(),
    pack: task.pack as string,
    game: task.game,
    due: task.due,
    ...(note ? { note } : {}),
    ...(typeof task.from === 'number' ? { from: task.from } : {}),
    ...(typeof task.count === 'number' ? { count: task.count } : {}),
    ...(task.level === 'g' || task.level === 'm' || task.level === 'e' ? { level: task.level } : {}),
    ...(task.hints === false ? { hints: false as const } : {}),
    at: now,
  });
  state.tasks = tasks;
  state.lastActive = now;
  return ok;
}

export function removeClassTask(state: ClassState, token: unknown, id: unknown): Outcome {
  const denied = mustLead(state, token);
  if (denied) return denied;
  const tasks = state.tasks ?? [];
  if (!tasks.some((t) => t.id === id)) return fail('Diese Aufgabe gibt es nicht.');
  state.tasks = tasks.filter((t) => t.id !== id);
  return ok;
}

/**
 * Die Leitung setzt das Zeitfenster eines Pakets (#1052). `from`/`until`: Zeitpunkt in ms oder `null` (keine Grenze). `until` muss nach
 * `from` und nach jetzt liegen; beide höchstens `CLASS_PACK_WINDOW_MAX_MS` in der Zukunft. Kopien, die Mitglieder schon übernommen haben,
 * bleiben auf ihren Geräten (Entscheidung Cornelius, 30.11.2026) – das Fenster regelt nur, was die Klasse zeigt und an wen sie den Schlüssel gibt.
 */
export function setClassPackWindow(state: ClassState, token: unknown, id: unknown, window: { from?: unknown; until?: unknown }, now: number): Outcome {
  const denied = mustLead(state, token);
  if (denied) return denied;
  const pack = (state.packs ?? []).find((p) => p.id === id);
  if (!pack) return fail('Dieses Paket gibt es nicht.');
  return applyPackWindow(state, pack, window, now);
}

function applyPackWindow(state: ClassState, pack: ClassPack, window: { from?: unknown; until?: unknown }, now: number): Outcome {
  const read = (value: unknown): number | null | false => (value === null || value === undefined ? null : typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : false);
  const from = read(window.from);
  const until = read(window.until);
  if (from === false || until === false) return fail('Ungültiges Datum.');
  const latest = now + CLASS_PACK_WINDOW_MAX_MS;
  if ((from !== null && from > latest) || (until !== null && until > latest)) return fail('Das Datum liegt zu weit in der Zukunft.');
  if (until !== null && until <= now) return fail('Das Ende muss in der Zukunft liegen.');
  if (from !== null && until !== null && until <= from) return fail('Das Ende muss nach dem Beginn liegen.');
  if (from === null) delete pack.from;
  else pack.from = from;
  if (until === null) delete pack.until;
  else pack.until = until;
  state.lastActive = now;
  return ok;
}

// ---------------------------------------------------------------- Werkzeug-Zugänge (#1145)

export function addClassTool(state: ClassState, token: unknown, tool: { label?: unknown; hash?: unknown }, now: number): Outcome {
  const denied = mustLead(state, token);
  if (denied) return denied;
  const label = typeof tool.label === 'string' ? cleanName(tool.label, CLASS_TOOL_LABEL_MAX) : null;
  if (!label || typeof tool.hash !== 'string' || !TOOL_HASH.test(tool.hash)) return fail('Name oder Schlüssel des Zugangs fehlt.');
  const tools = liveTools(state);
  if (tools.some((x) => x.hash === tool.hash)) return fail('Diesen Zugang gibt es schon.');
  if (tools.length >= CLASS_MAX_TOOLS) return fail(`Eine Klasse kann höchstens ${CLASS_MAX_TOOLS} Werkzeug-Zugänge haben.`);
  state.tools = [...tools, { id: randomId(), hash: tool.hash, label, by: state.members[token as string]!.id, at: now }];
  state.lastActive = now;
  return ok;
}

/** Widerrufen darf jede Leitung der Klasse. */
export function removeClassTool(state: ClassState, token: unknown, id: unknown): Outcome {
  const denied = mustLead(state, token);
  if (denied) return denied;
  const tools = state.tools ?? [];
  if (!tools.some((x) => x.id === id)) return fail('Diesen Zugang gibt es nicht.');
  state.tools = tools.filter((x) => x.id !== id);
  return ok;
}

/** Zugänge, deren Anlegerin oder Anleger noch Leitung ist. */
function liveTools(state: ClassState): ClassTool[] {
  const leads = new Set(Object.values(state.members).filter((m) => m.lead).map((m) => m.id));
  return (state.tools ?? []).filter((x) => leads.has(x.by));
}

/** Entfernt Zugänge von Mitgliedern, die nicht mehr leiten (nach `leave`, `remove`, `lead`), damit sie nie wieder aufleben. */
export function pruneClassTools(state: ClassState): void {
  if (state.tools) state.tools = liveTools(state);
}

/** Der Zugang zu diesem Prüfwert, nur solange er gilt. */
export const findClassTool = (state: ClassState, hash: string): ClassTool | null => liveTools(state).find((x) => x.hash === hash) ?? null;

/** Was ein Werkzeug von der Klasse sieht: Name und Pakete – keine Mitglieder, keine Linkschlüssel. */
export function classToolView(state: ClassState, tool: ClassTool, now: number): { name: string; packs: { id: string; name: string; from?: number; until?: number; phase: ClassPackPhase; own: boolean }[] } {
  return {
    name: state.name,
    packs: (state.packs ?? []).map((p) => ({ id: p.id, name: p.name, ...(p.from !== undefined ? { from: p.from } : {}), ...(p.until !== undefined ? { until: p.until } : {}), phase: classPackPhase(p, now), own: p.tool === tool.id })),
  };
}

/** Ein Werkzeug legt ein Paket in die Klasse (oder erneuert sein eigenes) und setzt dabei gleich das Zeitfenster. */
export function toolPutPack(state: ClassState, tool: ClassTool, pack: { name?: unknown; key?: unknown; from?: unknown; until?: unknown }, now: number): { id: string } | { error: string } {
  const before = (state.packs ?? []).find((p) => p.key === pack.key);
  if (before && before.tool !== tool.id) return { error: 'Dieses Paket hat jemand anderes eingestellt.' };
  const next = structuredClone(state);
  const put = putPack(next, pack, now);
  if ('error' in put) return put;
  const added = next.packs!.find((p) => p.key === pack.key)!;
  added.tool = tool.id;
  const window = applyPackWindow(next, added, pack, now);
  if ('error' in window) return window;
  // Erst jetzt übernehmen, damit ein ungültiges Fenster kein Paket ohne Ende hinterlässt.
  state.packs = next.packs;
  state.lastActive = now;
  return { id: added.id };
}

/** Ein Werkzeug ändert das Zeitfenster eines Pakets, das es selbst eingestellt hat. */
export function toolPackWindow(state: ClassState, tool: ClassTool, id: unknown, window: { from?: unknown; until?: unknown }, now: number): Outcome {
  const pack = (state.packs ?? []).find((p) => p.id === id);
  if (!pack || pack.tool !== tool.id) return fail('Dieses Paket hat der Zugang nicht eingestellt.');
  return applyPackWindow(state, pack, window, now);
}

/** Eine Leitung hinterlegt ihren öffentlichen Schlüssel; Mitglieder verschlüsseln ihren Lernstand dafür. */
export function setLeadKey(state: ClassState, token: unknown, key: unknown): Outcome {
  const denied = mustLead(state, token);
  if (denied) return denied;
  if (typeof key !== 'string' || !PUBLIC_KEY.test(key)) return fail('Ungültiger Schlüssel.');
  state.members[token as string]!.key = key;
  return ok;
}

/** Darf dieses Mitglied seinen Lernstand ablegen? Nur bei eingeschaltetem Lernstand und mit vorhandener Leitungs-Schlüssel. */
export function mayStoreProgress(state: ClassState, token: unknown, blob: unknown): Outcome {
  const member = validToken(token) ? state.members[token] : undefined;
  if (!member) return fail('Du bist nicht in dieser Klasse.');
  if (!state.learning) return fail('Die Leitung sieht den Lernstand gerade nicht.');
  if (typeof blob !== 'string' || blob.length === 0 || blob.length > PROGRESS_MAX_CHARS || !PROGRESS_BLOB.test(blob)) return fail('Ungültiger Lernstand.');
  return ok;
}

export function markProgress(state: ClassState, token: string, now: number): void {
  const member = state.members[token];
  if (member) member.progressAt = now;
  state.lastActive = now;
}

/** Nimmt den Lernstand weg (Mitglied widerruft). */
export function clearProgress(state: ClassState, token: string): void {
  const member = state.members[token];
  if (member) delete member.progressAt;
}

// ---------------------------------------------------------------- Arbeitsblätter mit Abgabe (#2247, Weg C)

/** Die Leitung gibt ein Blatt an die Klasse. Ohne Schlüssel einer Leitung könnte niemand verschlüsseln. */
export function addClassSheet(state: ClassState, token: unknown, sheet: { name?: unknown; key?: unknown; version?: unknown }, now: number): Outcome {
  const denied = mustLead(state, token);
  if (denied) return denied;
  const name = typeof sheet.name === 'string' ? cleanName(sheet.name, CLASS_PACK_NAME_MAX) : null;
  if (!name || typeof sheet.key !== 'string' || !SHARE_KEY.test(sheet.key)) return fail('Name oder Link des Blatts fehlt.');
  const version = sheet.version === 'B' ? 'B' : 'A';
  if (!Object.values(state.members).some((m) => m.lead && m.key)) return fail('Der Schlüssel der Leitung fehlt. Bitte die Seite neu laden.');
  const sheets = state.sheets ?? [];
  const same = sheets.find((s) => s.key === sheet.key && s.version === version);
  if (same) same.name = name;
  else {
    if (sheets.length >= CLASS_MAX_SHEETS) return fail(`Eine Klasse kann höchstens ${CLASS_MAX_SHEETS} Blätter haben.`);
    sheets.push({ id: randomId(), name, key: sheet.key, version, at: now });
  }
  state.sheets = sheets;
  state.lastActive = now;
  return ok;
}

/** Die Leitung nimmt ein Blatt zurück; `drop` sind die Speichereinträge der Abgaben, die gelöscht werden müssen. */
export function removeClassSheet(state: ClassState, token: unknown, id: unknown): { error: string } | { ok: true; drop: string[] } {
  const denied = mustLead(state, token);
  if (denied) return denied as { error: string };
  const sheet = state.sheets?.find((s) => s.id === id);
  if (!sheet) return { error: 'Dieses Blatt gibt es nicht.' };
  state.sheets = state.sheets!.filter((s) => s !== sheet);
  if (state.sheets.length === 0) delete state.sheets;
  return { ok: true, drop: Object.keys(sheet.done ?? {}).map((member) => sheetStorageKey(sheet.id, member)) };
}

/** Legt die Abgabe eines Kindes an (eine neue ersetzt die alte). Nur Mitglieder ohne Leitung; `storageKey`: dorthin gehört der Block. */
export function submitClassSheet(state: ClassState, token: unknown, id: unknown, blob: unknown, now: number): { error: string } | { ok: true; storageKey: string } {
  const member = validToken(token) ? state.members[token] : undefined;
  if (!member) return { error: 'Du bist nicht in dieser Klasse.' };
  if (member.lead) return { error: 'Die Leitung gibt nichts ab.' };
  const sheet = state.sheets?.find((s) => s.id === id);
  if (!sheet) return { error: 'Dieses Blatt gibt es in der Klasse nicht (mehr).' };
  if (typeof blob !== 'string' || blob.length === 0 || !PROGRESS_BLOB.test(blob)) return { error: 'Ungültige Abgabe.' };
  if (blob.length > SHEET_BLOB_MAX_CHARS) return { error: 'Deine Antworten sind zu lang zum Abgeben.' };
  sheet.done = { ...sheet.done, [member.id]: now };
  state.lastActive = now;
  return { ok: true, storageKey: sheetStorageKey(sheet.id, member.id) };
}

/** Das Kind zieht seine Abgabe zurück. */
export function withdrawClassSheet(state: ClassState, token: unknown, id: unknown): { error: string } | { ok: true; drop: string[] } {
  const member = validToken(token) ? state.members[token] : undefined;
  if (!member) return { error: 'Du bist nicht in dieser Klasse.' };
  const sheet = state.sheets?.find((s) => s.id === id);
  if (!sheet) return { ok: true, drop: [] };
  if (sheet.done) delete sheet.done[member.id];
  return { ok: true, drop: [sheetStorageKey(sheet.id, member.id)] };
}

/** Streicht Abgaben von Kindern, die nicht mehr in der Klasse sind, und abgelaufene; gibt die zu löschenden Speichereinträge zurück. */
export function pruneClassSheets(state: ClassState, now: number): string[] {
  const present = new Set(Object.values(state.members).map((m) => m.id));
  const drop: string[] = [];
  for (const sheet of state.sheets ?? []) {
    for (const [member, at] of Object.entries(sheet.done ?? {})) {
      if (present.has(member) && now < at + SHEET_SUBMISSION_TTL_MS) continue;
      delete sheet.done![member];
      drop.push(sheetStorageKey(sheet.id, member));
    }
  }
  return drop;
}

/** Wann die nächste Abgabe abläuft (für den Wecker der Klasse), oder `null`. */
export function nextSheetExpiry(state: ClassState): number | null {
  const times = (state.sheets ?? []).flatMap((s) => Object.values(s.done ?? {}));
  return times.length ? Math.min(...times) + SHEET_SUBMISSION_TTL_MS : null;
}

// ---------------------------------------------------------------- Fällige Karten der Klasse (#224)

export const DUE_MAX_CARDS = 300;
export const DUE_REPORT_DAYS = 14;
/** Erst ab so vielen Meldungen gibt es eine Auswertung, damit niemand aus der Liste erraten kann, wer was fällig hat. */
export const DUE_MIN_REPORTERS = 3;
export const DUE_TOP = 100;
// Eine guid, höchstens so lang wie `GUID_MAX` der Sammlung.
const CARD_KEY = /^[\x21-\x7e]{1,100}$/;

/** Prüft die Meldung eines Geräts: nur Kennungen von Karten (die guid der Notiz), keine Namen. */
export function cleanDueReport(cards: unknown): string[] | null {
  if (!Array.isArray(cards) || cards.length > DUE_MAX_CARDS) return null;
  const out: string[] = [];
  for (const card of cards) {
    if (typeof card !== 'string' || !CARD_KEY.test(card)) return null;
    if (!out.includes(card)) out.push(card);
  }
  return out;
}

export function mayReportDue(state: ClassState, token: unknown): Outcome {
  if (!validToken(token) || !state.members[token]) return fail('Du bist nicht in dieser Klasse.');
  if (!state.dueCards) return fail('Die Leitung sammelt gerade keine fälligen Karten.');
  return ok;
}

/** Wie viele Geräte haben die Karte als fällig gemeldet? Nur aktuelle Meldungen zählen; unter `DUE_MIN_REPORTERS` Meldungen gibt es nichts zu sehen. */
export function aggregateDue(reports: readonly { at: number; cards: readonly string[] }[], now: number): { reporters: number; cards: { card: string; n: number }[] } {
  const fresh = reports.filter((r) => now - r.at < DUE_REPORT_DAYS * 24 * 60 * 60 * 1000);
  if (fresh.length < DUE_MIN_REPORTERS) return { reporters: fresh.length, cards: [] };
  const counts = new Map<string, number>();
  for (const report of fresh) for (const card of report.cards) counts.set(card, (counts.get(card) ?? 0) + 1);
  const cards = [...counts].map(([card, n]) => ({ card, n })).sort((a, b) => b.n - a.n || a.card.localeCompare(b.card)).slice(0, DUE_TOP);
  return { reporters: fresh.length, cards };
}

/**
 * Rollen einer Klasse im Rollenmodell der Organisationen (#232): Eine Klasse ist eine Gruppe mit Lehrkräften als Leitung. Die
 * dienstälteste Leitung gilt als Betreiber, weitere Leitungen als Leitung, Schüler haben keine Rolle. So kann eine Klasse
 * Turniere und Serien tragen, ohne dass ihr Speicher umgebaut werden muss.
 */
export function classRoles(state: ClassState, token: unknown): OrgRole[] {
  const member = validToken(token) ? state.members[token] : undefined;
  if (!member?.lead) return [];
  const oldest = Object.entries(state.members)
    .filter(([, m]) => m.lead)
    .sort(([, a], [, b]) => a.joinedAt - b.joinedAt || a.id.localeCompare(b.id))[0];
  return oldest?.[0] === token ? ['operator'] : ['lead'];
}

// ---------------------------------------------------------------- Klassen-Login (#733)

const LOGIN_PATTERN = /^[0-9a-f]{16}$/;

/** Die Leitung vergibt (oder entfernt mit `null`) die Anmeldekennung eines Mitglieds. Die Kennung ist in der Klasse eindeutig. */
export function setMemberLogin(state: ClassState, leaderToken: unknown, memberToken: unknown, login: unknown): Outcome {
  const denied = mustLead(state, leaderToken);
  if (denied) return denied;
  if (!validToken(memberToken) || !state.members[memberToken]) return fail('Dieses Mitglied gibt es nicht.');
  const member = state.members[memberToken]!;
  if (login === null) {
    delete member.login;
    return ok;
  }
  if (typeof login !== 'string' || !LOGIN_PATTERN.test(login)) return fail('Ungültige Anmeldekennung.');
  if (Object.entries(state.members).some(([key, m]) => key !== memberToken && m.login === login)) return fail('Die Anmeldekennung ist schon vergeben.');
  member.login = login;
  return ok;
}

/** Gesichterliste für die Anmeldung an einem Klassengerät: nur Mitglieder mit Anmeldekennung, nur Spitzname und Bild. */
export function classLoginList(state: ClassState): { name: string; members: { login: string; name: string; avatar: string }[] } {
  const members = Object.values(state.members)
    .flatMap((m) => (m.login && !m.lead ? [{ login: m.login, name: m.name, avatar: m.avatar }] : []))
    .sort((a, b) => a.name.localeCompare(b.name, 'de'));
  return { name: state.name, members };
}

/** Wie lange ein Anmeldewunsch gilt: so lange wie der Kopplungsvorgang (#732). */
export const LOGIN_REQUEST_TTL_MS = 3 * 60 * 1000;
export const LOGIN_REQUEST_MAX = 10;
export const LOGIN_REQUEST_PER_CHILD = 3;
const PAIRING_PATTERN = /^[A-HJ-NP-Z2-9]{6}$/;

/** Offene, noch frische Anmeldewünsche mit Name und Bild des Kindes; die neuesten zuerst. */
export function liveLoginRequests(state: ClassState, now: number): { login: string; name: string; avatar: string; pairing: string; at: number }[] {
  const members = Object.values(state.members);
  return (state.loginRequests ?? [])
    .filter((r) => now < r.at + LOGIN_REQUEST_TTL_MS)
    .flatMap((r) => {
      const m = members.find((member) => member.login === r.login);
      return m ? [{ login: r.login, name: m.name, avatar: m.avatar, pairing: r.pairing, at: r.at }] : [];
    })
    .sort((a, b) => b.at - a.at);
}

/** Ein Klassengerät bittet um Anmeldung (#735). Öffentlich (nur mit Klassencode), daher klein gehalten: je Kind höchstens drei Wünsche (ein fremder Wunsch verdrängt nie den echten, SRV-A-11), insgesamt zehn. */
export function askLogin(state: ClassState, login: unknown, pairing: unknown, now: number): Outcome {
  if (typeof login !== 'string' || !Object.values(state.members).some((m) => m.login === login)) return fail('Dieses Kind gibt es in der Klasse nicht.');
  if (typeof pairing !== 'string' || !PAIRING_PATTERN.test(pairing)) return fail('Ungültiger Code.');
  // Derselbe Kopplungscode erneuert nur seinen Wunsch; ein anderer Code kommt dazu, statt den vorhandenen zu ersetzen.
  const live = (state.loginRequests ?? []).filter((r) => now < r.at + LOGIN_REQUEST_TTL_MS && !(r.login === login && r.pairing === pairing));
  const ofChild = live.filter((r) => r.login === login);
  if (live.length >= LOGIN_REQUEST_MAX || ofChild.length >= LOGIN_REQUEST_PER_CHILD) return fail('Gerade warten zu viele Anmeldungen. Bitte gleich noch einmal.');
  state.loginRequests = [...live, { login, pairing, at: now }];
  return ok;
}

/** Die Leitung erledigt (oder verwirft) einen Anmeldewunsch. */
export function doneLogin(state: ClassState, leaderToken: unknown, login: unknown): Outcome {
  const denied = mustLead(state, leaderToken);
  if (denied) return denied;
  state.loginRequests = (state.loginRequests ?? []).filter((r) => r.login !== login);
  return ok;
}

// ---------------------------------------------------------------- Schule der Klasse (#741)

/** Darf dieses Gerät die Klasse einer Schule zuordnen lassen? Nur die Leitung, nur ohne Schule. */
export function maySeekSchool(state: ClassState, token: unknown): Outcome {
  const denied = mustLead(state, token);
  if (denied) return denied;
  if (state.school) return fail(`Die Klasse gehört schon zur Schule „${state.school.name}“.`);
  return ok;
}

/** Antrag bei einer Schule vermerken (der Worker hat ihn dort angelegt). */
export function noteSchoolRequest(state: ClassState, school: { code: string; name: string }, now: number): void {
  state.schoolRequest = { code: school.code, name: school.name.slice(0, 40), at: now };
}

/**
 * Ergebnis der Schule übernehmen: zugeordnet (`school`), abgelehnt oder gelöst (`null`). Ein Antrag bei einer anderen Schule
 * bleibt bei `null` stehen, damit eine Ablehnung der einen nicht den Antrag bei der anderen löscht.
 */
export function applySchool(state: ClassState, orgCode: string, school: { code: string; name: string } | null): boolean {
  if (school) {
    // Genau eine Schule: Gehört die Klasse schon zu einer anderen, gilt die Zusage nicht (die Schule streicht sie wieder).
    if (state.school && state.school.code !== school.code) return false;
    state.school = { code: school.code, name: school.name.slice(0, 40) };
    delete state.schoolRequest;
    return true;
  }
  if (state.school?.code === orgCode) delete state.school;
  if (state.schoolRequest?.code === orgCode) delete state.schoolRequest;
  return true;
}

/**
 * Sicht der Schulleitung auf eine zugeordnete Klasse (#742): Mitglieder mit Spitzname, Bild, Wappen, Karte (für die
 * Stempelwand) und Leitung. Keine Pakete, Räume, Lernstände, fälligen Karten, Anmeldekennungen, Anträge und Geräte-Kennungen.
 */
export function classSchoolView(state: ClassState): ClassView {
  return {
    code: state.code,
    name: state.name,
    open: state.open,
    approval: state.approval,
    sections: sectionsOf(state),
    leaderboard: state.leaderboard === true,
    frames: state.frames === true,
    brezelbach: state.brezelbach !== false,
    seasons: state.seasons !== false,
    story: state.story !== false,
    shop: state.shop !== false,
    aiPerWeek: 0,
    packs: [],
    tasks: [],
    rooms: [],
    learning: false,
    dueCards: false,
    leadKeys: [],
    me: null,
    lead: false,
    waiting: false,
    members: Object.values(state.members).map(({ id, name, avatar, crest, frame, lead, card }) => ({ id, name, avatar, ...(crest ? { crest } : {}), ...(frame && state.frames === true ? { frame } : {}), lead, ...(card ? { card } : {}) })),
    pending: [],
  };
}

/**
 * Darf dieses Gerät als Schüler über den Plattform-Schlüssel Karten erzeugen (#1057)? Nur Mitglieder ohne Leitung, nur wenn die
 * Leitung Anfragen freigegeben hat. Die Leitung selbst nutzt das Kontingent ihrer Schule. Ergebnis: öffentliche Kennung und Grenze.
 */
export function classAiAllowance(state: ClassState, token: unknown): { member: string; perWeek: number } | null {
  const member = validToken(token) ? state.members[token] : undefined;
  if (!member || member.lead || !state.aiPerWeek) return null;
  return { member: member.id, perWeek: Math.min(state.aiPerWeek, CLASS_AI_PER_WEEK_MAX) };
}
