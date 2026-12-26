import { isSeriesRounds, newRoundSeries, nextRound, rotateSeats, seriesTally, type RoundSeries } from '@brett-und-blatt/engine';
import { MessageBudget } from './access';
import {
  LocalSession,
  describeMoves,
  REPLAY_MAX_STEPS,
  type ReplayData,
  TEAM_OPTION_ID,
  teamsFor,
  shuffledTeams,
  answerEncounter,
  blockEncounters,
  emptyEncounters,
  encounterKind,
  expireEncounters,
  proposeEncounter,
  type EncounterState,
  publicOptions,
  needsPrivateTable,
  withoutPrivateOptions,
  sameValue,
  resolveOptions,
  decodeLearnRef,
  type LearnTopicRef,
  type OptionSpec,
  type AnyGameModule,
  type BotLevel,
  type BotRunner,
  type GameEvent,
  type Options,
  type Result,
  type SeatId,
  type SessionChange,
  type SessionConfig,
  type SessionSnapshot,
  timePresetsOf,
  figureAlt,
} from '@brett-und-blatt/engine';
import { cleanAvatar, cleanPersonName, crestField, figureField, setCrest, setFigure, setFrame } from './names';
import { isRoomInvite, logCode, parseRoomCode } from './codes';
import { DORF_CAPACITY } from './dorf';
import { CHAT_TEXT_KEEP_MS, checkChatText } from './chatFilter';
import { CHAT_HISTORY_MAX, chatEventValid, chatTake, pushChatEntry, type ClassChatEntry } from './chatBlocks';
import { PHRASE_RADIUS, isPhraseId, phraseTake } from './phrases';
import { inSocialRange, isSocialType, socialEventValid, socialInviteTake, socialKindOf, socialRadius, socialReplyTake, SOCIAL_INVITE_TYPES } from './social';
import { GRAB_INVITE_RADIUS, grabEventValid, grabKindOf } from './grab';
import { PARTY_INVITE_GAP_MS, PARTY_INVITE_MAX, PARTY_INVITE_TTL_MS, PARTY_INVITE_WINDOW_MS, partyInviteRoom } from './partyInvite';
import { relayOnlySignal } from './rtcFilter';
import { TAVERN_CAPACITY, TAVERN_HIDE_MS, TAVERN_REPORTER_MIN_MS, TavernReports } from './tavern';
import { OfenBook } from './worldOfen';
import { CircleChest, type ChestWho, type ChestAction } from './worldChest';
import { isFeature, type Feature } from './features';
import { FZ_MAX_PLAYERS } from '@brett-und-blatt/world-figurenzauber';
import { FigurRound, type FigurHost, type FigurSnapshot } from './worldRound';
import { TradeBook, TRADE_STAY_RADIUS, type TradeAction, type TradeContext } from './worldTrade';
import { WorldItemStore, type WorldItem, type WorldItemGone } from './worldItems';
import { MUTSCHELBACH_FLIGHT_PATHS, MUTSCHELBACH_TRAVEL_TARGETS } from './mutschelbach';
import { parseWorldTargets, WorldMotionTracker, worldPoseMotion } from './worldPlausibility';
import { WORLD_CHUNK_STORAGE_PREFIX, WorldChunkStore, worldChunkMessage, worldChunkNoticePayload, worldChunkReplyPayload, worldChunkRequestTake } from './worldChunks';
import { WORLD_MOBS_PER_SECOND, WORLD_MOB_HITS_PER_SECOND, WORLD_MODE_MAX_PRESENT, freshWorldMode, proposeWorldMode, restoreWorldMode, settleWorldMode, voteWorldMode, worldModeAllowed, worldModeInfo, worldModePause, worldMobHandoverValid, worldMobHitValid, worldMobKind, worldMobsValid, type WorldMobKind, type WorldModeInfo, type WorldModeState } from './worldMode';
import type { RoomReport } from './tournament';
import type { RankReport } from './rank';
import { SERIES_PAUSE_MS, forfeitSeries, newSeries, recordSeriesGame, type SeriesState } from './tournament/best-of';
import {
  AFTER_MAX_CANDIDATES,
  AFTER_RANDOM,
  JOIN_DENIED_MS,
  MAX_JOIN_QUEUE,
  MAX_SEATS,
  PHRASES,
  DISPLAY_MEMBER,
  DISPLAY_LEADER_MESSAGES,
  COUNTDOWN_MS,
  PROTOCOL_VERSION,
  frameField,
  protocolSupported,
  REACTIONS,
  isClipId,
  parseClientMessage,
  type AfterChoice,
  type AfterGameInfo,
  type ChestView,
  type ClientMessage,
  type ErrorCode,
  type GameMessage,
  type LobbySeat,
  type LobbySettings,
  type MemberInfo,
  type OpenRoomListing,
  type PublicSeat,
  type RoomMessage,
  type RoomPhase,
  type ServerMessage,
  type TakeBackInfo,
  MAX_TABLE_ROUNDS,
  parseTableSeat,
  type TableSeat,
} from './protocol';

/** Höchstens so oft „alle an die Plätze“ (#916). */
const GATHER_INTERVAL_MS = 5000;

/** Öffentlicher Platz eines Bots: wählbare Bots (Figuren) mit ihrem Namen und ihrer Kennung, sonst „Computer“. */
function botPublicSeat(module: AnyGameModule, seat: { level: BotLevel; botId?: string }): PublicSeat {
  const bot = seat.botId ? module.bots.find((b) => b.selectable && b.id === seat.botId) : undefined;
  return bot ? { kind: 'bot', name: bot.name, level: seat.level, botId: bot.id, memberId: null } : { kind: 'bot', name: 'Computer', level: seat.level, memberId: null };
}

/** Höchstens so viele Mitglieder (Spieler und Zuschauer) pro Raum. */
export const MAX_MEMBERS = 40;
/** Welt-Räume (#1669, Vorhaben #1640): Räume, die als Welt angelegt wurden, fassen bis zu so viele Mitglieder. */
export const MAX_WORLD_MEMBERS = 64;
/** Wie viele Tisch-Bildschirme (Fernseher, Beamer, Tafel) ein Raum bedient. Sie zählen nicht als Mitglieder. */
export const MAX_DISPLAYS = 3;
/** Öffentliche Tischrunden (Mutschelbach) dürfen mehr zuschauende Bildschirme haben. */
export const MAX_TABLE_DISPLAYS = 64;
/**
 * Höchstens so viele Verbindungen je Mitglied (SRV-B-14): Handy, Brille, Beamer-Fenster und ein paar
 * vergessene Tabs haben Platz; ein Skript vervielfacht mit einer Kennung nicht Rundsendungen und Grenzen.
 */
export const MAX_CONNECTIONS_PER_MEMBER = 8;
/** Kulanz bei Zeitablauf für die Netzverzögerung. */
export const CLOCK_GRACE_MS = 1000;
/** So lange darf die Verbindung weg sein, bevor ein Bot den Platz übernimmt. */
export const AWAY_AFTER_DISCONNECT_MS = 20_000;
/** So lange wartet der Raum auf die Raumleitung, bevor ein anderes Mitglied sie übernimmt. */
export const HOST_HANDOVER_MS = 60_000;
/** Welt-Räume: So lange ist der Sprachchat nach einer Meldung ohne Person für alle aus. */
export const VOICE_PAUSE_MS = 15 * 60_000;
/** Taverne und Dorf: Getrennte Mitglieder ohne Platz räumt `tick` nach so langer Zeit ab (Audit SRV-B-03). */
export const STRANGERS_AWAY_MS = 2 * 60_000;
/** Ein Raum ohne jede Aktivität wird nach dieser Zeit gelöscht. */
export const ROOM_TTL_MS = 24 * 60 * 60 * 1000;
/** So lange wartet ein Tisch, an den noch niemand dazugekommen ist; danach wird er entfernt, auch wenn er offen im Browser liegt. */
export const LONELY_TABLE_TTL_MS = 24 * 60 * 60 * 1000;
/** Für Fernpartien über Tage (asynchrone Züge): 3 Tage ohne Aktivität (länger als die längste Zugzeit von 2 Tagen, Go). */
export const CORRESPONDENCE_ROOM_TTL_MS = 3 * 24 * 60 * 60 * 1000;
/** Mindestabstand zwischen zwei Signalen (Emoji, Schnellnachricht) eines Mitglieds. */
export const SIGNAL_INTERVAL_MS = 1000;
/** So viele Zeiger-Nachrichten (`tableFocus`) je Person und Sekunde reicht der Raum weiter. */
const TABLE_FOCUS_PER_SECOND = 8;
/** Zeitfenster für die Begrenzung von Signalen. */
export const SIGNAL_WINDOW_MS = 60_000;
/** Maximale Anzahl an Signalen innerhalb des Zeitfensters. */
export const SIGNAL_MAX_PER_WINDOW = 8;
/** VR-Treffpunkt (#351): Rückfall-Köpfe höchstens alle 500 ms je Verbindung weiterreichen. */
export const XR_POSE_INTERVAL_MS = 500;
/** VR-Treffpunkt (#351): höchstens so viele Vermittlungsnachrichten je Minute und Verbindung. */
export const XR_RTC_PER_MINUTE = 120;
/** Echtzeit-Welten (#1616): WebSocket-Posen-Rückfall höchstens alle 100 ms (10 Hz) je Verbindung. */
export const WORLD_POSE_INTERVAL_MS = 100;
/** Echtzeit-Welten (#1616): höchstens so viele verlässliche Relay-Ereignisse je Sekunde und Verbindung. */
export const WORLD_EVENTS_PER_SECOND = 10;
/** Welt-Räume (#1670): Posen gehen nur an Mitglieder in diesem Umkreis (in Blöcken) um den Absender. */
export const WORLD_INTEREST_RADIUS = 80;
/** Welt-Räume (#1670): Ferne bekommen die Pose eines Absenders nur alle so viele Millisekunden. */
export const WORLD_FAR_POSE_INTERVAL_MS = 2000;
/** Welt-Räume (#1673): Ab so vielen nahen Empfängern sendet ein Spieler seltener (Last wächst sonst mit dem Quadrat). */
export const WORLD_NEAR_FULL_RATE = 16;
/** Weltgegenstände (#2038): Beute darf höchstens so weit vom Absender entstehen, aufgehoben wird sie höchstens so weit entfernt (Blöcke, waagerecht). */
export const WORLD_ITEM_SPAWN_RADIUS = 12;
export const WORLD_ITEM_PICKUP_RADIUS = 5;
/** Weltgegenstände (#2038): Meldungen je Sekunde und Spitze (in Gegenständen). */
export const WORLD_ITEM_SPAWNS_PER_SECOND = 2;
export const WORLD_ITEM_SPAWN_BURST = 12;

/** Liest Ost- und Süd-Lage (x, z) aus einem Posenpaket `[seat, x, y, z, …]`; `null`, wenn nicht lesbar. */
export function worldPosePosition(packet: string): readonly [number, number] | null {
  if (packet.length < 11 || packet.charCodeAt(0) !== 91) return null;
  try {
    const parsed: unknown = JSON.parse(packet);
    // Dieselbe Mindestlänge wie `worldPoseMotion` (SRV-B-13): sonst käme eine Pose ohne Flags an der Prüfung vorbei.
    if (!Array.isArray(parsed) || parsed.length < 10) return null;
    const x = parsed[1];
    const z = parsed[3];
    return typeof x === 'number' && typeof z === 'number' && Number.isFinite(x) && Number.isFinite(z) ? [x, z] : null;
  } catch {
    return null;
  }
}
/** Welt-Räume (#1671): Größte erlaubte Chunk-Koordinate (Weltrand ±32 plus Spielraum) und Höhe in Chunks. */
export const WORLD_DELTA_MAX_CHUNK = 64;
/**
 * Welt-Räume (#1672): So viele Block-Änderungen bekommt ein Nachzügler höchstens als alte Stapel `deltas` (für Clients
 * ohne Chunk-Anfrage). Der Raum selbst hält seit WA-I1 (#1844) alle Änderungen je Chunk (`worldChunks.ts`).
 */
export const WORLD_STATE_MAX_DELTAS = 2048;
/** Welt-Räume (#1672): Größe eines Stapels beim Nachliefern (muss in eine Nachricht von 8000 Zeichen passen). */
export const WORLD_STATE_BATCH = 250;
/** Welt-Räume (#1672): So selten wird der Stand höchstens gespeichert. */
export const WORLD_STATE_SAVE_MS = 5000;
export const WORLD_DELTA_MAX_CY = 3;
/** Welt-Räume (WA-N): Block-Kennungen unter dieser Zahl sind erlaubt (Platz der `Uint8Array`-Chunks). */
export const WORLD_BLOCK_ID_LIMIT = 256;
/** Welt-Räume (WA-N): Ein Bau-Stapel (`bau`) trägt höchstens so viele Änderungen. */
export const WORLD_BAU_MAX_DELTAS = 64;
/** Welt-Räume (WA-N): Bau-Änderungen (Blöcke) je Sekunde und Verbindung; Spitze für eine große Vorlage. */
export const WORLD_BLOCKS_PER_SECOND = 120;
export const WORLD_BLOCKS_BURST = 500;
/** Welt-Räume (#1763, M4): Stöße zwischen Spielern: größte Stärke (m/s) und frühester Abstand zweier Stöße eines Absenders (ms). */
export const WORLD_PUSH_MAX_STRENGTH = 9;
export const WORLD_PUSH_MIN_INTERVAL_MS = 300;

/** Welt-Räume (Kisten als Blöcke, #1843): Plätze je Kiste, Höchstzahl je Platz und wie viele Kisten der Raum hält. */
export const WORLD_KISTE_SLOTS = 9;
export const WORLD_KISTE_STACK_MAX = 99;
export const WORLD_KISTEN_MAX = 256;
/** Behälter-Kennung der Kiste als Block (`KISTENBLOCK_ID` im Klötzchenland). */
const WORLD_KISTE_CONTAINER = 'kistenblock';

/** Statt der Raumleitung in Räumen unter Fremden: keine Mitgliedskennung, also darf niemand senden, was der Leitung vorbehalten ist. */
export const NO_WORLD_LEADER = '';
/** Längste freie Zeichenkette in einem Welt-Ereignis der Leitung (Startwert der Welt, Kennungen). */
export const WORLD_LEAD_TEXT_MAX = 64;
/**
 * 3D-Spiele in Runden: `reset` beginnt dort nur die nächste Runde, und Sprungziele gehören zur Strecke. Gebaut oder
 * gespeichert wird nichts, darum gilt das auch in öffentlichen Runden.
 */
const ROUND_HUBS: ReadonlySet<string> = new Set(['sammelfieber', 'gipfelhuepfer']);

/** Ort einer Kiste: drei ganze Zahlen im Weltraum (waagerecht ±1024, Höhe 0..64). */
function worldKistePos(v: unknown): string | null {
  const int = (n: unknown, min: number, max: number): n is number => typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max;
  return Array.isArray(v) && v.length === 3 && int(v[0], -1024, 1024) && int(v[1], 0, 64) && int(v[2], -1024, 1024) ? `${v[0]},${v[1]},${v[2]}` : null;
}

/**
 * Behälter der Kiste aus einem `kiste`-Stand der Raumleitung: nur der eine Behälter `kistenblock`, höchstens 9 Plätze, je Platz
 * eine Art (kurze Kennung) mit 1..99 Stück, ohne Zustand. Gibt eine bereinigte Kopie zurück oder `null`.
 */
export function worldKisteContainer(state: unknown): { id: string; form: 'grid'; slots: ({ item: string; count: number } | null)[]; owner: { kind: 'world' }; authority: 'host'; rev: number } | null {
  if (!state || typeof state !== 'object' || Array.isArray(state)) return null;
  const containers = (state as { containers?: unknown }).containers;
  if (!containers || typeof containers !== 'object' || Array.isArray(containers)) return null;
  const ids = Object.keys(containers);
  if (ids.length !== 1 || ids[0] !== WORLD_KISTE_CONTAINER) return null;
  const c = (containers as Record<string, unknown>)[WORLD_KISTE_CONTAINER] as { slots?: unknown; rev?: unknown } | null;
  if (!c || typeof c !== 'object' || !Array.isArray(c.slots) || c.slots.length > WORLD_KISTE_SLOTS) return null;
  if (typeof c.rev !== 'number' || !Number.isInteger(c.rev) || c.rev < 0 || c.rev > Number.MAX_SAFE_INTEGER) return null;
  const slots: ({ item: string; count: number } | null)[] = [];
  for (const raw of c.slots) {
    if (raw === null) {
      slots.push(null);
      continue;
    }
    const r = raw as { item?: unknown; count?: unknown };
    if (!r || typeof r !== 'object' || typeof r.item !== 'string' || !/^[a-z0-9][a-z0-9:,.-]{0,39}$/.test(r.item)) return null;
    if (typeof r.count !== 'number' || !Number.isInteger(r.count) || r.count < 1 || r.count > WORLD_KISTE_STACK_MAX) return null;
    slots.push({ item: r.item, count: r.count });
  }
  while (slots.length < WORLD_KISTE_SLOTS) slots.push(null);
  return { id: WORLD_KISTE_CONTAINER, form: 'grid', slots, owner: { kind: 'world' }, authority: 'host', rev: c.rev };
}

/**
 * Prüft ein Bau-Ereignis einer Welt (Klötzchenland-Format `{k:'e', p:{type, by, …}}`) für den Absender.
 * `allowGuests` ist der zuletzt vom Raumleiter gemeldete Stand. Liefert `false`, wenn der Server es verwerfen soll.
 * Unbekannte Nachrichtenarten bleiben erlaubt (die Clients prüfen selbst); geprüft wird nur, was Bauen betrifft.
 * `hostId` = `NO_WORLD_LEADER`: Räume unter Fremden, dort leitet niemand und kein Ereignis der Leitung kommt durch.
 */
export function worldEventAllowed(
  payload: string,
  senderId: string,
  hostId: string | null,
  allowGuests: boolean,
  directed = true,
  /** Öffentliche Welt: Niemand setzt sie zurück, ändert das Baurecht oder meldet Sprungziele, auch nicht die Raumleitung. */
  leaderless = false,
): boolean {
  let wire: unknown;
  try {
    wire = JSON.parse(payload);
  } catch {
    return false;
  }
  if (!wire || typeof wire !== 'object' || Array.isArray(wire)) return false;
  const msg = wire as Record<string, unknown>;
  if (msg.k === 'c') return false; // Zurücksetzen schickt nur der Server selbst
  if (msg.k !== 'e') return true;
  const ev = msg.p;
  if (!ev || typeof ev !== 'object' || Array.isArray(ev)) return false;
  const e = ev as Record<string, unknown>;
  // Stoß (#1763, M4): nur an ein Opfer gerichtet, Form und Stärke geprüft; Abstand und Wirkung prüft das Opfer.
  if (e.t === 'push') {
    const d = e.d;
    return (
      directed &&
      typeof e.to === 'string' &&
      e.to !== senderId &&
      Array.isArray(d) && d.length === 2 && d.every((n) => typeof n === 'number' && Number.isFinite(n)) &&
      Math.abs(Math.hypot(d[0] as number, d[1] as number) - 1) <= 0.1 &&
      typeof e.s === 'number' && e.s > 0 && e.s <= WORLD_PUSH_MAX_STRENGTH &&
      Number.isInteger(e.q)
    );
  }
  if (e.type === 'deltas') return false; // Stapel schickt nur der Server selbst
  if (e.type === 'reset' || e.type === 'setRights' || e.type === 'checkpoints' || e.type === 'welt') {
    if (leaderless && e.type !== 'welt') return false;
    // Freie Angaben der Leitung (Startwert, Kennungen) bleiben kurz.
    for (const value of Object.values(e)) if (typeof value === 'string' && value.length > WORLD_LEAD_TEXT_MAX) return false;
  }
  // Kisten als Blöcke (#1843): Absender stimmt, Ort im Weltraum. Den Stand schickt nur die Raumleitung (nur der Behälter
  // `kistenblock`, höchstens 9 Plätze, je Platz höchstens 99); ein Gast schickt seinen Zug gerichtet an die Raumleitung.
  if ((e.type === 'kiste' || e.type === 'kiste-zug') && e.pos !== undefined) {
    if (e.by !== senderId || worldKistePos(e.pos) === null) return false;
    if (e.type === 'kiste-zug') return directed && !!e.msg && typeof e.msg === 'object' && !Array.isArray(e.msg);
    if (hostId !== null && senderId !== hostId) return false;
    const sync = e.sync as { state?: unknown } | null;
    return !!sync && typeof sync === 'object' && worldKisteContainer(sync.state) !== null;
  }
  // Emotes (#1689): nur eine kurze Kennung, nie Freitext; der Absender muss stimmen.
  if (e.type === 'emote') return e.by === senderId && typeof e.id === 'string' && /^[a-z]{1,12}$/.test(e.id);
  // Feldflur (Etappe 2): je Beet eine kleine Zahl aus Stufe und Farbe, sonst keine Felder; der Absender muss stimmen.
  if (e.type === 'feld') return e.by === senderId && Object.keys(e).length === 3 && Array.isArray(e.b) && e.b.length <= 4 && e.b.every((c) => Number.isInteger(c) && (c as number) >= 0 && (c as number) < 20);
  // Werkzeug in der Hand: nur eine kurze Kennung wie `axt-stein` oder leer, sonst keine Felder; der Absender muss stimmen.
  if (e.type === 'hand') return e.by === senderId && typeof e.i === 'string' && /^([a-z]{1,16}-[a-z]{1,8})?$/.test(e.i) && Object.keys(e).length === 3;
  // Schnellsätze (#1867): nur die Nummer eines Satzes aus der festen Liste, an alle in der Nähe, nie gerichtet.
  if (e.type === 'phrase') return e.by === senderId && isPhraseId(e.id) && !directed;
  // Klassenchat (#1865): ein Baustein aus der festen Liste plus optional ein Symbol, nie gerichtet; Absender stimmt.
  if (e.type === 'chat') return chatEventValid(e, senderId, directed);
  // Highfive und Gruppen (#1870/#1871): nur gerichtet, feste Form, Absender und Ziel stimmen.
  if (isSocialType(e.type)) return socialEventValid(e, senderId, directed);
  // Gezähmte Tiere (3.G, #1846): nur Absender und Form; den Stand `tiere` schickt nur die Raumleitung, die auch entscheidet.
  if (e.type === 'tier' || e.type === 'tierlage') return e.by === senderId;
  if (e.type === 'tiere') return e.by === senderId && (hostId === null || senderId === hostId) && !!e.state && typeof e.state === 'object';
  // Welt-Mobs (#2230): den Stand schickt nur, wer die Welt gerade rechnet; Form und Höchstzahl sind geprüft.
  if (e.type === 'mobs') return (hostId === null || senderId === hostId) && worldMobsValid(e, senderId);
  // Treffer und Übergabe (Etappe 3): nur gerichtet und nie von der Führung selbst; Ziel, Modus und Takt prüft der Raum.
  if (e.type === 'mobtreffer') return directed && senderId !== hostId && worldMobHitValid(e, senderId);
  if (e.type === 'mobstand') return directed && senderId !== hostId && worldMobHandoverValid(e, senderId);
  if (e.type !== 'delta' && e.type !== 'bau' && e.type !== 'setRights' && e.type !== 'reset') return true;
  if (e.by !== senderId) return false;
  if (e.type !== 'delta' && e.type !== 'bau') return hostId === null || senderId === hostId;
  if (!allowGuests && hostId !== null && senderId !== hostId) return false;
  if (e.type === 'bau') {
    const list = e.deltas;
    return Array.isArray(list) && list.length > 0 && list.length <= WORLD_BAU_MAX_DELTAS && list.every(worldDeltaValid);
  }
  return worldDeltaValid(e.delta);
}

/** Felder, die Schnellsätze, Emotes und gerichtete soziale Ereignisse tragen dürfen; alles andere reist in öffentlichen Welten nicht mit. */
const WORLD_SOCIAL_FIELDS: Readonly<Record<string, readonly string[]>> = {
  emote: ['type', 'id', 'by'],
  phrase: ['type', 'id', 'by'],
  hand: ['type', 'i', 'by'],
  highfive: ['type', 'to', 'by'],
  'highfive-ja': ['type', 'to', 'by'],
  'group-invite': ['type', 'to', 'by'],
  'group-ja': ['type', 'to', 'by'],
  'group-leave': ['type', 'to', 'by'],
  'group-room': ['type', 'to', 'by', 'code', 'key'],
  group: ['type', 'to', 'by', 'color', 'symbol', 'members'],
};

/**
 * Liest ein Welt-Ereignis genau einmal und gibt es in fester Schreibweise zurück (ohne Leerraum, ohne Umschreibungen,
 * jeder Schlüssel einmal): Alles Weitere prüft und verteilt genau diesen Text, sodass Prüfung und Empfänger dasselbe lesen.
 * `trim` (öffentliche Welten): Schnellsätze, Emotes und soziale Ereignisse behalten nur ihre festen Felder.
 * `null`, wenn der Text kein JSON-Objekt ist.
 */
export function normalizeWorldEvent(payload: string, trim = false): string | null {
  let wire: unknown;
  try {
    wire = JSON.parse(payload);
  } catch {
    return null;
  }
  if (!wire || typeof wire !== 'object' || Array.isArray(wire)) return null;
  const msg = wire as Record<string, unknown>;
  const ev = msg.p;
  if (trim && msg.k === 'e' && ev && typeof ev === 'object' && !Array.isArray(ev)) {
    const e = ev as Record<string, unknown>;
    const fields = typeof e.type === 'string' && Object.hasOwn(WORLD_SOCIAL_FIELDS, e.type) ? WORLD_SOCIAL_FIELDS[e.type] : undefined;
    if (fields) {
      const kept: Record<string, unknown> = {};
      for (const field of fields) if (Object.hasOwn(e, field)) kept[field] = e[field];
      return JSON.stringify({ k: 'e', ...(Object.hasOwn(msg, 's') ? { s: msg.s } : {}), p: kept });
    }
  }
  return JSON.stringify(msg);
}

/** Ein Block-Delta `[cx, cy, cz, idx, block]` oder mit Zustand `[…, meta]` (5 oder 6 Ganzzahlen, im Wertebereich). */
function worldDeltaValid(d: unknown): boolean {
  if (!Array.isArray(d) || (d.length !== 5 && d.length !== 6)) return false;
  const [cx, cy, cz, idx, block, meta] = d as unknown[];
  const int = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
  return (
    int(cx) && int(cy) && int(cz) && int(idx) && int(block) &&
    Math.abs(cx) <= WORLD_DELTA_MAX_CHUNK && Math.abs(cz) <= WORLD_DELTA_MAX_CHUNK &&
    cy >= 0 && cy <= WORLD_DELTA_MAX_CY && idx >= 0 && idx < 4096 && block >= 0 && block < WORLD_BLOCK_ID_LIMIT &&
    (d.length === 5 || (int(meta) && meta >= 0 && meta <= 255))
  );
}

/** Generator-Version eines Raums merken; Version 1 und Unbekanntes sind `null`. */
const worldGenOf = (raw: unknown): 2 | 3 | null => (raw === 2 || raw === 3 ? raw : null);

/** Bauen oder Zurücksetzen mit einem Blockformat vor 5 (`KLOETZCHEN_BLOCK_FORMAT`): kennt die tiefen Welten nicht. */
export function worldEventOutdated(payload: string): boolean {
  if (!/"type":\s*"(delta|bau|reset)"/.test(payload)) return false;
  try {
    const p = (JSON.parse(payload) as { p?: { type?: unknown; v?: unknown } } | null)?.p;
    return (p?.type === 'delta' || p?.type === 'bau' || p?.type === 'reset') && !(typeof p.v === 'number' && p.v >= 5);
  } catch {
    return false;
  }
}

/** Wie viele Bau-Änderungen ein Welt-Ereignis trägt (0 für alle anderen Ereignisse); für die Rate in Blöcken. */
function worldBauCost(payload: string): number {
  if (!payload.includes('"bau"')) return 0;
  try {
    const p = (JSON.parse(payload) as { k?: unknown; p?: { type?: unknown; deltas?: unknown } }).p;
    return p?.type === 'bau' && Array.isArray(p.deltas) ? Math.max(1, p.deltas.length) : 0;
  } catch {
    return 0;
  }
}

/** Turnierpartie: So lange wartet der Raum darauf, dass beide Gegner erscheinen. */
export const MATCH_ARRIVAL_MS = 5 * 60 * 1000;
/** Turnierpartie: So lange darf die Verbindung weg sein, dann ist die Partie verloren (kein Bot). */
export const MATCH_AWAY_MS = 5 * 60 * 1000;

/** So lange können die anderen über eine Bitte ums Zurücknehmen abstimmen; danach gilt sie als abgelehnt. */
export const TAKE_BACK_MS = 30_000;
/** Nach einer Bitte ums Zurücknehmen darf derselbe Platz erst nach so vielen eigenen Zügen wieder bitten. */
export const TAKE_BACK_GAP = 3;

/** So lange können alle nach einer Partie über Nochmal oder ein anderes Spiel abstimmen (#298). */
export const AFTER_GAME_MS = 30_000;

/** Abstimmung am Rundenende: wer was gewählt hat, bleibt bis zur Entscheidung im Raum. */
interface AfterGameState {
  /** Partie (`Game.round`), nach der abgestimmt wird. */
  round: number;
  deadline: number;
  votes: Record<string, AfterChoice>;
  /** Ein vorgeschlagenes Spiel je Mitglied. */
  proposals: Record<string, string>;
  /** Gewählter Kandidat je Mitglied (Spiel-id oder `random`). */
  picks: Record<string, string>;
}

/** Zurücknehmen mit Zustimmung (`GameInfo.takeBack`): offene Bitte, letzter Ausgang und Sperren je Platz. */
interface TakeBackState {
  pending: { seat: SeatId; accepted: SeatId[]; deadline: number; moves: number } | null;
  /** Ausgang der letzten Bitte – bleibt bis zum nächsten Zug sichtbar. */
  last: { seat: SeatId; status: 'accepted' | 'declined' | 'expired'; moves: number; by?: SeatId } | null;
  /** Eigene Züge je Platz (zählt nur vorwärts) und ab welcher Zahl wieder gebeten werden darf. */
  ownMoves: number[];
  nextAllowed: number[];
}

/** Rundenserie im Raum (#2358): `keys` benennt je Platz der laufenden Runde, wer dort sitzt. */
interface RoomTally {
  series: RoundSeries;
  keys: string[];
}

/** Woran der Raum eine Person (oder einen Bot) von Runde zu Runde wiedererkennt. */
const seatKey = (seat: LobbySeat): string => (seat.kind === 'bot' ? `bot:${seat.level}:${seat.botId ?? ''}` : `m:${seat.memberId}`);

/** Eine Partie im Auftrag eines Turniers: feste Plätze, keine Raumleitung. */
export interface MatchRoomConfig {
  tournament: string;
  match: string;
  gameId: string;
  time: LobbySettings['time'];
  options?: Options;
  /** Geheime Kennungen je Platz; zwei, bei Tischrunden mehr. */
  tokens: string[];
  label: string;
  /** Begegnung über bis zu so viele Partien („Best of N“, nur zu zweit). */
  bestOf?: number;
  /** Teamspiel: Team (0 oder 1) je Kennung. Der Raum gibt es dem Spiel als Option `teams` mit. */
  teams?: number[];
  /** Turnier nur mit Code: Einstellungen, die an private Tische gehören (`OptionSpec.privateOnly`), bleiben erhalten. */
  privateTournament?: true;
}

/** Einstellungen eines Spiels, die an private Tische gehören (`docs/jugendschutz.md`). */
const PRIVATE_TEXTS = 'Eigene Texte und getippte Antworten gehen nur an privaten Tischen.';

/** Was der Raum dem Turnier meldet. */
export interface MatchRoomReport {
  tournament: string;
  match: string;
  report: RoomReport;
}

export interface RoomDeps {
  now(): number;
  /** Das Regelwerk eines Spiels, das online angeboten wird – sonst undefined. */
  findGame(gameId: string): AnyGameModule | undefined;
  botRunner: BotRunner;
  /** Ein neuer, geheimer Startwert für eine Partie. */
  randomSeed(): string;
  /** Schickt eine Nachricht an eine Verbindung. */
  send(connectionId: string, message: ServerMessage): void;
  /** Schließt eine Verbindung (nach „Verlassen“, Entfernen oder falschem Protokoll). */
  close(connectionId: string): void;
  /** Wird nach jeder Änderung aufgerufen, die gespeichert werden sollte. */
  changed?(): void;
  /** Welt-Räume (#1671): Bau-Ereignisse prüfen (Absender, Grenzen, Baurechte). Fehlt oder `true`: an; `false`: aus. */
  worldChecks?: boolean;
  /** Weltgegenstände (Item-System A1, #2038): `false` schaltet sie ab (Rückschalter `WELT_BEUTE=0`); sonst an. */
  worldItems?: boolean;
  /** Kreiskiste (#2040); `false` schaltet sie ab (Rückschalter `WELT_BEUTE=0`). */
  worldChest?: boolean;
  /** Figurenzauber-Testbetrieb (`FIGUR_TEST`, nur Entwicklung): Runden schon ab zwei. */
  figurTestMode?: boolean;
  /** Tauschfenster (#2041, Schalter `welten-tausch` aus `features.ts`): nur bei `true`; fehlt oder `false`: aus. */
  worldTrade?: boolean;
  /** Welt-Räume (#1672): Stand der Welt im Raum halten und Nachzüglern liefern. Fehlt oder `true`: an; `false`: aus. */
  worldState?: boolean;
  /**
   * Sprache in Welt-Räumen (#1873, Schalter `weltsprache` aus `features.ts`): nur bei `true` gibt es dort Sprachchat. Fehlt oder
   * `false`: aus (lieber zu wenig als zu viel). Räume ohne Welt (Partien) sind davon nicht betroffen.
   */
  worldVoice?: boolean;
  /**
   * Freitext im Klassenchat (Schalter `klassenstadt-freitext`): nur bei `true` und nur in der Klassenstadt. Fehlt oder `false`: aus,
   * nur die festen Bausteine.
   */
  chatFreitext?: boolean;
  /** Ist ein Freigabe-Schalter an? Für `GameModule.featureOptions`; fehlt die Funktion, bleibt alles aus. */
  featureOn?: (feature: Feature) => boolean;

  /**
   * Welt-Räume (WA-I1): Der Adapter speichert die Chunk-Abbilder selbst, getrennt vom Schnappschuss
   * (`takeWorldChunkWrites`, `restoreWorldChunks`). Fehlt: die Abbilder stehen im Schnappschuss (`worldState.chunks`).
   */
  worldChunksApart?: boolean;
  /** Bedenkzeit der Bots je Stufe – auf dem Server eventuell knapper. */
  botBudgetMs?: Partial<Record<BotLevel, number>>;
  /** Mindest-Bedenkzeit der Bots in rundenbasierten Spielen (`SessionDeps.botPauseMs`); fehlt: ohne Pause. */
  botPauseMs?: { minMs: number; maxMs: number };
  /** Alle online angebotenen Spiele – für „zufälliges Spiel“ am Rundenende. Fehlt: nur vorgeschlagene Spiele. */
  listGames?(): AnyGameModule[];
  /**
   * Mitgelieferter Lernstoff (`createOfficialLearn`): macht aus dem Verweis auf ein Thema den Wert der Option, gelesen aus den eigenen
   * Paketen. null, wenn es das Thema nicht gibt; wirft, wenn die Pakete gerade nicht zu laden sind. Fehlt: nur eigener Stoff an privaten Tischen.
   */
  officialLearn?(ref: LearnTopicRef, seed: string): Promise<string | null>;
  /** Zufallszahl in [0, 1) für Lobby-Dinge wie „Teams mischen“ (Standard: Math.random). */
  random?(): number;
  /**
   * Fernpartie (#242): Diese Geräte-Kennungen sind neu am Zug und haben keine Verbindung zum Raum.
   * Der Adapter schickt ihnen, falls sie es wünschen, einen Hinweis aufs Gerät.
   */
  notifyTurn?(tokens: string[]): void;
  /**
   * VR-Treffpunkt und Sprachchat (#351, #352): Merkmale einer Verbindung haben sich geändert. Der Adapter
   * hängt sie an die Verbindung, damit sie das Schlafen des Raums überstehen (`restoreFlags`).
   */
  flagsChanged?(connectionId: string, flags: ConnectionFlags): void;
  /** Mindeststand (`WORLD_BAU_STAND`), den ein Client beim Betreten der Welt nennen muss; fehlt = jeder. */
  worldBauMin?: number;
}

/** Merkmale einer Verbindung, die nicht im Raum-Schnappschuss stehen (#351, #352, #1616). */
export interface ConnectionFlags {
  xr?: boolean;
  voice?: boolean;
  world?: boolean;
  /** Verbindung kennt `WORLD_BAU_STAND`. */
  bau?: boolean;
}

interface Member {
  id: string;
  /** Geheime Kennung des Geräts. Geht nie an andere Mitglieder. */
  token: string;
  name: string;
  avatar: string;
  /** Wappen in Normalform (geprüft über `cleanCrest`), falls die Person es im Raum zeigen will. */
  crest?: string;
  /** Avatar-Rahmen (Kennung, nur Form geprüft, #572). */
  frame?: string;
  /** Spielfigur in Normalform (#1587), falls die Person sie im Raum zeigen will. */
  figure?: string;
  connections: Set<string>;
  /** Seit wann keine Verbindung mehr besteht (null: verbunden). */
  disconnectedAt: number | null;
  /** Hat der Raum den Platz wegen der fehlenden Verbindung einem Bot übergeben? */
  awayByDisconnect: boolean;
  /** Name und Bild hat die Raumleitung festgelegt; das Mitglied kann sie nicht mehr ändern. */
  nameFixed: boolean;
  /** Zeitstempel kürzlich gesendeter Signale zur Spam-Begrenzung. */
  recentSignals: number[];
  /** Anfrage ums Mitspielen ab der nächsten Runde (#299) und seit wann (Reihenfolge der Annahme). */
  join?: 'asking' | 'queued';
  joinAt?: number;
  /** Bis wann die Person nach einer Ablehnung nicht erneut fragen darf. */
  declinedUntil?: number;
  /** Erster Beitritt in den Raum (ms); Meldungen zählen erst nach `TAVERN_REPORTER_MIN_MS` (Audit SRV-B-12). Fehlt bei alten Schnappschüssen. */
  joinedAt?: number;
  /** Ist bewusst aufgestanden oder wurde von der Raumleitung vom Platz genommen: wird nicht von selbst wieder gesetzt. */
  stoodUp?: true;
}

interface Game {
  module: AnyGameModule;
  session: LocalSession;
  /** Welches Mitglied an welchem Platz sitzt (null bei Bots). */
  seatMembers: (string | null)[];
  /** Gerätekennung je Platz beim Start (nur für Ranglisten, verlässt den Server nie): so zählt auch, wer vorzeitig geht. */
  seatTokens?: (string | null)[];
  seats: PublicSeat[];
  /** Welcher Lobby-Platz zu welchem Platz der Partie gehört (freie Lobby-Plätze fallen beim Start weg). */
  lobbyIndex?: number[];
  time: LobbySettings['time'];
  round: number;
  /** Damit die Versionsnummer nach einem Neustart des Servers weiterzählt statt bei 0 anzufangen. */
  versionOffset: number;
  /** Version nach dem letzten Zug je Platz (auch Bot- oder Zeitablauf-Zug für ihn); nicht gespeichert. */
  seatMoved?: number[];
  takeBack?: TakeBackState;
  unsubscribe: () => void;
}

/** Alles, was ein Raum zum Weiterleben braucht – reines JSON, zum Speichern auf dem Server. */
/** Wie viele entfernte Kennungen ein Raum höchstens merkt. */
export const KICKED_MAX = 200;
/** So viele Melde-Paare merkt sich ein Raum höchstens (die jüngsten). */
const REPORTED_PAIRS_MAX = 500;

export interface RoomSnapshot {
  version: 1;
  code: string;
  hostId: string | null;
  /** Wer beim Eintreten die Raumleitung wird (Schwarzes Brett, #65). */
  reservedHost?: string;
  phase: RoomPhase;
  lobby: LobbySettings;
  /** `disconnectedAt`: seit wann ohne Verbindung (null: beim Speichern verbunden). */
  members: { id: string; token: string; name: string; avatar: string; crest?: string; frame?: string; figure?: string; awayByDisconnect: boolean; disconnectedAt: number | null; nameFixed?: boolean; join?: 'asking' | 'queued'; joinAt?: number; declinedUntil?: number; joinedAt?: number; stoodUp?: true }[];
  /** Ausgeblendete (Taverne/Welt): Mitglieds-Kennung und Ende der Sperre, damit ein Aufwachen sie nicht aufhebt (Audit SRV-B-12). */
  hiddenUntil?: [string, number][];
  kicked: string[];
  nextMember: number;
  lastVersion: number;
  rounds: number;
  createdAt?: number;
  lastActivity: number;
  /** Wann zuletzt jemand Neues dazukam; fehlt bei alten Schnappschüssen. */
  joinedLastAt?: number;
  after?: AfterGameState;
  game: { session: SessionSnapshot; seatMembers: (string | null)[]; seatTokens?: (string | null)[]; seats: PublicSeat[]; lobbyIndex?: number[]; time: LobbySettings['time']; version: number; round: number; takeBack?: TakeBackState } | null;
  match?: { config: MatchRoomConfig; noShow: RoomReport | null; reported: boolean; series?: SeriesState };
  /** Rundenserie (#2358): Stand vor der laufenden Runde und wer auf welchem Platz sitzt. */
  tally?: RoomTally;
  /** Sprachchat gemeldet in Runde … (#352). */
  voiceReported?: number;
  /** Welt-Räume: Sprachpause nach einer Meldung ohne Person bis zu dieser Serverzeit (`VOICE_PAUSE_MS`). */
  voicePausedUntil?: number;
  /** Im Sprachchat gemeldete Mitglieder, stumm bis zur Freigabe durch die Raumleitung (#352). */
  voiceMuted?: string[];
  /** Öffentliche Taverne (#916). */
  tavern?: true;
  /** Öffentliches Dorf (#1837). */
  dorf?: true;
  /** Tisch-Raum am Dorf (D2 #1896): öffentlicher Spielraum. */
  table?: true;
  /** Gruppe vom Schwarzen Brett: Hier spielen Fremde miteinander, auch wenn der Raum nicht öffentlich steht. */
  openGroup?: true;
  /** Tischrunde einer Klassenstadt. */
  classTable?: true;
  /** Tisch in Mutschelbach, an dem der Tisch-Raum sitzt. */
  tableAt?: TableSeat;
  /** Klassenstadt: gemeldete Tischrunden je Ort-Kennung. */
  tables?: Record<string, { code: string; gameId: string }>;
  /** Optionen, deren Wert der Raum selbst aus mitgeliefertem Lernstoff eingesetzt hat; fehlt in älteren Ständen (dann gilt der Stoff als eigener). */
  officialLearn?: string[];
  /** Party, aus der der Raum angelegt wurde (#1971). */
  party?: string;
  /** Einladungsschlüssel für den Link; fehlt in älteren Ständen, dann entsteht ein neuer. */
  invite?: string;
  /** Gerätekennungen, die ohne Anklopfen erwartet werden (Gruppe vom Schwarzen Brett). */
  expected?: string[];
  /** Wer gerade anklopft: übersteht so das Schlafen des Raums. */
  knocks?: { id: string; connectionId: string; message: KnockMessage; name: string; avatar: string; at: number }[];
  /** Klassendorf (D5 #1906): geschlossener Welt-Raum einer Klasse; Leitung behält die Raumleitung, Ruhe und Schließen. */
  klassendorf?: { quiet?: true; closed?: true };
  /** Klassenstadt: geschlossener Welt-Raum einer Klasse; `quiet` = „Ruhe bitte“ der Klassenleitung. */
  klassenstadt?: { quiet?: true };
  /** Name der Party, aus der der Raum gestartet wurde (#1971). */
  partyName?: string;
  /** Als Welt angelegt (#1669). */
  world?: true;
  /** Spielmodus und offene Abstimmung (#2230); fehlt = friedlich. */
  worldMode?: WorldModeState;
  /** Figurenzauber: Rundenzustand samt geheimer Rollen – nur im Speicher des Servers. */
  figur?: FigurSnapshot;
  /** Offene Runde eines 3D-Spiels (Kennung wie `OpenRoomListing.hub`). */
  hub?: string;
  /**
   * Stand der Welt (#1672): Startwert, Gäste-Baurecht, Kisten und Block-Änderungen. Seit WA-I1 je Chunk als Abbild
   * (`chunks`, nur ohne eigenen Speicher des Adapters); `deltas` `[cx, cy, cz, idx, block]` lesen nur noch alte Stände.
   */
  worldState?: { seed: string | null; allowGuests: boolean; gen?: 2 | 3; deltas?: number[][]; chunks?: Record<string, number[]>; kisten?: Record<string, NonNullable<ReturnType<typeof worldKisteContainer>>>; chest?: ReturnType<CircleChest['toJSON']>; trade?: ReturnType<TradeBook['toJSON']>; ofen?: ReturnType<OfenBook['toJSON']> };
  /** Eine Fassung mit `WORLD_BAU_STAND` war in der Welt: ältere werden seitdem zum Neuladen aufgefordert. */
  worldBau?: boolean;
}

/**
 * Ein Raum: Lobby, Partie, Mitglieder und ihre Verbindungen. Er weiß nichts über
 * WebSockets oder Cloudflare – ein dünner Adapter reicht Nachrichten herein und
 * stellt einen Wecker auf `nextWakeup()`.
 */
/** Beschreibungen aller Zeichnungen in der Sicht (#2216, `GameMessage.figureTexts`). */
function figureTextsOf(view: unknown): { figureTexts?: Record<string, string> } {
  const texts: Record<string, string> = {};
  const walk = (value: unknown): void => {
    if (typeof value === 'string') {
      if (value.startsWith('figur:') && !(value in texts)) {
        // Der Text kann von Mitspielenden stammen: Eine Zeichnung, die sich nicht beschreiben lässt, bleibt ohne Text.
        let alt: string | null | undefined;
        try {
          alt = figureAlt(value);
        } catch {
          alt = null;
        }
        if (alt) texts[value] = alt;
      }
    } else if (value && typeof value === 'object') for (const entry of Object.values(value)) walk(entry);
  };
  walk(view);
  return Object.keys(texts).length ? { figureTexts: texts } : {};
}

/** Wie lange jemand anklopfen darf (#1120), bevor er ohne Antwort weggeschickt wird. */
export const KNOCK_TTL_MS = 2 * 60 * 1000;
/** So viele dürfen gleichzeitig anklopfen. */
export const MAX_KNOCKS = 5;
/** Davon höchstens so viele Tisch-Bildschirme. */
export const MAX_DISPLAY_KNOCKS = 2;

/** Anmeldung, die auf die Raumleitung wartet: eine Person oder ein Tisch-Bildschirm. */
type KnockMessage = Extract<ClientMessage, { type: 'hello' | 'display' }>;

/** Neuer Einladungsschlüssel (`isRoomInvite`). */
function newRoomInvite(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => (b % 32).toString(32)).join('');
}

export class Room {
  private members = new Map<string, Member>();
  private tokens = new Map<string, string>();
  /** Verbindung → Mitglied (null, solange noch kein „hello“ kam). */
  private connections = new Map<string, string | null>();
  private kicked = new Set<string>();
  /** Verbindungen von Tisch-Bildschirmen (#100): keine Mitglieder, nur Zuschauersicht. */
  private displays = new Set<string>();
  /** Beamer-Fenster der Raumleitung (#1399): Tisch-Bildschirm → Mitglied, für das er in der Lobby handeln darf. */
  private displayLeaders = new Map<string, string>();
  /** Countdown der Party-Lobby (#1399): Serverzeit des geplanten Starts; nicht im Schnappschuss. */
  private startsAt: number | null = null;
  /** Verbindung → Protokollversion des Clients (ab 2 bekommt er Zuglisten ohne Verratenes). */
  private protocols = new Map<string, number>();
  /** VR-Treffpunkt (#351): Verbindungen von Brillen, die andere Brillen sehen möchten (am Adapter gespeichert, nicht im Schnappschuss). */
  private xrConnections = new Set<string>();
  /** Sprachchat (#352): Verbindungen, die mitsprechen. */
  private voiceConnections = new Set<string>();
  /** Echtzeit-Welten (#1616): Verbindungen, die in einer gemeinsamen 3D-Welt teilnehmen. */
  private worldConnections = new Set<string>();
  /** Sprachchat gemeldet in dieser Runde (`rounds` beim Melden); mit der nächsten Partie wieder frei. */
  private voiceReported: number | null = null;
  /** Welt-Räume haben keine Runden: Dort endet die Pause nach einer Meldung zu dieser Zeit (oder früher durch die Klassenleitung). */
  private voicePausedUntil: number | null = null;
  /** Gemeldete Mitglieder: für alle stumm, bis die Raumleitung sie freigibt. Nur diese Liste, kein Grund, kein Melder. */
  private voiceMuted = new Set<string>();
  /** VR-Treffpunkt: wann je Verbindung zuletzt ein Rückfall-Kopf weitergereicht wurde und wie viele Vermittlungen zuletzt kamen. */
  private xrLimits = new Map<string, { pose: number; rtc: number[] }>();
  /** Echtzeit-Welten (#1616): wann zuletzt ein WebSocket-Posenpaket und welche Relay-Ereignisse je Verbindung gesendet wurden. */
  /** Welt-Räume (#1671): zuletzt gemeldetes Baurecht für Gäste (Standard: erlaubt, wie im Startdokument). */
  private worldAllowGuests = true;
  private worldSeed: string | null = null;
  /** Generator-Version der Welt (3.F, #1847) aus dem letzten `reset`; `null` = Version 1. */
  private worldGen: 2 | 3 | null = null;
  /**
   * Hier steht schon etwas, das nicht in einer tiefen Welt gebaut wurde (#2230): Bauten mit Blockformat vor 5 oder ein geladener
   * Stand ohne Version 3. So ein Raum wird nur durch ausdrückliches Zurücksetzen tief.
   */
  private worldFlat = false;
  /** Block-Änderungen je Chunk (WA-I1, #1844). */
  private worldChunks = new WorldChunkStore();
  /** Weltgegenstände (#2038): nur im Speicher des Raums, nie im Schnappschuss. */
  private worldItems = new WorldItemStore();
  /** Kreiskiste (#2040): gemeinsamer Behälter des geschlossenen Kreises, vom Server gebucht. */
  private worldChest = new CircleChest();
  private worldTrade = new TradeBook();
  /** Öfen und Werkbankstufen (#1802), vom Server gebucht. */
  private worldOfen = new OfenBook();
  private worldBauNeu = false;
  private worldBauConnections = new Set<string>();
  /** Kreis je Mitglied in öffentlichen Welten (Party, Klasse, Freunde); in privaten Räumen ist der Raum der Kreis. */
  private worldCircles = new Map<string, string>();
  /** Eimer für Chunk-Anfragen je Mitglied (WA-I1). */
  private worldChunkBuckets = new Map<string, { tokens: number; at: number }>();
  /** Kisten als Blöcke (#1843): Behälter je Ort „x,y,z“, zuletzt von der Raumleitung gemeldet. */
  private worldKisten = new Map<string, NonNullable<ReturnType<typeof worldKisteContainer>>>();
  private worldSavedAt = 0;
  /** Spielmodus der Welt und Abstimmung (#2230); entsteht erst mit dem ersten Vorschlag, `null` = friedlich. */
  private worldMode: WorldModeState | null = null;
  private worldLimits = new Map<string, { pose: number; farAt: number; events: number[]; mobs?: Map<string, number[]>; mobHits?: number[]; blocks?: { tokens: number; at: number }; pushAt?: number; phrases?: number[]; itemSpawns?: { tokens: number; at: number }; chat?: number[]; social?: number[]; invites?: number[]; motion?: WorldMotionTracker }>();
  /** Letzte bekannte Lage (x, z) je Mitglied in Welt-Räumen (#1670), nur im Speicher. */
  private worldPositions = new Map<string, readonly [number, number]>();
  /** Sprungziele, die der Raumleiter gemeldet hat (`checkpoints`, #1940); leer = nur schon besuchte Orte. */
  private worldTargets: [number, number, number][] = [];
  private hostId: string | null = null;
  /** Geheime Kennung, die beim Eintreten die Raumleitung bekommt – etwa die Verfasserin eines Zettels vom Schwarzen Brett (#65). */
  private reservedHost: string | null = null;
  private phase: RoomPhase = 'lobby';
  private lobby: LobbySettings;
  private game: Game | null = null;
  /** Wer beim letzten Zug schon am Zug war (für „Du bist dran“ bei Fernpartien); nicht gespeichert. */
  private turnSeen: SeatId[] = [];
  /** Läuft nach der Partie gerade eine Abstimmung (#298)? */
  private after: AfterGameState | null = null;
  /** Rundenserie (#2358); null bei einer einzelnen Partie. */
  private tally: RoomTally | null = null;
  private nextMember = 1;
  /** Wer gerade anklopft (#1120): Kennung → Verbindung, Anmeldung und Zeitpunkt. */
  private knocks = new Map<string, { connectionId: string; message: KnockMessage; name: string; avatar: string; at: number }>();
  /** Einladungsschlüssel: Wer ihn mitbringt (Einladungslink), kommt ohne Anklopfen herein. */
  private invite = newRoomInvite();
  /** Gerätekennungen, die ohne Anklopfen erwartet werden. */
  private expected = new Set<string>();
  /** Verbindungen, deren Zugehörigkeit (Party, Klasse, Verein) der Adapter geprüft hat. */
  private admitted = new Set<string>();
  private nextKnock = 1;
  private lastVersion = 0;
  /** Optionen, deren Wert der Raum selbst aus mitgeliefertem Lernstoff eingesetzt hat (Option → genau dieser Wert). */
  private officialLearn = new Map<string, string>();
  /** Gewählte Themen, die noch geladen werden; je Option zählt die letzte Wahl. */
  private learnJobs = new Map<string, { connectionId: string; memberId: string; ref: LearnTopicRef }>();
  private learnBusy = false;
  /** Wie viele Partien in diesem Raum schon begonnen haben. */
  private rounds = 0;
  private createdAt: number;
  private lastActivity: number;
  /** Wann zuletzt jemand Neues dazukam (sonst: wann der Tisch aufgemacht wurde). */
  private joinedLastAt: number;
  /** Nur bei Turnierpartien. */
  private match: { config: MatchRoomConfig; noShow: RoomReport | null; reported: boolean; series?: SeriesState } | null = null;
  /** Mehrere Schritte der Spielleitung hintereinander (Zurücknehmen): erst am Ende eine Nachricht an alle. */
  private muted = false;
  /** Öffentliche Taverne (#916): Fantasienamen, keine Leitungsrechte über andere, Melden mit Folgen. */
  private tavern = false;
  /** Öffentliches Dorf (#1837): wie die Taverne Fantasienamen und Melden statt Leitungsrechte, dazu Welt-Raum mit 32 Plätzen. */
  private dorf = false;
  /** Klassendorf (D5 #1906): privater Welt-Raum einer Klasse. Die Raumleitung wird nie automatisch weitergegeben; kein Sprachchat. */
  private klassendorf = false;
  /** Code der Party, aus der der Raum angelegt wurde (#1971); nur private Räume. */
  private partyCode: string | null = null;
  /**
   * Klassenstadt: privater Welt-Raum einer Klasse, offen für alle Mitglieder. Die Leitung der Klasse ist nicht die Raumleitung
   * (diese hat, wer zuerst da war): Wer Leitung ist, sagt der Adapter nach der Prüfung bei der Klasse (`markClassLead`).
   */
  private klassenstadt = false;
  /** Klassenstadt: Gerätekennungen der Klassenleitungen (vom Adapter geprüft, nicht im Schnappschuss). */
  private classLeads = new Set<string>();
  /** Klassendorf und Klassenstadt: „Ruhe bitte“ – Schnellsätze, Emotes und Gesten der anderen entfallen (die Raumleitung bleibt hörbar). */
  private quiet = false;
  /** Verlauf des Klassenchats (#1865): nur im Speicher, nie im Schnappschuss, nie an `deps.changed`. */
  private classChatLog: ClassChatEntry[] = [];
  /** Klassendorf: die Leitung hat das Dorf geschlossen; niemand Neues kommt herein. */
  private villageClosed = false;
  /** Tisch-Raum am Dorf (D2 #1896): ein gewöhnlicher öffentlicher Spielraum (Raumleitung, Spiel, Bots), aber mit Fantasienamen wie im Dorf. */
  private tableRoom = false;
  /** Raum einer Gruppe vom Schwarzen Brett (`preset`): nicht öffentlich, aber unter Fremden. */
  private openGroup = false;
  private classTable = false;
  /** Tisch in Mutschelbach, an dem der Tisch-Raum sitzt. */
  private tableSeat: TableSeat | null = null;
  /** Klassenstadt: gemeldete private Tischrunden je Ort-Kennung. */
  private tables = new Map<string, { code: string; gameId: string }>();
  /** Name der Party, aus der der Raum gestartet wurde (#1971); nur in privaten Räumen, gesäubert. */
  private partyName: string | null = null;
  /** Als Welt angelegt (#1669): größere Raumgröße für Echtzeit-Welten. */
  private worldRoom = false;
  /** Kennung des 3D-Spiels, unter der der Raum in der offenen Liste steht (Brezelbach 3D); null = keine 3D-Runde. */
  private hub: string | null = null;
  /** Figurenzauber-Raum (nur privat); null in allen anderen Räumen. */
  private figur: FigurRound | null = null;
  private tavernReports = new TavernReports();
  /** Hash der Absenderadresse je Verbindung und je Mitglied; nur im Speicher, nie im Schnappschuss (Audit SRV-B-12). */
  private connectionSources = new Map<string, string>();
  private memberSources = new Map<string, string>();
  /** Gesperrte Absender-Hashes mit Ende der Sperre: Eine neue Kennung vom selben Anschluss bleibt ausgeblendet. */
  private hiddenSources = new Map<string, number>();
  /** Offene Begegnungsanfragen (#1585): flüchtig, nicht Teil von Spielstand oder Sicherung. */
  private encounters: EncounterState = emptyEncounters();
  /** Letzter Aufruf „alle an die Plätze“ (#916), gegen Dauerfeuer. */
  private lastGatherAt = -Infinity;
  /** Einladungen in die Party: Zeitpunkte je Gerätekennung bzw. je Paar (nur im Speicher). */
  private partyInvites = new Map<string, number[]>();
  private partyInvitePairs = new Map<string, number>();
  /** Wer wen gemeldet hat (`Meldende|Gemeldete`, Gerätekennungen, nur im Speicher): von der gemeldeten Person kommt keine Einladung mehr an. */
  private reportedBy = new Set<string>();
  /** Wurde die gerade bearbeitete Nachricht abgewiesen, ohne etwas zu ändern? (SRV-B-02) */
  private rejected = false;
  /** Läuft gerade ein abgesicherter Schritt der Partie (`gameStep`)? Dann meldet `broadcastGame` einen Fehler nach oben. */
  private guarding = false;
  private focusBudgets = new WeakMap<Member, MessageBudget>();

  constructor(
    readonly code: string,
    private deps: RoomDeps,
    isPublic = true,
  ) {
    this.lobby = { gameId: null, options: {}, time: 'relaxed', seats: [], isPublic };
    this.createdAt = deps.now();
    this.lastActivity = deps.now();
    this.joinedLastAt = this.createdAt;
  }

  /** Kennzeichnet den Raum als Welt-Raum (#1669): Platz für bis zu `MAX_WORLD_MEMBERS`. Bleibt beim Speichern erhalten. */
  makeWorld(): void {
    this.worldRoom = true;
  }

  /** Schaltet den Sprachchat von Anfang an frei (private 3D-Räume); die Raumleitung kann ihn wieder abschalten. */
  allowVoice(): void {
    if (!this.lobby.isPublic) this.lobby.voice = true;
  }

  /** Raum einer Gruppe, die sich über das Schwarze Brett gefunden hat: dauerhaft ohne Sprache und ohne eigene Texte; bleibt beim Speichern erhalten. */
  makeOpenGroup(): void {
    this.openGroup = true;
    this.lobby.voice = false;
  }

  /** Meldet den Raum als offene Runde eines 3D-Spiels (Welt, Rumpelpfad, Spielwiese); bleibt beim Speichern erhalten. */
  makeHub(hub: string): void {
    this.hub = hub;
  }

  /** Macht den privaten Raum zum Figurenzauber-Raum; bleibt beim Speichern erhalten. `mapId`: für Tests die Testkarte. */
  makeFigurenzauber(mapId?: string): void {
    if (this.lobby.isPublic || this.openGroup || this.worldRoom || this.hub !== null) return;
    delete this.lobby.voice;
    this.figur = new FigurRound(this.figurHost(), this.deps.randomSeed(), this.deps.figurTestMode === true, mapId);
  }

  private figurHost(): FigurHost {
    return {
      now: () => this.deps.now(),
      connected: (id) => this.members.get(id)?.disconnectedAt === null,
      send: (id, message) => {
        for (const connection of this.members.get(id)?.connections ?? []) this.deps.send(connection, message);
      },
      changed: () => this.deps.changed?.(),
      muted: (from, to) => {
        const [a, b] = [this.members.get(from), this.members.get(to)];
        return this.tavernReports.hiddenUntil(from, this.deps.now()) !== null || (!!a && !!b && this.reportedBy.has(`${b.token}|${a.token}`));
      },
    };
  }

  /** Wie viele Mitglieder der Raum fasst. */
  private capacity(): number {
    if (this.tavern) return TAVERN_CAPACITY;
    if (this.dorf) return DORF_CAPACITY;
    if (this.figur) return FZ_MAX_PLAYERS;
    return this.worldRoom ? MAX_WORLD_MEMBERS : MAX_MEMBERS;
  }

  /** Macht den Raum zur öffentlichen Taverne (#916); bleibt beim Speichern erhalten. */
  makeTavern(): void {
    this.tavern = true;
    this.lobby.isPublic = true;
  }

  /** Macht den Raum zum öffentlichen Dorf (#1837); Welt-Raum, öffentlich, bleibt beim Speichern erhalten. */
  makeDorf(): void {
    this.dorf = true;
    this.worldRoom = true;
    this.lobby.isPublic = true;
  }

  /** Macht den Raum zur Klassenstadt: nur privat, Welt-Raum, Sprache erlaubt (wirksam mit dem Schalter `weltsprache`). Bleibt beim Speichern erhalten. */
  makeKlassenstadt(): void {
    if (this.lobby.isPublic) return;
    this.klassenstadt = true;
    this.worldRoom = true;
    this.lobby.voice = true;
  }

  /** Klassenstadt: Diese Gerätekennung gehört einer Klassenleitung (Adapter, nach Prüfung bei der Klasse). Ohne Klassenstadt wirkungslos. */
  markClassLead(token: string, lead = true): void {
    if (!this.klassenstadt) return;
    if (lead) this.classLeads.add(token);
    else this.classLeads.delete(token);
  }

  /** Klassenstadt: gespeicherte Leitungen nach dem Aufwachen zurückholen. */
  setClassLeads(tokens: readonly string[]): void {
    if (!this.klassenstadt) return;
    this.classLeads = new Set(tokens);
  }

  isKlassenstadt(): boolean {
    return this.klassenstadt;
  }

  /** Bei „Ruhe bitte“ weiter hörbar: die Raumleitung im Klassendorf, die Klassenleitung in der Klassenstadt. */
  private quietExempt(member: Member): boolean {
    return this.klassenstadt ? this.classLeads.has(member.token) : member.id === this.hostId;
  }

  /** Macht den Raum zum Klassendorf (D5 #1906): nur privat, Welt-Raum, ohne Sprachchat. Bleibt beim Speichern erhalten. */
  makeKlassendorf(): void {
    if (this.lobby.isPublic) return;
    this.klassendorf = true;
    this.worldRoom = true;
    delete this.lobby.voice;
  }

  /** Leitung einer Klasse in ihrem Klassenraum: in der Klassenstadt vom Adapter geprüft, im Klassendorf die Raumleitung. */
  private isClassLead(member: Member): boolean {
    return this.klassenstadt ? this.classLeads.has(member.token) : this.klassendorf && member.id === this.hostId;
  }

  /** Wer gerade in der Welt ist und mitstimmen darf (Spielmodus, #2230). */
  private worldPresent(): string[] {
    const now = this.deps.now();
    return [...this.members.values()].filter((m) => this.isWorldMember(m) && this.tavernReports.hiddenUntil(m.id, now) === null).map((m) => m.id);
  }

  private worldModeField(): { worldMode?: WorldModeInfo } {
    const info = this.worldMode ? worldModeInfo(this.worldMode, this.worldPresent()) : undefined;
    return info ? { worldMode: info } : {};
  }

  /** Neuen Stand übernehmen und allen zeigen (unverändert: nichts tun). */
  private applyWorldMode(next: WorldModeState | null): void {
    if (!next || next === this.worldMode) return;
    this.worldMode = next;
    this.broadcastRoom();
    this.deps.changed?.();
  }

  /** Nach jedem Weggehen: steht das Ergebnis der offenen Abstimmung damit fest? */
  private settleModeVote(): void {
    this.calmEmptyWorld();
    if (this.worldMode?.ballot) this.applyWorldMode(settleWorldMode(this.worldMode, this.worldPresent(), this.deps.now(), worldModePause(this.lobby.isPublic)));
  }

  /** Öffentliche Welt ohne Anwesende: wieder friedlich, damit Fremde, die später kommen, keine Wesen im Überlebensmodus erben. */
  private calmEmptyWorld(): void {
    const mode = this.worldMode;
    if (!mode || !this.lobby.isPublic || [...this.members.values()].some((m) => this.isWorldMember(m))) return;
    if (mode.mode === 'friedlich' && !mode.ballot) this.worldMode = null;
    else this.applyWorldMode(freshWorldMode());
  }

  /**
   * Wer die Welt rechnet (wie `electWorldHost` der Clients): die Raumleitung, wenn sie in der Welt ist, sonst die Person mit
   * der kleinsten Kennung.
   */
  private worldHostId(): string | null {
    const present = this.worldPresent();
    if (this.hostId !== null && present.includes(this.hostId)) return this.hostId;
    return present.sort((a, b) => (a < b ? -1 : 1))[0] ?? null;
  }

  /** Merkt, aus welcher Party der Raum kommt (#1971); der Beamer zeigt den Party-Code. Nur private Räume, nur gültige Codes. */
  setParty(code: string): void {
    if (this.lobby.isPublic) return;
    this.partyCode = parseRoomCode(code);
  }

  isKlassendorf(): boolean {
    return this.klassendorf;
  }

  /** Merkt den Namen der Party (#1971): nur private Räume, gesäubert wie ein Spitzname; ohne brauchbaren Namen bleibt es leer. */
  setPartyName(raw: unknown): void {
    if (this.lobby.isPublic || typeof raw !== 'string') return;
    this.partyName = cleanPersonName(raw);
  }

  /** Macht den Raum zum Tisch-Raum am Dorf (D2 #1896): nur öffentliche Räume, Fantasienamen, keine Sprache. Bleibt beim Speichern erhalten. */
  /** Tischrunde einer Klassenstadt: privat, darf aber von der ganzen Klasse betrachtet werden. */
  makeClassTable(): void {
    if (!this.lobby.isPublic) this.classTable = true;
  }

  /** Ist der Raum eine Tischrunde einer Klassenstadt? Nur solche Räume nimmt die Klassenstadt an ihren Tischen an. */
  isClassTable(): boolean {
    return this.classTable;
  }

  /** Spiel an einem Tisch der Klasse, damit die Klassenstadt ihn zeigen kann; für alle anderen Räume `null`. */
  classTableGame(): string | null {
    return this.classTable ? (this.lobby.gameId ?? null) : null;
  }

  makeTable(at?: TableSeat): void {
    if (!this.lobby.isPublic) return;
    this.tableRoom = true;
    this.tableSeat = parseTableSeat(at);
  }

  isDorf(): boolean {
    return this.dorf;
  }

  /** Raum, in dem sich Fremde begegnen (Taverne, Dorf): gewählte Namen, keine Leitungsrechte, Melden. */
  private get strangers(): boolean {
    return this.tavern || this.dorf;
  }

  /**
   * Keine eigenen Texte und keine getippten Antworten, die andere sehen (`docs/jugendschutz.md`): `always` unter Fremden (Taverne,
   * Dorf, Tisch in der Stadt, öffentliche Welt, Gruppe vom Schwarzen Brett), `public` an einem öffentlichen Tisch, den die
   * Leitung privat stellen kann.
   */
  private get noOwnTexts(): 'public' | 'always' | null {
    if (this.strangers || this.openGroup || (this.lobby.isPublic && (this.tableRoom || this.worldRoom || this.hub !== null))) return 'always';
    return this.lobby.isPublic ? 'public' : null;
  }

  /** Steht in der Lobby etwas, das an einen privaten Tisch gehört? */
  private lobbyNeedsPrivate(): boolean {
    const catalog = this.lobby.options.customCardCatalog;
    return needsPrivateTable(this.lobbyModule(), this.lobby.options, this.officialLearnIds()) || (typeof catalog === 'string' && catalog !== '');
  }

  /** Optionen, in denen gerade mitgelieferter Lernstoff steht, den der Raum selbst eingesetzt hat. */
  private officialLearnIds(): string[] {
    return [...this.officialLearn].filter(([id, value]) => this.lobby.options[id] === value).map(([id]) => id);
  }

  /**
   * Lädt gewählte Themen nacheinander und setzt den Stoff ein. Gilt nur, wenn die Wahl noch aktuell ist: dieselbe Lobby, dasselbe
   * Spiel, dieselbe Raumleitung.
   */
  private async runLearnJobs(): Promise<void> {
    if (this.learnBusy) return;
    this.learnBusy = true;
    try {
      for (;;) {
        const next = [...this.learnJobs][0];
        if (!next) return;
        const [id, job] = next;
        let value: string | null = null;
        let failed = false;
        try {
          value = (await this.deps.officialLearn?.(job.ref, this.deps.randomSeed())) ?? null;
        } catch (error) {
          failed = true;
          this.noteError('Lernstoff', error);
        }
        // Inzwischen etwas anderes gewählt oder verworfen.
        if (this.learnJobs.get(id) !== job) continue;
        this.learnJobs.delete(id);
        try {
          this.applyOfficialLearn(id, job, value, failed);
        } catch (error) {
          this.noteError('Lernstoff', error);
        }
      }
    } finally {
      this.learnBusy = false;
    }
  }

  private applyOfficialLearn(id: string, job: { connectionId: string; memberId: string }, value: string | null, failed: boolean): void {
    const module = this.lobbyModule();
    if (!module || this.phase !== 'lobby' || this.match || job.memberId !== this.hostId) return;
    if (value === null || resolveOptions(module, { [id]: value })[id] !== value) {
      return this.error(job.connectionId, 'notAllowed', failed ? 'Der Lernstoff ließ sich gerade nicht laden. Versuche es gleich noch einmal.' : 'Dieses Thema passt nicht zu diesem Spiel.');
    }
    this.officialLearn.set(id, value);
    this.lobby.options = { ...this.lobby.options, [id]: value };
    this.applyTeams();
    this.broadcastRoom();
    this.deps.changed?.();
  }

  /** Mitgeliefertes Thema gewählt: Der Raum lädt es aus den eigenen Paketen, vom Browser kommt kein Text. */
  private chooseOfficialLearn(connectionId: string, member: Member, spec: OptionSpec, ref: LearnTopicRef): void {
    this.rejected = true;
    this.learnJobs.delete(spec.id);
    this.learnJobs.set(spec.id, { connectionId, memberId: member.id, ref });
    void this.runLearnJobs();
  }

  private dropOfficialLearn(): void {
    this.officialLearn.clear();
    this.learnJobs.clear();
  }

  /**
   * Räume aus älteren Ständen: Steht in einer offenen Lobby etwas, das an einen privaten Tisch gehört, wird der Tisch privat; wo das
   * nicht geht, fällt die Einstellung weg. Eine laufende Partie bleibt unberührt.
   */
  private settleOwnTexts(): void {
    const reason = this.noOwnTexts;
    if (!reason || this.match || !this.lobbyNeedsPrivate()) return;
    if (reason === 'public') {
      this.lobby.isPublic = false;
      return;
    }
    const module = this.lobbyModule();
    if (!module || module.info.freeText) this.lobby = { ...this.lobby, gameId: null, options: {}, seats: [] };
    else {
      const { customCardCatalog: _catalog, cardCatalogChecksum: _checksum, ...rest } = withoutPrivateOptions(module, this.lobby.options);
      // Mitgelieferter Lernstoff darf bleiben.
      const kept = Object.fromEntries(this.officialLearnIds().map((id) => [id, this.lobby.options[id]!]));
      this.lobby.options = resolveOptions(module, { ...rest, ...kept });
    }
  }

  /** Räume, in denen getrennte Mitglieder ohne Platz nach kurzer Zeit gehen: unter Fremden und in öffentlichen Welten. */
  private get dropsAbsent(): boolean {
    return this.strangers || (this.worldRoom && this.lobby.isPublic);
  }

  /** Klassenchat nur in geschlossenen Welt-Räumen mit Raumcode: nicht öffentlich, nicht Taverne, Dorf oder Tisch-Raum (#1865). */
  private get classChatAllowed(): boolean {
    return this.worldRoom && !this.lobby.isPublic && !this.strangers && !this.tableRoom;
  }

  /** Anwesende Mitglieder (für die Zuweisung einer freien Taverne). */
  presentCount(): number {
    return [...this.members.values()].filter((m) => m.disconnectedAt === null).length;
  }

  /** Meldungen zählen nur von Mitgliedern, die schon eine Weile im Raum sind (Audit SRV-B-12). */
  private mayReport(member: Member): boolean {
    return member.joinedAt === undefined || this.deps.now() - member.joinedAt >= TAVERN_REPORTER_MIN_MS;
  }

  /**
   * Meldung ablegen: Meldende zählen je Absender-Hash (zwei Kennungen vom selben Anschluss sind eine Stimme);
   * wird jemand ausgeblendet, gilt die Sperre auch für den Anschluss der gemeldeten Person. Gibt true zurück, wenn
   * die Person dadurch ausgeblendet wird (Audit SRV-B-12).
   */
  private fileReport(reporter: Member, target: Member): boolean {
    if (!this.mayReport(reporter)) return false;
    const now = this.deps.now();
    const reporterSource = this.memberSources.get(reporter.id);
    const targetSource = this.memberSources.get(target.id);
    if (reporterSource !== undefined && reporterSource === targetSource) return false;
    if (!this.tavernReports.report(reporterSource ?? reporter.id, target.id, now)) return false;
    if (targetSource !== undefined) this.hiddenSources.set(targetSource, now + TAVERN_HIDE_MS);
    return true;
  }

  /** Hat das Mitglied einen Platz (Spiel oder Lobby)? */
  private isSeated(memberId: string): boolean {
    return this.seatOf(memberId) !== null || this.lobby.seats.some((s) => s.kind === 'human' && s.memberId === memberId);
  }

  /** Kann das getrennte Mitglied entfernt werden (kein Platz, keine Leitung, kein Turnierplatz)? */
  private removableAbsent(m: Member): boolean {
    return m.disconnectedAt !== null && m.id !== this.hostId && !this.isSeated(m.id);
  }

  /**
   * Der Raum ist voll: Getrennte Mitglieder ohne Platz zählen nicht dauerhaft mit (Audit SRV-B-03).
   * Entfernt das am längsten getrennte und meldet, ob dadurch ein Platz frei wurde.
   */
  private evictAbsent(): boolean {
    if (this.match) return false;
    let oldest: Member | undefined;
    for (const m of this.members.values()) {
      if (this.removableAbsent(m) && (!oldest || m.disconnectedAt! < oldest.disconnectedAt!)) oldest = m;
    }
    if (!oldest) return false;
    this.removeMember(oldest);
    return true;
  }

  /** Taverne oder Welt: Meldungen blenden Personen zeitweise aus (#916, #1869). */
  private moderated(): boolean {
    return this.tavern || this.worldRoom;
  }

  isTavern(): boolean {
    return this.tavern;
  }

  // -------------------------------------------------------------------------
  // Schnittstelle für den Adapter

  /** Macht aus einem frischen Raum eine Turnierpartie. false, wenn es das Spiel nicht gibt. */
  setupMatch(config: MatchRoomConfig): boolean {
    const module = this.deps.findGame(config.gameId);
    if (!module) return false;
    const options = (config.teams ? { ...config.options, [TEAM_OPTION_ID]: config.teams.join(',') } : config.options) ?? {};
    this.dropOfficialLearn();
    this.match = { config, noShow: null, reported: false, ...(config.bestOf && config.bestOf > 1 && config.tokens.length === 2 ? { series: newSeries(config.bestOf) } : {}) };
    this.lobby = { gameId: config.gameId, options: resolveOptions(module, config.privateTournament ? options : withoutPrivateOptions(module, options)), time: config.time, seats: config.tokens.map((_, i) => ({ kind: 'human' as const, memberId: null, ...(config.teams ? { team: config.teams[i] } : {}) })), isPublic: false };
    return true;
  }

  /** Das noch nicht zugestellte Ergebnis einer Turnierpartie. */
  matchReport(): MatchRoomReport | null {
    const match = this.match;
    if (!match || match.reported) return null;
    const result = this.game?.session.result;
    let report: RoomReport | null = match.noShow;
    if (match.series && !match.noShow) {
      // Best of N: erst melden, wenn die Begegnung entschieden ist. Seiten = Reihenfolge der Kennungen.
      if (match.series.winner === undefined) return null;
      report = match.series.forfeit ? { kind: 'noShow', winner: match.series.winner } : { kind: 'played', winner: match.series.winner, score: [...match.series.score] };
    } else if (result && match.config.teams) {
      report = { kind: 'played', winner: this.winningTeam(result) };
    } else if (result && match.config.tokens.length > 2) {
      report = { kind: 'placed', places: this.tablePlaces(result) };
    } else if (result) {
      const winners = result.kind === 'win' ? result.winners : [];
      report = { kind: 'played', winner: winners.length === 1 ? (winners[0] as 0 | 1) : null };
    }
    return report ? { tournament: match.config.tournament, match: match.config.match, report } : null;
  }

  /** Teamspiel: das Team, dem alle Sieger angehören; null bei Remis oder gemischten Siegern. */
  private winningTeam(result: Result): 0 | 1 | null {
    const teams = this.match!.config.teams!;
    const lobbyIndex = this.game?.lobbyIndex ?? teams.map((_, i) => i);
    if (result.kind !== 'win') return null;
    const sides = new Set(result.winners.map((seat) => teams[lobbyIndex[seat] ?? seat]));
    const only = sides.size === 1 ? [...sides][0] : undefined;
    return only === 0 || only === 1 ? only : null;
  }

  /**
   * Tischrunde: Platz je Lobby-Sitz. Sieger vorn, alle anderen dahinter; wer nicht mitspielte
   * (nicht gekommen), ganz hinten.
   */
  private tablePlaces(result: Result): number[] {
    const seats = this.match!.config.tokens.length;
    const lobbyIndex = this.game?.lobbyIndex ?? Array.from({ length: seats }, (_, i) => i);
    const rank = Array.from({ length: seats }, () => 2);
    lobbyIndex.forEach((lobbySeat, gameSeat) => {
      rank[lobbySeat] = result.kind === 'win' && !result.winners.includes(gameSeat) ? 1 : 0;
    });
    return rank.map((v) => rank.filter((other) => other < v).length);
  }

  /** Eine Partie der Serie ist aus: Stand fortschreiben, sonst nach einer Pause die nächste. */
  private seriesGameOver(): void {
    const series = this.match?.series;
    const result = this.game?.session.result;
    if (!series || !result || series.winner !== undefined) return;
    const winners = result.kind === 'win' ? result.winners : [];
    const side = winners.length === 1 ? this.sideOfGameSeat(winners[0]!) : null;
    if (!recordSeriesGame(series, side)) series.nextAt = this.deps.now() + SERIES_PAUSE_MS;
  }

  /** Seite (Reihenfolge der Kennungen) eines Partieplatzes; nach dem Farbwechsel nicht mehr gleich. */
  private sideOfGameSeat(gameSeat: number): 0 | 1 | null {
    const lobbySeat = this.lobby.seats[this.game?.lobbyIndex?.[gameSeat] ?? gameSeat];
    const member = lobbySeat?.kind === 'human' && lobbySeat.memberId ? this.members.get(lobbySeat.memberId) : undefined;
    const side = member ? this.match!.config.tokens.indexOf(member.token) : -1;
    return side === 0 || side === 1 ? side : null;
  }

  /** Stand der Serie in der Reihenfolge der Lobby-Plätze, so wie die Spieler ihn sehen. */
  private seriesScoreBySeat(series: SeriesState): [number, number] {
    const sides = [0, 1].map((seat) => {
      const lobbySeat = this.lobby.seats[seat];
      const member = lobbySeat?.kind === 'human' && lobbySeat.memberId ? this.members.get(lobbySeat.memberId) : undefined;
      return member ? this.match!.config.tokens.indexOf(member.token) : seat;
    });
    return [series.score[sides[0] === 1 ? 1 : 0], series.score[sides[0] === 1 ? 0 : 1]];
  }

  markMatchReported(): void {
    if (this.match) this.match.reported = true;
    this.deps.changed?.();
  }

  /**
   * Neue Verbindung. `source` ist ein vom Adapter gebildeter, täglich wechselnder Hash der Absenderadresse (nie die
   * Adresse selbst): Er bleibt nur im Speicher und dient dazu, Meldungen und Sperren nicht an billigen Wegwerf-Kennungen
   * scheitern zu lassen (Audit SRV-B-12).
   */
  connect(connectionId: string, source?: string): void {
    this.connections.set(connectionId, null);
    // Das Verbinden allein verlängert die Lebenszeit des Raums nicht, erst eine Nachricht eines angemeldeten Mitglieds.
    if (source) this.connectionSources.set(connectionId, source);
  }

  /**
   * Müsste diese Anmeldung anklopfen? Dann lohnt es sich für den Adapter, die Zugehörigkeit zu Party, Klasse oder Verein
   * nachzusehen (`admit`).
   */
  wouldKnock(message: ClientMessage): boolean {
    if (message.type !== 'hello' && message.type !== 'display') return false;
    return this.mustKnock(message.type === 'display') && !this.hasProof(message);
  }

  /** Der Adapter hat geprüft, dass diese Verbindung zu dem Kreis gehört, für den der Raum angelegt wurde. */
  admit(connectionId: string): void {
    if (this.connections.has(connectionId)) this.admitted.add(connectionId);
  }

  /** Code der Party, für die der Raum angelegt wurde. */
  get partyOfRoom(): string | null {
    return this.partyCode;
  }

  /** Einladungsschlüssel, solange er in diesem Raum etwas bewirkt. */
  get inviteKey(): string | null {
    return this.mustKnock(true) ? this.invite : null;
  }

  /** Diese Geräte werden erwartet und klopfen nicht an (Gruppe vom Schwarzen Brett). */
  expect(tokens: readonly string[]): void {
    this.expected = new Set(tokens);
  }

  /** Gehört das Token zu einem Mitglied (also zu jemandem, der sich mit `hello` angemeldet hat)? Für die TURN-Ausgabe (Audit SRV-B-09). */
  hasMemberToken(token: string): boolean {
    return this.tokens.has(token);
  }

  /** Nach einem Neustart des Servers: eine noch offene Verbindung wieder einem Mitglied zuordnen. */
  reattach(connectionId: string, memberId: string): void {
    if (memberId === DISPLAY_MEMBER || memberId.startsWith(`${DISPLAY_MEMBER}:`)) {
      this.connections.set(connectionId, null);
      this.displays.add(connectionId);
      const leader = memberId.slice(DISPLAY_MEMBER.length + 1);
      if (leader && this.members.has(leader)) this.displayLeaders.set(connectionId, leader);
      return;
    }
    const member = this.members.get(memberId);
    if (!member) return;
    this.connections.set(connectionId, memberId);
    member.connections.add(connectionId);
    member.disconnectedAt = null;
  }

  disconnect(connectionId: string): void {
    this.protocols.delete(connectionId);
    this.connectionSources.delete(connectionId);
    this.admitted.delete(connectionId);
    if (this.dropKnocksOf(connectionId)) {
      this.broadcastRoom();
      this.deps.changed?.();
    }
    if (this.displays.delete(connectionId)) {
      this.displayLeaders.delete(connectionId);
      this.connections.delete(connectionId);
      this.broadcastRoom();
      this.deps.changed?.();
      return;
    }
    const memberId = this.connections.get(connectionId);
    this.connections.delete(connectionId);
    const droppedXr = this.xrConnections.delete(connectionId);
    const droppedVoice = this.voiceConnections.delete(connectionId);
    const droppedWorld = this.worldConnections.delete(connectionId);
    this.worldBauConnections.delete(connectionId);
    const wasRtc = droppedXr || droppedVoice || droppedWorld;
    this.xrLimits.delete(connectionId);
    const member = memberId ? this.members.get(memberId) : undefined;
    if (!member) return;
    member.connections.delete(connectionId);
    if (droppedWorld && !this.isWorldMember(member)) this.applyTradeEnd(this.worldTrade.abort(member.id, this.deps.now()));
    if (wasRtc && member.connections.size > 0) this.broadcastRoom();
    if (droppedWorld) this.settleModeVote();
    if (member.connections.size === 0) {
      member.disconnectedAt = this.deps.now();
      this.broadcastRoom();
      this.figur?.update(true);
      this.deps.changed?.();
    }
  }

  receive(connectionId: string, raw: string): void {
    try {
      this.receiveUnsafe(connectionId, raw);
    } catch (error) {
      // Letztes Netz: Keine Nachricht darf den Raum mit einer Ausnahme verlassen. Gespeichert wird dann nichts.
      this.noteError('Nachricht', error);
      this.rejected = false;
      this.guarding = false;
      this.muted = false;
      this.error(connectionId, 'notAllowed', 'Das hat nicht geklappt.');
    }
  }

  private receiveUnsafe(connectionId: string, raw: string): void {
    if (!this.connections.has(connectionId)) return;
    const isDisplay = this.displays.has(connectionId);
    const message = parseClientMessage(raw);
    if (!message) return this.error(connectionId, 'badMessage', 'Unbekannte Nachricht.');
    // Nur Nachrichten angemeldeter Mitglieder halten den Raum am Leben; Lebenszeichen eines Tisch-Bildschirms nicht.
    if (!isDisplay && this.memberOf(connectionId)) this.touch();
    if (message.type === 'ping') return this.deps.send(connectionId, { type: 'pong', serverNow: this.deps.now() });
    if (this.figur) {
      // Figurenzauber: nichts am Server vorbei, und Verwandelte wie Zuschauer äußern sich während der Runde nicht.
      const sender = this.memberOf(connectionId);
      // Auch ein Beamer-Fenster handelt im Namen eines Mitglieds.
      const actor = sender?.id ?? this.displayLeaders.get(connectionId) ?? null;
      const refused = actor === null || message.type === 'hello' || message.type === 'display' ? null : this.figur.refuses(actor, message.type);
      if (refused) return this.error(connectionId, 'notAllowed', refused === 'silenced' ? 'Bis zum Ende der Runde bleibst du still.' : 'Das gibt es in diesem Raum nicht.');
      if (sender && message.type === 'figur') return this.figur.action(sender.id, message.action, sender.id === this.hostId);
      if (sender && message.type === 'figurPose') return this.figur.pose(sender.id, message);
    }
    if (message.type === 'figur' || message.type === 'figurPose') return this.error(connectionId, 'notAllowed', 'Das gibt es in diesem Raum nicht.');
    if (message.type === 'xr' || message.type === 'rtc' || message.type === 'pose' || message.type === 'voice' || message.type === 'reportVoice' || message.type === 'setVoice' || message.type === 'releaseVoice') return this.receiveXr(connectionId, message);
    if (message.type === 'world' || message.type === 'worldPose' || message.type === 'worldEvent') return this.receiveWorld(connectionId, message);
    if (message.type === 'worldItemSpawn' || message.type === 'worldItemPickup') return this.receiveWorldItem(connectionId, message);
    if (message.type === 'worldChest') return this.receiveWorldChest(connectionId, message);
    if (message.type === 'worldOfen') return this.receiveWorldOfen(connectionId, message);
    if (message.type === 'worldTrade') return this.receiveWorldTrade(connectionId, message);
    if (message.type === 'display') return this.attachDisplay(connectionId, message);
    if (isDisplay) {
      if (message.type === 'leave') return this.deps.close(connectionId);
      // Beamer-Fenster der Raumleitung (#1399): Lobby-Arbeit im Namen des Mitglieds; ob es noch leitet, prüft `handle`.
      const leader = this.members.get(this.displayLeaders.get(connectionId) ?? '');
      if (!leader || !(DISPLAY_LEADER_MESSAGES as readonly string[]).includes(message.type)) return this.error(connectionId, 'notAllowed', 'Ein Tisch-Bildschirm kann nur zuschauen.');
      this.handleAndSave(connectionId, leader, message);
      return;
    }
    if (message.type === 'hello') {
      this.hello(connectionId, message);
      if (this.memberOf(connectionId)) this.touch();
      return;
    }
    const member = this.memberOf(connectionId);
    if (!member) return this.error(connectionId, 'notReady', 'Erst anmelden.');
    // Zeiger am Spieltisch: flüchtig, ohne Speichern (nicht über `handleAndSave`).
    if (message.type === 'tableFocus') return this.relayTableFocus(member, message);
    // Einladung in die Party: flüchtig, ohne Speichern.
    if (message.type === 'partyInvite') return this.relayPartyInvite(connectionId, member, message);
    this.handleAndSave(connectionId, member, message);
  }

  /** Gibt es hier Einladungen in die Party? Dieselbe Antwort steht als `RoomMessage.partyInvites` bei den Clients. */
  private get partyInvitesAllowed(): boolean {
    return partyInviteRoom({
      lobby: this.lobby,
      ...(this.hub ? { hub: this.hub } : {}),
      world: this.worldRoom,
      dorf: this.dorf,
      tavern: this.tavern,
      classTable: this.classTable,
      ...(this.klassendorf ? { klassendorf: {} } : {}),
      ...(this.klassenstadt ? { klassenstadt: {} } : {}),
    });
  }

  /**
   * Einladung in die Party (`partyInvite.ts`): nur in privaten Räumen der Stadt, nur zwischen Personen in der Welt, nur an die
   * eingeladene Person. Wer gemeldet bzw. ausgeblendet ist, bekommt keine Rückmeldung; die Einladung entfällt still.
   */
  private relayPartyInvite(connectionId: string, member: Member, message: Extract<ClientMessage, { type: 'partyInvite' }>): void {
    const target = this.members.get(message.member);
    if (!this.partyInvitesAllowed || !target || target.id === member.id || !this.isWorldMember(member) || !this.isWorldMember(target)) {
      return this.error(connectionId, 'notAllowed', 'Das ist gerade nicht möglich.');
    }
    const now = this.deps.now();
    const sent = (this.partyInvites.get(member.token) ?? []).filter((t) => now - t < PARTY_INVITE_WINDOW_MS);
    const pair = `${member.token}|${target.token}`;
    const last = sent.at(-1);
    if ((last !== undefined && now - last < PARTY_INVITE_GAP_MS) || sent.length >= PARTY_INVITE_MAX || now - (this.partyInvitePairs.get(pair) ?? -Infinity) < PARTY_INVITE_TTL_MS) {
      return this.error(connectionId, 'tooFast', 'Bitte warte etwas mit der nächsten Einladung.');
    }
    this.partyInvites.set(member.token, [...sent, now]);
    this.partyInvitePairs.set(pair, now);
    // Abgelaufene Einträge wirken nicht mehr und fallen weg.
    for (const [key, at] of this.partyInvitePairs) if (now - at >= PARTY_INVITE_TTL_MS) this.partyInvitePairs.delete(key);
    for (const [token, times] of this.partyInvites) if (times.every((t) => now - t >= PARTY_INVITE_WINDOW_MS)) this.partyInvites.delete(token);
    if (this.tavernReports.hiddenUntil(member.id, now) !== null || this.reportedBy.has(`${target.token}|${member.token}`)) return;
    const relay: ServerMessage = { type: 'partyInvite', from: member.id, party: message.party, ttlMs: PARTY_INVITE_TTL_MS };
    for (const connection of target.connections) if (this.worldConnections.has(connection)) this.deps.send(connection, relay);
  }

  /**
   * Zeiger am Spieltisch an alle anderen weiterreichen. Nur von Plätzen der laufenden Partie; wer nicht sitzt, zu schnell
   * sendet, ausgeblendet ist oder unter „Ruhe bitte“ fällt, wird still übergangen. Gespeichert wird nichts.
   */
  private relayTableFocus(member: Member, message: Extract<ClientMessage, { type: 'tableFocus' }>): void {
    // Nur in privaten Räumen: Fremde sollen vorerst nicht sehen, worauf man zeigt (docs/jugendschutz.md).
    if (this.lobby.isPublic) return;
    const seat = this.seatOf(member.id);
    if (this.phase !== 'playing' || seat === null) return;
    const now = this.deps.now();
    if ((this.quiet && !this.quietExempt(member)) || this.tavernReports.hiddenUntil(member.id, now) !== null) return;
    let budget = this.focusBudgets.get(member);
    if (!budget) this.focusBudgets.set(member, (budget = new MessageBudget(now, TABLE_FOCUS_PER_SECOND, TABLE_FOCUS_PER_SECOND)));
    if (!budget.take(now)) return;
    const relay: ServerMessage = { type: 'tableFocus', seat, zone: message.zone, at: message.zone === 'hand' ? null : message.at };
    for (const [connection, memberId] of this.connections) if (memberId !== member.id && (memberId || this.displays.has(connection))) this.deps.send(connection, relay);
  }

  /** Bearbeitet eine Nachricht und speichert nur, wenn sie nicht abgewiesen wurde (SRV-B-02). */
  private handleAndSave(connectionId: string, member: Member, message: ClientMessage): void {
    this.rejected = false;
    this.handle(connectionId, member, message);
    if (!this.rejected) this.deps.changed?.();
    this.rejected = false;
  }

  /** Prüft, ob der Raum als Fernpartie läuft (Bedenkzeit >= 12h oder Option correspondence). */
  isCorrespondence(): boolean {
    const mod = this.lobby.gameId ? this.deps.findGame(this.lobby.gameId) : undefined;
    const presets = mod ? (mod.timePresetsFor ? mod.timePresetsFor(this.lobby.options) : mod.timePresets) : undefined;
    const preset = presets ? presets[this.lobby.time] : undefined;
    const moveMs = preset && preset.kind === 'perMove' ? preset.moveMs : 0;
    return moveMs >= 12 * 60 * 60 * 1000 || this.lobby.options?.correspondence === 'yes';
  }

  /** Erledigt, was zeitlich fällig ist: Uhren, Bot-Ersatz für Abwesende, Wechsel der Raumleitung. */
  tick(): void {
    const now = this.deps.now();
    this.expireKnocks(now);
    this.figur?.update();
    this.sendItemsGone(this.worldItems.expire(now));
    // Ein Zeitablauf, der nicht ausführbar ist, käme mit jedem Wecker wieder: Die Partie endet dann, der Raum bleibt.
    this.orAbandon('Wecker', () => this.game?.session.tick());
    this.settleTakeBack();
    if (this.after && now >= this.after.deadline) this.settleAfter(true);
    if (this.voicePausedUntil !== null && now >= this.voicePausedUntil) {
      this.voicePausedUntil = null;
      this.broadcastRoom();
    }
    this.applyWorldMode(this.worldMode && settleWorldMode(this.worldMode, this.worldPresent(), now, worldModePause(this.lobby.isPublic)));
    if (this.match) {
      this.tickMatch(now);
      this.deps.changed?.();
      return;
    }
    if (this.dropsAbsent) {
      for (const member of [...this.members.values()]) {
        if (this.removableAbsent(member) && now - member.disconnectedAt! >= STRANGERS_AWAY_MS) this.removeMember(member);
      }
    }
    const corr = this.isCorrespondence();
    for (const member of this.members.values()) {
      if (member.disconnectedAt === null || member.awayByDisconnect) continue;
      const seat = this.seatOf(member.id);
      // Bei Fernpartien übernimmt der Bot nicht nach 20s Disconnect, sondern erst bei regulärem Zeitablauf.
      if (!corr && seat !== null && this.phase === 'playing' && now - member.disconnectedAt >= AWAY_AFTER_DISCONNECT_MS) {
        member.awayByDisconnect = true;
        this.game?.session.markAway(seat);
      }
    }
    const host = this.hostId ? this.members.get(this.hostId) : undefined;
    // Klassendorf: die Leitung bleibt Leitung (kein Übergang an ein Mitglied), bis sie selbst wiederkommt.
    if (!this.klassendorf && !this.hostSeatGame() && host?.disconnectedAt != null && now - host.disconnectedAt >= HOST_HANDOVER_MS) {
      const successor = [...this.members.values()].find((m) => m.disconnectedAt === null);
      if (successor) {
        this.hostId = successor.id;
        this.broadcastRoom();
        // Die neue Raumleitung bekommt damit auch die Leitung der laufenden Partie.
        this.broadcastGame([]);
      }
    }
    this.deps.changed?.();
  }

  /**
   * Figurenzauber mit Computerspielern: Ist nur deren nächster Schritt fällig, wird nur dieser getan – ohne den Raum zu
   * speichern (mehrmals je Sekunde). true: erledigt, der Adapter stellt nur den Wecker neu; sonst `tick()`.
   */
  botStep(): boolean {
    if (!this.figur?.onlyBotsDue() || (this.nextWakeup(false) ?? Infinity) <= this.deps.now()) return false;
    this.figur.update();
    return true;
  }

  /** Wann `tick()` das nächste Mal fällig ist – für den Wecker des Adapters. `withFigur`: samt Figurenzauber. */
  nextWakeup(withFigur = true): number | null {
    // Nur Zeitpunkte, an denen `tick()` wirklich etwas ändern kann. Ein Zeitpunkt in der
    // Vergangenheit, der nichts bewirkt, ließe den Adapter den Raum im Dauertakt wecken.
    const now = this.deps.now();
    const expires = this.expiresAt();
    // Abgelaufen, aber noch jemand verbunden: Der Raum bleibt, später erneut nachsehen.
    const times: number[] = [expires > now ? expires : now + HOST_HANDOVER_MS];
    let deadline: number | null | undefined;
    try {
      deadline = this.game?.session.nextDeadline();
    } catch (error) {
      this.noteError('Frist', error);
    }
    if (deadline != null) times.push(deadline);
    for (const k of this.knocks.values()) times.push(k.at + KNOCK_TTL_MS);
    const itemExpiry = this.worldItems.nextExpiry();
    if (itemExpiry !== null) times.push(itemExpiry);
    const figur = (withFigur ? this.figur?.nextDeadline() : null) ?? null;
    if (figur !== null) times.push(Math.max(figur, now));
    const takeBack = this.game?.takeBack?.pending;
    if (takeBack) times.push(takeBack.deadline);
    if (this.after) times.push(this.after.deadline);
    if (this.worldMode?.ballot) times.push(this.worldMode.ballot.until);
    if (this.voicePausedUntil !== null) times.push(this.voicePausedUntil);
    if (this.match) {
      if (this.phase === 'lobby' && !this.match.noShow) times.push(this.createdAt + MATCH_ARRIVAL_MS);
      if (this.match.series?.nextAt != null) times.push(this.match.series.nextAt);
      if (this.phase === 'playing') {
        for (const { member } of this.awayMatchSeats(null)) times.push(member.disconnectedAt! + MATCH_AWAY_MS);
      }
      return Math.min(...times);
    }
    const successor = [...this.members.values()].some((m) => m.disconnectedAt === null);
    const corr = this.isCorrespondence();
    for (const member of this.members.values()) {
      if (member.disconnectedAt === null) continue;
      if (this.dropsAbsent && this.removableAbsent(member)) times.push(member.disconnectedAt + STRANGERS_AWAY_MS);
      if (!corr && !member.awayByDisconnect && this.phase === 'playing' && this.seatOf(member.id) !== null) {
        times.push(member.disconnectedAt + AWAY_AFTER_DISCONNECT_MS);
      }
      // Ohne verbundenes Mitglied gibt es niemanden, an den die Leitung gehen könnte.
      if (member.id === this.hostId && successor && !this.hostSeatGame()) times.push(member.disconnectedAt + HOST_HANDOVER_MS);
    }
    return Math.min(...times);
  }

  /** Ab wann der Raum gelöscht werden darf (bei Fernpartien 3 Tage statt 24 h). */
  expiresAt(): number {
    const idle = this.lastActivity + (this.isCorrespondence() ? CORRESPONDENCE_ROOM_TTL_MS : ROOM_TTL_MS);
    return this.isLonelyTable() ? Math.min(idle, this.joinedLastAt + LONELY_TABLE_TTL_MS) : idle;
  }

  /** Verwaister Tisch: seit einem Tag niemand dazugekommen und nie gespielt. Er verschwindet auch mit offener Verbindung. */
  abandoned(): boolean {
    return this.isLonelyTable() && this.deps.now() >= this.joinedLastAt + LONELY_TABLE_TTL_MS;
  }

  /**
   * Ein Spieltisch, der noch auf die zweite Person wartet: höchstens ein Mitglied und noch keine Partie. Welten,
   * Taverne, Dorf, Klassenräume und Turnierpartien sind keine Tische in diesem Sinn.
   */
  private isLonelyTable(): boolean {
    if (this.phase !== 'lobby' || this.rounds > 0 || this.members.size > 1) return false;
    return !(this.match || this.worldRoom || this.hub || this.tavern || this.dorf || this.klassendorf || this.klassenstadt);
  }

  get connectionCount(): number {
    return this.connections.size;
  }

  /**
   * Darf noch eine Verbindung dazukommen? (SRV-B-14) Je möglichem Mitglied zwei, dazu Tisch-Bildschirme
   * und Anklopfende. Der Adapter lehnt darüber neue WebSockets ab.
   */
  acceptsConnection(): boolean {
    return this.connections.size < this.capacity() * 2 + this.maxDisplays() + MAX_KNOCKS;
  }

  /**
   * Richtet einen Raum für eine Gruppe vom Schwarzen Brett ein (#65): Das Spiel ist gewählt, und wer die Raumleitung
   * werden soll, bekommt sie beim Eintreten – auch wenn andere schneller sind. false, wenn das Spiel nicht angeboten wird.
   */
  preset(gameId: string, hostToken: string | null): boolean {
    const module = this.deps.findGame(gameId);
    if (!module || this.match) return false;
    this.openGroup = true;
    // Spiele mit Freitext gibt es unter Fremden nicht: Dann steht der Raum ohne Spiel, die Leitung wählt ein anderes.
    if (!module.info.freeText) this.applyGame(module);
    this.reservedHost = hostToken;
    return true;
  }

  /**
   * Erzeugt ein kompaktes Listing für die Startseite, sofern der Raum öffentlich,
   * in der Lobby-Phase, mit gewähltem Spiel und mit freien Plätzen ist und
   * mindestens ein Mitglied verbunden ist. Sonst null.
   */
  publicListing(): OpenRoomListing | null {
    if (!this.lobby.isPublic) return null;
    if (this.hub) return this.hubListing();
    if (!this.lobby.gameId) return null;
    const module = this.deps.findGame(this.lobby.gameId);
    if (!module) return null;
    if (this.lobbyNeedsPrivate()) return null;
    const playingJoinable = this.phase === 'playing' && Boolean(module.info.joinMidGame) && Boolean(this.game && !this.game.session.result);
    // Läuft die Partie schon, aber Zuschauer dürfen anfragen (#299): „läuft – Anfrage möglich“.
    // Öffentliche Tischrunden sind immer zum Zuschauen gelistet, auch mit fester Spielerzahl (Mutschelbach, Zuschauen am Tisch).
    const tableWatch = this.tableRoom && Boolean(this.game && !this.game.session.result);
    const running = this.phase !== 'lobby' && !playingJoinable && Boolean(this.game) && (this.joinOffered() || tableWatch);
    if (this.phase !== 'lobby' && !playingJoinable && !running) return null;
    const seats = (playingJoinable || running) && this.game ? this.game.seats : this.lobby.seats;
    const openSeats = seats.filter((s) => s.kind === 'human' && s.memberId === null).length;
    if (openSeats === 0 && !running) return null;
    const hasConnected = [...this.members.values()].some((m) => m.disconnectedAt === null);
    if (!hasConnected) return null;
    const host = this.hostId ? this.members.get(this.hostId) : undefined;
    const cardCatalogChecksum =
      typeof this.lobby.options?.cardCatalogChecksum === 'string'
        ? this.lobby.options.cardCatalogChecksum
        : undefined;
    return {
      code: this.code,
      gameId: this.lobby.gameId,
      gameName: module.info.name,
      gameEmoji: module.info.emoji,
      hostName: host?.name ?? 'Anonym',
      hostAvatar: host?.avatar ?? '🎲',
      totalSeats: seats.length,
      filledSeats: seats.length - openSeats,
      ...(running ? { running: true } : {}),
      createdAt: this.createdAt,
      updatedAt: this.lastActivity,
      ...(cardCatalogChecksum ? { cardCatalogChecksum } : {}),
      ...(cardCatalogChecksum || this.customSettings(module) ? { custom: true as const } : {}),
      ...(this.tableSeat ? { table: { ...this.tableSeat } } : {}),
    };
  }

  /** Eintrag einer offenen 3D-Runde: gezählt werden die verbundenen Mitglieder, `gameName` ergänzt die Oberfläche. */
  private hubListing(): OpenRoomListing | null {
    const hub = this.hub;
    if (!hub) return null;
    const connected = [...this.members.values()].filter((m) => m.disconnectedAt === null).length;
    const capacity = this.capacity();
    if (connected === 0 || connected >= capacity) return null;
    const host = this.hostId ? this.members.get(this.hostId) : undefined;
    return {
      code: this.code,
      gameId: `3d:${hub}`,
      gameName: hub,
      gameEmoji: '🧊',
      hostName: host?.name ?? 'Anonym',
      hostAvatar: host?.avatar ?? '🎲',
      totalSeats: capacity,
      filledSeats: connected,
      hub,
      createdAt: this.createdAt,
      updatedAt: this.lastActivity,
    };
  }

  snapshot(): RoomSnapshot {
    const game = this.game;
    return {
      version: 1,
      code: this.code,
      hostId: this.hostId,
      ...(this.reservedHost !== null ? { reservedHost: this.reservedHost } : {}),
      phase: this.phase,
      lobby: structuredClone(this.lobby),
      ...(this.officialLearnIds().length > 0 ? { officialLearn: this.officialLearnIds() } : {}),
      members: [...this.members.values()].map(({ id, token, name, avatar, crest, frame, figure, awayByDisconnect, disconnectedAt, nameFixed, join, joinAt, declinedUntil, joinedAt, stoodUp }) => ({ id, token, name, avatar, ...(crest ? { crest } : {}), ...(frame ? { frame } : {}), ...(figure ? { figure } : {}), awayByDisconnect, disconnectedAt, ...(nameFixed ? { nameFixed } : {}), ...(join ? { join, ...(joinAt !== undefined ? { joinAt } : {}) } : {}), ...(declinedUntil !== undefined ? { declinedUntil } : {}), ...(joinedAt !== undefined ? { joinedAt } : {}), ...(stoodUp ? { stoodUp } : {}) })),
      ...(this.tavernReports.snapshot(this.deps.now()).length > 0 ? { hiddenUntil: this.tavernReports.snapshot(this.deps.now()) } : {}),
      kicked: [...this.kicked],
      nextMember: this.nextMember,
      lastVersion: this.lastVersion,
      rounds: this.rounds,
      createdAt: this.createdAt,
      lastActivity: this.lastActivity,
      joinedLastAt: this.joinedLastAt,
      game: game
        ? { session: game.session.snapshot(), seatMembers: [...game.seatMembers], ...(game.seatTokens ? { seatTokens: [...game.seatTokens] } : {}), seats: game.seats, ...(game.lobbyIndex ? { lobbyIndex: game.lobbyIndex } : {}), time: game.time, version: this.gameVersion(), round: game.round, ...(game.takeBack ? { takeBack: structuredClone(game.takeBack) } : {}) }
        : null,
      ...(this.after ? { after: structuredClone(this.after) } : {}),
      ...(this.tally ? { tally: structuredClone(this.tally) } : {}),
      ...(this.match ? { match: structuredClone(this.match) } : {}),
      ...(this.voiceReported !== null ? { voiceReported: this.voiceReported } : {}),
      ...(this.voicePausedUntil !== null ? { voicePausedUntil: this.voicePausedUntil } : {}),
      ...(this.worldBauNeu ? { worldBau: true } : {}),
      ...(this.voiceMuted.size > 0 ? { voiceMuted: [...this.voiceMuted] } : {}),
      ...(this.tavern ? { tavern: true as const } : {}),
      ...(this.dorf ? { dorf: true as const } : {}),
      ...(this.partyCode ? { party: this.partyCode } : {}),
      ...(this.tableRoom ? { table: true as const } : {}),
      ...(this.openGroup ? { openGroup: true as const } : {}),
      ...(this.classTable ? { classTable: true as const } : {}),
      ...(this.tableSeat ? { tableAt: { ...this.tableSeat } } : {}),
      ...(this.tables.size > 0 ? { tables: structuredClone(Object.fromEntries(this.tables)) } : {}),
      ...(this.partyName !== null ? { partyName: this.partyName } : {}),
      ...(this.klassendorf ? { klassendorf: { ...(this.quiet ? { quiet: true as const } : {}), ...(this.villageClosed ? { closed: true as const } : {}) } } : {}),
      invite: this.invite,
      ...(this.expected.size > 0 ? { expected: [...this.expected] } : {}),
      ...(this.knocks.size > 0 ? { knocks: [...this.knocks].map(([id, k]) => ({ id, ...k })) } : {}),
      ...(this.klassenstadt ? { klassenstadt: { ...(this.quiet ? { quiet: true as const } : {}) } } : {}),
      ...(this.worldRoom ? { world: true as const } : {}),
      ...(this.worldMode && (this.worldMode.mode !== 'friedlich' || this.worldMode.ballot || this.worldMode.pausedUntil > this.deps.now()) ? { worldMode: structuredClone(this.worldMode) } : {}),
      ...(this.hub ? { hub: this.hub } : {}),
      ...(this.figur ? { figur: this.figur.snapshot() } : {}),
      ...(this.worldRoom && (this.worldChunks.size > 0 || this.worldKisten.size > 0 || this.worldSeed !== null || !this.worldAllowGuests || this.worldChest.used || this.worldTrade.used || this.worldOfen.used)
        ? {
            worldState: {
              seed: this.worldSeed,
              allowGuests: this.worldAllowGuests,
              ...(this.worldGen ? { gen: this.worldGen } : {}),
              ...(this.worldChunks.size > 0 && !this.deps.worldChunksApart ? { chunks: this.worldChunks.toRecord() } : {}),
              ...(this.worldKisten.size > 0 ? { kisten: Object.fromEntries(this.worldKisten) } : {}),
              ...(this.worldChest.used ? { chest: this.worldChest.toJSON() } : {}),
              ...(this.worldTrade.used ? { trade: this.worldTrade.toJSON() } : {}),
              ...(this.worldOfen.used ? { ofen: this.worldOfen.toJSON() } : {}),
            },
          }
        : {}),
    };
  }

  /**
   * Stellt einen gespeicherten Raum wieder her, z. B. nachdem der Server ihn schlafen
   * gelegt hat. Die Partie wird aus Seed und Zugliste neu berechnet; Uhren und
   * Abwesenheit laufen nahtlos weiter.
   */
  static restore(snapshot: RoomSnapshot, deps: RoomDeps): Room {
    const isPublic = snapshot.lobby.isPublic ?? true;
    const room = new Room(snapshot.code, deps, isPublic);
    room.hostId = snapshot.hostId;
    room.reservedHost = snapshot.reservedHost ?? null;
    if (isRoomInvite(snapshot.invite)) room.invite = snapshot.invite;
    room.expected = new Set(snapshot.expected ?? []);
    for (const { id, ...knock } of snapshot.knocks ?? []) {
      room.knocks.set(id, knock);
      room.nextKnock = Math.max(room.nextKnock, Number(id.slice(1)) + 1 || 1);
    }
    room.phase = snapshot.phase;
    room.lobby = { ...snapshot.lobby, isPublic };
    for (const id of snapshot.officialLearn ?? []) {
      const value = room.lobby.options[id];
      if (value) room.officialLearn.set(id, value);
    }
    room.kicked = new Set(snapshot.kicked);
    room.nextMember = snapshot.nextMember;
    room.lastVersion = snapshot.lastVersion;
    room.rounds = snapshot.rounds;
    room.createdAt = snapshot.createdAt ?? snapshot.lastActivity;
    room.lastActivity = snapshot.lastActivity;
    room.joinedLastAt = snapshot.joinedLastAt ?? room.createdAt;
    room.match = snapshot.match ?? null;
    room.voiceReported = snapshot.voiceReported ?? null;
    room.tavern = snapshot.tavern === true;
    room.dorf = snapshot.dorf === true;
    room.tableRoom = snapshot.table === true;
    room.openGroup = snapshot.openGroup === true;
    room.classTable = snapshot.classTable === true && !isPublic;
    room.tableSeat = room.tableRoom ? parseTableSeat(snapshot.tableAt) : null;
    room.partyName = !isPublic && typeof snapshot.partyName === 'string' ? cleanPersonName(snapshot.partyName) : null;
    room.partyCode = !isPublic && typeof snapshot.party === 'string' ? parseRoomCode(snapshot.party) : null;
    room.klassendorf = snapshot.klassendorf !== undefined && !isPublic;
    room.quiet = room.klassendorf && snapshot.klassendorf?.quiet === true;
    room.villageClosed = room.klassendorf && snapshot.klassendorf?.closed === true;
    room.klassenstadt = snapshot.klassenstadt !== undefined && !isPublic;
    if (room.klassenstadt) {
      room.quiet = snapshot.klassenstadt?.quiet === true;
      room.tables = new Map(Object.entries(snapshot.tables ?? {}));
    }
    room.worldRoom = snapshot.world === true;
    room.worldBauNeu = snapshot.worldBau === true;
    room.hub = snapshot.hub ?? null;
    if (snapshot.figur && !isPublic) room.figur = FigurRound.restore(snapshot.figur, room.figurHost(), deps.figurTestMode === true);
    if (typeof snapshot.voicePausedUntil === 'number') room.voicePausedUntil = snapshot.voicePausedUntil;
    else if (room.worldRoom && room.voiceReported === room.rounds) {
      // Ältere Schnappschüsse kennen in Welt-Räumen nur die Runde der Meldung: Die Pause zählt dann ab der letzten Aktivität.
      room.voicePausedUntil = snapshot.lastActivity + VOICE_PAUSE_MS;
    }
    if (room.worldRoom) room.voiceReported = null;
    if (snapshot.worldMode) room.worldMode = restoreWorldMode(snapshot.worldMode);
    if (snapshot.worldState) {
      room.worldSeed = snapshot.worldState.seed;
      room.worldGen = worldGenOf(snapshot.worldState.gen);
      room.worldAllowGuests = snapshot.worldState.allowGuests;
      room.restoreWorldState(snapshot.worldState);
      // Bestehende Räume (auch mit Chunks im eigenen Speicher des Adapters) bleiben, wie sie sind.
      room.worldFlat = room.worldGen !== 3;
      if (snapshot.worldState.chest) room.worldChest = CircleChest.restore(snapshot.worldState.chest);
      if (snapshot.worldState.trade) room.worldTrade = TradeBook.restore(snapshot.worldState.trade);
      if (snapshot.worldState.ofen) room.worldOfen = OfenBook.restore(snapshot.worldState.ofen);
      for (const [key, c] of Object.entries(snapshot.worldState.kisten ?? {})) {
        const clean = worldKisteContainer({ containers: { [WORLD_KISTE_CONTAINER]: c } });
        if (clean && room.worldKisten.size < WORLD_KISTEN_MAX && /^-?\d+,\d+,-?\d+$/.test(key)) room.worldKisten.set(key, clean);
      }
    }
    room.voiceMuted = new Set(snapshot.voiceMuted ?? []);
    room.tavernReports.restoreHidden(snapshot.hiddenUntil ?? []);
    const now = deps.now();
    for (const m of snapshot.members) {
      // Wer schon vorher weg war, behält seinen Zeitpunkt – sonst begänne die Frist bei jedem
      // Aufwachen des Servers von vorn. Wer verbunden war, gilt bis zur Wiederzuordnung als weg.
      room.members.set(m.id, { ...m, nameFixed: m.nameFixed ?? false, connections: new Set(), disconnectedAt: m.disconnectedAt ?? now, recentSignals: [] });
      room.tokens.set(m.token, m.id);
    }
    const saved = snapshot.game;
    const module = saved ? deps.findGame(saved.session.config.gameId) : undefined;
    let session: LocalSession | null = null;
    try {
      if (saved && module) session = LocalSession.restore(module, saved.session, room.sessionDeps(), { resumeClocks: true });
    } catch (error) {
      // Die Zugliste passt nicht mehr zu den Regeln (nach einem Update): zurück in die Lobby statt eines Raums, der nie wieder aufgeht.
      console.error(`Partie ${saved?.session.config.gameId} ließ sich nicht wiederherstellen`, error);
    }
    if (saved && module && session) {
      // Während einer Abstimmung ruht die Partie; die Uhren stehen schon im Schnappschuss.
      if (saved.takeBack?.pending) session.pause();
      const versionOffset = saved.version - session.version;
      room.attachGame({ module, session, seatMembers: saved.seatMembers, ...(saved.seatTokens ? { seatTokens: saved.seatTokens } : {}), seats: saved.seats, ...(saved.lobbyIndex ? { lobbyIndex: saved.lobbyIndex } : {}), ...(saved.takeBack ? { takeBack: saved.takeBack } : {}), time: saved.time, round: saved.round, versionOffset, unsubscribe: () => {} });
    } else if (saved) {
      room.phase = 'lobby';
    }
    if (snapshot.tally && room.game) room.tally = structuredClone(snapshot.tally);
    if (room.phase === 'lobby') room.settleOwnTexts();
    if (snapshot.after && room.phase === 'finished' && room.game?.round === snapshot.after.round) room.after = structuredClone(snapshot.after);
    return room;
  }

  // -------------------------------------------------------------------------
  // Nachrichten

  /** Grenze der Tisch-Bildschirme: bei Tischrunden der Stadt und der Klassenstadt 64, sonst 3. */
  private maxDisplays(): number {
    return this.classTable || (this.tableRoom && this.lobby.isPublic) ? MAX_TABLE_DISPLAYS : MAX_DISPLAYS;
  }

  /** Ein Tisch-Bildschirm meldet sich an: kein Mitglied, keine Raumleitung, nur Zuschauen. */
  private attachDisplay(connectionId: string, message: Extract<ClientMessage, { type: 'display' }>, answered = false): void {
    if (!protocolSupported(message.protocol)) {
      this.error(connectionId, 'protocol', 'Bitte die Seite neu laden – es gibt eine neue Version.');
      return this.deps.close(connectionId);
    }
    if (this.connections.get(connectionId)) return this.error(connectionId, 'notAllowed', 'Diese Verbindung gehört schon zu einem Mitglied.');
    // Wer entfernt wurde, kommt auch nicht als Bildschirm wieder herein (SRV-B-04).
    if (message.token && this.kicked.has(message.token)) {
      this.deps.send(connectionId, { type: 'kicked' });
      return this.deps.close(connectionId);
    }
    // Mit dem Token eines Mitglieds (Beamer-Fenster aus demselben Browser) darf der Bildschirm für es Lobby-Arbeit tun.
    const leader = message.token ? this.tokens.get(message.token) : undefined;
    // Privater Raum: Namen und Zuschauersicht gibt es nur mit Einladungslink, als Gerät eines Mitglieds oder nach dem Anklopfen.
    if (!answered && !this.displays.has(connectionId) && this.mustKnock(true) && !this.admitted.has(connectionId) && !this.hasProof(message)) {
      return this.addKnock(connectionId, message, 'Tisch-Bildschirm');
    }
    if (!this.displays.has(connectionId) && this.displays.size >= this.maxDisplays()) {
      // Das Fenster eines Mitglieds geht vor: Fremde Bildschirme ohne Kennung sollen den Beamer nicht aussperren (SRV-B-04).
      const anonymous = leader ? [...this.displays].find((id) => !this.displayLeaders.has(id)) : undefined;
      if (anonymous === undefined) {
        this.error(connectionId, 'roomFull', 'Es sind schon genug Tisch-Bildschirme verbunden.');
        return this.deps.close(connectionId);
      }
      this.error(anonymous, 'roomFull', 'Ein anderer Tisch-Bildschirm hat übernommen.');
      this.deps.close(anonymous);
      this.disconnect(anonymous);
    }
    this.displays.add(connectionId);
    this.protocols.set(connectionId, message.protocol);
    if (leader) this.displayLeaders.set(connectionId, leader);
    else this.displayLeaders.delete(connectionId);
    this.deps.send(connectionId, { type: 'welcome', protocol: PROTOCOL_VERSION, you: DISPLAY_MEMBER, serverNow: this.deps.now(), ...(leader ? { leader } : {}) });
    this.broadcastRoom();
    if (this.game) this.sendGame(connectionId, []);
    if (this.after) this.sendAfter(connectionId);
    this.deps.changed?.();
  }

  private hello(connectionId: string, message: Extract<ClientMessage, { type: 'hello' }>, answered = false): void {
    if (!protocolSupported(message.protocol)) {
      this.error(connectionId, 'protocol', 'Bitte die Seite neu laden – es gibt eine neue Version.');
      return this.deps.close(connectionId);
    }
    if (this.kicked.has(message.token)) {
      this.deps.send(connectionId, { type: 'kicked' });
      return this.deps.close(connectionId);
    }
    // Eine Verbindung gehört zu höchstens einem Mitglied: Wer schon angemeldet ist, meldet sich hier nur mit derselben Kennung erneut an.
    const previous = this.connections.get(connectionId);
    if (previous && this.members.get(previous)?.token !== message.token) return this.error(connectionId, 'notAllowed', 'Diese Verbindung ist schon angemeldet.');
    const name = cleanPersonName(message.name);
    if (!name) return this.error(connectionId, 'badName', 'Bitte einen anderen Spitznamen wählen.');
    // Klassendorf (D5 #1906): geschlossen, kommt niemand Neues herein.
    if (this.villageClosed && !this.tokens.has(message.token)) {
      this.error(connectionId, 'notAllowed', 'Das Klassendorf ist geschlossen.');
      return this.deps.close(connectionId);
    }

    // Anklopfen (#1120): Neue in privaten Räumen warten auf die Raumleitung; Bekannte kommen direkt wieder herein. Ob jemand
    // anklopfen muss, entscheidet der Raum; `knock` heißt nur, dass jemand mit Einladung trotzdem anklopfen möchte.
    if (!answered && !this.tokens.has(message.token) && this.mustKnock() && (message.knock || !(this.admitted.has(connectionId) || this.hasProof(message)))) {
      return this.addKnock(connectionId, message, name);
    }

    if (previous) this.members.get(previous)?.connections.delete(connectionId);

    let member = this.members.get(this.tokens.get(message.token) ?? '');
    if (!member) {
      const matchSeat = this.match ? this.match.config.tokens.indexOf(message.token) : -1;
      if (matchSeat < 0 && this.members.size >= this.capacity() && !this.evictAbsent()) {
        this.error(connectionId, 'roomFull', 'Der Tisch ist voll.');
        return this.deps.close(connectionId);
      }
      const id = `m${this.nextMember++}`;
      this.joinedLastAt = this.deps.now();
      member = {
        id,
        token: message.token,
        // Seit 19.12.2026 gilt überall der gewählte Name (Entscheidung Cornelius; vorher Fantasienamen in Taverne und Dorf).
        name,
        avatar: cleanAvatar(message.avatar),
        ...crestField(message.crest),
        ...frameField(message.frame),
        ...figureField(message.figure),
        connections: new Set(),
        disconnectedAt: null,
        awayByDisconnect: false,
        nameFixed: false,
        recentSignals: [],
        joinedAt: this.deps.now(),
      };
      this.members.set(member.id, member);
      this.tokens.set(member.token, member.id);
      if (this.match) {
        if (matchSeat >= 0) this.lobby.seats[matchSeat] = { kind: 'human', memberId: member.id, ...(this.match?.config.teams ? { team: this.match.config.teams[matchSeat] } : {}) };
      } else {
        if (this.reservedHost !== null && message.token === this.reservedHost) {
          this.hostId = member.id;
          this.reservedHost = null;
        } else this.hostId ??= member.id;
        // Leitungsplatz-Spiele (#2297): Wer beitritt, sitzt gleich und kann sein Team wählen.
        if (this.phase === 'lobby' && this.hostSeatGame()) {
          if (member.id !== this.hostId) this.seatNewcomer(member.id);
        } else if (this.seatsAtOnce()) this.seatOnFreeSeat(member);
      }
    } else if (this.mayRename(member) && !this.figur?.silenced(member.id)) {
      // Beim Wiederkommen gilt der Name aus dem Profil – außer die Raumleitung hat ihn festgelegt.
      member.name = name;
      member.avatar = cleanAvatar(message.avatar);
      setCrest(member, message.crest);
      setFrame(member, message.frame);
      setFigure(member, message.figure);
      this.syncSeatName(member);
    }
    if (member.connections.size >= MAX_CONNECTIONS_PER_MEMBER) {
      this.error(connectionId, 'roomFull', 'Zu viele offene Fenster mit diesem Gerät – bitte alte schließen.');
      return this.deps.close(connectionId);
    }
    this.connections.set(connectionId, member.id);
    this.protocols.set(connectionId, message.protocol);
    member.connections.add(connectionId);
    member.disconnectedAt = null;
    const source = this.connectionSources.get(connectionId);
    if (source) {
      this.memberSources.set(member.id, source);
      const until = this.hiddenSources.get(source);
      if (until !== undefined && until > this.deps.now() && (this.moderated() || this.figur)) this.tavernReports.hide(member.id, until);
      else if (until !== undefined && until <= this.deps.now()) this.hiddenSources.delete(source);
    }

    this.deps.send(connectionId, { type: 'welcome', protocol: PROTOCOL_VERSION, you: member.id, serverNow: this.deps.now() });
    if (this.klassenstadt && this.classLeads.has(member.token)) this.deps.send(connectionId, { type: 'classRole', lead: true });
    // Zurück nach einem Verbindungsabbruch: Der Bot gibt den Platz wieder ab.
    const seat = this.seatOf(member.id);
    if (member.awayByDisconnect && seat !== null) {
      member.awayByDisconnect = false;
      this.orAbandon('Rückkehr', () => this.game?.session.returnSeat(seat));
    }
    this.broadcastRoom();
    if (this.game) this.sendGame(connectionId, []);
    if (this.after) this.sendAfter(connectionId);
    this.figur?.rejoin(member.id);
    this.startMatchIfComplete(connectionId);
    this.deps.changed?.();
  }

  private handle(connectionId: string, member: Member, message: ClientMessage): void {
    const isHost = member.id === this.hostId;
    const deny = () => this.reject(connectionId, 'notAllowed', 'Das ist gerade nicht möglich.');
    if (this.strangers) {
      // Öffentliche Taverne (#916), öffentliches Dorf (#1837): niemand hat Rechte über andere Fremde; Melden statt Entfernen.
      if (message.type === 'kick' || message.type === 'renameMember' || message.type === 'setNamesLocked' || message.type === 'setPublic') return deny();
      // Audit SRV-B-11: Auch die erste Person (Raumleitung) greift nicht in fremde Plätze oder Anfragen ein.
      if (message.type === 'unseat' || message.type === 'placeMember' || message.type === 'answerJoin' || message.type === 'acceptAllJoins' || message.type === 'fillSeats') return deny();
      if (message.type === 'setSeat') {
        const taken = this.lobby.seats[message.index];
        if (taken?.kind === 'human' && taken.memberId !== null) return deny();
      }
      if (message.type === 'setSeatCount' && this.lobby.seats.slice(message.count).some((s) => s.kind === 'human' && s.memberId !== null && s.memberId !== member.id)) return deny();
      // Eine laufende Partie anderer wird weder beendet noch durch einen Neustart ersetzt.
      if ((message.type === 'toLobby' || message.type === 'start') && this.phase === 'playing' && (this.game?.seatMembers ?? []).some((id) => id !== null && id !== member.id)) return deny();
      if (message.type === 'reportMember') {
        const target = this.members.get(message.member);
        if (!target || target.id === member.id) return deny();
        if (this.fileReport(member, target)) this.broadcastRoom();
        return;
      }
      if ((message.type === 'react' || message.type === 'say') && this.tavernReports.hiddenUntil(member.id, this.deps.now()) !== null) return;
    } else if (this.tableRoom && (message.type === 'renameMember' || message.type === 'setNamesLocked' || message.type === 'setPublic')) {
      // Tisch-Raum am Dorf (D2 #1896): die Raumleitung benennt niemanden um; der Raum bleibt öffentlich.
      return deny();
    } else if (message.type === 'reportMember') {
      // Welt-Räume (#1869): gleiche Regel wie in der Taverne, zwei Meldende blenden eine Person zehn Minuten aus.
      const target = this.members.get(message.member);
      // Figurenzauber: gemeldete Sätze und Gesten kommen nicht mehr an; die Sperre wird niemandem gezeigt, sonst könnten
      // Verwandelte darüber Zeichen geben.
      if ((!this.worldRoom && !this.figur) || !target || target.id === member.id) return deny();
      this.reportedBy.add(`${member.token}|${target.token}`);
      while (this.reportedBy.size > REPORTED_PAIRS_MAX) this.reportedBy.delete(this.reportedBy.values().next().value as string);
      if (this.fileReport(member, target) && !this.figur) {
        // Gemeldete Personen sind auch stumm (#1873), bis die Raumleitung sie freigibt (wie `reportVoice`); gespeichert wird nur, wer stumm ist.
        if (this.isVoiceMember(target) && !this.voiceOff()) {
          this.voiceMuted.add(target.id);
          for (const connection of target.connections) if (this.voiceConnections.delete(connection)) this.reportFlags(connection);
          this.deps.changed?.();
        }
        this.broadcastRoom();
      }
      return;
    }
    if (this.hostSeatGame()) {
      // Leitungsplatz (#2297): keine Bots, keine öffentliche Liste; der Platz der Leitung bleibt in der Partie ihrer.
      if (message.type === 'setSeat' && message.seat !== 'open') return deny();
      if (message.type === 'setPublic' && message.isPublic) return deny();
      if (this.phase !== 'lobby' && (message.type === 'unseat' || message.type === 'takeSeat' || message.type === 'placeMember') && message.index === 0) return deny();
    }
    if (message.type === 'worldMode' || message.type === 'worldModeVote') {
      // Spielmodus (#2230): nicht in Taverne, Dorf und Tisch-Räumen (`worldModeAllowed`), und nur, wer gerade in der Welt ist.
      if (!this.modeAllowed || this.deps.worldChecks === false) return deny();
      const state = this.worldMode ?? freshWorldMode();
      const present = this.worldPresent();
      const now = this.deps.now();
      const pause = worldModePause(this.lobby.isPublic);
      const next = message.type === 'worldMode' ? proposeWorldMode(state, member.id, message.want, present, now, this.isClassLead(member), pause) : voteWorldMode(state, member.id, message.yes, present, now, pause);
      if (!next) return deny();
      this.applyWorldMode(next);
      return;
    }
    if (message.type === 'setQuiet' || message.type === 'closeVillage') {
      // Klassendorf (D5 #1906): nur die Raumleitung (die Lehrkraft, die das Dorf geöffnet hat). Klassenstadt: nur die Klassenleitung (`classLeads`).
      const stadtLead = this.klassenstadt && message.type === 'setQuiet' && this.classLeads.has(member.token);
      if (!stadtLead && (!this.klassendorf || !isHost)) return deny();
      if (message.type === 'setQuiet') {
        if (this.quiet === message.on) return;
        this.quiet = message.on;
        this.broadcastRoom();
        this.deps.changed?.();
        return;
      }
      this.villageClosed = true;
      for (const other of [...this.members.values()]) {
        if (other.id === member.id) continue;
        this.rememberKicked(other.token);
        for (const connection of other.connections) {
          this.deps.send(connection, { type: 'kicked' });
          this.deps.close(connection);
          this.connections.delete(connection);
        }
        this.removeMember(other);
      }
      this.broadcastRoom();
      this.deps.changed?.();
      return;
    }
    if (message.type === 'tableRound') {
      if (!this.klassenstadt) return deny();
      const current = this.tables.get(message.ort);
      if (message.code === null) {
        if (!current) return;
        this.tables.delete(message.ort);
      } else {
        if (!this.deps.findGame(message.gameId) || (!current && this.tables.size >= MAX_TABLE_ROUNDS)) return deny();
        if (current?.code === message.code && current.gameId === message.gameId) return;
        this.tables.set(message.ort, { code: message.code, gameId: message.gameId });
      }
      return this.broadcastRoom();
    }
    if (message.type === 'gather') {
      // Nur in privaten Räumen und nur die Raumleitung (Lehrkraft, Gastgeber).
      if (this.strangers || this.lobby.isPublic || member.id !== this.hostId) return deny();
      const now = this.deps.now();
      if (now - this.lastGatherAt < GATHER_INTERVAL_MS) return;
      this.lastGatherAt = now;
      return this.broadcast({ type: 'gather', from: member.id });
    }
    if (this.match) {
      // Die Plätze einer Turnierpartie stehen fest; Weggehen zählt wie ein Verbindungsabbruch.
      if (message.type === 'takeSeat' || message.type === 'leaveSeat') return deny();
      if (message.type === 'leave' && this.match.config.tokens.includes(member.token)) {
        for (const connection of member.connections) {
          this.deps.close(connection);
          this.connections.delete(connection);
        }
        member.connections.clear();
        member.disconnectedAt = this.deps.now();
        return this.broadcastRoom();
      }
    }
    switch (message.type) {
      case 'setName': {
        if (!this.mayRename(member)) return this.reject(connectionId, 'notAllowed', 'Die Spielleitung hat die Namen festgelegt.');
        const name = cleanPersonName(message.name);
        if (!name) return this.reject(connectionId, 'badName', 'Bitte einen anderen Spitznamen wählen.');
        member.avatar = cleanAvatar(message.avatar);
        member.name = name;
        setCrest(member, message.crest);
        setFrame(member, message.frame);
        setFigure(member, message.figure);
        this.syncSeatName(member);
        return this.broadcastRoom();
      }
      case 'renameMember': {
        const target = this.members.get(message.memberId);
        if (!isHost || !target) return deny();
        const name = cleanPersonName(message.name);
        if (!name) return this.error(connectionId, 'badName', 'Bitte einen anderen Spitznamen wählen.');
        target.name = name;
        target.avatar = cleanAvatar(message.avatar);
        // Die Raumleitung selbst bleibt frei, alle anderen behalten den festgelegten Namen.
        target.nameFixed = target.id !== member.id;
        this.syncSeatName(target);
        return this.broadcastRoom();
      }
      case 'setNamesLocked':
        if (!isHost) return deny();
        this.lobby.namesLocked = message.locked;
        return this.broadcastRoom();
      case 'setTakeBack':
        if (!isHost || this.phase !== 'lobby') return deny();
        this.lobby.takeBack = message.allowed;
        return this.broadcastRoom();
      case 'takeBack': {
        const seat = this.seatOf(member.id);
        if (seat === null || !this.canTakeBack(seat)) return deny();
        return this.requestTakeBack(seat);
      }
      case 'answerTakeBack': {
        const seat = this.seatOf(member.id);
        const pending = this.game?.takeBack?.pending;
        if (seat === null || !pending || !this.takeBackVoters().includes(seat) || pending.accepted.includes(seat)) return deny();
        if (!message.accept) return this.finishTakeBack('declined', seat);
        pending.accepted.push(seat);
        if (!this.settleTakeBack()) this.broadcastGame([]);
        return;
      }
      case 'unseat': {
        if (!isHost) return deny();
        if (this.phase === 'lobby') {
          const seat = this.lobby.seats[message.index];
          if (seat?.kind !== 'human' || seat.memberId === null) return deny();
          this.markStoodUp(seat.memberId);
          seat.memberId = null;
          return this.broadcastRoom();
        }
        const memberId = this.game?.seatMembers[message.index];
        if (this.phase !== 'playing' || !memberId) return deny();
        this.markStoodUp(memberId);
        this.vacateSeat(message.index);
        return this.broadcastRoom();
      }
      case 'setGame': {
        const module = this.deps.findGame(message.gameId);
        if (!isHost || this.phase !== 'lobby' || !module) return deny();
        const privateGame = module.info.hostSeat === true || module.info.freeText === true;
        if (privateGame && this.noOwnTexts === 'always') return this.reject(connectionId, 'notAllowed', 'Dieses Spiel gibt es nur an privaten Tischen.');
        this.applyGame(module);
        if (module.info.freeText) this.lobby.isPublic = false;
        if (module.info.hostSeat) {
          this.lobby.isPublic = false;
          this.pinHostSeat();
          this.fillOpenSeats();
        } else if (this.seatsAtOnce()) {
          // Beitrittsreihenfolge, auch die Raumleitung; die Platzzahl wächst dabei nicht.
          for (const other of this.members.values()) if (other.disconnectedAt === null) this.seatOnFreeSeat(other);
        }
        return this.broadcastRoom();
      }
      case 'setPublic':
        if (!isHost || this.phase !== 'lobby') return deny();
        // Eigene Texte und getippte Antworten (#2346, Jugendschutz): Der Raum darf nicht nachträglich öffentlich werden.
        if (message.isPublic && this.lobbyNeedsPrivate()) {
          return this.reject(connectionId, 'notAllowed', this.lobbyModule()?.info.freeText ? 'Dieses Spiel gibt es nur an privaten Tischen.' : `${PRIVATE_TEXTS} Nimm sie zuerst heraus, dann kann der Tisch öffentlich werden.`);
        }
        this.lobby.isPublic = message.isPublic;
        // Öffentliche Räume ohne Sprachchat (#352).
        if (message.isPublic) this.dropVoice();
        // Falls öffentliche Welten friedlich bleiben sollen (#2230, `PUBLIC_WORLDS_PEACEFUL`).
        if (!this.modeAllowed) this.worldMode = null;
        return this.broadcastRoom();
      case 'setOption': {
        const module = this.lobbyModule();
        const spec = module?.options.find((o) => o.id === message.id);
        const ref = spec?.officialLearn ? decodeLearnRef(message.value) : null;
        if (ref) return isHost && this.phase === 'lobby' && !this.match && this.deps.officialLearn ? this.chooseOfficialLearn(connectionId, member, spec!, ref) : deny();
        // Auswahl oder – bei verborgenen Optionen wie dem eigenen Paket (#218) – ein Wert, der zum Muster passt.
        const fits = spec && (spec.choices.some((c) => c.value === message.value) || (spec.hidden && resolveOptions(module!, { [spec.id]: message.value })[spec.id] === message.value));
        // Freigabe-Optionen setzt nur der Server beim Start.
        if (!isHost || this.phase !== 'lobby' || !fits || module!.featureOptions?.[message.id] !== undefined) return deny();
        if (spec!.privateOnly && message.value !== spec!.default && (this.noOwnTexts !== null || this.match)) {
          return this.reject(connectionId, 'notAllowed', this.noOwnTexts === 'public' ? `${PRIVATE_TEXTS} Stelle den Tisch zuerst auf privat.` : PRIVATE_TEXTS);
        }
        this.officialLearn.delete(message.id);
        this.learnJobs.delete(message.id);
        this.lobby.options = { ...this.lobby.options, [message.id]: message.value };
        this.applyTeams();
        return this.broadcastRoom();
      }
      case 'setCustomCardCatalog': {
        if (!isHost || this.phase !== 'lobby') return deny();
        if (message.catalog && (this.noOwnTexts !== null || this.match)) {
          return this.reject(connectionId, 'notAllowed', this.noOwnTexts === 'public' ? 'Eigene Karten gehen nur an privaten Tischen. Stelle den Tisch zuerst auf privat.' : 'Eigene Karten gehen nur an privaten Tischen.');
        }
        if (message.catalog) {
          this.lobby.options = {
            ...this.lobby.options,
            customCardCatalog: JSON.stringify(message.catalog),
            cardCatalogChecksum: message.catalog.checksum,
          };
        } else {
          const { customCardCatalog, cardCatalogChecksum, ...rest } = this.lobby.options;
          this.lobby.options = rest;
        }
        return this.broadcastRoom();
      }
      case 'setTime':
        if (!isHost || this.phase !== 'lobby') return deny();
        this.lobby.time = message.time;
        return this.broadcastRoom();
      case 'setRounds':
        if (!isHost || this.phase !== 'lobby' || this.match) return deny();
        if (message.rounds === 1) delete this.lobby.rounds;
        else this.lobby.rounds = message.rounds;
        return this.broadcastRoom();
      case 'setSeatCount': {
        const module = this.lobbyModule();
        if (!isHost || this.phase !== 'lobby' || !module) return deny();
        const { min, max } = module.info.players;
        if (message.count < min || message.count > Math.min(max, MAX_SEATS)) return deny();
        this.lobby.seats = this.resizeSeats(message.count);
        this.applyTeams();
        return this.broadcastRoom();
      }
      case 'setSeat': {
        if (!isHost || this.phase !== 'lobby' || message.index >= this.lobby.seats.length) return deny();
        const previous = this.lobby.seats[message.index]!;
        if (previous.kind === 'human' && previous.memberId !== null) this.markStoodUp(previous.memberId);
        const team = previous.team;
        // Ein wählbarer Bot (Figur) nur, wenn das Spiel ihn kennt; sonst der Standard-Bot.
        const botId = message.seat !== 'open' && message.seat.botId && this.lobbyModule()?.bots.some((b) => b.selectable && b.id === (message.seat as { botId?: string }).botId) ? message.seat.botId : undefined;
        this.lobby.seats[message.index] = message.seat === 'open' ? { kind: 'human', memberId: null } : { kind: 'bot', level: message.seat.bot, ...(botId ? { botId } : {}) };
        if (team !== undefined) this.lobby.seats[message.index]!.team = team;
        return this.broadcastRoom();
      }
      case 'setTeam': {
        const count = this.lobbyTeams()?.count ?? 0;
        const seat = this.lobby.seats[message.index];
        const own = seat?.kind === 'human' && seat.memberId === member.id;
        // Unter Fremden hat die zuerst Gekommene keine Rechte über die Plätze anderer.
        if (this.phase !== 'lobby' || !seat || message.team >= count || !((isHost && !this.strangers) || own)) return deny();
        seat.team = message.team;
        return this.broadcastRoom();
      }
      case 'placeMember': {
        const target = this.members.get(message.memberId);
        const seat = this.lobby.seats[message.index];
        if (!isHost || this.phase !== 'lobby' || this.match || !target || seat?.kind === undefined) return deny();
        const from = this.lobby.seats.findIndex((s) => s.kind === 'human' && s.memberId === target.id);
        if (from === message.index) return;
        if (seat.kind === 'human' && seat.memberId !== null && from >= 0) {
          // Beide sitzen: Plätze tauschen (Teams bleiben am Platz).
          (this.lobby.seats[from] as { memberId: string | null }).memberId = seat.memberId;
        } else {
          if (seat.kind === 'human' && seat.memberId !== null) this.markStoodUp(seat.memberId);
          this.unseat(target.id);
        }
        const team = seat.team;
        this.lobby.seats[message.index] = { kind: 'human', memberId: target.id, ...(team !== undefined ? { team } : {}) };
        delete target.join;
        delete target.joinAt;
        return this.broadcastRoom();
      }
      case 'countdown': {
        if (!isHost || this.phase !== 'lobby') return deny();
        this.startsAt = message.on ? this.deps.now() + COUNTDOWN_MS : null;
        return this.broadcastRoom();
      }
      case 'shuffleTeams': {
        const count = this.lobbyTeams()?.count ?? 0;
        if (!isHost || this.phase !== 'lobby' || count < 2) return deny();
        // Besetzte Plätze gleichmäßig mischen, freie Plätze behalten ihr Team.
        const leaderSeat = this.hostSeatGame() ? 0 : -1;
        const occupied = this.lobby.seats.flatMap((s, i) => (i !== leaderSeat && (s.kind === 'bot' || s.memberId !== null) ? [i] : []));
        const teams = shuffledTeams(occupied.length, count, this.deps.random ?? Math.random);
        occupied.forEach((index, position) => {
          this.lobby.seats[index]!.team = teams[position]!;
        });
        return this.broadcastRoom();
      }
      case 'takeSeat': {
        // Wer schon auf genau diesem Platz sitzt (etwa gleich beim Beitritt), bekommt nur den Stand statt eines Fehlers.
        const current = this.lobby.seats[message.index];
        if (this.phase === 'lobby' ? current?.kind === 'human' && current.memberId === member.id : this.phase === 'playing' && this.seatOf(member.id) === message.index) return this.broadcastRoom();
        // Ein Platz, den die Raumleitung freigegeben hat und den solange ein Bot spielt, lässt sich übernehmen.
        if (this.phase === 'playing' && this.game && this.isOrphaned(message.index)) {
          if (this.seatOf(member.id) !== null) return deny();
          const index = message.index;
          this.game.seatMembers[index] = member.id;
          this.game.seats[index] = { kind: 'human', name: member.name, avatar: member.avatar, memberId: member.id };
          if (this.game.seatMoved) this.game.seatMoved[index] = this.gameVersion();
          const lobbyIndex = this.game.lobbyIndex?.[index];
          const lobbySeat = lobbyIndex !== undefined ? this.lobby.seats[lobbyIndex] : undefined;
          if (lobbySeat?.kind === 'human') {
            this.unseat(member.id);
            lobbySeat.memberId = member.id;
          }
          member.awayByDisconnect = false;
          this.broadcastRoom();
          this.game.session.returnSeat(index);
          return;
        }
        if (this.phase === 'playing' && this.game?.module.info.joinMidGame) {
          if (this.seatOf(member.id) !== null) return deny();
          const index = message.index;
          const target = this.game.seats[index];
          const canGrow = index === this.game.seats.length && index < Math.min(this.game.module.info.players.max, MAX_SEATS);
          if (!target && !canGrow) return deny();
          if (target && (target.kind !== 'human' || target.memberId !== null)) return deny();
          this.game.seatMembers[index] = member.id;
          this.game.seats[index] = { kind: 'human', name: member.name, avatar: member.avatar, memberId: member.id };
          if (this.game.seatMoved) this.game.seatMoved[index] = this.gameVersion();
          while (this.lobby.seats.length <= index) this.lobby.seats.push({ kind: 'human', memberId: null });
          this.lobby.seats[index] = { kind: 'human', memberId: member.id };
          if (!this.game.session.joinSeat(index, 'human', member.name, undefined, member.avatar)) {
            this.game.seatMembers[index] = null;
            this.game.seats[index] = { kind: 'human', name: 'Frei', memberId: null };
            this.lobby.seats[index] = { kind: 'human', memberId: null };
            return deny();
          }
          return this.broadcastRoom();
        }
        const seat = this.lobby.seats[message.index];
        if (this.phase !== 'lobby' || seat?.kind !== 'human' || seat.memberId !== null) return deny();
        this.unseat(member.id);
        seat.memberId = member.id;
        delete member.join;
        delete member.joinAt;
        return this.broadcastRoom();
      }
      case 'leaveSeat': {
        if (this.phase === 'playing' && this.game?.module.info.joinMidGame) {
          const seat = this.seatOf(member.id);
          if (seat === null || !this.game.session.canLeaveSeat(seat)) return deny();
          this.markStoodUp(member.id);
          this.freeRunningSeat(seat);
          return this.broadcastRoom();
        }
        if (this.phase !== 'lobby') return deny();
        this.markStoodUp(member.id);
        this.unseat(member.id);
        return this.broadcastRoom();
      }
      case 'fillSeats':
        if (!isHost || this.phase !== 'lobby' || !this.lobby.gameId) return deny();
        this.fillOpenSeats();
        return this.broadcastRoom();
      case 'kick': {
        const target = this.members.get(message.memberId);
        if (!isHost || !target || target.id === member.id) return deny();
        this.rememberKicked(target.token);
        for (const connection of target.connections) {
          this.deps.send(connection, { type: 'kicked' });
          this.deps.close(connection);
          this.connections.delete(connection);
        }
        // Auch Tisch-Bildschirme, die mit der Kennung des Entfernten angemeldet sind (SRV-B-04).
        for (const [connection, leader] of [...this.displayLeaders]) {
          if (leader !== target.id) continue;
          this.deps.send(connection, { type: 'kicked' });
          this.deps.close(connection);
          this.displays.delete(connection);
          this.displayLeaders.delete(connection);
          this.connections.delete(connection);
        }
        // Der bisherige Einladungslink gilt nicht mehr: Wer entfernt wurde, soll damit nicht wieder hereinkommen.
        this.invite = newRoomInvite();
        this.expected.delete(target.token);
        return this.removeMember(target);
      }
      case 'start': {
        if (!isHost) return deny();
        if (message.rotate) this.rotateStart();
        return this.start(connectionId);
      }
      case 'toLobby':
        if (!isHost || this.phase === 'lobby') return deny();
        this.endGame();
        this.seatQueued();
        return this.broadcastRoom();
      case 'afterVote':
      case 'afterPropose':
      case 'afterPick':
        return this.afterMessage(connectionId, member, message);
      case 'setAcceptRequests': {
        if (!isHost || this.match) return deny();
        this.lobby.acceptRequests = message.allowed;
        if (!message.allowed) for (const m of this.members.values()) if (m.join === 'asking') delete m.join;
        return this.broadcastRoom();
      }
      case 'askToJoin': {
        if (this.seatOf(member.id) !== null || this.lobby.seats.some((s) => s.kind === 'human' && s.memberId === member.id)) return deny();
        if (!this.joinOffered()) return deny();
        if (member.join) return;
        if ((member.declinedUntil ?? 0) > this.deps.now()) return this.reject(connectionId, 'notAllowed', 'Bitte warte einen Moment, bevor du noch einmal fragst.');
        if ([...this.members.values()].filter((m) => m.join).length >= MAX_JOIN_QUEUE) return this.reject(connectionId, 'notAllowed', 'Es warten schon genug Anfragen.');
        member.join = 'asking';
        member.joinAt = this.deps.now();
        return this.broadcastRoom();
      }
      case 'cancelAskToJoin': {
        if (!member.join) return;
        delete member.join;
        delete member.joinAt;
        this.broadcastRoom();
        if (this.after) this.broadcastAfter();
        return;
      }
      case 'answerKnock': {
        const knock = this.knocks.get(message.id);
        if (!isHost || !knock) return deny();
        this.knocks.delete(message.id);
        this.deps.changed?.();
        if (!this.connections.has(knock.connectionId)) return this.broadcastRoom(); // inzwischen gegangen
        if (message.ok) {
          if (knock.message.type === 'hello') this.hello(knock.connectionId, knock.message, true);
          else this.attachDisplay(knock.connectionId, knock.message, true);
        } else {
          this.deps.send(knock.connectionId, { type: 'knock', state: 'denied' });
          this.deps.close(knock.connectionId);
        }
        this.broadcastRoom();
        return;
      }
      case 'answerJoin': {
        const target = this.members.get(message.memberId);
        if (!isHost || !target || target.join !== 'asking') return deny();
        this.answerJoin(target, message.ok);
        this.broadcastRoom();
        if (this.after) this.broadcastAfter();
        return;
      }
      case 'acceptAllJoins': {
        if (!isHost) return deny();
        for (const target of [...this.members.values()].filter((m) => m.join === 'asking').sort((a, b) => (a.joinAt ?? 0) - (b.joinAt ?? 0))) this.answerJoin(target, true);
        this.broadcastRoom();
        if (this.after) this.broadcastAfter();
        return;
      }
      case 'move': {
        const seat = this.seatOf(member.id);
        const session = this.game?.session;
        if (!session || seat === null) return deny();
        if (this.game?.takeBack?.pending) return this.reject(connectionId, 'notAllowed', 'Erst wird über das Zurücknehmen abgestimmt.');
        if (message.version !== this.gameVersion() && !this.stillValid(seat, message.version)) {
          this.reject(connectionId, 'staleMove', 'Der Spielstand hat sich inzwischen geändert.');
          return this.sendGame(connectionId, []);
        }
        const done = this.gameStep('Zug', () => session.submit(seat, message.move));
        if (!done) return this.reject(connectionId, 'illegalMove', 'Dieser Zug ist nicht möglich.');
        if (!done.value) {
          // Mit älterer Version angenommen, aber jetzt nicht mehr möglich: Jemand anderes war schneller
          // (z. B. bei Ligretto auf denselben Stapel) – das ist kein Fehler des Spielers.
          if (message.version !== this.gameVersion()) return this.reject(connectionId, 'tooLate', 'Zu spät – jemand war schneller.');
          return this.reject(connectionId, 'illegalMove', 'Dieser Zug ist nicht erlaubt.');
        }
        return;
      }
      case 'lead': {
        // Nur die Raumleitung eines geschlossenen Raums; nie in Turnierpartien oder unter Fremden.
        const session = this.game?.session;
        if (!isHost || this.strangers || this.lobby.isPublic || this.match || this.phase !== 'playing' || !session) return deny();
        // Pause und Weiter melden sich selbst, die Leitungszüge wie jeder Zug.
        if (!this.gameStep('Leitung', () => session.lead(message.command))?.value) return deny();
        return;
      }
      case 'resign': {
        const seat = this.seatOf(member.id);
        if (seat === null || this.phase !== 'playing') return deny();
        if (!this.gameStep('Aufgeben', () => this.game?.session.resign(seat))) return deny();
        return;
      }
      case 'returnSeat': {
        const seat = this.seatOf(member.id);
        if (seat === null || this.phase !== 'playing') return deny();
        member.awayByDisconnect = false;
        if (!this.gameStep('Rückkehr', () => this.game?.session.returnSeat(seat))) return deny();
        return;
      }
      case 'react':
      case 'say': {
        if (this.quiet && !this.quietExempt(member)) return;
        const allowed: readonly string[] = message.type === 'react' ? REACTIONS : PHRASES;
        const value = message.type === 'react' ? message.emoji : message.phrase;
        const now = this.deps.now();
        if (!allowed.includes(value)) return deny();
        const lastSignal = member.recentSignals.at(-1) ?? 0;
        if (now - lastSignal < SIGNAL_INTERVAL_MS) return;
        member.recentSignals = member.recentSignals.filter((t) => now - t < SIGNAL_WINDOW_MS);
        if (member.recentSignals.length >= SIGNAL_MAX_PER_WINDOW) return;
        member.recentSignals.push(now);
        const clip = message.type === 'react' && isClipId(message.clip) ? message.clip : undefined;
        return this.broadcast(clip ? { type: 'signal', from: member.id, kind: message.type, value, clip } : { type: 'signal', from: member.id, kind: message.type, value });
      }
      case 'encounter':
        return this.handleEncounter(member, message, deny);
      case 'leave':
        for (const connection of member.connections) {
          this.deps.close(connection);
          this.connections.delete(connection);
        }
        return this.removeMember(member);
    }
  }

  // -------------------------------------------------------------------------
  // Turnierpartie

  /** Beide da und verbunden: Es geht ohne weiteren Klick los. */
  private startMatchIfComplete(connectionId: string): void {
    if (!this.match || this.phase !== 'lobby' || this.match.noShow) return;
    const seated = this.lobby.seats.map((seat) => (seat.kind === 'human' && seat.memberId ? this.members.get(seat.memberId) : undefined));
    if (seated.every((m) => m && m.disconnectedAt === null)) this.start(connectionId);
  }

  private tickMatch(now: number): void {
    if (this.phase === 'lobby' && !this.match!.noShow && now >= this.createdAt + MATCH_ARRIVAL_MS) {
      const arrived = this.lobby.seats.flatMap((seat, index) => (seat.kind === 'human' && seat.memberId ? [index as 0 | 1] : []));
      const seats = this.match!.config.tokens.length;
      const teams = this.match!.config.teams;
      const min = this.lobbyModule()?.info.players.min ?? 2;
      // Beide waren schon da, nur nie gleichzeitig: Dann entscheidet die Wartefrist in der Partie.
      // Am Tisch spielen die, die gekommen sind, wenn es für das Spiel reicht.
      if (arrived.length === seats || (!teams && seats > 2 && arrived.length >= min)) this.start('');
      else if (teams) {
        // Teams: Es spielt nur, wer vollzählig ist. Sonst gewinnt das Team mit mehr Anwesenden kampflos.
        const here = [0, 1].map((team) => arrived.filter((i) => teams[i] === team).length);
        this.match!.noShow = { kind: 'noShow', winner: here[0]! === here[1]! ? null : here[0]! > here[1]! ? 0 : 1 };
        this.broadcastRoom();
      } else if (seats > 2) {
        const rank = this.lobby.seats.map((_, i) => (arrived.includes(i as 0 | 1) ? 0 : 1));
        this.match!.noShow = { kind: 'placed', places: rank.map((v) => rank.filter((o) => o < v).length), walkover: true };
        this.broadcastRoom();
      } else {
        this.match!.noShow = { kind: 'noShow', winner: arrived[0] ?? null };
        this.broadcastRoom();
      }
    }
    const series = this.match!.series;
    if (series && series.nextAt !== null && series.winner === undefined && this.phase === 'finished' && now >= series.nextAt) {
      // Nächste Partie der Serie: Farben getauscht.
      series.nextAt = null;
      const [first, second] = this.lobby.seats;
      if (first && second) this.lobby.seats = [second, first, ...this.lobby.seats.slice(2)];
      this.start('');
      return;
    }
    if (this.phase !== 'playing') return;
    // Nur Plätze, die noch aufgeben können (SRV-B-05): Wer am Tisch schon ausgeschieden ist, bleibt sonst
    // ewig „fällig“ und der Wecker liefe im Dauertakt. Sind mehrere weg, scheidet zuerst aus, wer zuerst
    // gegangen ist (SRV-B-18) – nicht, wer zufällig früher beigetreten war.
    for (const { member, seat } of this.awayMatchSeats(now)) {
      const session = this.game?.session;
      if (this.phase !== 'playing' || !session?.canResign(seat)) continue;
      // Wer in einer Serie wegbleibt, verliert die ganze Begegnung.
      const side = this.match!.config.tokens.indexOf(member.token);
      if (this.match!.series && (side === 0 || side === 1)) forfeitSeries(this.match!.series, side);
      session.resign(seat);
    }
  }

  /** Getrennte Mitglieder einer laufenden Turnierpartie, die noch aufgeben können, früheste zuerst. */
  private awayMatchSeats(now: number | null): { member: Member; seat: SeatId }[] {
    const session = this.game?.session;
    if (!session) return [];
    const away: { member: Member; seat: SeatId; since: number }[] = [];
    for (const member of this.members.values()) {
      const seat = this.seatOf(member.id);
      const since = member.disconnectedAt;
      if (seat === null || since === null || !session.canResign(seat)) continue;
      if (now !== null && now - since < MATCH_AWAY_MS) continue;
      away.push({ member, seat, since });
    }
    return away.sort((a, b) => a.since - b.since);
  }

  // -------------------------------------------------------------------------
  // Lobby und Partie

  private start(connectionId: string): void {
    this.startsAt = null;
    this.pinHostSeat();
    const module = this.lobbyModule();
    if (!module) return this.error(connectionId, 'notAllowed', 'Bitte zuerst ein Spiel wählen.');
    this.seatQueued();
    // Freie Plätze bleiben weg, solange genug Spieler übrig sind – bei 30 Plätzen fürs Bingo muss
    // die Raumleitung so nicht genau abzählen, wer mitspielt. Bei Spielen mit laufendem Einstieg
    // (z. B. Poker) bleiben freie Plätze am Tisch erhalten, damit Nachzügler einsteigen können.
    const occupied = this.lobby.seats.filter((s) => s.kind === 'bot' || s.memberId !== null);
    if (occupied.length < module.info.players.min) {
      return this.error(connectionId, 'notAllowed', 'Es sind noch Plätze frei.');
    }
    if (occupied.filter((s) => s.kind === 'human').length < (module.info.minHumans ?? 1)) {
      return this.error(connectionId, 'notAllowed', `Dieses Spiel braucht mindestens ${module.info.minHumans} Menschen.`);
    }
    if (this.learnJobs.size > 0) return this.error(connectionId, 'notAllowed', 'Der Lernstoff wird noch geladen. Einen Moment, dann kann es losgehen.');
    // Zur Sicherheit auch beim Start: eigene Texte und getippte Antworten nie unter Fremden (#2346).
    if (this.noOwnTexts !== null && this.lobbyNeedsPrivate()) {
      return this.error(connectionId, 'notAllowed', PRIVATE_TEXTS);
    }
    const seats = module.info.joinMidGame ? this.lobby.seats : occupied;
    const lobbyIndex = module.info.joinMidGame
      ? this.lobby.seats.map((_, i) => i)
      : this.lobby.seats.flatMap((s, i) => (s.kind === 'bot' || s.memberId !== null ? [i] : []));
    const emptyIndices = module.info.joinMidGame
      ? seats.map((s, i) => (s.kind === 'human' && s.memberId === null ? i : -1)).filter((i) => i >= 0)
      : [];
    this.clearAfter();
    this.tally = this.tallyFor(module.info.id, module.info.joinMidGame ? [] : occupied);
    if (this.game) {
      this.lastVersion = this.gameVersion();
      this.game.unsubscribe();
      this.game.session.dispose();
      this.game = null;
    }
    const publicSeats: PublicSeat[] = seats.map((seat) =>
      seat.kind === 'bot'
        ? botPublicSeat(module, seat)
        : seat.memberId === null
          ? { kind: 'human', name: 'Frei', memberId: null }
          : { kind: 'human', name: this.members.get(seat.memberId)?.name ?? '?', avatar: this.members.get(seat.memberId)?.avatar, ...frameField(this.members.get(seat.memberId)?.frame), memberId: seat.memberId },
    );
    const teamCount = teamsFor(module.info, this.lobby.options, seats.length)?.count ?? 0;
    const teamOptions: Options = teamCount >= 2 ? { [TEAM_OPTION_ID]: seats.map((seat, i) => seat.team ?? i % teamCount).join(',') } : {};
    const resolvedOptions = { ...resolveOptions(module, { ...this.lobby.options, ...teamOptions }), ...this.featureOptionsOf(module) };
    const config: SessionConfig = {
      gameId: module.info.id,
      seats: publicSeats.map((seat) => (seat.kind === 'bot' ? { kind: 'bot', name: seat.name, level: seat.level, ...(seat.botId ? { botId: seat.botId } : {}) } : { kind: 'human', name: seat.name, avatar: seat.avatar })),
      options: emptyIndices.length > 0 ? { ...resolvedOptions, emptySeats: emptyIndices.join(',') } : resolvedOptions,
      seed: this.deps.randomSeed(),
      time: timePresetsOf(module, this.lobby.options)[this.lobby.time],
    };
    let session: LocalSession;
    try {
      session = new LocalSession(module, config, this.sessionDeps());
    } catch (error) {
      // Der Aufbau ist mit diesen Einstellungen nicht möglich: zurück in die Lobby, statt mit einer halben Partie stehen zu bleiben.
      this.noteError('Aufbau', error);
      this.tally = null;
      this.phase = 'lobby';
      this.broadcastRoom();
      return this.error(connectionId, 'notAllowed', 'Das Spiel ließ sich mit diesen Einstellungen nicht starten.');
    }
    // Die Versionen zählen über Partien hinweg weiter, damit kein alter Zug in eine neue Partie rutscht.
    const versionOffset = this.lastVersion + 1;
    this.rounds++;
    this.attachGame({ module, session, seatMembers: publicSeats.map((s) => s.memberId), ...(module.rankedPlaces ? { seatTokens: publicSeats.map((s) => (s.memberId ? this.tokenOfMember(s.memberId) : null)) } : {}), seats: publicSeats, lobbyIndex, time: this.lobby.time, round: this.rounds, versionOffset, unsubscribe: () => {} });
    for (const member of this.members.values()) member.awayByDisconnect = false;
    this.broadcastRoom();
    this.broadcastGame([]);
  }

  /** Freigabe-Optionen eines Spiels (`GameModule.featureOptions`): immer vom Server, nie aus den Angaben eines Clients. */
  private featureOptionsOf(module: AnyGameModule): Options {
    return Object.fromEntries(
      Object.entries(module.featureOptions ?? {}).map(([id, feature]) => [id, isFeature(feature) && this.deps.featureOn?.(feature) ? 'an' : (module.options.find((o) => o.id === id)?.default ?? '')]),
    );
  }

  private attachGame(game: Game): void {
    this.game = game;
    game.seatMoved = game.seats.map(() => this.gameVersion());
    if (game.module.info.takeBack && !game.module.info.noUndo) game.takeBack ??= { pending: null, last: null, ownMoves: game.seats.map(() => 0), nextAllowed: game.seats.map(() => 0) };
    this.phase = game.session.result ? 'finished' : 'playing';
    this.turnSeen = game.session.currentSeats();
    game.unsubscribe = game.session.subscribe((change) => this.onSessionChange(change));
  }

  private onSessionChange(change: SessionChange): void {
    if (!this.game) return;
    const actor = change.entry?.actor;
    if (typeof actor === 'number' && this.game.seatMoved) this.game.seatMoved[actor] = this.gameVersion();
    const takeBack = this.game.takeBack;
    if (takeBack && change.entry) {
      // Der nächste Zug lässt den Hinweis auf die letzte Bitte verschwinden.
      takeBack.last = null;
      if (typeof actor === 'number' && change.entry.cause === 'player') takeBack.ownMoves[actor] = (takeBack.ownMoves[actor] ?? 0) + 1;
    }
    const finished = this.game.session.result !== null;
    if (finished && takeBack?.pending) takeBack.pending = null;
    if (this.muted) return;
    if (finished && this.phase === 'playing') {
      this.phase = 'finished';
      this.seriesGameOver();
      this.openAfter();
      this.broadcastRoom();
    }
    this.broadcastGame(change.events);
    this.noticeTurn();
    this.deps.changed?.();
  }

  /**
   * „Du bist dran“ bei Fernpartien (#242): Wer neu am Zug ist und gerade nicht verbunden ist, wird dem Adapter gemeldet.
   * Nicht für normale Online-Räume und nicht für Turnierpartien (dort ruft das Turnier auf).
   */
  private noticeTurn(): void {
    const game = this.game;
    if (!game) return;
    const current = game.session.currentSeats();
    const fresh = current.filter((seat) => !this.turnSeen.includes(seat));
    this.turnSeen = current;
    if (fresh.length === 0 || game.session.result || this.match || !this.deps.notifyTurn || !this.isCorrespondence()) return;
    const tokens: string[] = [];
    for (const seat of fresh) {
      const memberId = game.seatMembers[seat];
      const member = memberId ? this.members.get(memberId) : undefined;
      if (member && member.connections.size === 0) tokens.push(member.token);
    }
    if (tokens.length > 0) this.deps.notifyTurn(tokens);
  }

  /** Geräte-Kennung hinter einer Verbindung (nur für den Adapter, geht nie an andere Mitglieder). */
  tokenOfConnection(connectionId: string): string | null {
    return this.memberOf(connectionId)?.token ?? null;
  }

  tokenOfMember(memberId: string): string | null {
    return this.members.get(memberId)?.token ?? null;
  }

  /**
   * Ranglisten: das Ergebnis der gerade beendeten Partie, aus dem eigenen Spielstand. Nur an jemanden, der selbst am Tisch saß,
   * nie für Turnierpartien. Die Kennungen darin bleiben auf dem Server.
   */
  rankReport(token: string): RankReport | null {
    const game = this.game;
    if (!game?.seatTokens || this.match || !game.session.result || !game.module.rankedPlaces || !game.seatTokens.includes(token)) return null;
    const places = game.module.rankedPlaces(game.session.state as never);
    if (!places) return null;
    const seats = game.seatTokens.flatMap((own, seat) => {
      const place = places[seat];
      return own && typeof place === 'number' ? [{ token: own, name: game.seats[seat]!.name, place }] : [];
    });
    return { id: `${this.code}:${this.createdAt}:${game.round}`, players: game.seats.length, seats };
  }

  /** Läuft der Raum als Turnierpartie? */
  isMatchRoom(): boolean {
    return this.match !== null && this.match !== undefined;
  }

  /**
   * Ein Zug mit älterer Version gilt trotzdem, wenn dieser Platz seitdem nicht gezogen hat –
   * etwa beim gleichzeitigen Aufstellen, wenn der andere zuerst fertig war. Ob der Zug jetzt
   * noch erlaubt ist, prüft danach die Spielleitung.
   */
  private stillValid(seat: SeatId, version: number): boolean {
    const moved = this.game?.seatMoved?.[seat];
    return moved !== undefined && version >= moved && version < this.gameVersion();
  }

  private gameVersion(): number {
    return this.game ? this.game.session.version + this.game.versionOffset : this.lastVersion;
  }

  private endGame(): void {
    this.clearAfter();
    this.lastVersion = this.gameVersion();
    if (this.game) {
      this.game.unsubscribe();
      this.game.session.dispose();
    }
    this.game = null;
    this.tally = null;
    this.phase = 'lobby';
    this.settleOwnTexts();
  }

  private sessionDeps() {
    return {
      botRunner: this.deps.botRunner,
      now: () => this.deps.now(),
      graceMs: CLOCK_GRACE_MS,
      botBudgetMs: this.deps.botBudgetMs,
      botPauseMs: this.deps.botPauseMs,
      // Ein Bot hat einen Zug mit Bedenkpause geparkt: speichern lassen, damit der Wecker neu gestellt wird.
      deadlineChanged: () => this.deps.changed?.(),
    };
  }

  /** Die Teams, die für Spiel, Optionen und Platzzahl der Lobby gelten (Kreuzbinokel nur zu viert mit Option). */
  private lobbyTeams(): ReturnType<typeof teamsFor> {
    const module = this.lobbyModule();
    return module ? teamsFor(module.info, this.lobby.options, this.lobby.seats.length) : undefined;
  }

  private lobbyModule(): AnyGameModule | undefined {
    return this.lobby.gameId ? this.deps.findGame(this.lobby.gameId) : undefined;
  }

  /** Neue Platzzahl: vorhandene Plätze bleiben, neue sind offen für Menschen. */
  private resizeSeats(count: number): LobbySettings['seats'] {
    const seats = this.lobby.seats.slice(0, count);
    while (seats.length < count) seats.push({ kind: 'human', memberId: null });
    return seats;
  }

  /** Teamspiel: jedem Platz ein gültiges Team (sonst im Wechsel); sonst die Teamangaben entfernen. */
  private applyTeams(): void {
    const count = this.lobbyTeams()?.count ?? 0;
    this.lobby.seats.forEach((seat, index) => {
      if (count < 2) delete seat.team;
      else if (seat.team === undefined || seat.team >= count) seat.team = index % count;
    });
  }

  private unseat(memberId: string): void {
    for (const seat of this.lobby.seats) if (seat.kind === 'human' && seat.memberId === memberId) seat.memberId = null;
  }

  /**
   * Verteilt alle verbundenen Mitglieder ohne Platz auf die freien Plätze (ggf. wird die
   * Platzzahl bis zum Spielmaximum erhöht). Ideal für den Klassen-Modus, wenn viele
   * Schülerinnen und Schüler gleichzeitig per QR-Code beitreten.
   */
  private fillOpenSeats(): void {
    const module = this.lobbyModule();
    if (!module) return;
    const seated = new Set(this.lobby.seats.flatMap((s) => (s.kind === 'human' && s.memberId ? [s.memberId] : [])));
    const unseated = [...this.members.values()].filter((m) => m.disconnectedAt === null && !seated.has(m.id));
    if (unseated.length === 0) return;

    const maxSeats = Math.min(module.info.players.max, MAX_SEATS);
    let next = 0;
    for (const seat of this.lobby.seats) {
      if (next >= unseated.length) break;
      if (seat.kind === 'human' && seat.memberId === null) {
        seat.memberId = unseated[next++]!.id;
      }
    }
    while (next < unseated.length && this.lobby.seats.length < maxSeats) {
      this.lobby.seats.push({ kind: 'human', memberId: unseated[next++]!.id });
    }
  }

  private freeRunningSeat(seat: SeatId): void {
    if (!this.game) return;
    const memberId = this.game.seatMembers[seat];
    if (memberId) {
      const m = this.members.get(memberId);
      if (m) m.awayByDisconnect = false;
    }
    this.game.seatMembers[seat] = null;
    this.game.seats[seat] = { kind: 'human', name: 'Frei', memberId: null };
    if (this.lobby.seats[seat]?.kind === 'human') this.lobby.seats[seat] = { kind: 'human', memberId: null };
    this.game.session.leaveSeat(seat, 'Frei');
  }

  /**
   * Nimmt ein Mitglied in der laufenden Partie vom Platz. Bei Spielen mit laufendem Einstieg
   * wird der Platz frei; sonst spielt ein Bot weiter, bis jemand den Platz übernimmt.
   */
  private vacateSeat(seat: SeatId): void {
    const game = this.game;
    if (!game) return;
    if (game.module.info.joinMidGame && game.session.canLeaveSeat(seat)) return this.freeRunningSeat(seat);
    const memberId = game.seatMembers[seat];
    const m = memberId ? this.members.get(memberId) : undefined;
    if (m) m.awayByDisconnect = false;
    game.seatMembers[seat] = null;
    game.seats[seat] = { kind: 'human', name: 'Frei', memberId: null };
    const lobbyIndex = game.lobbyIndex?.[seat];
    const lobbySeat = lobbyIndex !== undefined ? this.lobby.seats[lobbyIndex] : undefined;
    if (lobbySeat?.kind === 'human') lobbySeat.memberId = null;
    // Schon abwesend (Verbindung weg): markAway meldet nichts, also selbst Bescheid geben.
    if (game.session.isAway(seat) || game.session.result) this.broadcastGame([]);
    else game.session.markAway(seat);
    this.settleTakeBack();
  }

  /** Ein freigegebener Platz, den ein Bot vertritt (nicht bei Spielen mit laufendem Einstieg über `leaveSeat`). */
  private isOrphaned(seat: number): boolean {
    const game = this.game;
    if (!game || game.session.result) return false;
    const publicSeat = game.seats[seat];
    return publicSeat?.kind === 'human' && publicSeat.memberId === null && game.seatMembers[seat] === null && game.session.isAway(seat);
  }

  /** Darf ein Mitglied seinen Namen selbst ändern? */
  private mayRename(member: Member): boolean {
    if (member.id === this.hostId) return true;
    return !member.nameFixed && !this.lobby.namesLocked;
  }

  /** Name und Bild am Platz der laufenden Partie nachziehen. */
  private syncSeatName(member: Member): void {
    const seat = this.seatOf(member.id);
    const publicSeat = seat !== null ? this.game?.seats[seat] : undefined;
    if (!publicSeat) return;
    publicSeat.name = member.name;
    publicSeat.avatar = member.avatar;
    this.broadcastGame([]);
  }

  /** Die Liste steht im Schnappschuss: nur die jüngsten Entfernten merken. */
  private rememberKicked(token: string): void {
    this.kicked.add(token);
    while (this.kicked.size > KICKED_MAX) this.kicked.delete(this.kicked.values().next().value as string);
  }

  private removeMember(member: Member): void {
    this.unseat(member.id);
    const seat = this.seatOf(member.id);
    if (seat !== null && this.phase === 'playing') this.vacateSeat(seat);
    else if (seat !== null && this.game) this.game.seatMembers[seat] = null;
    this.members.delete(member.id);
    this.figur?.remove(member.id);
    this.encounters = { ...this.encounters, requests: this.encounters.requests.filter((r) => r.from !== member.id && r.to !== member.id) };
    this.worldPositions.delete(member.id);
    this.worldLimits.delete(member.id);
    this.worldItems.forget(member.id);
    this.worldCircles.delete(member.id);
    if (this.worldChest.removeMember(member.id)) this.deps.changed?.();
    if (this.worldOfen.removeMember(member.id)) this.deps.changed?.();
    this.broadcastChest();
    this.applyTradeEnd(this.worldTrade.removeMember(member.id, this.deps.now()));
    this.voiceMuted.delete(member.id);
    this.tavernReports.forget(member.id);
    this.memberSources.delete(member.id);
    this.tokens.delete(member.token);
    const wasHost = this.hostId === member.id;
    if (wasHost) this.hostId = [...this.members.values()].find((m) => m.disconnectedAt === null)?.id ?? this.members.keys().next().value ?? null;
    this.broadcastRoom();
    if (wasHost) this.broadcastGame([]);
    this.settleModeVote();
    this.settleTakeBack();
    if (this.after) {
      delete this.after.votes[member.id];
      delete this.after.proposals[member.id];
      delete this.after.picks[member.id];
      this.settleAfter();
    }
  }

  // -------------------------------------------------------------------------
  // Mitspielen ab der nächsten Runde (#299)

  /** Dürfen Zuschauer anfragen? Standard: in öffentlichen Räumen ja, in privaten nein. */
  private requestsOpen(): boolean {
    return !this.match && (this.lobby.acceptRequests ?? this.lobby.isPublic);
  }

  /** Läuft eine Partie, in der neue Spieler ab der nächsten Runde dazukommen können? Nicht bei fester Spielerzahl. */
  private joinOffered(): boolean {
    const module = this.game?.module;
    if (!module || this.phase === 'lobby' || !this.requestsOpen()) return false;
    // Poker u. a. lassen Neue schon mitten in der Partie an den Tisch (`joinSeat`).
    return !module.info.joinMidGame && module.info.players.max > module.info.players.min;
  }

  private answerJoin(target: Member, ok: boolean): void {
    if (ok) {
      target.join = 'queued';
      target.joinAt = this.deps.now();
      return;
    }
    delete target.join;
    delete target.joinAt;
    target.declinedUntil = this.deps.now() + JOIN_DENIED_MS;
    for (const connection of target.connections) this.deps.send(connection, { type: 'joinDenied' });
  }

  /**
   * Vorgemerkte bekommen der Reihe nach einen freien Platz, bei Bedarf werden neue geöffnet (bis zum Maximum des Spiels).
   * Wer keinen Platz findet, bleibt vorgemerkt (Warteliste).
   */
  private seatQueued(): void {
    const module = this.lobbyModule();
    if (!module || this.match) return;
    const cap = Math.min(module.info.players.max, MAX_SEATS);
    const queued = [...this.members.values()].filter((m) => m.join === 'queued').sort((a, b) => (a.joinAt ?? 0) - (b.joinAt ?? 0));
    for (const member of queued) {
      if (this.lobby.seats.some((s) => s.kind === 'human' && s.memberId === member.id)) {
        delete member.join;
        delete member.joinAt;
        continue;
      }
      if (member.disconnectedAt !== null) continue;
      let index = this.lobby.seats.findIndex((s) => s.kind === 'human' && s.memberId === null);
      if (index < 0 && this.lobby.seats.length < cap) {
        this.lobby.seats.push({ kind: 'human', memberId: null });
        index = this.lobby.seats.length - 1;
      }
      if (index < 0) break;
      this.lobby.seats[index] = { ...this.lobby.seats[index]!, kind: 'human', memberId: member.id };
      delete member.join;
      delete member.joinAt;
    }
    this.applyTeams();
  }

  // -------------------------------------------------------------------------
  // Rundenende: Nochmal, anderes Spiel oder Aussteigen (#298)

  /** Bei zwei besetzten Plätzen die Plätze tauschen (Revanche mit Farbwechsel). */
  private swapTwoSeats(): void {
    const activeSeats = this.lobby.seats.filter((s) => s.kind === 'bot' || s.memberId !== null);
    if (activeSeats.length !== 2) return;
    const firstIndex = this.lobby.seats.findIndex((s) => s.kind === 'bot' || s.memberId !== null);
    const secondIndex = this.lobby.seats.findIndex((s, i) => i > firstIndex && (s.kind === 'bot' || s.memberId !== null));
    if (firstIndex < 0 || secondIndex < 0) return;
    const temp = this.lobby.seats[firstIndex]!;
    this.lobby.seats[firstIndex] = this.lobby.seats[secondIndex]!;
    this.lobby.seats[secondIndex] = temp;
  }

  /** Wie viele Runden die Serie hat (1 = keine Serie): nur für passende Spiele und nie in Turnierpartien. */
  private seriesRounds(): number {
    const info = this.lobbyModule()?.info;
    return !this.match && info?.series && !info.joinMidGame && isSeriesRounds(this.lobby.rounds) ? this.lobby.rounds : 1;
  }

  /** Vor einer neuen Partie: Anfang wechseln – in einer Serie rücken alle besetzten Plätze weiter, sonst tauschen zwei. */
  private rotateStart(): void {
    if (this.seriesRounds() === 1) return this.swapTwoSeats();
    const occupied = this.lobby.seats.flatMap((s, i) => (s.kind === 'bot' || s.memberId !== null ? [i] : []));
    const turned = rotateSeats(occupied.map((i) => this.lobby.seats[i]!));
    occupied.forEach((index, k) => (this.lobby.seats[index] = turned[k]!));
  }

  /**
   * Stand der Serie für die Partie, die gleich beginnt (vor dem Entsorgen der alten): weiterzählen, wenn die letzte Runde
   * zu Ende ist und dieselben Leute weitergerückt sitzen; Neustart mitten in der Runde behält sie; sonst von vorn.
   */
  private tallyFor(gameId: string, seats: readonly LobbySeat[]): RoomTally | null {
    const rounds = this.seriesRounds();
    if (rounds === 1) return null;
    const keys = seats.map(seatKey);
    const fresh = { series: newRoundSeries(rounds, keys.length), keys };
    const tally = this.tally;
    if (!tally || tally.series.rounds !== rounds || this.game?.module.info.id !== gameId) return fresh;
    const result = this.game.session.result;
    if (result && tally.series.round >= rounds) return fresh;
    const expected = result ? rotateSeats(tally.keys) : tally.keys;
    if (expected.length !== keys.length || expected.some((key, i) => key !== keys[i])) return fresh;
    return { series: result ? nextRound(tally.series, result) : tally.series, keys };
  }

  /** Stellt ein Spiel in der Lobby ein: Plätze bleiben, Optionen gehen auf die Standardwerte. */
  /** Weicht die Einstellung der Lobby vom Standard ab? Freigabe-Optionen setzt der Server, sie zählen nicht. */
  private customSettings(module: AnyGameModule): boolean {
    const changed = module.options.some((spec) => module.featureOptions?.[spec.id] === undefined && (this.lobby.options[spec.id] ?? spec.default) !== spec.default);
    return changed || this.lobby.time !== 'relaxed' || (this.lobby.rounds ?? 1) > 1;
  }

  private applyGame(module: AnyGameModule): void {
    const { min, max } = module.info.players;
    // Bei Klassen-Simultanspielen (Bingo, Zielzahl, Rechenmauer) gleich 30 Plätze öffnen, bei Spielen mit laufendem Einstieg (Poker) 6 Plätze.
    const gameId = module.info.id;
    this.dropOfficialLearn();
    const isClassGame = gameId === 'bingo' || gameId === 'target-number' || gameId === 'number-wall';
    const defaultSeats = isClassGame ? Math.min(max, MAX_SEATS) : module.info.joinMidGame ? Math.min(max, 6) : min;
    const count = Math.min(Math.min(max, MAX_SEATS), Math.max(defaultSeats, this.lobby.seats.length));
    this.lobby = { ...this.lobby, gameId, options: resolveOptions(module), seats: this.resizeSeats(count) };
    this.applyTeams();
  }

  /** Menschen mit Platz in der Partie, die gerade verbunden sind – nur sie stimmen ab. */
  private afterVoters(): string[] {
    const ids = this.game?.seatMembers ?? [];
    const seated = ids.filter((id): id is string => id !== null && this.members.get(id)?.disconnectedAt === null);
    // Wer fürs nächste Mal vorgemerkt ist, spielt mit und stimmt mit ab (#299).
    const queued = [...this.members.values()].filter((m) => m.join === 'queued' && m.disconnectedAt === null).map((m) => m.id);
    return [...seated, ...queued];
  }

  /** Verbundene Vorgemerkte – sie bekommen in der nächsten Runde einen Platz. */
  private queuedCount(): number {
    return [...this.members.values()].filter((m) => m.join === 'queued' && m.disconnectedAt === null).length;
  }

  private openAfter(): void {
    if (this.match || !this.game || this.afterVoters().length < 2) return;
    this.after = { round: this.game.round, deadline: this.deps.now() + AFTER_GAME_MS, votes: {}, proposals: {}, picks: {} };
    this.broadcastAfter();
  }

  private clearAfter(): void {
    if (!this.after) return;
    this.after = null;
    this.broadcastAfter();
  }

  /** Darf dieses Spiel jetzt zur Wahl stehen? (Anderes Spiel, online angeboten, passt zu Plätzen und Menschen.) */
  private afterCandidateOk(gameId: string): boolean {
    const module = this.deps.findGame(gameId);
    if (!module || module.info.draft || gameId === this.game?.module.info.id) return false;
    // Spiele, die einen privaten Tisch brauchen, stehen in offenen Räumen nicht zur Wahl.
    if ((module.info.freeText || module.info.hostSeat) && this.noOwnTexts !== null) return false;
    const occupied = this.lobby.seats.filter((s) => s.kind === 'bot' || s.memberId !== null);
    const queued = this.queuedCount();
    const humans = occupied.filter((s) => s.kind === 'human').length + queued;
    const { min, max } = module.info.players;
    return occupied.length + queued >= min && occupied.length + queued <= max && humans >= (module.info.minHumans ?? 1);
  }

  private afterCandidates(after: AfterGameState): string[] {
    return [...new Set(Object.values(after.proposals))].filter((id) => this.afterCandidateOk(id));
  }

  private afterMessage(connectionId: string, member: Member, message: Extract<ClientMessage, { type: 'afterVote' | 'afterPropose' | 'afterPick' }>): void {
    const after = this.after;
    if (!after || !this.afterVoters().includes(member.id)) return this.error(connectionId, 'notAllowed', 'Gerade läuft keine Abstimmung für dich.');
    if (message.type === 'afterVote') {
      after.votes[member.id] = message.choice;
    } else if (message.type === 'afterPropose') {
      const candidates = this.afterCandidates(after);
      if (!this.afterCandidateOk(message.gameId)) return this.error(connectionId, 'notAllowed', 'Dieses Spiel passt gerade nicht.');
      if (!candidates.includes(message.gameId) && candidates.length >= AFTER_MAX_CANDIDATES && !Object.entries(after.proposals).some(([id, game]) => id === member.id && !Object.entries(after.proposals).some(([other, g]) => other !== id && g === game))) {
        return this.error(connectionId, 'notAllowed', 'Es stehen schon genug Spiele zur Wahl.');
      }
      after.proposals[member.id] = message.gameId;
      after.picks[member.id] = message.gameId;
      after.votes[member.id] = 'other';
    } else {
      if (message.gameId !== AFTER_RANDOM && !this.afterCandidates(after).includes(message.gameId)) return this.error(connectionId, 'notAllowed', 'Dieses Spiel steht nicht zur Wahl.');
      after.picks[member.id] = message.gameId;
      after.votes[member.id] = 'other';
    }
    this.settleAfter();
  }

  /** Entscheidet, sobald alle abgestimmt haben oder die Frist um ist; sonst schickt es den Zwischenstand. */
  private settleAfter(deadlineReached = false): void {
    const after = this.after;
    if (!after) return;
    const voters = this.afterVoters();
    const voted = voters.filter((id) => after.votes[id] !== undefined);
    if (voters.length === 0 || (deadlineReached && voted.length === 0)) return this.clearAfter();
    if (!deadlineReached && voted.length < voters.length) return this.broadcastAfter();
    const again = voted.filter((id) => after.votes[id] === 'again').length;
    const other = voted.length - again;
    // Gleichstand: Nochmal (die kleinste Änderung).
    if (other > again && this.resolveOtherGame(after, voted)) return;
    this.clearAfter();
    if (this.noOwnTexts !== null && this.lobbyNeedsPrivate()) {
      // Partie aus einem älteren Stand, die so nicht neu beginnen darf: zurück in die Lobby.
      this.endGame();
      return this.broadcastRoom();
    }
    this.rotateStart();
    this.start('');
  }

  /** Das gewählte andere Spiel einstellen und zurück in die Lobby. false, wenn keins zur Wahl steht. */
  private resolveOtherGame(after: AfterGameState, voted: string[]): boolean {
    const candidates = this.afterCandidates(after);
    const tally = new Map<string, number>();
    for (const id of voted) {
      const pick = after.votes[id] === 'other' ? after.picks[id] : undefined;
      if (pick && (pick === AFTER_RANDOM || candidates.includes(pick))) tally.set(pick, (tally.get(pick) ?? 0) + 1);
    }
    const best = Math.max(0, ...tally.values());
    const leaders = best > 0 ? [...tally].filter(([, n]) => n === best).map(([id]) => id) : candidates.length > 0 ? candidates : [AFTER_RANDOM];
    const random = this.deps.random ?? Math.random;
    let gameId = leaders[Math.floor(random() * leaders.length)] ?? AFTER_RANDOM;
    if (gameId === AFTER_RANDOM) {
      const pool = (this.deps.listGames?.() ?? []).map((m) => m.info.id).filter((id) => this.afterCandidateOk(id));
      const choice = pool[Math.floor(random() * pool.length)];
      if (choice === undefined) return false;
      gameId = choice;
    }
    const module = this.deps.findGame(gameId);
    if (!module) return false;
    // Besetzte Plätze rücken zusammen, damit beim kleineren Spiel niemand abgeschnitten wird.
    this.lobby.seats = this.lobby.seats.filter((s) => s.kind === 'bot' || s.memberId !== null);
    this.endGame();
    this.applyGame(module);
    this.seatQueued();
    this.broadcastRoom();
    return true;
  }

  private afterInfo(connectionId: string): AfterGameInfo | null {
    const after = this.after;
    if (!after) return null;
    const voters = this.afterVoters();
    const voted = voters.filter((id) => after.votes[id] !== undefined);
    const again = voted.filter((id) => after.votes[id] === 'again').length;
    const memberId = this.connections.get(connectionId);
    const canVote = Boolean(memberId && voters.includes(memberId));
    const candidates = this.afterCandidates(after).map((gameId) => ({ gameId, votes: voted.filter((id) => after.votes[id] === 'other' && after.picks[id] === gameId).length }));
    candidates.push({ gameId: AFTER_RANDOM, votes: voted.filter((id) => after.votes[id] === 'other' && after.picks[id] === AFTER_RANDOM).length });
    const choice = memberId ? after.votes[memberId] : undefined;
    const pick = memberId ? after.picks[memberId] : undefined;
    const proposed = memberId ? after.proposals[memberId] : undefined;
    const you = { ...(choice ? { choice } : {}), ...(pick ? { pick } : {}), ...(proposed ? { proposed } : {}) };
    return { round: after.round, deadline: after.deadline, serverNow: this.deps.now(), voters: voters.length, voted: voted.length, again, other: voted.length - again, candidates, ...(canVote ? { you } : {}), canVote };
  }

  private sendAfter(connectionId: string): void {
    this.deps.send(connectionId, { type: 'afterGame', after: this.afterInfo(connectionId) });
  }

  private broadcastAfter(): void {
    for (const [connection, memberId] of this.connections) if (memberId || this.displays.has(connection)) this.sendAfter(connection);
  }

  // -------------------------------------------------------------------------
  // Zurücknehmen mit Zustimmung

  /** Darf in dieser Partie überhaupt zurückgenommen werden? Nie in Turnierpartien, nie bei Spielen ohne `takeBack`. */
  private takeBackEnabled(): boolean {
    return Boolean(this.game?.takeBack) && !this.match && this.lobby.takeBack !== false && this.phase === 'playing';
  }

  /** Darf dieser Platz jetzt um das Zurücknehmen seines letzten Zuges bitten? */
  private canTakeBack(seat: SeatId): boolean {
    const game = this.game;
    const takeBack = game?.takeBack;
    // Eine angehaltene Partie bleibt angehalten: Die Abstimmung würde sie sonst danach fortsetzen.
    if (!game || !takeBack || !this.takeBackEnabled() || takeBack.pending || game.session.paused) return false;
    if ((takeBack.ownMoves[seat] ?? 0) < (takeBack.nextAllowed[seat] ?? 0)) return false;
    return game.session.canUndoSeat(seat);
  }

  /** Wer abstimmt: alle Plätze mit einem Mitglied außer der bittenden Person. Bots (auch für freigegebene Plätze) stimmen zu. */
  private takeBackVoters(): SeatId[] {
    const game = this.game;
    const pending = game?.takeBack?.pending;
    if (!game || !pending) return [];
    return game.seatMembers.flatMap((memberId, seat) => (memberId !== null && seat !== pending.seat ? [seat] : []));
  }

  private requestTakeBack(seat: SeatId): void {
    const game = this.game!;
    const takeBack = game.takeBack!;
    const log = game.session.log;
    let index = log.length - 1;
    while (index >= 0 && !(log[index]?.actor === seat && log[index]?.cause === 'player')) index--;
    const moves = log.slice(index).filter((entry) => entry.actor !== 'system').length;
    takeBack.nextAllowed[seat] = (takeBack.ownMoves[seat] ?? 0) + TAKE_BACK_GAP;
    takeBack.last = null;
    takeBack.pending = { seat, accepted: [], deadline: this.deps.now() + TAKE_BACK_MS, moves };
    // Während der Abstimmung ruht die Partie: keine Züge, keine Bots, die Uhren stehen.
    this.quietly(() => game.session.pause());
    if (!this.settleTakeBack()) this.broadcastGame([{ type: 'takeBack', status: 'pending', seat }]);
  }

  /** Prüft eine offene Bitte: alle zugestimmt, Frist vorbei oder bittende Person weg. true, wenn sie damit erledigt ist. */
  private settleTakeBack(): boolean {
    const game = this.game;
    const pending = game?.takeBack?.pending;
    if (!game || !pending) return false;
    if (game.session.result || game.seatMembers[pending.seat] === null) {
      game.takeBack!.pending = null;
      this.quietly(() => game.session.resume());
      this.broadcastGame([]);
      return true;
    }
    const voters = this.takeBackVoters();
    if (voters.every((seat) => pending.accepted.includes(seat))) {
      this.finishTakeBack('accepted');
      return true;
    }
    if (this.deps.now() >= pending.deadline) {
      this.finishTakeBack('expired');
      return true;
    }
    return false;
  }

  private finishTakeBack(status: 'accepted' | 'declined' | 'expired', by?: SeatId): void {
    const game = this.game!;
    const takeBack = game.takeBack!;
    const pending = takeBack.pending!;
    takeBack.pending = null;
    takeBack.last = { seat: pending.seat, status, moves: pending.moves, ...(by !== undefined ? { by } : {}) };
    // Noch pausiert zurücknehmen, dann weiter: So beginnt die Uhr der bittenden Person erst jetzt.
    const undone = this.quietly(() => (status === 'accepted' ? game.session.undoSeat(pending.seat) : false));
    this.quietly(() => game.session.resume());
    this.broadcastGame([...(undone ? [{ type: 'undo' }] : []), { type: 'takeBack', status, seat: pending.seat }]);
    this.deps.changed?.();
  }

  private quietly<T>(run: () => T): T {
    this.muted = true;
    try {
      return run();
    } finally {
      this.muted = false;
    }
  }

  /** Was ein Platz über die Bitte ums Zurücknehmen erfährt. */
  private takeBackInfo(): TakeBackInfo | null {
    const takeBack = this.game?.takeBack;
    if (!takeBack) return null;
    const pending = takeBack.pending;
    if (pending) {
      const voters = this.takeBackVoters();
      return { seat: pending.seat, status: 'pending', moves: pending.moves, accepted: [...pending.accepted], waiting: voters.filter((s) => !pending.accepted.includes(s)), deadline: pending.deadline };
    }
    const last = takeBack.last;
    return last ? { seat: last.seat, status: last.status, moves: last.moves, accepted: [], waiting: [], deadline: null, ...(last.by !== undefined ? { by: last.by } : {}) } : null;
  }

  /** Der Platz eines Mitglieds in der laufenden Partie oder null (Zuschauer). */
  private seatOf(memberId: string): SeatId | null {
    const index = this.game?.seatMembers.indexOf(memberId) ?? -1;
    return index >= 0 ? index : null;
  }

  // -------------------------------------------------------------------------
  // Senden

  private memberOf(connectionId: string): Member | undefined {
    const id = this.connections.get(connectionId);
    return id ? this.members.get(id) : undefined;
  }

  private roomMessage(): RoomMessage {
    const members: MemberInfo[] = [...this.members.values()].map((m) => ({
      id: m.id,
      name: m.name,
      avatar: m.avatar,
      ...(m.crest ? { crest: m.crest } : {}),
      ...(m.frame ? { frame: m.frame } : {}),
      ...(m.figure ? { figure: m.figure } : {}),
      connected: m.disconnectedAt === null,
      ...(m.nameFixed ? { nameFixed: true } : {}),
      ...(m.join ? { join: m.join } : {}),
      ...(this.isXrMember(m) ? { xr: true as const } : {}),
      ...(this.isVoiceMember(m) ? { voice: true as const } : {}),
      ...(this.isWorldMember(m) ? { world: true as const } : {}),
      ...(this.voiceMuted.has(m.id) ? { voiceMuted: true as const } : {}),
      ...this.hiddenField(m.id),
    }));
    const series = this.match?.series;
    const match = this.match
      ? { tournament: this.match.config.tournament, label: this.match.config.label, noShow: this.match.noShow !== null, ...(series ? { series: { bestOf: series.bestOf, score: this.seriesScoreBySeat(series), next: series.nextAt, done: series.winner !== undefined } } : {}) }
      : undefined;
    return { type: 'room', code: this.code, phase: this.phase, hostId: this.hostId, members, lobby: { ...this.lobby, options: publicOptions(this.lobbyModule(), this.lobby.options) }, ...(this.displays.size > 0 ? { displays: this.displays.size } : {}), ...(this.startsAt !== null && this.phase === 'lobby' ? { startsAt: this.startsAt } : {}), ...(!this.match && this.isCorrespondence() ? { correspondence: true as const } : {}), ...(match ? { match } : {}), ...(this.voiceOff() ? { voiceOff: this.voiceOff()! } : {}), ...(this.voiceOff() === 'reported' && this.voicePausedUntil !== null ? { voiceOffUntil: this.voicePausedUntil } : {}), ...(this.tavern ? { tavern: true as const } : {}), ...(this.dorf ? { dorf: true as const } : {}), ...(this.partyName !== null ? { partyName: this.partyName } : {}), ...(this.partyCode ? { party: this.partyCode } : {}), ...(this.klassendorf ? { klassendorf: { ...(this.quiet ? { quiet: true as const } : {}), ...(this.villageClosed ? { closed: true as const } : {}) } } : {}), ...(this.klassenstadt ? { klassenstadt: { ...(this.quiet ? { quiet: true as const } : {}) } } : {}), ...(this.tables.size > 0 ? { tables: Object.fromEntries(this.tables) } : {}), ...(this.worldRoom ? { world: true as const } : {}), ...(this.figur ? { figurenzauber: true as const } : {}), ...(this.noOwnTexts && !this.match ? { noOwnTexts: this.noOwnTexts } : {}), ...(this.officialLearnIds().length > 0 ? { officialLearn: this.officialLearnIds() } : {}), ...(this.partyInvitesAllowed ? { partyInvites: true as const } : {}), ...this.worldModeField(), ...(this.worldGen === 3 ? { worldGen: 3 as const } : this.worldFlat ? { worldFlat: true as const } : {}), ...(this.deps.chatFreitext === true && this.classChatAllowed ? { freitext: true as const } : {}), ...(this.knocks.size > 0 ? { knocks: [...this.knocks].map(([id, k]) => ({ id, name: k.name, avatar: k.avatar, ...(k.message.type === 'display' ? { display: true as const } : {}) })) } : {}), ...(this.inviteKey !== null ? { invite: this.inviteKey } : {}) };
  }

  /**
   * Muss ein Neuer anklopfen (#1120)? Nur in privaten Räumen, nicht in Taverne und Turnierpartien; in der Klassenstadt prüft der
   * Adapter die Mitgliedschaft. Wer als Erster kommt, wird Raumleitung; ein Tisch-Bildschirm wartet auch dann auf sie.
   */
  private mustKnock(display = false): boolean {
    return !this.lobby.isPublic && !this.strangers && !this.match && !this.klassenstadt && (display || this.hostId !== null);
  }

  /** Bringt die Anmeldung selbst einen Nachweis mit: Gerät eines Mitglieds, erwartetes Gerät oder gültige Einladung? */
  private hasProof(message: KnockMessage): boolean {
    if (message.token !== undefined && (this.tokens.has(message.token) || this.expected.has(message.token) || message.token === this.reservedHost)) return true;
    return message.invite === this.invite;
  }

  private addKnock(connectionId: string, message: KnockMessage, name: string): void {
    this.dropKnocksOf(connectionId);
    const display = message.type === 'display';
    if (!display) for (const [id, k] of this.knocks) if (k.message.type === 'hello' && k.message.token === message.token) this.knocks.delete(id);
    if (this.knocks.size >= MAX_KNOCKS || (display && [...this.knocks.values()].filter((k) => k.message.type === 'display').length >= MAX_DISPLAY_KNOCKS)) {
      this.deps.send(connectionId, { type: 'knock', state: 'denied' });
      return this.deps.close(connectionId);
    }
    const id = `k${this.nextKnock++}`;
    // Den Party-Nachweis braucht nur der Adapter, er wird nicht aufgehoben.
    const kept: KnockMessage = display ? message : { ...message, party: undefined };
    this.knocks.set(id, { connectionId, message: kept, name, avatar: message.type === 'display' ? '📺' : cleanAvatar(message.avatar), at: this.deps.now() });
    this.deps.send(connectionId, { type: 'knock', state: 'waiting' });
    this.broadcastRoom();
    this.deps.changed?.();
  }

  /** Anklopfende dieser Verbindung vergessen; true, wenn jemand weg ist. */
  private dropKnocksOf(connectionId: string): boolean {
    let dropped = false;
    for (const [id, k] of this.knocks) {
      if (k.connectionId !== connectionId) continue;
      this.knocks.delete(id);
      dropped = true;
    }
    return dropped;
  }

  /** Anklopfen ohne Antwort läuft ab. */
  private expireKnocks(now: number): void {
    let dropped = false;
    for (const [id, k] of this.knocks) {
      if (now < k.at + KNOCK_TTL_MS) continue;
      this.knocks.delete(id);
      this.deps.send(k.connectionId, { type: 'knock', state: 'timeout' });
      this.deps.close(k.connectionId);
      dropped = true;
    }
    if (dropped) this.broadcastRoom();
  }

  /** Begegnungen (#1585): Zustimmung erzwingt die Engine-Zustandsmaschine; alles Ungültige ohne Hinweis auf den anderen. */
  private handleEncounter(member: Member, message: Extract<ClientMessage, { type: 'encounter' }>, deny: () => void): void {
    const now = this.deps.now();
    const peer = this.members.get(message.peer);
    if (!peer || peer.id === member.id || !encounterKind(message.kind)) return deny();
    const hidden = (id: string) => this.moderated() && this.tavernReports.hiddenUntil(id, now) !== null;
    const sendTo = (id: string, out: ServerMessage) => {
      for (const connection of this.members.get(id)?.connections ?? []) this.deps.send(connection, out);
    };
    // Verfallene Anfragen zuerst melden: der Absender erfährt vom Fristablauf.
    const aged = expireEncounters(this.encounters, now);
    this.encounters = aged.state;
    for (const r of aged.expired) sendTo(r.from, { type: 'encounter', event: 'expired', kind: r.kind });
    if (message.op === 'ask') {
      if (hidden(member.id)) return;
      // Ein stummgeschalteter Empfänger bekommt nichts, der Absender merkt keinen Unterschied (Ratenbegrenzung zählt).
      const base = hidden(peer.id) ? blockEncounters(this.encounters, peer.id, member.id) : this.encounters;
      const result = proposeEncounter(base, { from: member.id, to: peer.id, kind: message.kind, nowMs: now });
      this.encounters = { ...result.state, blocked: {} };
      if (result.event.type === 'rejected') return result.event.reason === 'tooFast' ? undefined : deny();
      if (result.event.type === 'requested') sendTo(peer.id, { type: 'encounter', event: 'request', from: member.id, kind: message.kind });
      return;
    }
    // Antwort: `peer` ist der Absender, `member` der Empfänger.
    const found = this.encounters.requests.find((r) => r.from === peer.id && r.to === member.id && r.kind === message.kind);
    if (!found) return deny();
    const result = answerEncounter(this.encounters, { from: peer.id, to: member.id, by: member.id, accept: message.op === 'yes', nowMs: now });
    this.encounters = result.state;
    if (result.event.type === 'started') {
      const { kind, atMs } = result.event.start;
      sendTo(peer.id, { type: 'encounter', event: 'start', from: peer.id, with: member.id, kind, atMs });
      sendTo(member.id, { type: 'encounter', event: 'start', from: peer.id, with: member.id, kind, atMs });
    } else if (result.event.type === 'declined') sendTo(peer.id, { type: 'encounter', event: 'declined', kind: result.event.kind });
    else if (result.event.type === 'rejected') deny();
  }

  private hiddenField(id: string): { hiddenUntil?: number } {
    if (!this.moderated()) return {};
    const until = this.tavernReports.hiddenUntil(id, this.deps.now());
    return until === null ? {} : { hiddenUntil: until };
  }

  /** Spiel mit Leitungsplatz (`GameInfo.hostSeat`): in der Partie das laufende, sonst das gewählte Spiel. */
  private hostSeatGame(): boolean {
    const module = this.phase === 'playing' && this.game ? this.game.module : this.lobbyModule();
    return !this.match && module?.info.hostSeat === true;
  }

  /** Vor dem Start: Die Raumleitung sitzt auf Platz 0, wer dort saß, rückt auf einen freien Platz. */
  private pinHostSeat(): void {
    if (this.match || !this.hostId || !this.lobbyModule()?.info.hostSeat) return;
    const seats = this.lobby.seats;
    const at = seats.findIndex((s) => s.kind === 'human' && s.memberId === this.hostId);
    if (at > 0) [seats[0], seats[at]] = [seats[at]!, seats[0]!];
    else if (at < 0) {
      const displaced = seats[0];
      seats[0] = { kind: 'human', memberId: this.hostId };
      if (displaced?.kind === 'human' && displaced.memberId !== null) this.seatNewcomer(displaced.memberId, displaced.team);
    }
    // Die Leitung gehört zu keinem Team.
    delete seats[0]?.team;
  }

  /** Setzt ein Mitglied auf den ersten freien Platz, notfalls auf einen neuen. */
  private seatNewcomer(memberId: string, team?: number): void {
    const max = Math.min(this.lobbyModule()?.info.players.max ?? 0, MAX_SEATS);
    let index = this.lobby.seats.findIndex((s, i) => i > 0 && s.kind === 'human' && s.memberId === null);
    if (index < 0) {
      if (this.lobby.seats.length >= max) return;
      index = this.lobby.seats.push({ kind: 'human', memberId: null }) - 1;
    }
    this.lobby.seats[index] = { ...this.lobby.seats[index]!, kind: 'human', memberId, ...(team !== undefined ? { team } : {}) };
    this.applyTeams();
  }

  /**
   * „Wer einem Tisch beitritt, sitzt sofort“: nur in der Lobby gewöhnlicher Spielräume mit gewähltem Spiel. Nicht in
   * Turnier- und Serienpartien (feste Plätze), Welten (auch Klassendorf und Klassenstadt), 3D-Runden, Taverne und Dorf.
   * Räume, die eine Party startet, zählen als gewöhnliche Tische: Wer mitkommt, sitzt. Leitungsplatz-Spiele setzen ihre Leute selbst (`seatNewcomer`, `fillOpenSeats`).
   */
  private seatsAtOnce(): boolean {
    return this.phase === 'lobby' && this.lobby.gameId !== null && !this.match && !this.tavern && !this.dorf && !this.worldRoom && !this.hub;
  }

  /** Setzt ein Mitglied ohne Platz auf den ersten freien Platz, außer es steht bewusst. */
  private seatOnFreeSeat(member: Member): void {
    if (member.stoodUp || this.lobby.seats.some((s) => s.kind === 'human' && s.memberId === member.id)) return;
    const seat = this.lobby.seats.find((s) => s.kind === 'human' && s.memberId === null);
    if (seat?.kind !== 'human') return;
    seat.memberId = member.id;
    delete member.join;
    delete member.joinAt;
  }

  private markStoodUp(memberId: string): void {
    const member = this.members.get(memberId);
    if (member) member.stoodUp = true;
  }

  private broadcastRoom(): void {
    if (this.phase !== 'playing') this.pinHostSeat();
    // Wer (auf welchem Weg auch immer) wieder sitzt, steht nicht mehr.
    if (this.phase === 'lobby') for (const seat of this.lobby.seats) if (seat.kind === 'human' && seat.memberId !== null) delete this.members.get(seat.memberId)?.stoodUp;
    this.broadcast(this.roomMessage());
  }

  private broadcast(message: ServerMessage): void {
    for (const [connection, memberId] of this.connections) if (memberId || this.displays.has(connection)) this.deps.send(connection, message);
  }

  /**
   * Schickt allen ihre Sicht. Erst werden alle Nachrichten gebaut, dann gesendet: Lässt sich eine Sicht nicht bauen, geht
   * keine halbe Runde hinaus. In einem abgesicherten Schritt (`gameStep`) wird der Schritt dann zurückgenommen, sonst endet
   * die Partie und der Raum steht wieder in der Lobby.
   */
  private broadcastGame(events: GameEvent[]): void {
    if (!this.game) return;
    const out: [string, GameMessage][] = [];
    // Gleiche Sicht (Platz, Protokollstand, Leitung) wird je Durchlauf nur einmal gebaut.
    const built = new Map<string, GameMessage>();
    try {
      for (const connection of this.connections.keys()) {
        const message = this.gameMessageFor(connection, events, built);
        if (message) out.push([connection, message]);
      }
    } catch (error) {
      if (this.guarding) throw error;
      return this.abandonGame('Sicht', error);
    }
    for (const [connection, message] of out) this.deps.send(connection, message);
  }

  private sendGame(connectionId: string, events: GameEvent[]): void {
    if (!this.game) return;
    let message: GameMessage | null;
    try {
      message = this.gameMessageFor(connectionId, events);
    } catch (error) {
      if (this.guarding) throw error;
      return this.abandonGame('Sicht', error);
    }
    if (message) this.deps.send(connectionId, message);
  }

  private gameMessageFor(connectionId: string, events: GameEvent[], built?: Map<string, GameMessage>): GameMessage | null {
    // Ein Tisch-Bildschirm sieht wie ein Zuschauer nur, was alle sehen.
    const display = this.displays.has(connectionId);
    const member = display ? undefined : this.memberOf(connectionId);
    if (!display && !member) return null;
    const seat = member ? this.seatOf(member.id) : null;
    const hostView = member !== undefined && member.id === this.hostId;
    const protocol = this.protocols.get(connectionId);
    const key = `${seat}|${protocol}|${hostView}`;
    let message = built?.get(key);
    if (!message) {
      message = this.gameMessage(seat, events, protocol, hostView);
      built?.set(key, message);
    }
    return message;
  }

  /** Vermerkt einen Fehler aus dem Regelwerk: nur Raum, Spiel, Stelle und Art des Fehlers, nie Inhalte der Nachricht. */
  private noteError(what: string, error: unknown): void {
    const kind = error instanceof Error ? `${error.name}: ${error.message.slice(0, 120)}` : 'Fehler';
    console.error(`Raum ${logCode(this.code)}, Spiel ${this.game?.module.info.id ?? this.lobby.gameId ?? '-'}, ${what}: ${kind}`);
  }

  /**
   * Die Partie lässt sich nicht fortsetzen (eine Sicht oder ein fälliger Schritt wirft): Sie endet, der Raum steht wieder
   * in der Lobby und bleibt benutzbar.
   */
  private abandonGame(what: string, error: unknown): void {
    this.noteError(what, error);
    if (!this.game) return;
    this.endGame();
    this.seatQueued();
    this.broadcastRoom();
    this.deps.changed?.();
  }

  /** Führt einen Schritt aus, der sich nicht zurücknehmen lässt; wirft er, endet die Partie (`abandonGame`). */
  private orAbandon(what: string, run: () => void): void {
    try {
      run();
    } catch (error) {
      this.abandonGame(what, error);
    }
  }

  /**
   * Führt einen Schritt an der laufenden Partie aus (Zug, Leitungszug, Aufgeben). Wirft das Regelwerk dabei – beim Zug selbst,
   * bei einem Systemzug danach oder beim Bauen einer Sicht –, gilt der Schritt als nicht geschehen: Die Partie steht danach
   * wieder so da wie vorher. Gibt dann `null` zurück.
   */
  private gameStep<T>(what: string, run: () => T): { value: T } | null {
    const game = this.game;
    if (!game) return null;
    const session = game.session;
    const before = {
      session: session.snapshot(),
      sessionVersion: session.version,
      version: this.gameVersion(),
      phase: this.phase,
      after: this.after,
      seatMoved: game.seatMoved ? [...game.seatMoved] : undefined,
      takeBack: game.takeBack ? structuredClone(game.takeBack) : undefined,
      series: this.match?.series ? structuredClone(this.match.series) : undefined,
    };
    const outer = this.guarding;
    this.guarding = true;
    try {
      return { value: run() };
    } catch (error) {
      this.noteError(what, error);
      this.guarding = false;
      this.muted = false;
      // Die Partie wurde inzwischen ersetzt oder beendet: nichts zurückzunehmen.
      if (this.game !== game || game.session !== session) return null;
      // Nichts geschehen (die Regeln haben den Zug gar nicht erst angewandt): Der Stand gilt weiter.
      if (session.version === before.sessionVersion && session.log.length === before.session.log.length) return null;
      try {
        const restored = LocalSession.restore(game.module, before.session, this.sessionDeps(), { resumeClocks: true });
        if (before.takeBack?.pending) restored.pause();
        game.unsubscribe();
        session.dispose();
        game.session = restored;
        // Über allem, was vom verworfenen Stand schon hinausgegangen sein kann.
        game.versionOffset = before.version + 2 - restored.version;
        if (before.seatMoved) game.seatMoved = before.seatMoved;
        if (before.takeBack) game.takeBack = before.takeBack;
        if (this.match?.series && before.series) this.match.series = before.series;
        this.phase = before.phase;
        if (this.after !== before.after) {
          this.after = before.after;
          this.broadcastAfter();
        }
        this.turnSeen = restored.currentSeats();
        game.unsubscribe = restored.subscribe((change) => this.onSessionChange(change));
        this.broadcastRoom();
        this.broadcastGame([]);
        this.deps.changed?.();
      } catch (again) {
        this.abandonGame('Wiederaufbau', again);
      }
      return null;
    } finally {
      this.guarding = outer;
    }
  }

  /** Was ein Platz von der Partie erfährt: nur seine Sicht, seine Züge und gefilterte Ereignisse. */
  private gameMessage(seat: SeatId | null, events: GameEvent[], protocol = PROTOCOL_VERSION, hostView = false): GameMessage {
    const { module, session, seats, time } = this.game!;
    const viewer = seat ?? 'spectator';
    // Der Zugtext nach Zeitablauf (#2212) stammt aus der Sicht des betroffenen Platzes und geht nur an ihn.
    const own = events.map((e) => {
      if (e.type !== 'timeoutMove' || e.seat === seat) return e;
      const { label: _label, ...rest } = e;
      return rest as GameEvent;
    });
    const filtered = module.eventView ? own.map((e) => module.eventView!(e, viewer)).filter((e): e is GameEvent => e !== null) : own;
    const now = this.deps.now();
    const voting = Boolean(this.game!.takeBack?.pending);
    const clocks = seats.map((_, i) => session.clock(i));
    const allMoves = seat !== null && !session.isAway(seat) && !voting && !session.paused ? session.legalMoves(seat) : [];
    // Leiten darf nur die Raumleitung; ihr Tisch-Bildschirm bekommt nichts davon.
    const lead = hostView && !this.strangers && !this.lobby.isPublic && !this.match ? session.leadState() : null;
    const review = session.result ? session.review() : [];
    // Ohne Verratenes (z. B. das richtige Symbol bei „Fix gefunden!“) – auch für Clients mit Protokoll 1 (SRV-B-07):
    // Die Version wählt der Client selbst, sonst ließe sich die Lösung mit `protocol: 1` abholen.
    const legalMoves = module.redactMove ? allMoves.map((m) => module.redactMove!(m)) : allMoves;
    const view = session.view(viewer);
    // Zugtexte nur aus der eigenen Sicht (#335), damit sie nichts Verdecktes verraten.
    const labels = legalMoves.length > 0 ? describeMoves(module, view, legalMoves) : null;
    return {
      type: 'game',
      gameId: module.info.id,
      round: this.game!.round,
      version: this.gameVersion(),
      seats,
      // Geheime Optionen (Lernstoff mit Lösungen, #793) gehen nur verkürzt an die Clients.
      options: publicOptions(module, session.config.options),
      time,
      yourSeat: seat,
      view,
      legalMoves,
      ...(labels ? { moveLabels: labels } : {}),
      ...figureTextsOf(view),
      canResign: seat !== null && session.canResign(seat),
      canTakeBack: seat !== null && this.canTakeBack(seat),
      takeBack: this.takeBackInfo(),
      current: session.currentSeats(),
      away: seats.map((_, i) => i).filter((i) => session.isAway(i)),
      thinking: seats.map((_, i) => i).filter((i) => session.isThinking(i)),
      result: session.result,
      forfeit: session.forfeit,
      // Während der Abstimmung stehen die Uhren; der Browser soll sie nicht weiterzählen.
      clocks: voting ? clocks.map((clock) => ({ ...clock, running: false })) : clocks,
      serverNow: now,
      ...(session.systemDueAt() !== null ? { systemDue: session.systemDueAt()! } : {}),
      events: filtered,
      replay: this.replayFor(session),
      ...(lead ? { lead } : {}),
      ...(session.paused && !voting && !session.result ? { paused: true as const } : {}),
      ...(review.length > 0 ? { review } : {}),
      ...(this.tally ? { tally: seriesTally(this.tally.series, session.result) } : {}),
    };
  }

  /**
   * Nach Partieende dürfen alle im Raum Seed und Zugliste kennen (#99); vorher nie. Geheime Optionen (`redact`, z. B. Lernstoff
   * mit Lösungen) gehen auch dann nicht hinaus (SRV-B-01): Mit verkürzten Optionen ließe sich die Partie nicht nachspielen,
   * deshalb gibt es für solche Partien kein Nachspielen.
   */
  private replayFor(session: LocalSession): ReplayData | null {
    if (!session.result || this.game!.module.info.noReplay) return null;
    const data = session.replayData();
    if (!data || data.log.length > REPLAY_MAX_STEPS) return null;
    if (!sameValue(publicOptions(this.game!.module, data.options), data.options)) return null;
    return data;
  }

  private error(connectionId: string, code: ErrorCode, message: string): void {
    this.deps.send(connectionId, { type: 'error', code, message });
  }

  /**
   * Abweisung einer Nachricht, bevor sie etwas geändert hat (SRV-B-02): `receive` speichert danach
   * nicht. Nur dort verwenden, wo vor der Antwort nichts am Raum verändert wurde.
   */
  private reject(connectionId: string, code: ErrorCode, message: string): void {
    this.rejected = true;
    this.error(connectionId, code, message);
  }

  /** Ist das Mitglied gerade mit mindestens einer Brille da? */
  private isXrMember(member: Member): boolean {
    for (const connection of member.connections) if (this.xrConnections.has(connection)) return true;
    return false;
  }

  private isVoiceMember(member: Member): boolean {
    for (const connection of member.connections) if (this.voiceConnections.has(connection)) return true;
    return false;
  }

  private isWorldMember(member: Member): boolean {
    for (const connection of member.connections) if (this.worldConnections.has(connection)) return true;
    return false;
  }

  /** Darf diese Verbindung direkte Verbindungen aufbauen (Brille, Sprachchat oder Echtzeit-Welt)? */
  private isRtcConnection(connectionId: string): boolean {
    return this.xrConnections.has(connectionId) || this.voiceConnections.has(connectionId) || this.worldConnections.has(connectionId);
  }

  /** Warum der Sprachchat gerade nicht geht – oder null. */
  private voiceOff(): 'public' | 'closed' | 'reported' | 'feature' | null {
    if (this.lobby.isPublic || this.strangers || this.openGroup) return 'public';
    if (this.klassendorf) return 'closed';
    if (this.worldRoom && this.deps.worldVoice !== true) return 'feature';
    if (!this.lobby.voice) return 'closed';
    if (this.worldRoom) return this.voicePausedUntil !== null && this.voicePausedUntil > this.deps.now() ? 'reported' : null;
    return this.voiceReported === this.rounds ? 'reported' : null;
  }

  /** Wer über den Sprachchat entscheidet: die Raumleitung, in der Klassenstadt nur die Klassenleitung (die Raumleitung ist dort, wer zuerst kam). */
  private leadsVoice(member: Member): boolean {
    return this.klassenstadt ? this.classLeads.has(member.token) : member.id === this.hostId;
  }

  private voiceLeadOnly(connectionId: string): void {
    this.error(connectionId, 'notAllowed', this.klassenstadt ? 'Das darf nur die Klassenleitung.' : 'Das darf nur die Tischleitung.');
  }

  /** Nach einem Neustart des Servers: Merkmale einer Verbindung zurückholen (siehe `RoomDeps.flagsChanged`). */
  restoreFlags(connectionId: string, flags: ConnectionFlags): void {
    if (!this.connections.has(connectionId)) return;
    if (flags.xr) this.xrConnections.add(connectionId);
    const memberId = this.connections.get(connectionId);
    if (flags.voice && !this.voiceOff() && !(memberId && this.voiceMuted.has(memberId))) this.voiceConnections.add(connectionId);
    if (flags.world) this.worldConnections.add(connectionId);
    if (flags.bau) this.worldBauConnections.add(connectionId);
  }

  private reportFlags(connectionId: string): void {
    this.deps.flagsChanged?.(connectionId, {
      xr: this.xrConnections.has(connectionId),
      voice: this.voiceConnections.has(connectionId),
      ...(this.worldConnections.has(connectionId) ? { world: true } : {}),
      ...(this.worldBauConnections.has(connectionId) ? { bau: true } : {}),
    });
  }

  /** Sprachchat für alle beenden (Meldung ohne Person, öffentlicher Raum oder von der Raumleitung abgeschaltet). */
  private dropVoice(): void {
    const dropped = [...this.voiceConnections];
    this.voiceConnections.clear();
    for (const connection of dropped) this.reportFlags(connection);
  }

  /**
   * VR-Treffpunkt (#351) und Sprachchat (#352): Der Raum vermittelt nur zwischen Brillen bzw. Geräten
   * im Sprachchat. Er speichert nichts davon, schickt nichts an andere und begrenzt, damit der
   * Gratis-Tarif nicht leidet: Vermittlungen höchstens 120 je Minute und Verbindung, Rückfall-Köpfe
   * höchstens zwei je Sekunde.
   */
  private receiveXr(connectionId: string, message: Extract<ClientMessage, { type: 'xr' | 'rtc' | 'pose' | 'voice' | 'reportVoice' | 'setVoice' | 'releaseVoice' }>): void {
    const memberId = this.connections.get(connectionId);
    const member = memberId ? this.members.get(memberId) : undefined;
    if (!member || this.displays.has(connectionId)) return this.error(connectionId, 'notAllowed', 'Erst anmelden.');
    if (message.type === 'xr' || message.type === 'voice') {
      const set = message.type === 'xr' ? this.xrConnections : this.voiceConnections;
      if (message.type === 'voice' && message.on && this.voiceOff()) {
        const why = this.voiceOff();
        return this.error(connectionId, 'notAllowed', why === 'public' ? 'Sprachchat gibt es nur an privaten Tischen.' : why === 'feature' ? 'Sprache in Welten ist noch nicht freigeschaltet.' : why === 'closed' ? 'Die Tischleitung hat den Sprachchat nicht eingeschaltet.' : this.voicePausedUntil !== null ? `Nach einer Meldung macht der Sprachchat Pause. Er geht in etwa ${Math.max(1, Math.ceil((this.voicePausedUntil - this.deps.now()) / 60_000))} Min. wieder.` : 'Der Sprachchat ist für diese Runde abgeschaltet.');
      }
      if (message.type === 'voice' && message.on && this.voiceMuted.has(member.id)) {
        return this.error(connectionId, 'notAllowed', `Du wurdest gemeldet und bist stumm, bis die ${this.klassenstadt ? 'Klassenleitung' : 'Tischleitung'} dich freigibt.`);
      }
      const before = message.type === 'xr' ? this.isXrMember(member) : this.isVoiceMember(member);
      if (message.on) set.add(connectionId);
      else set.delete(connectionId);
      this.reportFlags(connectionId);
      const after = message.type === 'xr' ? this.isXrMember(member) : this.isVoiceMember(member);
      if (before !== after) this.broadcastRoom();
      return;
    }
    if (message.type === 'setVoice') {
      if (this.klassendorf) return this.error(connectionId, 'notAllowed', 'Im Klassendorf gibt es keinen Sprachchat.');
      // Nur die Raumleitung erlaubt Sprache für ihren privaten Raum (Entscheidung vom 16.11.2026, keine Altersabfrage).
      // In der Klassenstadt entscheidet die Klassenleitung.
      if (!this.leadsVoice(member)) return this.voiceLeadOnly(connectionId);
      if (message.allowed && this.lobby.isPublic) return this.error(connectionId, 'notAllowed', 'Sprachchat gibt es nur an privaten Tischen.');
      if (message.allowed && this.voiceOff() === 'feature') return this.error(connectionId, 'notAllowed', 'Sprache in Welten ist noch nicht freigeschaltet.');
      if ((this.lobby.voice ?? false) === message.allowed) return;
      if (message.allowed) this.lobby.voice = true;
      else {
        delete this.lobby.voice;
        this.dropVoice();
        this.voiceMuted.clear();
      }
      this.broadcastRoom();
      this.deps.changed?.();
      return;
    }
    if (message.type === 'releaseVoice') {
      if (!this.leadsVoice(member)) return this.voiceLeadOnly(connectionId);
      if (message.member === undefined) {
        // Pause nach einer Meldung vorzeitig beenden: nur in der Klassenstadt, sonst läuft sie von selbst ab.
        if (!this.klassenstadt) return this.error(connectionId, 'notAllowed', 'Der Sprachchat geht nach der Pause von selbst wieder.');
        if (this.voicePausedUntil === null) return;
        this.voicePausedUntil = null;
      } else if (!this.voiceMuted.delete(message.member)) return;
      this.broadcastRoom();
      this.deps.changed?.();
      return;
    }
    if (message.type === 'reportVoice' && message.member !== undefined) {
      // Melden trifft nur die gemeldete Person: stumm für alle, bis die Raumleitung sie freigibt. Gespeichert
      // wird nur, wer stumm ist – nicht, wer gemeldet hat, und nichts vom Gesprochenen.
      const target = this.members.get(message.member);
      if (this.voiceOff() || !target || target.id === member.id || !this.isVoiceMember(member) || !this.isVoiceMember(target)) return;
      this.voiceMuted.add(target.id);
      for (const connection of target.connections) if (this.voiceConnections.delete(connection)) this.reportFlags(connection);
      this.broadcastRoom();
      this.deps.changed?.();
      return;
    }
    if (message.type === 'reportVoice') {
      // Wie das Melden einer Person: nur, wer selbst mitspricht.
      if (this.voiceOff() || !this.isVoiceMember(member)) return;
      // Für alle sofort aus: am Spieltisch bis zur nächsten Partie, in Welt-Räumen (ohne Runden) für eine feste Zeit.
      if (this.worldRoom) this.voicePausedUntil = this.deps.now() + VOICE_PAUSE_MS;
      else this.voiceReported = this.rounds;
      this.dropVoice();
      this.broadcastRoom();
      this.deps.changed?.();
      return;
    }
    if (!this.isRtcConnection(connectionId)) return;
    const now = this.deps.now();
    const limits = this.xrLimits.get(connectionId) ?? { pose: 0, rtc: [] };
    this.xrLimits.set(connectionId, limits);
    if (message.type === 'pose') {
      if (!this.xrConnections.has(connectionId) || now - limits.pose < XR_POSE_INTERVAL_MS) return;
      limits.pose = now;
      for (const other of this.members.values()) {
        if (other.id === member.id) continue;
        for (const connection of other.connections) if (this.xrConnections.has(connection)) this.deps.send(connection, { type: 'pose', from: member.id, head: message.head });
      }
      return;
    }
    limits.rtc = limits.rtc.filter((t) => now - t < 60_000);
    if (limits.rtc.length >= XR_RTC_PER_MINUTE) return;
    limits.rtc.push(now);
    const target = this.members.get(message.to);
    if (!target || target.id === member.id) return;
    // Öffentliche Räume und Taverne: nur Umweg-Kandidaten, nie Host-/srflx-Adressen von Kindern (Audit SRV-B-16). Private Räume bleiben unverändert.
    const signal = this.lobby.isPublic || this.strangers ? relayOnlySignal(message.signal) : message.signal;
    if (!signal) return;
    for (const connection of target.connections) if (this.isRtcConnection(connection)) this.deps.send(connection, { type: 'rtc', from: member.id, signal });
  }

  /**
   * Ältere Fassungen würden Öfen (#1802) beim Speichern verlieren. Sobald eine neue Fassung in der Welt dieses Raums war
   * (`worldBauNeu`, mit dem Raum gespeichert), werden ältere zum Neuladen aufgefordert. Vorher bleibt alles wie bisher:
   * Geht der Spieleserver vor der Web-App live, sperrt er niemanden aus.
   */
  private admitWorldBau(connectionId: string, bau: number): boolean {
    const min = this.deps.worldBauMin ?? 1;
    if (min <= 1) return true;
    if (bau < min) {
      if (!this.worldBauNeu) return true;
      this.outdateWorld(connectionId);
      return false;
    }
    this.worldBauConnections.add(connectionId);
    if (!this.worldBauNeu) {
      this.worldBauNeu = true;
      for (const other of [...this.worldConnections]) if (!this.worldBauConnections.has(other)) this.outdateWorld(other);
      this.deps.changed?.();
    }
    return true;
  }

  private outdateWorld(connectionId: string): void {
    this.error(connectionId, 'protocol', 'Bitte die Seite neu laden – es gibt eine neue Version.');
    this.worldConnections.delete(connectionId);
    this.deps.close(connectionId);
  }

  /**
   * Echtzeit-Welten (#1616): Teilnahme anmelden und gedrosselten WebSocket-Rückfall
   * (`worldPose` max. 10 Hz, `worldEvent` max. 10/s) an andere Welten-Teilnehmer weiterreichen.
   */
  private receiveWorld(
    connectionId: string,
    message: Extract<ClientMessage, { type: 'world' | 'worldPose' | 'worldEvent' }>,
  ): void {
    const memberId = this.connections.get(connectionId);
    const member = memberId ? this.members.get(memberId) : undefined;
    if (!member || this.displays.has(connectionId)) return this.error(connectionId, 'notAllowed', 'Erst anmelden.');
    if (message.type === 'world') {
      if (message.on && !this.admitWorldBau(connectionId, message.bau ?? 1)) return;
      const before = this.isWorldMember(member);
      // Auch nach einem Neustart des Servers, bei dem niemand ausdrücklich gegangen ist.
      if (message.on) this.calmEmptyWorld();
      if (message.on) this.worldConnections.add(connectionId);
      else this.worldConnections.delete(connectionId);
      this.reportFlags(connectionId);
      const after = this.isWorldMember(member);
      if (before !== after) this.broadcastRoom();
      // Wer bisher allein war, hat keine Posen gesendet: seine letzte Lage hier ist veraltet (#2251).
      if (!before && after) this.forgetLonelyPosition(member);
      if (before && !after) this.settleModeVote();
      // Sehr volle Welten bleiben friedlich (kein Lasttest): kommt die 33. Person, endet das Überleben.
      if (!before && after && this.worldMode?.mode === 'ueberleben' && this.worldPresent().length > WORLD_MODE_MAX_PRESENT) this.applyWorldMode(freshWorldMode(this.worldMode.pausedUntil));
      if (message.on) {
        this.sendWorldState(connectionId, member);
        this.sendClassChatHistory(connectionId);
        this.sendWorldItems(connectionId);
        this.sendWorldChest(connectionId, member);
        this.sendWorldTrade(connectionId, member);
        this.sendWorldOfen(connectionId, member);
      }
      return;
    }
    if (!this.worldConnections.has(connectionId)) return;
    const now = this.deps.now();
    if (this.moderated() && this.tavernReports.hiddenUntil(member.id, now) !== null) return;
    if (message.type === 'worldEvent') {
      // Genau einmal lesen: Geprüft und verteilt wird danach derselbe, fest geschriebene Text.
      const payload = normalizeWorldEvent(message.payload, this.publicWorld);
      if (payload === null) {
        if (this.deps.worldChecks !== false) return;
      } else if (payload !== message.payload) message = { ...message, payload };
    }
    if (message.type === 'worldEvent' && this.worldRoom && this.answerWorldChunks(connectionId, member, message.payload, now)) return;
    const limits = this.worldLimits.get(member.id) ?? { pose: -WORLD_POSE_INTERVAL_MS, farAt: -WORLD_FAR_POSE_INTERVAL_MS, events: [] };
    this.worldLimits.set(member.id, limits);
    if (message.type === 'worldPose') {
      if (now - limits.pose < WORLD_POSE_INTERVAL_MS) return;
      limits.pose = now;
      if (this.worldRoom && this.deps.worldChecks !== false && !this.worldPoseplausible(member, message.packet, limits, connectionId, now)) return;
      if (this.worldRoom) return this.relayWorldPose(member, message.packet, limits, now);
      for (const other of this.members.values()) {
        if (other.id === member.id) continue;
        for (const connection of other.connections) {
          if (this.worldConnections.has(connection)) {
            this.deps.send(connection, { type: 'worldPose', from: member.id, packet: message.packet });
          }
        }
      }
      return;
    }
    // Greifen zwischen Freunden (#2064): nie in öffentlichen Welten; nur gerichtet, im Umkreis und mit Rate.
    const grab = grabKindOf(message.payload);
    if (grab !== null) {
      if (this.publicWorld || this.tavern || this.dorf || this.deps.worldChecks === false) return;
      if (grab === 'bad' || !this.grabEventOk(message, member.id)) return;
      const take = grab === 'invite' ? socialInviteTake((limits.invites ??= []), now) : socialReplyTake((limits.social ??= []), now);
      if (!take) return;
      if (grab === 'invite' && !inSocialRange(this.worldPositions.get(member.id), this.worldPositions.get(message.to!), GRAB_INVITE_RADIUS)) return;
    }
    const mobKind = worldMobKind(message.payload);
    if (mobKind !== null) return this.handleWorldMobs(member, message, mobKind, limits, now);
    const bauCost = worldBauCost(message.payload);
    if (bauCost > 0) {
      // Bau-Stapel zählen in Blöcken (WA-N): Eimer mit Spitze, füllt sich mit `WORLD_BLOCKS_PER_SECOND`.
      const bucket = (limits.blocks ??= { tokens: WORLD_BLOCKS_BURST, at: now });
      bucket.tokens = Math.min(WORLD_BLOCKS_BURST, bucket.tokens + ((now - bucket.at) / 1000) * WORLD_BLOCKS_PER_SECOND);
      bucket.at = now;
      if (bucket.tokens < bauCost) return;
      bucket.tokens -= bauCost;
    } else {
      limits.events = limits.events.filter((t) => now - t < 1000);
      if (limits.events.length >= WORLD_EVENTS_PER_SECOND) return;
      limits.events.push(now);
    }
    // Klassenchat (#1865): nie als rohes Ereignis weiterreichen; angenommen wird er nur im geschlossenen Welt-Raum.
    if (message.payload.includes('"chat"') && /"type":\s*"chat"/.test(message.payload)) {
      if (this.classChatAllowed && this.deps.worldChecks !== false) this.handleClassChat(member, message, limits, now);
      return;
    }
    // Auch in gewöhnlichen Räumen mit eingeschalteter Welt: Form, Zurücksetzen und Bauen prüfen (SRV-B-19).
    if (!this.worldRoom && this.deps.worldChecks !== false) {
      if (!this.worldEventOk(message, member.id)) return;
    }
    if (this.worldRoom && this.deps.worldChecks !== false) {
      if (!this.worldEventOk(message, member.id)) return;
      // Tiefe Welt (#2230): Wer sie nicht kennt, würde an falschen Stellen bauen oder sie zurücksetzen.
      if (this.worldGen === 3 && worldEventOutdated(message.payload)) return;
      // Felder der anderen sieht man nur in geschlossenen Runden.
      if (this.lobby.isPublic && /"type":"feld"/.test(message.payload)) return;
      // „Ruhe bitte“ (Klassendorf D5 #1906): Schnellsätze, Emotes und Gesten der anderen entfallen, nur die Leitung bleibt hörbar.
      if (this.quiet && !this.quietExempt(member) && (/"type":"(phrase|emote)"/.test(message.payload) || socialKindOf(message.payload))) return;
      if (message.payload.includes('"push"') && /"t":"push"/.test(message.payload)) {
        if (limits.pushAt !== undefined && now - limits.pushAt < WORLD_PUSH_MIN_INTERVAL_MS) return;
        limits.pushAt = now;
      }
      if (/"type":"phrase"/.test(message.payload)) {
        // Schnellsatz: Rate je Absender begrenzen und nur an Nahe verteilen (#1867).
        if (!phraseTake((limits.phrases ??= []), now)) return;
        return this.relayWorldPhrase(member, message.payload);
      }
      const social = socialKindOf(message.payload);
      if (social) {
        // Einladungen schärfer begrenzen als Antworten und nur im Umkreis zulassen (#1870/#1871).
        const take = SOCIAL_INVITE_TYPES.includes(social) ? socialInviteTake((limits.invites ??= []), now) : socialReplyTake((limits.social ??= []), now);
        if (!take) return;
        const radius = socialRadius(social);
        if (radius !== null && message.to !== undefined && !inSocialRange(this.worldPositions.get(member.id), this.worldPositions.get(message.to), radius)) return;
      }
      if (/"type":"welt"/.test(message.payload)) return this.noteDeepWorld(message.payload, member.id);
      this.noteWorldRights(message.payload, member.id);
      this.noteWorldTargets(message.payload, member.id);
      this.noteWorldState(message.payload, now, (payload) => this.deps.send(connectionId, { type: 'worldEvent', from: member.id, payload }));
    }
    if (message.to !== undefined) {
      const target = this.members.get(message.to);
      if (!target || target.id === member.id) return;
      for (const connection of target.connections) {
        if (this.worldConnections.has(connection)) {
          this.deps.send(connection, { type: 'worldEvent', from: member.id, payload: message.payload });
        }
      }
      return;
    }
    this.relayWorldEvent(member, message.payload);
  }

  /**
   * Klötzchen-Wesen (#2230): eigene Eimer, nie in Taverne, Dorf und Tisch-Räumen. Den Stand (`mobs`) schickt nur das Gerät, das die Welt
   * gerade rechnet, an alle oder (gemischt mit direkten Verbindungen) an Einzelne. Treffer (`mobtreffer`) gehen nur an dieses
   * Gerät und nur im Überlebensmodus, ebenso die Übergabe (`mobstand`) nach einem Wechsel der Führung.
   */
  private handleWorldMobs(member: Member, message: Extract<ClientMessage, { type: 'worldEvent' }>, kind: WorldMobKind, limits: { mobs?: Map<string, number[]>; mobHits?: number[] }, now: number): void {
    if (!this.modeAllowed) return;
    const checks = this.deps.worldChecks !== false;
    const host = this.worldHostId();
    if (checks && !worldEventAllowed(message.payload, member.id, host, this.worldAllowGuests, message.to !== undefined)) return;
    const target = message.to === undefined ? undefined : this.members.get(message.to);
    if (message.to !== undefined && (!target || target.id === member.id)) return;
    if (kind === 'mobtreffer') {
      if (checks && (message.to !== host || this.worldMode?.mode !== 'ueberleben')) return;
      const recent = (limits.mobHits = (limits.mobHits ?? []).filter((t) => now - t < 1000));
      if (recent.length >= WORLD_MOB_HITS_PER_SECOND) return;
      recent.push(now);
    } else {
      if (checks && kind === 'mobstand' && message.to !== host) return;
      const buckets = (limits.mobs ??= new Map());
      const key = `${kind}:${message.to ?? ''}`;
      const recent = (buckets.get(key) ?? []).filter((t: number) => now - t < 1000);
      buckets.set(key, recent);
      if (recent.length >= (kind === 'mobs' ? WORLD_MOBS_PER_SECOND : 1)) return;
      recent.push(now);
    }
    if (!target) return this.relayWorldEvent(member, message.payload);
    for (const connection of target.connections) if (this.worldConnections.has(connection)) this.deps.send(connection, { type: 'worldEvent', from: member.id, payload: message.payload });
  }

  /** Form eines Greif-Ereignisses prüfen (gerichtet, Absender, feste Felder). */
  private grabEventOk(message: Extract<ClientMessage, { type: 'worldEvent' }>, senderId: string): boolean {
    try {
      const wire = JSON.parse(message.payload) as { p?: Record<string, unknown> } | null;
      return !!wire?.p && grabEventValid(wire.p, senderId, message.to !== undefined && message.to === wire.p.to);
    } catch {
      return false;
    }
  }

  /** Öffentliche Welt (Dorf, Taverne, offene Runde): hier kennt der Raum keinen gemeinsamen Kreis und Dritte dürfen spät mitnehmen. */
  private get publicWorld(): boolean {
    return this.lobby.isPublic || this.strangers || this.tableRoom;
  }

  /** Öffentliche Welt ohne Leitung: Zurücksetzen, Baurecht und Sprungziele sind für alle zu. Rundenspiele dürfen weiter neue Runden beginnen. */
  private get worldLeaderless(): boolean {
    return this.publicWorld && (this.strangers || this.hub === null || !ROUND_HUBS.has(this.hub));
  }

  /**
   * Wer Welt-Ereignisse der Leitung senden darf. Unter Fremden niemand. In einer selbst geöffneten öffentlichen Welt rechnet das
   * Gerät der Raumleitung weiter Kisten und Tiere; Rechte hat es damit keine (`worldLeaderless`).
   */
  private get worldLeader(): string | null {
    return this.strangers ? NO_WORLD_LEADER : this.hostId;
  }

  /** Welt-Ereignis prüfen, mit den Regeln dieses Raums. Unter Fremden gilt ein früher gesetztes Baurecht nicht mehr. */
  private worldEventOk(message: Extract<ClientMessage, { type: 'worldEvent' }>, senderId: string): boolean {
    return worldEventAllowed(message.payload, senderId, this.worldLeader, this.worldAllowGuests || this.strangers, message.to !== undefined, this.worldLeaderless);
  }

  /** Spielmodus und Klötzchen-Wesen (#2230): hier erlaubt? */
  private get modeAllowed(): boolean {
    return worldModeAllowed({ isPublic: this.lobby.isPublic, strangers: this.strangers || this.tableRoom });
  }

  /** Kreis eines Mitglieds: im privaten Raum der ganze Raum, sonst der gemeldete (Party, Klasse, Freunde) oder keiner. */
  private circleOf(memberId: string): string | null {
    return this.publicWorld ? (this.worldCircles.get(memberId) ?? null) : 'raum';
  }

  /** Der Adapter oder die Party-Anbindung ordnet ein Mitglied einem Kreis zu (`null` = keiner). Ohne Wirkung in privaten Räumen. */
  setWorldCircle(memberId: string, group: string | null): void {
    if (group === null) this.worldCircles.delete(memberId);
    else this.worldCircles.set(memberId, group.slice(0, 48));
  }


  /** Kreiskiste nur in geschlossenen Welt-Räumen (privater Raum, Party, Klasse): nie öffentlich, nie im Dorf. */
  private get chestAllowed(): boolean {
    return this.worldRoom && this.deps.worldChest !== false && !this.publicWorld;
  }

  private chestWho(member: Member): ChestWho {
    return { id: member.id, name: member.name.slice(0, 40), host: member.id === this.hostId, joinedAt: member.joinedAt };
  }

  private chestView(member: Member, now: number): ChestView {
    const c = this.worldChest;
    return { slots: c.slots.map((s) => (s ? { ...s } : null)), config: { ...c.config }, roles: Object.fromEntries(c.roles), log: c.log.map((l) => ({ ...l })), you: c.rightsOf(this.chestWho(member), now) };
  }

  /** Anwesende Welten-Teilnehmer (für das Aufteilen und die Verteilung des Standes). */
  private chestPresent(): Member[] {
    return [...this.members.values()].filter((m) => this.isWorldMember(m));
  }

  private sendWorldChest(connectionId: string, member: Member): void {
    if (!this.chestAllowed) return;
    const now = this.deps.now();
    const grants = this.worldChest.pendingGrants(member.id);
    this.deps.send(connectionId, { type: 'worldChest', now, view: this.chestView(member, now), ...(grants.length > 0 ? { grants } : {}) });
  }

  /** Neuer Stand an alle Anwesenden, je mit den eigenen Rechten. */
  private broadcastChest(): void {
    if (!this.chestAllowed) return;
    const now = this.deps.now();
    for (const m of this.members.values()) {
      const view = this.chestView(m, now);
      for (const connection of m.connections) if (this.worldConnections.has(connection)) this.deps.send(connection, { type: 'worldChest', now, view });
    }
  }

  /**
   * Kreiskiste (#2040): jeder Schritt wird hier gebucht, nie im Client. Wer nicht (mehr) Mitglied und in der Welt ist, kommt nicht
   * heran (die Prüfung steht vor jedem Schritt, ein Entfernter verliert den Zugriff sofort).
   */
  private receiveWorldChest(connectionId: string, message: Extract<ClientMessage, { type: 'worldChest' }>): void {
    const memberId = this.connections.get(connectionId);
    const member = memberId ? this.members.get(memberId) : undefined;
    if (!member || this.displays.has(connectionId)) return this.error(connectionId, 'notAllowed', 'Erst anmelden.');
    if (!this.chestAllowed || !this.worldConnections.has(connectionId)) return;
    const now = this.deps.now();
    if (this.moderated() && this.tavernReports.hiddenUntil(member.id, now) !== null) return;
    const limits = this.worldLimits.get(member.id) ?? { pose: -WORLD_POSE_INTERVAL_MS, farAt: -WORLD_FAR_POSE_INTERVAL_MS, events: [] };
    this.worldLimits.set(member.id, limits);
    const a = message.action;
    if (a.act === 'ack') {
      this.worldChest.ackGrant(member.id, a.grant);
      this.deps.changed?.();
      return;
    }
    const events = (limits.events = limits.events.filter((t) => now - t < 1000));
    if (events.length >= WORLD_EVENTS_PER_SECOND) {
      this.deps.send(connectionId, { type: 'worldChest', now, result: { op: message.op, ok: false, act: a.act, why: 'tooFast' } });
      return;
    }
    events.push(now);
    if (a.act === 'sync') return this.sendWorldChest(connectionId, member);
    const present = this.chestPresent();
    const { result, changed, grants } = this.worldChest.act(message.op, this.chestWho(member), a as ChestAction, now, present.map((m) => ({ id: m.id, name: m.name })), (id) => this.members.has(id));
    this.deps.send(connectionId, { type: 'worldChest', now, result });
    for (const g of grants) {
      const target = this.members.get(g.memberId);
      if (!target) continue;
      for (const connection of target.connections) if (this.worldConnections.has(connection)) this.deps.send(connection, { type: 'worldChest', now, grants: [g.grant] });
    }
    if (changed) {
      this.deps.changed?.();
      this.broadcastChest();
    }
  }

  /** Öfen und Werkbankstufen gibt es in jedem Welt-Raum, der seinen Stand führt. */
  private get ofenAllowed(): boolean {
    return this.worldRoom && this.deps.worldState !== false;
  }

  private sendWorldOfen(connectionId: string, member: Member): void {
    if (!this.ofenAllowed) return;
    const grants = this.worldOfen.pendingGrants(member.id);
    this.deps.send(connectionId, { type: 'worldOfen', view: this.worldOfen.view(this.deps.now()), ...(grants.length > 0 ? { grants } : {}) });
  }

  private broadcastOfen(): void {
    if (!this.ofenAllowed) return;
    const view = this.worldOfen.view(this.deps.now());
    for (const m of this.members.values()) for (const connection of m.connections) if (this.worldConnections.has(connection)) this.deps.send(connection, { type: 'worldOfen', view });
  }

  /** Öfen und Werkbankstufen (#1802): jeder Vorgang wird hier mit der Uhr des Servers gebucht. */
  private receiveWorldOfen(connectionId: string, message: Extract<ClientMessage, { type: 'worldOfen' }>): void {
    const memberId = this.connections.get(connectionId);
    const member = memberId ? this.members.get(memberId) : undefined;
    if (!member || this.displays.has(connectionId)) return this.error(connectionId, 'notAllowed', 'Erst anmelden.');
    if (!this.ofenAllowed || !this.worldConnections.has(connectionId)) return;
    const now = this.deps.now();
    if (this.moderated() && this.tavernReports.hiddenUntil(member.id, now) !== null) return;
    const a = message.action;
    if (a.act === 'ack') {
      if (this.worldOfen.ackGrant(member.id, a.grant)) this.deps.changed?.();
      return;
    }
    const limits = this.worldLimits.get(member.id) ?? { pose: -WORLD_POSE_INTERVAL_MS, farAt: -WORLD_FAR_POSE_INTERVAL_MS, events: [] };
    this.worldLimits.set(member.id, limits);
    const events = (limits.events = limits.events.filter((t) => now - t < 1000));
    const refuse = (why: 'tooFast' | 'forbidden' | 'seeded') => this.deps.send(connectionId, { type: 'worldOfen', result: { op: message.op, ok: false, why } });
    if (events.length >= WORLD_EVENTS_PER_SECOND) return refuse('tooFast');
    events.push(now);
    if (a.act === 'sync') return this.sendWorldOfen(connectionId, member);
    const host = member.id === this.hostId;
    if (a.act === 'seed') {
      if (!host || !this.worldOfen.seed(a.oefen, a.werkbaenke, now)) return refuse('seeded');
      this.deps.changed?.();
      return this.broadcastOfen();
    }
    // Unter Fremden gilt ein früher gesetztes Baurecht nicht mehr (wie bei den Welt-Ereignissen).
    if (!host && !this.worldAllowGuests && !this.strangers) return refuse('forbidden');
    const { result, changed, grant } = this.worldOfen.act(member.id, message.op, a, now);
    this.deps.send(connectionId, { type: 'worldOfen', result, ...(grant ? { grants: [grant] } : {}) });
    if (changed) {
      this.deps.changed?.();
      this.broadcastOfen();
    }
  }

  /** Tauschfenster nur in geschlossenen Welt-Räumen und nur mit Schalter (nie öffentlich, nie im Dorf). */
  private get tradeAllowed(): boolean {
    return this.worldRoom && this.deps.worldTrade === true && !this.publicWorld;
  }

  private sendToWorldConnections(memberId: string, message: ServerMessage): void {
    const m = this.members.get(memberId);
    if (!m) return;
    for (const connection of m.connections) if (this.worldConnections.has(connection)) this.deps.send(connection, message);
  }

  private sendWorldTrade(connectionId: string, member: Member): void {
    if (!this.tradeAllowed) return;
    const now = this.deps.now();
    this.applyTradeEnd(this.worldTrade.expire(now));
    const grants = this.worldTrade.pendingGrants(member.id);
    this.deps.send(connectionId, { type: 'worldTrade', now, view: this.worldTrade.viewFor(member.id, now), ...(grants.length > 0 ? { grants } : {}) });
  }

  /** Neuer Stand und neue Anteile an die betroffenen Mitglieder. */
  private applyTradeEnd(out: { touched: string[]; grants: { memberId: string; grant: import('./worldChest').ChestGrant }[] }): void {
    if (out.touched.length === 0 && out.grants.length === 0) return;
    const now = this.deps.now();
    this.deps.changed?.();
    const ids = new Set([...out.touched, ...out.grants.map((g) => g.memberId)]);
    for (const id of ids) {
      const grants = out.grants.filter((g) => g.memberId === id).map((g) => g.grant);
      this.sendToWorldConnections(id, { type: 'worldTrade', now, view: this.worldTrade.viewFor(id, now), ...(grants.length > 0 ? { grants } : {}) });
    }
  }

  /** Wer sich im laufenden Tausch zu weit vom Partner entfernt, bricht ihn ab (alles geht zurück). */
  private tradeStayCheck(memberId: string): void {
    if (!this.tradeAllowed || this.worldTrade.open === 0) return;
    const partner = this.worldTrade.partnerOf(memberId);
    if (!partner) return;
    const d = this.distanceBetween(memberId, partner);
    if (d !== null && d > TRADE_STAY_RADIUS) this.applyTradeEnd(this.worldTrade.abort(memberId, this.deps.now()));
  }

  private distanceBetween(a: string, b: string): number | null {
    const pa = this.worldPositions.get(a);
    const pb = this.worldPositions.get(b);
    return pa && pb ? Math.hypot(pa[0] - pb[0], pa[1] - pb[1]) : null;
  }

  /**
   * Tauschfenster (#2041): jeder Schritt wird hier gebucht, nie im Client. Nur im geschlossenen Raum, nur mit Schalter, nur für
   * Mitglieder in der Welt, die nicht gemeldet und ausgeblendet sind; Ratenbegrenzung wie bei der Kreiskiste.
   */
  private receiveWorldTrade(connectionId: string, message: Extract<ClientMessage, { type: 'worldTrade' }>): void {
    const memberId = this.connections.get(connectionId);
    const member = memberId ? this.members.get(memberId) : undefined;
    if (!member || this.displays.has(connectionId)) return this.error(connectionId, 'notAllowed', 'Erst anmelden.');
    if (!this.worldConnections.has(connectionId)) return;
    const now = this.deps.now();
    const a = message.action;
    if (!this.tradeAllowed) {
      // Aus oder öffentlich: sagt es dem Absender und tut nichts (ein Anteil gibt es dann ohnehin nicht).
      if (a.act !== 'ack' && a.act !== 'sync') this.deps.send(connectionId, { type: 'worldTrade', now, result: { op: message.op, ok: false, act: a.act, why: 'off' } });
      return;
    }
    if (this.moderated() && this.tavernReports.hiddenUntil(member.id, now) !== null) return;
    const limits = this.worldLimits.get(member.id) ?? { pose: -WORLD_POSE_INTERVAL_MS, farAt: -WORLD_FAR_POSE_INTERVAL_MS, events: [] };
    this.worldLimits.set(member.id, limits);
    if (a.act === 'ack') {
      this.worldTrade.ackGrant(member.id, a.grant);
      this.deps.changed?.();
      return;
    }
    const events = (limits.events = limits.events.filter((t) => now - t < 1000));
    if (events.length >= WORLD_EVENTS_PER_SECOND) {
      this.deps.send(connectionId, { type: 'worldTrade', now, result: { op: message.op, ok: false, act: a.act, why: 'tooFast' } });
      return;
    }
    events.push(now);
    if (a.act === 'sync') return this.sendWorldTrade(connectionId, member);
    const ctx: TradeContext = {
      now,
      present: (id) => {
        const other = this.members.get(id);
        return !!other && this.isWorldMember(other) && !(this.moderated() && this.tavernReports.hiddenUntil(id, now) !== null);
      },
      nameOf: (id) => (this.members.get(id)?.name ?? '').slice(0, 40),
      distance: (x, y) => this.distanceBetween(x, y),
    };
    const out = this.worldTrade.act(message.op, { id: member.id, name: member.name.slice(0, 40) }, a as TradeAction, ctx);
    this.deps.send(connectionId, { type: 'worldTrade', now, result: out.result });
    this.applyTradeEnd({ touched: out.touched, grants: out.grants });
  }

  /** Liegende Gegenstände in Teilen an einen Teilnehmer schicken (Anfangsstand beim Eintritt in die Welt). */
  private sendWorldItems(connectionId: string): void {
    if (!this.worldRoom || this.deps.worldItems === false) return;
    const now = this.deps.now();
    this.sendItemsGone(this.worldItems.expire(now));
    const all = this.worldItems.list();
    if (all.length === 0) return;
    for (let i = 0; i < all.length; i += 40) {
      this.deps.send(connectionId, { type: 'worldItems', now, ...(i === 0 ? { full: true as const } : {}), appear: all.slice(i, i + 40) });
    }
  }

  private broadcastItems(message: { appear?: WorldItem[]; gone?: WorldItemGone[] }): void {
    if ((message.appear?.length ?? 0) === 0 && (message.gone?.length ?? 0) === 0) return;
    const now = this.deps.now();
    for (const other of this.members.values()) {
      for (const connection of other.connections) {
        if (this.worldConnections.has(connection)) this.deps.send(connection, { type: 'worldItems', now, ...message });
      }
    }
  }

  private sendItemsGone(gone: WorldItemGone[]): void {
    this.broadcastItems({ gone });
  }

  /**
   * Weltgegenstände (#2038): Beute melden und aufheben. Nur in Welt-Räumen, nur für Welten-Teilnehmer. Der Server setzt Erbeuter
   * und Kreis, prüft Form, Rate und Entfernung zur zuletzt gemeldeten Pose und bucht jeden Schritt selbst.
   */
  private receiveWorldItem(connectionId: string, message: Extract<ClientMessage, { type: 'worldItemSpawn' | 'worldItemPickup' }>): void {
    const memberId = this.connections.get(connectionId);
    const member = memberId ? this.members.get(memberId) : undefined;
    if (!member || this.displays.has(connectionId)) return this.error(connectionId, 'notAllowed', 'Erst anmelden.');
    if (!this.worldRoom || this.deps.worldItems === false || !this.worldConnections.has(connectionId)) return;
    const now = this.deps.now();
    if (this.moderated() && this.tavernReports.hiddenUntil(member.id, now) !== null) return;
    const limits = this.worldLimits.get(member.id) ?? { pose: -WORLD_POSE_INTERVAL_MS, farAt: -WORLD_FAR_POSE_INTERVAL_MS, events: [] };
    this.worldLimits.set(member.id, limits);
    const here = this.worldPositions.get(member.id);
    const near = (pos: readonly number[], radius: number) => !!here && (here[0] - pos[0]) ** 2 + (here[1] - pos[2]) ** 2 <= radius ** 2;
    if (message.type === 'worldItemSpawn') {
      // Eimer: Spitze 12 Gegenstände, 2 je Sekunde nachfüllend.
      const bucket = (limits.itemSpawns ??= { tokens: WORLD_ITEM_SPAWN_BURST, at: now });
      bucket.tokens = Math.min(WORLD_ITEM_SPAWN_BURST, bucket.tokens + ((now - bucket.at) / 1000) * WORLD_ITEM_SPAWNS_PER_SECOND);
      bucket.at = now;
      const group = this.circleOf(member.id);
      const appear: WorldItem[] = [];
      const gone: WorldItemGone[] = [];
      for (const it of message.items) {
        if (bucket.tokens < 1) break;
        // Selbst Abgelegtes gibt es nicht in öffentlichen Welten (Dorf: nur Abbau und Fund); die Lage muss beim Absender liegen.
        if (it.src === 'drop' && this.publicWorld) continue;
        if (!near(it.pos, WORLD_ITEM_SPAWN_RADIUS)) continue;
        bucket.tokens -= 1;
        const change = this.worldItems.spawn({ item: it.item, count: it.count, pos: it.pos, ownerId: member.id, ownerGroup: group, src: it.src }, now);
        appear.push(change.entry);
        gone.push(...change.gone);
      }
      // Ein verschmolzener Stapel taucht mehrfach auf: nur der letzte Stand zählt.
      const last = new Map(appear.map((e) => [e.id, e]));
      this.broadcastItems({ appear: [...last.values()], gone: gone.filter((g) => !last.has(g.id)) });
      return;
    }
    const events = (limits.events = limits.events.filter((t) => now - t < 1000));
    if (events.length >= WORLD_EVENTS_PER_SECOND) {
      this.deps.send(connectionId, { type: 'worldItems', now, result: this.worldItems.reject({ op: message.op, memberId: member.id, id: message.id }, 'tooFast') });
      return;
    }
    events.push(now);
    const item = this.worldItems.get(message.id);
    if (item && !near(item.pos, WORLD_ITEM_PICKUP_RADIUS)) {
      this.deps.send(connectionId, { type: 'worldItems', now, result: this.worldItems.reject({ op: message.op, memberId: member.id, id: message.id }, 'far') });
      return;
    }
    const { result, gone } = this.worldItems.pickup({ op: message.op, memberId: member.id, id: message.id, group: this.circleOf(member.id), publicWorld: this.publicWorld }, now);
    this.broadcastItems({ gone });
    this.deps.send(connectionId, { type: 'worldItems', now, result });
  }

  /**
   * Klassenchat (#1865): prüft Form und Absender, die Rate und den Ruhemodus der Klasse, baut den Eintrag selbst
   * (Name und Zeit vom Server), merkt ihn im Verlauf und schickt ihn an alle Welten-Teilnehmer des Raums (kein Radius).
   * Wer gemeldet und ausgeblendet ist, wurde schon oben abgewiesen.
   */
  private handleClassChat(member: Member, message: Extract<ClientMessage, { type: 'worldEvent' }>, limits: { chat?: number[] }, now: number): void {
    if (this.quiet && !this.quietExempt(member)) return;
    if (!worldEventAllowed(message.payload, member.id, this.hostId, this.worldAllowGuests, message.to !== undefined)) return;
    let ev: { id?: unknown; sym?: unknown; txt?: unknown } | undefined;
    try {
      ev = (JSON.parse(message.payload) as { p?: typeof ev }).p;
    } catch {
      return;
    }
    if (!ev) return;
    let entry: ClassChatEntry;
    if (ev.txt !== undefined) {
      // Freitext: nur mit Schalter und nur in der Klassenstadt; Prüfung (Länge, Links, Kontaktdaten, Schimpfwörter) hier, nicht beim Absender.
      if (this.deps.chatFreitext !== true) return;
      const checked = checkChatText(ev.txt);
      if (!checked.ok) return;
      if (!chatTake((limits.chat ??= []), now)) return;
      entry = { from: member.id, name: member.name, id: '', txt: checked.text, at: now };
    } else {
      if (typeof ev.id !== 'string') return;
      if (!chatTake((limits.chat ??= []), now)) return;
      entry = { from: member.id, name: member.name, id: ev.id, ...(typeof ev.sym === 'string' ? { sym: ev.sym } : {}), at: now };
    }
    pushChatEntry(this.classChatLog, entry);
    for (const other of this.members.values()) {
      for (const connection of other.connections) {
        if (this.worldConnections.has(connection)) this.deps.send(connection, { type: 'classChat', entries: [entry] });
      }
    }
  }

  /** Verlauf des Klassenchats für jemanden, der gerade in die Welt kommt (ohne Nachrichten gemeldeter Personen). */
  private sendClassChatHistory(connectionId: string): void {
    if (!this.classChatAllowed || this.classChatLog.length === 0) return;
    const now = this.deps.now();
    const entries = this.classChatLog.filter((e) => this.tavernReports.hiddenUntil(e.from, now) === null && (e.txt === undefined || now - e.at < CHAT_TEXT_KEEP_MS)).slice(-CHAT_HISTORY_MAX);
    if (entries.length > 0) this.deps.send(connectionId, { type: 'classChat', entries, history: true });
  }

  /** Ein Welt-Ereignis an alle anderen in der Welt. */
  private relayWorldEvent(from: Member, payload: string): void {
    for (const other of this.members.values()) {
      if (other.id === from.id) continue;
      for (const connection of other.connections) if (this.worldConnections.has(connection)) this.deps.send(connection, { type: 'worldEvent', from: from.id, payload });
    }
  }

  /** Schnellsatz (#1867): nur an Mitglieder im Umkreis `PHRASE_RADIUS` (ohne bekannte Lage: an alle). */
  private relayWorldPhrase(from: Member, payload: string): void {
    const here = this.worldPositions.get(from.id);
    for (const other of this.members.values()) {
      if (other.id === from.id) continue;
      const there = this.worldPositions.get(other.id);
      if (here && there && (here[0] - there[0]) ** 2 + (here[1] - there[1]) ** 2 > PHRASE_RADIUS ** 2) continue;
      for (const connection of other.connections) {
        if (this.worldConnections.has(connection)) {
          this.deps.send(connection, { type: 'worldEvent', from: from.id, payload });
        }
      }
    }
  }

  /**
   * Welt-Räume (#1764, M5): prüft Höchsttempo und Sprünge der Pose gegen die letzte gültige. Bei einem Verstoß wird die
   * Pose nicht weitergereicht; der Absender bekommt ein Zurücksetz-Ereignis (`{k:'c', p:[x,y,z]}`, nur der Server
   * sendet es) mit der letzten gültigen Lage. Unlesbare Pakete bleiben unberührt (wie bisher).
   */
  private worldPoseplausible(member: Member, packet: string, limits: { motion?: WorldMotionTracker }, connectionId: string, now: number): boolean {
    const motion = worldPoseMotion(packet);
    if (!motion) return false; // unlesbar oder zu kurz: verwerfen (SRV-B-13)
    const tracker = (limits.motion ??= new WorldMotionTracker());
    // Feste Reiseziele der Stadt gelten nur, solange die Raumleitung keine eigenen Ziele gemeldet hat (andere Welten).
    const travel = this.worldTargets.length === 0 ? MUTSCHELBACH_TRAVEL_TARGETS : [];
    const flights = this.worldTargets.length === 0 ? MUTSCHELBACH_FLIGHT_PATHS : [];
    const verdict = tracker.check(motion.pos, motion.flags, now, this.worldTargets, travel, flights);
    if (verdict.ok) return true;
    if (verdict.restore) {
      this.deps.send(connectionId, { type: 'worldEvent', from: member.id, payload: JSON.stringify({ k: 'c', p: verdict.restore.map((n) => Math.round(n * 1000) / 1000) }) });
    }
    return false;
  }

  /** Kommt ein zweites Mitglied in die Welt, gilt die nächste Pose des bisher einzigen als neuer Ausgangspunkt (#2251). */
  private forgetLonelyPosition(joined: Member): void {
    const others = [...this.members.values()].filter((m) => m.id !== joined.id && this.isWorldMember(m));
    if (others.length === 1) this.worldLimits.get(others[0]!.id)?.motion?.forgetPosition();
  }

  /** Hält Block-Änderungen und Startwert der Welt im Raum fest (#1672); gespeichert höchstens alle `WORLD_STATE_SAVE_MS`. */
  private noteDeepWorld(payload: string, senderId: string): void {
    // Raum aus der eigenen tiefen Welt heraus (#2230): Ohne `reset` erführe der Raum die Version sonst nie, und wer später kommt,
    // finge flach an. Nur die Raumleitung, nur solange nichts anderes festliegt; weitergereicht wird es nicht.
    if (this.deps.worldState === false || senderId !== this.worldLeader || this.worldGen !== null || this.worldSeed !== null || this.worldFlat) return;
    let p: { gen?: unknown; seed?: unknown } | undefined;
    try {
      p = (JSON.parse(payload) as { p?: typeof p } | null)?.p;
    } catch {
      return;
    }
    if (p?.gen !== 3 || typeof p.seed !== 'string' || p.seed.length === 0 || p.seed.length > WORLD_LEAD_TEXT_MAX) return;
    this.worldGen = 3;
    this.worldSeed = p.seed;
    this.broadcastRoom();
    this.deps.changed?.();
  }

  private noteWorldState(payload: string, now: number, notify?: (payload: string) => void): void {
    if (this.deps.worldState === false || !payload.includes('"e"')) return;
    let p: { type?: unknown; seed?: unknown; gen?: unknown; delta?: unknown; deltas?: unknown; pos?: unknown; sync?: unknown } | undefined;
    try {
      const wire = JSON.parse(payload) as { k?: unknown; p?: typeof p };
      p = wire.k === 'e' ? wire.p : undefined;
    } catch {
      return;
    }
    if (!p) return;
    if (p.type === 'reset' && typeof p.seed === 'string') {
      this.worldSeed = p.seed;
      const deepBefore = this.worldGen === 3;
      const flatBefore = this.worldFlat;
      this.worldGen = worldGenOf(p.gen);
      this.worldFlat = this.worldGen !== 3;
      if (deepBefore !== (this.worldGen === 3) || flatBefore !== this.worldFlat) this.broadcastRoom();
      // Jede neue Welt startet friedlich (#2230).
      this.applyWorldMode(this.worldMode && freshWorldMode(this.worldMode.pausedUntil));
      // Neue Welt: besuchte Orte und letzte Lage gelten nicht mehr (SRV-B-13).
      for (const limits of this.worldLimits.values()) limits.motion?.reset();
      this.worldTargets = [];
      this.worldChunks.clear();
      this.worldKisten.clear();
      this.worldOfen.reset();
      this.broadcastOfen();
      this.sendItemsGone(this.worldItems.clear());
    } else if (p.type === 'kiste' && p.pos !== undefined) {
      // Kiste als Block (#1843): den bestätigten Stand der Raumleitung festhalten (leer = Eintrag entfällt).
      const key = worldKistePos(p.pos);
      const c = worldKisteContainer((p.sync as { state?: unknown } | null)?.state);
      if (key === null || !c) return;
      if (c.slots.every((s) => s === null)) this.worldKisten.delete(key);
      else if (this.worldKisten.has(key) || this.worldKisten.size < WORLD_KISTEN_MAX) this.worldKisten.set(key, c);
      else return;
    } else if ((p.type === 'delta' && Array.isArray(p.delta)) || (p.type === 'bau' && Array.isArray(p.deltas))) {
      // Je Chunk festhalten (WA-I1): kein stilles Verwerfen; über `WORLD_CHUNKS_MAX` hinaus ein ruhiger Hinweis.
      if (this.worldGen !== 3 && !this.worldFlat && worldEventOutdated(payload)) {
        this.worldFlat = true;
        this.broadcastRoom();
      }
      const notice = this.worldChunks.apply(p.type === 'bau' ? (p.deltas as number[][]) : [p.delta as number[]]);
      if (notice) notify?.(worldChunkNoticePayload(notice));
    } else if (p.type !== 'setRights') return;
    if (now - this.worldSavedAt >= WORLD_STATE_SAVE_MS) {
      this.worldSavedAt = now;
      this.deps.changed?.();
    }
  }

  /**
   * Schickt einem, der gerade in die Welt kommt, ihren Stand im Namen der Raumleitung (#1672) – aber nur,
   * wenn die Raumleitung selbst gerade nicht da ist; sonst antwortet sie wie bisher.
   */
  private sendWorldState(connectionId: string, member: Member): void {
    if (!this.worldRoom || this.deps.worldState === false || this.deps.worldChecks === false) return;
    const hostId = this.hostId;
    if (!hostId || hostId === member.id) return;
    const host = this.members.get(hostId);
    if (host && [...host.connections].some((c) => this.worldConnections.has(c))) return;
    if (this.worldSeed === null && this.worldChunks.size === 0 && this.worldKisten.size === 0 && this.worldAllowGuests) return;
    let seq = 1;
    const send = (p: Record<string, unknown>) =>
      this.deps.send(connectionId, { type: 'worldEvent', from: hostId, payload: JSON.stringify({ k: 'e', s: seq++, p }) });
    // Landschaften (3.F): mit Generator-Version und Blockformat 3, damit ältere Stände neu laden statt abzuweichen.
    if (this.worldSeed !== null) send({ type: 'reset', seed: this.worldSeed, by: hostId, ...(this.worldGen === 3 ? { gen: 3, v: 5 } : this.worldGen === 2 ? { gen: 2, v: 3 } : {}) });
    if (!this.worldAllowGuests && !this.strangers) send({ type: 'setRights', allowGuestsBuild: false, by: hostId });
    // Alte Stapel für Clients ohne Chunk-Anfrage, die nächsten Änderungen zuerst; neue Clients fragen je Chunk (WA-I1).
    const all = this.worldChunks.nearestDeltas(this.worldPositions.get(member.id) ?? null, WORLD_STATE_MAX_DELTAS);
    for (let i = 0; i < all.length; i += WORLD_STATE_BATCH) send({ type: 'deltas', deltas: all.slice(i, i + WORLD_STATE_BATCH), by: hostId });
    // Kisten als Blöcke (#1843): der letzte Stand je Ort, im Namen der Raumleitung.
    for (const [key, c] of this.worldKisten) {
      const [x, y, z] = key.split(',').map(Number);
      send({ type: 'kiste', pos: [x, y, z], sync: { state: { containers: { [WORLD_KISTE_CONTAINER]: c }, seen: {}, acks: {} } }, by: hostId });
    }
  }

  /**
   * Chunk-Anfragen (WA-I1): `chunk?` beantwortet der Raum selbst – auch wenn die Raumleitung da ist – mit den
   * genannten Chunks, die nächsten zuerst; `chunk` und `welt-voll` schickt nur der Server (verworfen). `true`, wenn
   * die Nachricht damit erledigt ist.
   */
  private answerWorldChunks(connectionId: string, member: Member, payload: string, now: number): boolean {
    const msg = worldChunkMessage(payload);
    if (!msg) return false;
    if (msg.kind === 'server' || this.deps.worldState === false || msg.keys.length === 0) return true;
    const bucket = this.worldChunkBuckets.get(member.id) ?? { tokens: Infinity, at: now };
    this.worldChunkBuckets.set(member.id, bucket);
    if (!worldChunkRequestTake(bucket, now)) return true;
    for (const list of this.worldChunks.reply(msg.keys, this.worldPositions.get(member.id) ?? null)) {
      this.deps.send(connectionId, { type: 'worldEvent', from: member.id, payload: worldChunkReplyPayload(list) });
    }
    return true;
  }

  /** Übernimmt den Weltstand eines Schnappschusses; alte Delta-Listen werden zu Chunk-Abbildern (Migration, WA-I1). */
  private restoreWorldState(state: NonNullable<RoomSnapshot['worldState']>): void {
    if (Array.isArray(state.deltas) && state.deltas.length > 0) this.worldChunks.apply(state.deltas, true);
    for (const [key, runs] of Object.entries(state.chunks ?? {})) this.worldChunks.load(key, runs);
  }

  /** Adapter mit eigenem Speicher (WA-I1): übernimmt gespeicherte Abbilder (`chunk:<cx>,<cy>,<cz>` → Lauflängen). */
  restoreWorldChunks(entries: Iterable<[string, unknown]>): void {
    for (const [key, value] of entries) {
      const bare = key.startsWith(WORLD_CHUNK_STORAGE_PREFIX) ? key.slice(WORLD_CHUNK_STORAGE_PREFIX.length) : key;
      this.worldChunks.load(bare, value);
    }
  }

  /** Adapter mit eigenem Speicher (WA-I1): seit dem letzten Aufruf geänderte Abbilder unter ihrem Speicherschlüssel (`null` = löschen). */
  takeWorldChunkWrites(): Map<string, string | null> {
    const out = new Map<string, string | null>();
    for (const [key, value] of this.worldChunks.takeWrites()) out.set(WORLD_CHUNK_STORAGE_PREFIX + key, value);
    return out;
  }

  /** Merkt sich, ob der Raumleiter das Mitbauen erlaubt (aus seinem `setRights`). */
  /** Sprungziele (#1940): Nur die Raumleitung meldet sie (`{k:'e', p:{type:'checkpoints', list:[[x,y,z],…]}}`), eine neue Liste ersetzt die alte. */
  private noteWorldTargets(payload: string, senderId: string): void {
    if (senderId !== this.worldLeader || this.worldLeaderless || !payload.includes('checkpoints')) return;
    try {
      const p = (JSON.parse(payload) as { p?: { type?: unknown; list?: unknown } }).p;
      if (p?.type === 'checkpoints') this.worldTargets = parseWorldTargets(p.list);
    } catch {
      /* nicht lesbar: Liste bleibt */
    }
  }

  private noteWorldRights(payload: string, senderId: string): void {
    if (senderId !== this.worldLeader || this.worldLeaderless || !payload.includes('setRights')) return;
    try {
      const p = (JSON.parse(payload) as { p?: { type?: unknown; allowGuestsBuild?: unknown } }).p;
      if (p?.type === 'setRights' && typeof p.allowGuestsBuild === 'boolean') this.worldAllowGuests = p.allowGuestsBuild;
    } catch {
      /* nicht lesbar: Stand bleibt */
    }
  }

  /**
   * Welt-Räume (#1670): Posen nur an Mitglieder in der Nähe des Absenders, Ferne erhalten sie
   * höchstens alle `WORLD_FAR_POSE_INTERVAL_MS`. Ohne bekannte Lage geht die Pose an alle.
   */
  private relayWorldPose(from: Member, packet: string, limits: { pose: number; farAt: number }, now: number): void {
    const pos = worldPosePosition(packet);
    if (pos) {
      this.worldPositions.set(from.id, pos);
      this.tradeStayCheck(from.id);
    }
    const here = pos ?? this.worldPositions.get(from.id) ?? null;
    const sendFar = now - limits.farAt >= WORLD_FAR_POSE_INTERVAL_MS;
    let sentFar = false;
    let nearCount = 0;
    for (const other of this.members.values()) {
      if (other.id === from.id) continue;
      const there = this.worldPositions.get(other.id);
      const near = !here || !there || (here[0] - there[0]) ** 2 + (here[1] - there[1]) ** 2 <= WORLD_INTEREST_RADIUS ** 2;
      if (!near) {
        if (!sendFar) continue;
        sentFar = true;
      } else nearCount++;
      for (const connection of other.connections) {
        if (this.worldConnections.has(connection)) {
          this.deps.send(connection, { type: 'worldPose', from: from.id, packet });
        }
      }
    }
    if (sentFar) limits.farAt = now;
    // Dichtes Gedränge: die nächsten Posen dieses Spielers kommen entsprechend seltener durch.
    if (nearCount > WORLD_NEAR_FULL_RATE) {
      limits.pose = now + (Math.ceil(nearCount / WORLD_NEAR_FULL_RATE) - 1) * WORLD_POSE_INTERVAL_MS;
    }
  }

  private touch(): void {
    this.lastActivity = this.deps.now();
  }
}
