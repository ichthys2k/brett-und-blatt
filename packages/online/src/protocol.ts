import { cleanAction, type FzAction, type FzCue, type FzEffect, type FzResult, type FzView } from '@brett-und-blatt/world-figurenzauber';
import { isSeriesRounds, type SeriesTally } from '@brett-und-blatt/engine';
import { isRoomInvite, parseRoomCode } from './codes';
import { MUTSCHELBACH_COUNT } from './mutschelbach';
import { parsePushSubscription, type ParsePushOptions, type PushSubscriptionData } from './push';
import type { ClassChatEntry } from './chatBlocks';
import { OFEN_OP_PATTERN, cleanOfenAction, type OfenClientAction, type OfenGrant, type OfenResult, type OfenView } from './worldOfen';
import { CHEST_OP_PATTERN, CHEST_ROLES, cleanChestConfig, isChestCount, isChestItem, type ChestConfig, type ChestGrant, type ChestLogEntry, type ChestResult, type ChestRole, type ChestSlot } from './worldChest';
import { isWorldMode, type WorldMode, type WorldModeInfo } from './worldMode';
import { TRADE_OP_PATTERN, isTradeGrantId, type TradeResult, type TradeView } from './worldTrade';
import { isWorldItemCount, isWorldItemKind, cleanWorldItemPos, WORLD_ITEM_OP_PATTERN, WORLD_ITEM_SOURCES, isWorldItemId, type WorldItem, type WorldItemGone, type WorldItemResult, type WorldItemSource } from './worldItems';
import { MAX_FIGURE_TEXT, TABLE_AT_MAX, TABLE_ZONE_PATTERN, sanitizeCustomCardCatalog } from '@brett-und-blatt/engine';
import type { BotLevel, ClockReading, CustomCardCatalog, Forfeit, GameEvent, LeadCommand, LeadState, ReviewItem, Options, ReplayData, Result, SeatId, TimePresetId } from '@brett-und-blatt/engine';

/**
 * Das Nachrichtenformat zwischen Browser und Server (JSON über WebSocket).
 * Steigt bei Änderungen, die alte Browser nicht mehr verstehen würden.
 */
export const PROTOCOL_VERSION = 2;

/**
 * Älteste Version, die der Server noch versteht (#334, offenes Protokoll). Wer `PROTOCOL_VERSION`
 * erhöht, lässt diese Grenze eine Übergangszeit lang stehen (Richtwert: drei Monate), damit fremde
 * Clients nachziehen können, und beschreibt die Änderung in `docs/protokoll.md`.
 */
export const MIN_PROTOCOL_VERSION = 1;

/** Versteht der Server einen Client dieser Protokollversion? */
export function protocolSupported(version: number): boolean {
  return Number.isInteger(version) && version >= MIN_PROTOCOL_VERSION && version <= PROTOCOL_VERSION;
}

/** Größte erlaubte Nachricht vom Browser in Zeichen – schützt den Server vor Datenmüll. */
export const MAX_MESSAGE_LENGTH = 16_000;

/**
 * Größter erlaubter Zug in Zeichen (als JSON, SRV-B-06). Der Zug landet in Zugliste, Speicher und
 * Nachspielen; Spiele mit eigenem `isLegal` prüfen nur ihre Felder, Zusatzfelder kämen sonst ungekürzt
 * mit. Die größten echten Züge (Scrabble mit sieben Steinen, Flotte bei Schiffe versenken, Quiz-Hülle)
 * bleiben unter 400 Zeichen.
 */
export const MAX_MOVE_LENGTH = 2_000;

/** Höchstens so viele Plätze am Tisch, auch wenn ein Spiel mehr erlaubt (Bingo: bis 30, Einer gegen die Klasse: bis 40, #1768). */
export const MAX_SEATS = 40;

/** Ein Platz in der Lobby: offen für einen Menschen, von einem Mitglied besetzt oder ein Bot. */
export type LobbySeat = ({ kind: 'human'; memberId: string | null } | { kind: 'bot'; level: BotLevel; botId?: string }) & {
  /** Nur bei Teamspielen (`GameInfo.teams`): Team dieses Platzes, 0, 1, … */
  team?: number;
};

export interface LobbySettings {
  gameId: string | null;
  options: Options;
  time: TimePresetId;
  seats: LobbySeat[];
  isPublic: boolean;
  /** Nur die Raumleitung darf Namen und Bilder ändern (fehlt in älteren Räumen: aus). */
  namesLocked?: boolean;
  /** Dürfen Spieler online einen Zug zurücknehmen, wenn alle zustimmen (`GameInfo.takeBack`)? Fehlt: an. */
  takeBack?: boolean;
  /**
   * Dürfen Zuschauer anfragen, ab der nächsten Runde mitzuspielen (#299)? Die Raumleitung entscheidet.
   * Fehlt: an in öffentlichen, aus in privaten Räumen.
   */
  acceptRequests?: boolean;
  /**
   * Erlaubt die Raumleitung den Sprachchat (#352)? Fehlt: aus. Nur in privaten Räumen wirksam; die
   * Raumleitung trägt die Verantwortung für ihre Gruppe (keine Altersabfrage).
   */
  voice?: boolean;
  /** Rundenserie (#2358): 3 oder 5 Runden; fehlt = eine Partie. Gilt nur bei Spielen mit `GameInfo.series`. */
  rounds?: number;
}

/** Wie lange eine abgelehnte Anfrage gesperrt bleibt, bevor dieselbe Person wieder fragen darf. */
export const JOIN_DENIED_MS = 2 * 60 * 1000;
/** Höchstens so viele Anfragen und Vorgemerkte zugleich (Anfragende plus Warteliste). */
export const MAX_JOIN_QUEUE = 30;

/** Tisch in Mutschelbach, zu dem eine Runde gehört: Nummer der Stadt (Instanz) und Ort-Kennung wie `tisch-brett-1`. */
export interface TableSeat {
  stadt: number;
  ort: string;
}

/** Form der Ort-Kennung eines Spieltischs. */
export const TABLE_ORT_PATTERN = /^tisch-[a-z]+-\d$/;
/** Höchstlänge einer Ort-Kennung. */
export const TABLE_ORT_MAX = 40;
/** So viele Tischrunden merkt sich eine Klassenstadt höchstens. */
export const MAX_TABLE_ROUNDS = 16;

/** Ist `raw` eine Ort-Kennung eines Spieltischs? */
export const isTableOrt = (raw: unknown): raw is string => typeof raw === 'string' && raw.length <= TABLE_ORT_MAX && TABLE_ORT_PATTERN.test(raw);

/** Tisch aus einer Anfrage: nur eine vorhandene Stadt und eine gültige Ort-Kennung, sonst null. */
export function parseTableSeat(raw: unknown): TableSeat | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { stadt, ort } = raw as Record<string, unknown>;
  return typeof stadt === 'number' && Number.isInteger(stadt) && stadt >= 1 && stadt <= MUTSCHELBACH_COUNT && isTableOrt(ort) ? { stadt, ort } : null;
}

/** Kompakte Übersicht für offene Spiele auf dem Startbildschirm. */
export interface OpenRoomListing {
  code: string;
  gameId: string;
  gameName: string;
  gameEmoji: string;
  hostName: string;
  hostAvatar: string;
  totalSeats: number;
  filledSeats: number;
  createdAt: number;
  updatedAt: number;
  /** Ausschreibung eines Turniers (Einschreibung läuft): `code` ist der Turniercode, `gameName` der Turniername. */
  tournament?: boolean;
  /** Die Partie läuft schon: Zuschauer können anfragen, ob sie ab der nächsten Runde mitspielen dürfen (#299). */
  running?: boolean;
  /** Offene Runde eines 3D-Spiels (Welt-Kennung, `rumpelpfad`, `spielwiese`); `gameName` ist dann nur die Kennung, den Namen kennt die Oberfläche. */
  hub?: string;
  /** Prüfsumme eines aktiven Anki-Kartensets (falls Raum benutzerdefinierte Karten nutzt) */
  cardCatalogChecksum?: string;
  /** Der Tisch weicht vom Standard ab (Regeln, Lernstoff, Zeit, Runden); „Mit anderen spielen“ setzt dort niemanden dazu. */
  custom?: true;
  /** Tischrunde in Mutschelbach: an welchem Tisch welcher Stadt sie sitzt. */
  table?: TableSeat;
}

/** Form einer Rahmen-Kennung (#572): Kleinbuchstaben, Ziffern, Bindestrich, 1 bis 20 Zeichen. */
export const FRAME_PATTERN = /^[a-z0-9-]{1,20}$/;

/** Die vier Rahmen, die es gibt (#598). Liste und Bilder der Oberfläche stehen in `packages/ui/src/avatarRenderer.ts`; `tests/rahmen.test.ts` hält beide gleich. */
export const KNOWN_FRAMES: readonly string[] = ['efeu', 'sterne', 'laterne', 'aehren'];

/**
 * Der Avatar-Rahmen aus einer Nachricht: nur eine der bekannten Kennungen, alles andere wird verworfen. Der Server
 * kann nicht prüfen, ob der Rahmen verdient ist (er sieht den Pass nicht); Stufe und Titel gehen nie hinaus.
 */
export function frameField(raw: unknown): { frame?: string } {
  return typeof raw === 'string' && FRAME_PATTERN.test(raw) && KNOWN_FRAMES.includes(raw) ? { frame: raw } : {};
}

/** Ein Mitglied des Raums, wie es alle sehen. Die geheime Kennung steht nie darin. */
export interface MemberInfo {
  id: string;
  name: string;
  avatar: string;
  /** Wappen des Spielerpasses (Beschreibung, siehe `player-crest.ts` in der Engine); nur wenn die Person es zeigen will. */
  crest?: string;
  /** Kennung des Avatar-Rahmens (`^[a-z0-9-]{1,20}$`, #572); fehlt er, zeigt der Client den Avatar ohne Rahmen. Nie Stufe oder Titel. */
  frame?: string;
  /** Spielfigur des Passes (Beschreibung, siehe `player-figure.ts` in der Engine, #1587); nur wenn die Person sie zeigen will oder als Profilbild gewählt hat (`bild:figur`). */
  figure?: string;
  connected: boolean;
  /** Name und Bild hat die Raumleitung festgelegt – das Mitglied kann sie nicht mehr ändern. */
  nameFixed?: boolean;
  /** Anfrage ums Mitspielen ab der nächsten Runde (#299): `asking` wartet auf die Raumleitung, `queued` ist angenommen. */
  join?: 'asking' | 'queued';
  /** Ist das Mitglied gerade mit einer VR-Brille da, die andere Brillen sehen möchte (#351)? Fehlt sonst. */
  xr?: true;
  /** Macht das Mitglied gerade beim Sprachchat mit (#352)? Fehlt sonst. */
  voice?: true;
  /** Im Sprachchat gemeldet: für alle stumm, bis die Raumleitung wieder freigibt (#352). Fehlt sonst. */
  voiceMuted?: true;
  /** Echtzeit-Welt (#1616): Das Mitglied nimmt in diesem Raum an einer 3D-Welt teil (`RtcMesh`/Fallback). Fehlt sonst. */
  world?: true;
  /** Öffentliche Taverne (#916): nach Meldungen für alle ausgeblendet bis zu diesem Zeitpunkt (Server-Uhr, ms). */
  hiddenUntil?: number;
}

export type RoomPhase = 'lobby' | 'playing' | 'finished';

/** Ein Platz der laufenden Partie, wie ihn alle sehen. */
export interface PublicSeat {
  kind: 'human' | 'bot';
  name: string;
  avatar?: string;
  /** Avatar-Rahmen des Mitglieds auf diesem Platz (#572). */
  frame?: string;
  level?: BotLevel;
  /** Nur bei wählbaren Bots (`BotDefinition.selectable`, z. B. Figuren des Märchenstammtischs): welcher Bot. Fehlt beim Standard-Bot. */
  botId?: string;
  memberId: string | null;
}

/** Vorgefertigte Schnellnachrichten – freien Text gibt es nicht. */
export const PHRASES = ['hello', 'goodGame', 'wellPlayed', 'oops', 'thanks', 'oneMoment', 'again', 'wow', 'grr'] as const;
export type Phrase = (typeof PHRASES)[number];

/** Erlaubte Emoji-Reaktionen. */
/** Kennung einer Figuren-Reaktion: kurz, nur Kleinbuchstaben, Ziffern und Bindestrich (kein freier Text). */
export const isClipId = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 24 && /^[a-z0-9-]+$/.test(value);

/** Kennung einer Begegnungsart (#1585): wie ein Clip, aber mit Unterstrich erlaubt (`high_five`). */
export const isEncounterKindId = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 24 && /^[a-z0-9_-]+$/.test(value);

export const REACTIONS = ['👍', '👏', '😂', '😮', '🤔', '😏', '🤨', '😱', '🎉', '❤️', '👋'] as const;
export type Reaction = (typeof REACTIONS)[number];

/*
 * Avatare und ihre Klänge stehen in avatars.ts; hier nur der Weg nach außen,
 * damit Importe aus dem Online-Paket unverändert bleiben.
 */
export { AVATARS, AVATAR_SOUNDS } from './avatars';
export type { Avatar, AvatarSound } from './avatars';

// ---------------------------------------------------------------------------
// Browser → Server

export type ClientMessage =
  /** Erste Nachricht jeder Verbindung. `token` ist die geheime, zufällige Kennung des Geräts für den Wiedereinstieg. */
  | {
      type: 'hello';
      protocol: number;
      token: string;
      name: string;
      avatar: string;
      crest?: string;
      frame?: string;
      figure?: string;
      /**
       * Anklopfen (#1120): Wer neu in einen privaten Raum kommt, wartet, bis die Raumleitung ihn hereinlässt
       * (`knock`, dann `answerKnock`). Öffentliche Räume, Taverne, Turnierpartien und Bekannte kommen direkt hinein.
       * Ob angeklopft werden muss, entscheidet der Server; das Feld heißt nur „ich klopfe an, auch wenn ich nicht müsste“.
       */
      knock?: true;
      /** Einladungsschlüssel des Raums (`RoomMessage.invite`, steht im Einladungslink): damit kommt man ohne Anklopfen herein. */
      invite?: string;
      /** Zugehörigkeit zu der Party, die den Raum angelegt hat (Party-Code und eigener Party-Schlüssel); geprüft wird sie bei der Party. */
      party?: { code: string; key: string };
    }
  /**
   * Erste Nachricht eines Tisch-Bildschirms (Fernseher, Beamer, Tablet auf dem Tisch, #100): Er ist kein Mitglied,
   * hat keinen Platz und keinen Namen, bekommt nur die Zuschauersicht und darf nichts außer Lebenszeichen senden.
   * Mit `token` eines Mitglieds (Beamer-Fenster der Raumleitung, #1399) darf er zusätzlich in der Lobby Plätze und
   * Teams verteilen und starten (`DISPLAY_LEADER_MESSAGES`) – nur solange dieses Mitglied die Raumleitung ist; er
   * bleibt Nicht-Mitglied und sieht in der Partie nie mehr als die Zuschauersicht.
   * In einem privaten Raum braucht er den Einladungsschlüssel (`invite`) oder das `token` eines Mitglieds; sonst klopft er an.
   */
  | { type: 'display'; protocol: number; token?: string; invite?: string }
  | { type: 'setName'; name: string; avatar: string; crest?: string; frame?: string; figure?: string }
  // Lobby (nur die Raumleitung, außer takeSeat/leaveSeat)
  | { type: 'setGame'; gameId: string }
  | { type: 'setOption'; id: string; value: string }
  | { type: 'setCustomCardCatalog'; catalog: CustomCardCatalog | null }
  | { type: 'setTime'; time: TimePresetId }
  /** Raumleitung wählt die Rundenzahl der Serie (#2358): 1, 3 oder 5. */
  | { type: 'setRounds'; rounds: number }
  | { type: 'setSeatCount'; count: number }
  | { type: 'setSeat'; index: number; seat: 'open' | { bot: BotLevel; botId?: string } }
  | { type: 'setPublic'; isPublic: boolean }
  | { type: 'takeSeat'; index: number }
  | { type: 'leaveSeat' }
  | { type: 'fillSeats' }
  /** Nur Raumleitung, Lobby (#1399): Mitglied auf Platz `index` setzen; sitzt dort schon jemand, wird getauscht bzw. er rückt in den Wartebereich. */
  | { type: 'placeMember'; memberId: string; index: number }
  /** Nur Raumleitung, Lobby (#1399): Countdown vor dem Start ein- (`on`) oder ausschalten; alle sehen `RoomMessage.startsAt`. */
  | { type: 'countdown'; on: boolean }
  /** Teamspiele: Team eines Platzes wechseln (Raumleitung jeden, Mitglieder den eigenen). */
  | { type: 'setTeam'; index: number; team: number }
  /** Teamspiele (Raumleitung): besetzte Plätze zufällig und gleichmäßig auf die Teams verteilen. */
  | { type: 'shuffleTeams' }
  | { type: 'kick'; memberId: string }
  /** Raumleitung: Mitglied vom Platz nehmen (Lobby und laufende Partie); es bleibt als Zuschauer im Raum. */
  | { type: 'unseat'; index: number }
  /** Raumleitung: Namen und Bild eines Mitglieds festlegen. */
  | { type: 'renameMember'; memberId: string; name: string; avatar: string }
  /** Raumleitung: Dürfen Mitglieder ihren Namen selbst ändern? */
  | { type: 'setNamesLocked'; locked: boolean }
  /** Raumleitung: Zurücknehmen mit Zustimmung erlauben (Lobby). */
  | { type: 'setTakeBack'; allowed: boolean }
  | { type: 'start'; rotate?: boolean }
  /** Nach dem Ende: zurück in die Lobby (nur die Raumleitung). */
  | { type: 'toLobby' }
  // Partie
  | { type: 'move'; version: number; move: unknown }
  | { type: 'resign' }
  /** Raumleitung: Partie leiten (#2346) – anhalten, weiter, mehr Zeit, Frage überspringen, auflösen, Antwort ändern. */
  | { type: 'lead'; command: LeadCommand }
  | { type: 'returnSeat' }
  /** Bitte, den eigenen letzten Zug zurückzunehmen; die anderen Menschen stimmen ab. */
  | { type: 'takeBack' }
  | { type: 'answerTakeBack'; accept: boolean }
  // Rundenende (#298): Nochmal oder anderes Spiel; Aussteigen ist `leave`.
  | { type: 'afterVote'; choice: AfterChoice }
  /** Ein Spiel für die Abstimmung vorschlagen (zählt zugleich als Stimme für „anderes Spiel“). */
  | { type: 'afterPropose'; gameId: string }
  /** Für einen Kandidaten stimmen (`random` = zufälliges Spiel); zählt zugleich als Stimme für „anderes Spiel“. */
  | { type: 'afterPick'; gameId: string }
  // Mitspielen ab der nächsten Runde (#299)
  /** Zuschauer: fragt an, ob er ab der nächsten Runde mitspielen darf. */
  | { type: 'askToJoin' }
  | { type: 'cancelAskToJoin' }
  /** Raumleitung: eine Anfrage annehmen oder ablehnen. */
  | { type: 'answerJoin'; memberId: string; ok: boolean }
  /** Raumleitung: jemanden, der anklopft (#1120), hereinlassen oder nicht. */
  | { type: 'answerKnock'; id: string; ok: boolean }
  /** Raumleitung: alle offenen Anfragen annehmen. */
  | { type: 'acceptAllJoins' }
  /** Raumleitung: Anfragen zulassen oder nicht. */
  | { type: 'setAcceptRequests'; allowed: boolean }
  // Flüchtige Signale
  /** `clip`: Kennung einer Figuren-Reaktion (`FIGURE_REACTIONS`, #1585) – nur die id, die Figur spielt die Bewegung selbst ab. */
  | { type: 'react'; emoji: string; clip?: string }
  | { type: 'say'; phrase: string }
  /**
   * Zeiger am Spieltisch: worauf man gerade zeigt oder was man greift (Zone und Stelle der Tischbeschreibung, nie ein
   * Kartenwert). `zone: null` räumt den Zeiger weg; für die eigene Hand (`hand`) ist `at` immer `null`.
   */
  | { type: 'tableFocus'; zone: string | null; at: number | null }
  /** Begegnung zweier Figuren mit Zustimmung (#1585): `ask` fragt `peer`, `yes`/`no` antwortet `peer` (der Absender) – `kind` ist die Begegnungsart. */
  | { type: 'encounter'; op: 'ask' | 'yes' | 'no'; peer: string; kind: string }
  | { type: 'leave' }
  /** Hinweise aufs Gerät (Web Push, #242): Abo des Browsers melden oder widerrufen; nur für Fernpartien wirksam. */
  | { type: 'pushSubscribe'; subscription: PushSubscriptionData }
  | { type: 'pushUnsubscribe' }
  | { type: 'ping' }
  // VR-Treffpunkt (#351): Kopf und Hände laufen direkt zwischen den Brillen (WebRTC); der Raum vermittelt nur.
  /** Diese Verbindung ist eine VR-Brille, die andere Brillen sehen möchte (oder nicht mehr). */
  | { type: 'xr'; on: boolean }
  /** Verbindungsaufbau zu einem anderen VR-Mitglied weiterreichen (Angebot, Antwort, ICE-Kandidat, Ende). */
  | { type: 'rtc'; to: string; signal: RtcSignal }
  /** Rückfall ohne direkte Verbindung: nur der Kopf, höchstens zweimal je Sekunde, an die anderen Brillen. */
  | { type: 'pose'; head: number[] }
  /** Sprachchat (#352, nur private Räume): mitmachen oder aussteigen. Die Stimme läuft direkt zwischen den Geräten. */
  | { type: 'voice'; on: boolean }
  /**
   * Sprachchat melden. Mit `member`: Diese Person ist für alle stumm, bis die Raumleitung sie freigibt
   * (`releaseVoice`); melden kann nur, wer selbst mitspricht. Ohne `member` (ältere Clients): Der
   * Sprachchat ist für alle bis zur nächsten Partie aus, in Welt-Räumen für 15 Minuten (`RoomMessage.voiceOffUntil`).
   */
  | { type: 'reportVoice'; member?: string }
  /** Nur die Raumleitung: Sprachchat für ihren privaten Raum erlauben oder abschalten (Standard: aus). */
  | { type: 'setVoice'; allowed: boolean }
  /**
   * Nur die Raumleitung (Klassenstadt: nur die Klassenleitung): ein gemeldetes Mitglied darf wieder mitsprechen. Ohne `member`
   * (nur Klassenstadt): Die Pause nach einer Meldung endet sofort.
   */
  | { type: 'releaseVoice'; member?: string }
  /** Öffentliche Taverne (#916): ein Mitglied melden; nach zwei Meldenden ist es für alle 10 Minuten ausgeblendet. */
  | { type: 'reportMember'; member: string }
  /**
   * Nur die Raumleitung eines privaten Raums (#916, Lehrkraft in der Klassen-Taverne): alle zurück an
   * ihre Plätze am Spieltisch rufen. Höchstens einmal je 5 Sekunden.
   */
  | { type: 'gather' }
  /**
   * Einladung in die Party (`partyInvite.ts`): nur in privaten Räumen der Stadt Mutschelbach, nie in Räumen einer Klasse.
   * `member` ist die eingeladene Person, `party` der Party-Code. Kein Text; der Server reicht sie nur an diese Person weiter.
   */
  | { type: 'partyInvite'; member: string; party: string }
  /**
   * Klassendorf (D5 #1906), nur die Raumleitung: „Ruhe bitte“ ein- oder ausschalten. Solange sie an ist, entfallen
   * Schnellsätze, Emotes und Gesten der anderen (der Server verwirft sie); Standard aus.
   */
  | { type: 'setQuiet'; on: boolean }
  /**
   * Spielmodus der Welt (#2230): Wechsel vorschlagen. Allein in der Welt gilt er sofort, sonst stimmen die Anwesenden ab
   * (`RoomMessage.worldMode.ballot`). In Klassenräumen stellt die Leitung mit `friedlich` sofort zurück. Nicht in Taverne, Dorf und Tisch-Räumen.
   */
  | { type: 'worldMode'; want: WorldMode }
  /** Stimme zur offenen Abstimmung über den Spielmodus; lässt sich ändern, solange sie läuft. */
  | { type: 'worldModeVote'; yes: boolean }
  /** Klassendorf (D5 #1906), nur die Raumleitung: Dorf schließen – alle anderen verlassen es, Neue kommen nicht mehr herein. */
  | { type: 'closeVillage' }
  /**
   * Klassenstadt, jedes angemeldete Mitglied: An diesem Tisch läuft die private Runde mit diesem Raumcode (sie steht nie in
   * der offenen Liste). Höchstens `MAX_TABLE_ROUNDS` Tische; alle sehen `RoomMessage.tables`. Anderswo abgelehnt.
   */
  | { type: 'tableRound'; ort: string; code: string; gameId: string }
  /** Klassenstadt: Der Tisch ist wieder frei. */
  | { type: 'tableRound'; ort: string; code: null }
  // Echtzeit-Welten (#1616): Teilnahme, gedrosselter WebSocket-Rückfall (<= 10 Hz) neben WebRTC RtcMesh.
  /** `bau`: Stand der Gegenstände und Blöcke, den der Client versteht (`WORLD_BAU_STAND`); fehlt = 1. */
  | { type: 'world'; on: boolean; bau?: number }
  | { type: 'worldPose'; packet: string }
  | { type: 'worldEvent'; payload: string; to?: string }
  /**
   * Weltgegenstände (Item-System A1, #2038): Beute melden, die der Absender gerade abgebaut oder gefunden hat (`src` `mine`/`find`;
   * `drop` = selbst abgelegt, nicht im Dorf und in öffentlichen Welten). Erbeuter und Kreis setzt der Server, nie der Client.
   * Höchstens 8 Einträge je Nachricht, Lage `[x, y, z]` nahe beim Absender.
   */
  | { type: 'worldItemSpawn'; items: { item: string; count: number; pos: [number, number, number]; src: WorldItemSource }[] }
  /** Weltgegenstände: einen Gegenstand aufheben. `op` ist die Vorgangs-Kennung (Wiederholung mit gleicher Kennung bucht nichts doppelt). */
  | { type: 'worldItemPickup'; id: string; op: string }
  /**
   * Kreiskiste (Item-System B, #2040), nur in geschlossenen Welt-Räumen (privater Raum, Party, Klasse). `put`: Menge einlegen
   * (der Client hat sie schon aus dem Beutel genommen und bekommt sie bei Ablehnung zurück); `take`: aus Platz `slot` entnehmen;
   * `split` (nur Leitung): Stapel gleichmäßig an alle Anwesenden; `role`/`config` (nur Leitung); `ack`: Anteil gutgeschrieben.
   * `op` ist die Vorgangs-Kennung (Wiederholung bucht nichts doppelt). Nie Freitext.
   */
  | { type: 'worldChest'; op: string; action: ChestClientAction }
  /**
   * Öfen und Werkbankstufen (#1802), nur in Welt-Räumen, gebucht vom Server (`worldOfen.ts`). Erst schicken, nachdem der Server
   * ein `worldOfen` geschickt hat (ältere Server kennen die Nachricht nicht). Zutaten hat der Client schon aus dem Beutel
   * genommen; `op` ist die Vorgangs-Kennung (Wiederholung bucht nichts doppelt). `seed` schickt nur die Raumleitung.
   */
  | { type: 'worldOfen'; op: string; action: OfenClientAction }
  /**
   * Tauschfenster unter Freunden (Item-System C, #2041), nur in geschlossenen Welt-Räumen und nur mit Schalter `welten-tausch`.
   * `invite` (an ein Mitglied in der Nähe), `accept`/`decline`, `offer`/`withdraw` (Menge hat der Client vorher aus dem Beutel
   * genommen bzw. bekommt sie als Anteil zurück), `confirm` (Bereit, danach im Prüffenster endgültig), `cancel`, `ack` (Anteil
   * gutgeschrieben), `sync`. `op` ist die Vorgangs-Kennung (idempotent). Nie Freitext.
   */
  | { type: 'worldTrade'; op: string; action: TradeClientAction }
  /**
   * Figurenzauber (verdeckte Rollen, nur in Räumen mit `RoomMessage.figurenzauber`): Teilnahme, Start und Spielzüge. Der
   * Server prüft Abstand, Sicht, Abklingzeit und Phase; `packages/worlds/figurenzauber/README.md`.
   */
  | { type: 'figur'; action: FzAction }
  /** Figurenzauber: eigene Lage (Fußpunkt) in Runde `round`, höchstens 10 je Sekunde. `a`: Kennung der Bewegung. */
  | { type: 'figurPose'; round: number; p: [number, number, number]; yaw: number; a?: string };

export type TradeClientAction =
  | { act: 'invite'; to: string }
  | { act: 'accept' }
  | { act: 'decline' }
  | { act: 'offer'; item: string; count: number }
  | { act: 'withdraw'; item: string; count: number }
  | { act: 'confirm' }
  | { act: 'cancel' }
  | { act: 'ack'; grant: string }
  | { act: 'sync' };

export type ChestClientAction =
  | { act: 'put'; item: string; count: number }
  | { act: 'take'; slot: number; count: number }
  | { act: 'split'; slot: number }
  | { act: 'role'; member: string; role: ChestRole }
  | { act: 'config'; config: Partial<ChestConfig> }
  | { act: 'ack'; grant: string }
  /** Stand und offene Anteile noch einmal schicken (beim Betreten der Welt-Seite). */
  | { act: 'sync' };

/** Zustand der Kreiskiste für einen Betrachter: Inhalt, Einstellungen, Rollen, Verlauf und seine Rechte. */
export interface ChestView {
  slots: (ChestSlot | null)[];
  config: ChestConfig;
  roles: Record<string, ChestRole>;
  log: ChestLogEntry[];
  you: { put: boolean; take: boolean; host: boolean };
}

/** Höchstens so viele Gegenstände je `worldItemSpawn`. */
export const WORLD_ITEM_SPAWN_BATCH = 8;

/** Vermittlungsdaten für WebRTC zwischen zwei Brillen (#351); der Raum liest sie nicht, er reicht sie nur weiter. */
export type RtcSignal =
  | { kind: 'offer' | 'answer'; sdp: string }
  | { kind: 'ice'; candidate: string; sdpMid?: string | null; sdpMLineIndex?: number | null }
  | { kind: 'bye' };

/** Höchstlängen für weitergereichte Vermittlungsdaten. */
export const RTC_SDP_MAX = 12_000;
export const RTC_CANDIDATE_MAX = 1_000;
/** Kopf als [x, y, z, qx, qy, qz, qw] in Metern bzw. als Quaternion, im eigenen Tischsystem. */
export const POSE_LENGTH = 7;
/** Höchstlängen für den WebSocket-Rückfall von Echtzeit-Welten (#1616). */
export const WORLD_POSE_MAX = 256;
export const WORLD_EVENT_MAX = 8_000;

// ---------------------------------------------------------------------------
// Server → Browser

/** Was die Gruppe nach einer Partie wählen kann (Aussteigen ist kein Votum, sondern `leave`). */
export type AfterChoice = 'again' | 'other';
/** Kandidat „Zufälliges Spiel“ in der Abstimmung. */
export const AFTER_RANDOM = 'random';
/** Höchstens so viele vorgeschlagene Spiele stehen zur Wahl (ohne „Zufällig“). */
export const AFTER_MAX_CANDIDATES = 4;

/**
 * Die Abstimmung am Rundenende (#298) aus Sicht einer Verbindung. Wer was gewählt hat, sehen nur die Zähler;
 * `you` ist die eigene Stimme. Fehlt die Nachricht (`null`), läuft keine Abstimmung.
 */
export interface AfterGameInfo {
  /** Zur Partie (`GameMessage.round`), die gerade zu Ende ist. */
  round: number;
  /** Bis wann abgestimmt werden kann (Serverzeit). */
  deadline: number;
  serverNow: number;
  /** Wie viele Menschen stimmen berechtigt ab und wie viele schon abgestimmt haben. */
  voters: number;
  voted: number;
  again: number;
  other: number;
  /** Vorgeschlagene Spiele mit Stimmen; `random` steht immer am Ende. */
  candidates: { gameId: string; votes: number }[];
  /** Eigene Stimme; fehlt bei Zuschauern und wer noch nichts gewählt hat. */
  you?: { choice?: AfterChoice; pick?: string; proposed?: string };
  /** Darf diese Verbindung abstimmen (Mensch mit Platz in der Partie)? */
  canVote: boolean;
}

export interface RoomMessage {
  type: 'room';
  code: string;
  phase: RoomPhase;
  hostId: string | null;
  members: MemberInfo[];
  lobby: LobbySettings;
  /** Wie viele Tisch-Bildschirme verbunden sind; fehlt, wenn keiner da ist. */
  displays?: number;
  /** Countdown der Party-Lobby (#1399): Serverzeit, zu der die Raumleitung starten will; fehlt ohne Countdown. */
  startsAt?: number;
  /** Läuft der Raum als Fernpartie? Nur dann bietet die Oberfläche Hinweise aufs Gerät an (#242); fehlt sonst. */
  correspondence?: true;
  /**
   * Sprachchat (#352) nicht möglich: `public` in öffentlichen Räumen, `closed`, solange die Raumleitung ihn
   * nicht erlaubt hat (`LobbySettings.voice`), `reported` nach einer Meldung ohne Person bis zur nächsten
   * Partie, `feature` in Welt-Räumen, solange der Schalter `weltsprache` aus ist (#1873; die Oberfläche
   * zeigt dann nichts). Fehlt, wenn man mitsprechen kann (außer man ist selbst `voiceMuted`).
   */
  voiceOff?: 'public' | 'closed' | 'reported' | 'feature';
  /** Welt-Räume bei `voiceOff: 'reported'`: Serverzeit, zu der der Sprachchat von selbst wieder geht. */
  voiceOffUntil?: number;
  /** Öffentliche Taverne (#916): gewählte Namen, keine Leitungsrechte über andere; Posen nur über den Umweg-Server (TURN). */
  tavern?: true;
  /**
   * Keine eigenen Texte und keine getippten Antworten, die andere sehen (`GameInfo.freeText`, `OptionSpec.privateOnly`): `public`, solange
   * der Tisch öffentlich ist, `always`, wenn sich hier Fremde begegnen. Fehlt an privaten Tischen. Solche Wünsche lehnt der Server ab.
   */
  noOwnTexts?: 'public' | 'always';
  /** Optionen mit mitgeliefertem Lernstoff, den der Server selbst eingesetzt hat; sie gehen auch an öffentlichen Tischen. Fehlt, wenn es keine gibt. */
  officialLearn?: string[];
  /** Klassenstadt: Freitext im Klassenchat ist erlaubt (Schalter `klassenstadt-freitext` an, geschlossener Raum). Fehlt sonst. */
  freitext?: true;
  /** Klassenstadt: geschlossener Welt-Raum einer Klasse; `quiet` = „Ruhe bitte“ der Klassenleitung (Schnellsätze, Emotes, Gesten und Chat der anderen entfallen). */
  klassenstadt?: { quiet?: true };
  /** Nur Klassenstadt: laufende Runden je Tisch (Ort-Kennung → Raumcode und Spiel); fehlt, wenn keine gemeldet ist. */
  tables?: Record<string, { code: string; gameId: string }>;
  /** Öffentliches Dorf (#1837): gewählte Namen, keine Leitungsrechte über andere, keine Sprache, Welt-Raum mit höchstens 32 Plätzen. */
  dorf?: true;
  /** Name der Party, aus der der Raum gestartet wurde (#1971): bisher der Name der Party-Leitung (Spitzname, höchstens 16 Zeichen); nur in privaten Räumen, fehlt sonst. */
  partyName?: string;
  /** Hier gibt es Einladungen in die Party (`partyInvite`): privater Raum der Stadt, keine Klasse. */
  partyInvites?: true;
  /** Klassendorf (D5 #1906): geschlossener Welt-Raum einer Klasse ohne Sprachchat; `quiet` = „Ruhe bitte“, `closed` = von der Leitung geschlossen. */
  klassendorf?: { quiet?: true; closed?: true };
  /** Raum für Figurenzauber: nur privat, höchstens 32 Mitglieder, ohne Sprache und Welt-Nachrichten; Positionen nur über den Server. */
  figurenzauber?: true;
  /** Als Welt-Raum angelegt (#1669): bis zu 64 Mitglieder, Posen nur an Nahe (#1670); Clients nutzen dort nur den Server-Weg. */
  world?: true;
  /** Spielmodus der Welt (#2230) und offene Abstimmung (nur Zahlen, nie wer wie stimmt); fehlt = friedlich ohne Abstimmung. */
  worldMode?: WorldModeInfo;
  /** Generator-Version der Welt, nur bei tiefen Welten (#2230): Wer in den Raum kommt, baut damit gleich das richtige Gelände auf. */
  worldGen?: 3;
  /** Im Raum steht schon etwas, das nicht in einer tiefen Welt gebaut wurde (#2230): Niemand baut hier sein tiefes Gelände auf. */
  worldFlat?: true;
  /** Party, aus der der Raum angelegt wurde (#1971): ihr Code (nur Emoji aus dem Raumcode-Vorrat, nie Text); nur in privaten Räumen. */
  party?: string;
  /** Wer gerade anklopft (#1120) – nur in privaten Räumen; die Raumleitung lässt herein oder nicht. */
  knocks?: { id: string; name: string; avatar: string; /** Ein Tisch-Bildschirm, keine Person. */ display?: true }[];
  /** Einladungsschlüssel für den Link zu diesem Raum; nur in privaten Räumen, in denen Neue sonst anklopfen. Ein neuer gilt, sobald jemand entfernt wurde. */
  invite?: string;
  /** Nur bei Turnierpartien: zu welchem Turnier der Raum gehört. */
  match?: { tournament: string; label: string; noShow: boolean; series?: { bestOf: number; score: [number, number]; next: number | null; done: boolean } };
}

/**
 * Eine Bitte ums Zurücknehmen, wie sie alle sehen: offen (`pending`) oder ihr Ausgang, bis
 * zum nächsten Zug. Während sie offen ist, ruht die Partie (keine Züge, Uhren stehen).
 */
export interface TakeBackInfo {
  /** Wer zurücknehmen möchte. */
  seat: SeatId;
  status: 'pending' | 'accepted' | 'declined' | 'expired';
  /** Wie viele Züge die Rücknahme umfasst (der eigene und alle danach). */
  moves: number;
  /** Wer schon zugestimmt hat und auf wen noch gewartet wird (Menschen ohne die bittende Person). */
  accepted: SeatId[];
  waiting: SeatId[];
  /** Bis wann abgestimmt werden kann (Serverzeit, nur bei `pending`). */
  deadline: number | null;
  /** Wer abgelehnt hat (bei `declined`). */
  by?: SeatId;
}

export interface GameMessage {
  type: 'game';
  gameId: string;
  /** Laufende Nummer der Partie im Raum – eine Revanche ist eine neue Partie. */
  round: number;
  /** Zählt jede Änderung; Züge nennen die Version, die der Browser gesehen hat. */
  version: number;
  seats: PublicSeat[];
  options: Options;
  time: TimePresetId;
  /** Der eigene Platz – null für Zuschauer. */
  yourSeat: SeatId | null;
  view: unknown;
  /** Nur die Züge, die der eigene Platz gerade machen darf. */
  legalMoves: unknown[];
  /**
   * Kurze deutsche Texte zu `legalMoves`, gleiche Reihenfolge (#335) – etwa „Kreuz auf Mitte“.
   * Nur bei Spielen mit Zugtexten und nur, wenn es Züge gibt; aus der eigenen Sicht erzeugt.
   */
  moveLabels?: string[];
  /**
   * Beschreibung je Zeichnung der Sicht (`figur:…` → „Uhr …“, #2216), für Clients, die nicht zeichnen können (Text-Client,
   * Bildschirmleser). Verrät nichts, was das Bild nicht auch zeigt.
   */
  figureTexts?: Record<string, string>;
  /** Tischstand der Rundenserie (#2358), Plätze wie in `seats`; fehlt bei einer einzelnen Partie. */
  tally?: SeriesTally;
  /** Darf der eigene Platz aufgeben? (Nicht mehr, wenn er schon ausgeschieden ist.) */
  canResign: boolean;
  /** Darf der eigene Platz gerade bitten, seinen letzten Zug zurückzunehmen? Fehlt bei älteren Servern. */
  canTakeBack?: boolean;
  /** Offene Bitte ums Zurücknehmen oder ihr Ausgang (bis zum nächsten Zug). */
  takeBack?: TakeBackInfo | null;
  current: SeatId[];
  away: SeatId[];
  thinking: SeatId[];
  result: Result | null;
  forfeit: Forfeit | null;
  /** Uhrenstände zum Zeitpunkt `serverNow`; der Browser zählt selbst weiter. */
  clocks: ClockReading[];
  serverNow: number;
  /** Bis wann die Spielleitung wartet (Serverzeit), z. B. Planungszeit; nur bei Spielen, die das nicht geheim halten. */
  systemDue?: number;
  /** Was seit der letzten Nachricht passiert ist – schon für diesen Platz gefiltert. */
  events: GameEvent[];
  /**
   * Seed und Zugliste zum Nachspielen (#99) – nur nach Partieende (der Seed verriete sonst alles Verdeckte)
   * und nur bei überschaubarer Länge. Fehlt bei älteren Servern.
   */
  replay?: ReplayData | null;
  /** Nur an die Raumleitung: was sie gerade leiten kann (`ClientMessage` `lead`). */
  lead?: LeadState;
  /** Die Leitung hat die Partie angehalten. */
  paused?: true;
  /** Nachlese nach Partieende: am häufigsten falsch oder offen gebliebene Fragen, zusammengefasst und ohne Namen. */
  review?: ReviewItem[];
}

export type ServerMessage =
  /** `leader`: nur für einen Tisch-Bildschirm mit Token (#1399) – das Mitglied, für das er in der Lobby handeln darf. */
  | { type: 'welcome'; protocol: number; you: string; serverNow: number; leader?: string }
  | RoomMessage
  | GameMessage
  | { type: 'signal'; from: string; kind: 'react' | 'say'; value: string; clip?: string }
  /** Zeiger eines anderen Platzes am Spieltisch (`tableFocus` des Clients); nichts davon wird gespeichert. Darf übergangen werden. */
  | { type: 'tableFocus'; seat: number; zone: string | null; at: number | null }
  /**
   * Begegnung (#1585): `request` nur an den Empfänger (`from` = Absender), `start` an beide (`from`, `with`, `atMs` = Serverzeit),
   * `declined` nur an den Absender (ohne zu nennen, wer), `expired` an den Absender, wenn die Frist ohne Antwort verstrich.
   * Ältere Clients dürfen die Nachricht übergehen.
   */
  | { type: 'encounter'; event: 'request' | 'start' | 'declined' | 'expired'; from?: string; with?: string; kind: string; atMs?: number }
  /** Die Raumleitung ruft alle an ihre Plätze (#916). Clients ohne 3D-Tisch dürfen das übergehen. */
  | { type: 'gather'; from: string }
  /** Einladung in die Party, nur an die eingeladene Person; gilt `ttlMs`. Ablehnen wird nicht gemeldet. Darf übergangen werden. */
  | { type: 'partyInvite'; from: string; party: string; ttlMs: number }
  /** VR-Treffpunkt (#351): Vermittlungsdaten von einem anderen VR-Mitglied – nur an Brillen. */
  | { type: 'rtc'; from: string; signal: RtcSignal }
  /** VR-Treffpunkt (#351): Kopf eines anderen VR-Mitglieds ohne direkte Verbindung – nur an Brillen. */
  | { type: 'pose'; from: string; head: number[] }
  /** Echtzeit-Welten (#1616): gedrosselter WebSocket-Rückfall für Posen und Welt-Ereignisse – nur an Welten-Teilnehmer. */
  | { type: 'worldPose'; from: string; packet: string }
  | { type: 'worldEvent'; from: string; payload: string }
  /**
   * Figurenzauber, je Empfänger eigens gebaut: `view` (eigene Sicht, nie fremde Rollen vor der Auflösung), `result` (Antwort
   * auf die eigene Aktion), `effect` (nur an Lebende mit Sicht darauf), `correct` (eigene Pose abgelehnt: dorthin zurück). `cue` (nur gehört: Art und ungefährer Ort, ohne wer, an Lebende in Hörweite ohne Sicht).
   */
  | { type: 'figur'; now: number; view?: FzView; result?: FzResult; effect?: FzEffect; cue?: FzCue; said?: { from: string; say: number }; correct?: { round: number; p: [number, number, number] } }
  /** Figurenzauber: Lage einer anderen, lebenden Figur. */
  | { type: 'figurPose'; from: string; p: [number, number, number]; yaw: number; a?: string }
  /**
   * Weltgegenstände (Item-System A1, #2038), nur an Welten-Teilnehmer in Welt-Räumen. `full`: Anfangsstand, ersetzt die Liste
   * (kann in mehreren Nachrichten kommen, nur die erste trägt `full`). `appear`: neu oder in der Menge geändert (gleiche
   * Kennung = Stapel gewachsen). `gone`: verschwunden (aufgehoben, verfallen, verdrängt, neue Welt). `result`: Antwort auf ein
   * `worldItemPickup`, nur an den Absender; bei `ok` buchen die Clients die Menge in ihren Beutel (genau einmal je `op`).
   * `now` ist die Serverzeit; alle Zeiten der Einträge sind Serverzeit. Ältere Clients dürfen die Nachricht übergehen.
   */
  | { type: 'worldItems'; now: number; full?: true; appear?: WorldItem[]; gone?: WorldItemGone[]; result?: WorldItemResult }
  /**
   * Kreiskiste (Item-System B, #2040), nur an Welten-Teilnehmer geschlossener Welt-Räume. `view`: neuer Stand (an alle bei jeder
   * Änderung, je Empfänger mit seinen Rechten); `result`: Antwort auf ein `worldChest`, nur an den Absender (bei `ok` mit `take`
   * buchen die Clients `item`/`count` in ihren Beutel, bei Ablehnung von `put` zurück); `grants`: offene Anteile aus „aufteilen“,
   * gutschreiben und mit `ack` bestätigen (genau einmal je Kennung).
   */
  | { type: 'worldChest'; now: number; view?: ChestView; result?: ChestResult; grants?: ChestGrant[] }
  /**
   * Öfen und Werkbankstufen (#1802), nur an Welten-Teilnehmer. `view`: Stand der Welt (Restzeiten in ms); `result`: Antwort nur
   * an den Absender (bei Ablehnung gehen die Zutaten zurück in den Beutel); `grants`: Gutschriften, mit `ack` bestätigen.
   * Ältere Clients dürfen die Nachricht übergehen.
   */
  | { type: 'worldOfen'; view?: OfenView; result?: OfenResult; grants?: OfenGrant[] }
  /**
   * Tauschfenster (Item-System C, #2041), nur an Welten-Teilnehmer geschlossener Welt-Räume mit Schalter `welten-tausch`.
   * `view`: Stand für den Empfänger (laufender Tausch, Rest des Tageslimits, Verlauf aus festen Bausteinen); `result`: Antwort
   * nur an den Absender; `grants`: Anteile (Rückgabe oder Tauschgut), gutschreiben und mit `ack` bestätigen (genau einmal je Kennung).
   */
  | { type: 'worldTrade'; now: number; view?: TradeView; result?: TradeResult; grants?: ChestGrant[] }
  /**
   * Klassenchat aus festen Bausteinen (#1865): neue Nachricht (`entries` mit einem Eintrag) oder bei `history` der
   * Verlauf für Neuankömmlinge (höchstens 50). Nur in geschlossenen Welt-Räumen mit Raumcode, nur an Welten-Teilnehmer.
   * Absender, Name und Zeit setzt der Server; nie Freitext. Ältere Clients dürfen die Nachricht übergehen.
   */
  | { type: 'classChat'; entries: ClassChatEntry[]; history?: true }
  /** Klassenstadt: dieses Gerät gehört einer Klassenleitung (nur an sie; sie darf „Ruhe bitte“). Ältere Clients dürfen die Nachricht übergehen. */
  | { type: 'classRole'; lead: true }
  /** Abstimmung am Rundenende; `null`, wenn keine (mehr) läuft. */
  | { type: 'afterGame'; after: AfterGameInfo | null }
  /** Die Raumleitung hat die Anfrage abgelehnt (nur an die fragende Person). */
  | { type: 'joinDenied' }
  | { type: 'error'; code: ErrorCode; message: string }
  | { type: 'kicked' }
  /** Anklopfen (#1120): warten auf die Raumleitung, abgelehnt oder ohne Antwort abgelaufen. Danach schließt der Server. */
  | { type: 'knock'; state: 'waiting' | 'denied' | 'timeout' }
  /** Antwort auf `pushSubscribe`/`pushUnsubscribe` und nach `hello`: gilt für das Gerät des Empfängers, geht nur an ihn. */
  | { type: 'pushState'; enabled: boolean }
  | { type: 'pong'; serverNow: number };

/** Statt einer Mitgliedsnummer im `welcome` eines Tisch-Bildschirms. */
export const DISPLAY_MEMBER = '@display';

/**
 * Was ein Tisch-Bildschirm mit Token der Raumleitung senden darf (Beamer-Fenster, #1399): nur Lobby-Arbeit –
 * Plätze, Teams, Bots, Countdown und Start. Der Raum prüft dazu wie sonst, ob das Mitglied die Raumleitung ist.
 */
export const DISPLAY_LEADER_MESSAGES = ['placeMember', 'unseat', 'setTeam', 'shuffleTeams', 'setSeat', 'setSeatCount', 'fillSeats', 'countdown', 'start'] as const satisfies readonly ClientMessage['type'][];

/** Wie lange der Countdown der Party-Lobby läuft (#1399). */
export const COUNTDOWN_MS = 5000;

/**
 * Stand der Gegenstände und Blöcke in den Welten, den ein Client kennen muss, um eine Welt zu betreten oder einen
 * Speicherplatz zu lesen und zu schreiben. 2 = Brennofen und Backofen (#1802). Ältere Stände würden Unbekanntes beim
 * Speichern wegwerfen; sie werden stattdessen zum Neuladen aufgefordert.
 */
export const WORLD_BAU_STAND = 2;
const isBauStand = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 1000;

export type ErrorCode = 'badMessage' | 'protocol' | 'notAllowed' | 'roomFull' | 'badName' | 'notReady' | 'staleMove' | 'illegalMove' | 'tooLate' | 'tooFast';

// ---------------------------------------------------------------------------
// Prüfen eingehender Nachrichten: Alles vom Browser ist erst einmal unbekannt.

export function parseRtcSignal(v: unknown): RtcSignal | null {
  if (!isRecord(v)) return null;
  if ((v.kind === 'offer' || v.kind === 'answer') && isString(v.sdp, RTC_SDP_MAX)) return { kind: v.kind, sdp: v.sdp };
  if (v.kind === 'ice' && isString(v.candidate, RTC_CANDIDATE_MAX)) {
    return {
      kind: 'ice',
      candidate: v.candidate,
      ...(v.sdpMid === null || isString(v.sdpMid, 50) ? { sdpMid: v.sdpMid as string | null } : {}),
      ...(v.sdpMLineIndex === null || isInt(v.sdpMLineIndex, 0, 100) ? { sdpMLineIndex: v.sdpMLineIndex as number | null } : {}),
    };
  }
  return v.kind === 'bye' ? { kind: 'bye' } : null;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isString = (v: unknown, max = 200): v is string => typeof v === 'string' && v.length <= max;
const isInt = (v: unknown, min = 0, max = 1_000_000): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const isLevel = (v: unknown): v is BotLevel => v === 'easy' || v === 'medium' || v === 'hard';
const isBotId = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9][a-z0-9-]{0,39}$/.test(v);
const inviteField = (v: unknown): { invite?: string } => (isRoomInvite(v) ? { invite: v } : {});
function partyProofField(v: unknown): { party?: { code: string; key: string } } {
  if (!v || typeof v !== 'object') return {};
  const { code, key } = v as { code?: unknown; key?: unknown };
  const party = typeof code === 'string' && code.length <= 100 ? parseRoomCode(code) : null;
  return party && typeof key === 'string' && /^[A-Za-z0-9_-]{16,64}$/.test(key) ? { party: { code: party, key } } : {};
}
const isTime = (v: unknown): v is TimePresetId => v === 'relaxed' || v === 'normal' || v === 'fast';

/**
 * Liest eine Nachricht vom Browser. Ungültiges ergibt null.
 * `push.allowLocal` erlaubt Loopback-Abos nur im Testserver (siehe `parsePushSubscription`).
 */
export function parseClientMessage(raw: string, push: ParsePushOptions = {}): ClientMessage | null {
  if (raw.length > MAX_MESSAGE_LENGTH) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(data) || typeof data.type !== 'string') return null;
  const m = data;
  switch (m.type) {
    case 'hello':
      return isInt(m.protocol) && isString(m.token, 100) && m.token.length >= 16 && isString(m.name) && isString(m.avatar, 20)
        ? { type: 'hello', protocol: m.protocol, token: m.token, name: m.name, avatar: m.avatar, ...(typeof m.crest === 'string' && m.crest.length <= 120 ? { crest: m.crest } : {}), ...frameField(m.frame), ...(typeof m.figure === 'string' && m.figure.length <= MAX_FIGURE_TEXT ? { figure: m.figure } : {}), ...(m.knock === true ? { knock: true as const } : {}), ...inviteField(m.invite), ...partyProofField(m.party) }
        : null;
    case 'display':
      if (!isInt(m.protocol)) return null;
      if (m.token === undefined) return { type: 'display', protocol: m.protocol, ...inviteField(m.invite) };
      return isString(m.token, 100) && m.token.length >= 16 ? { type: 'display', protocol: m.protocol, token: m.token, ...inviteField(m.invite) } : null;
    case 'setName':
      return isString(m.name) && isString(m.avatar, 20) ? { type: 'setName', name: m.name, avatar: m.avatar, ...(typeof m.crest === 'string' && m.crest.length <= 120 ? { crest: m.crest } : {}), ...frameField(m.frame), ...(typeof m.figure === 'string' && m.figure.length <= MAX_FIGURE_TEXT ? { figure: m.figure } : {}) } : null;
    case 'setGame':
      return isString(m.gameId, 60) ? { type: 'setGame', gameId: m.gameId } : null;
    case 'setOption':
      // Verborgene Optionen (eigenes Paket, #218) sind länger; ob der Wert passt, prüft der Raum am Muster der Option.
      return isString(m.id, 60) && isString(m.value, 14000) ? { type: 'setOption', id: m.id, value: m.value } : null;
    case 'setCustomCardCatalog':
      if (m.catalog === null) return { type: 'setCustomCardCatalog', catalog: null };
      {
        // Nur Werte und Darstellung in sicheren Grenzen (#270, #277); fremde Felder fallen weg.
        const catalog = sanitizeCustomCardCatalog(m.catalog);
        return catalog ? { type: 'setCustomCardCatalog', catalog } : null;
      }
    case 'setTime':
      return isTime(m.time) ? { type: 'setTime', time: m.time } : null;
    case 'setRounds':
      return m.rounds === 1 || isSeriesRounds(m.rounds) ? { type: 'setRounds', rounds: m.rounds as number } : null;
    case 'setSeatCount':
      return isInt(m.count, 1, MAX_SEATS) ? { type: 'setSeatCount', count: m.count } : null;
    case 'setSeat': {
      if (!isInt(m.index, 0, MAX_SEATS - 1)) return null;
      if (m.seat === 'open') return { type: 'setSeat', index: m.index, seat: 'open' };
      if (!isRecord(m.seat) || !isLevel(m.seat.bot)) return null;
      if (m.seat.botId === undefined) return { type: 'setSeat', index: m.index, seat: { bot: m.seat.bot } };
      return isBotId(m.seat.botId) ? { type: 'setSeat', index: m.index, seat: { bot: m.seat.bot, botId: m.seat.botId } } : null;
    }
    case 'setPublic':
      return typeof m.isPublic === 'boolean' ? { type: 'setPublic', isPublic: m.isPublic } : null;
    case 'takeSeat':
      return isInt(m.index, 0, MAX_SEATS - 1) ? { type: 'takeSeat', index: m.index } : null;
    case 'setTeam':
      return isInt(m.index, 0, MAX_SEATS - 1) && isInt(m.team, 0, 9) ? { type: 'setTeam', index: m.index, team: m.team } : null;
    case 'kick':
      return isString(m.memberId, 20) ? { type: 'kick', memberId: m.memberId } : null;
    case 'unseat':
      return isInt(m.index, 0, MAX_SEATS - 1) ? { type: 'unseat', index: m.index } : null;
    case 'renameMember':
      return isString(m.memberId, 20) && isString(m.name) && isString(m.avatar, 20) ? { type: 'renameMember', memberId: m.memberId, name: m.name, avatar: m.avatar } : null;
    case 'setNamesLocked':
      return typeof m.locked === 'boolean' ? { type: 'setNamesLocked', locked: m.locked } : null;
    case 'setTakeBack':
      return typeof m.allowed === 'boolean' ? { type: 'setTakeBack', allowed: m.allowed } : null;
    case 'answerTakeBack':
      return typeof m.accept === 'boolean' ? { type: 'answerTakeBack', accept: m.accept } : null;
    case 'afterVote':
      return m.choice === 'again' || m.choice === 'other' ? { type: 'afterVote', choice: m.choice } : null;
    case 'afterPropose':
      return isString(m.gameId, 60) && m.gameId !== AFTER_RANDOM ? { type: 'afterPropose', gameId: m.gameId } : null;
    case 'afterPick':
      return isString(m.gameId, 60) ? { type: 'afterPick', gameId: m.gameId } : null;
    case 'answerJoin':
      return isString(m.memberId, 20) && typeof m.ok === 'boolean' ? { type: 'answerJoin', memberId: m.memberId, ok: m.ok } : null;
    case 'answerKnock':
      return isString(m.id, 20) && typeof m.ok === 'boolean' ? { type: 'answerKnock', id: m.id, ok: m.ok } : null;
    case 'setAcceptRequests':
      return typeof m.allowed === 'boolean' ? { type: 'setAcceptRequests', allowed: m.allowed } : null;
    case 'askToJoin':
    case 'cancelAskToJoin':
    case 'acceptAllJoins':
      return { type: m.type };
    case 'lead': {
      const command = m.command as Record<string, unknown> | null;
      if (!command || typeof command !== 'object') return null;
      const kind = command.kind;
      if (kind === 'pause' || kind === 'resume' || kind === 'more' || kind === 'skip' || kind === 'reveal') return { type: 'lead', command: { kind } };
      return kind === 'judge' && isInt(command.seat, 0, MAX_SEATS - 1) && typeof command.ok === 'boolean' ? { type: 'lead', command: { kind, seat: command.seat as number, ok: command.ok } } : null;
    }
    case 'move':
      return isInt(m.version) && 'move' in m && m.move !== undefined && JSON.stringify(m.move).length <= MAX_MOVE_LENGTH ? { type: 'move', version: m.version, move: m.move } : null;
    case 'react':
      if (!isString(m.emoji, 20)) return null;
      // Eine ungültige Kennung verwirft nur die Bewegung, das Emoji bleibt.
      return isClipId(m.clip) ? { type: 'react', emoji: m.emoji, clip: m.clip } : { type: 'react', emoji: m.emoji };
    case 'encounter':
      return (m.op === 'ask' || m.op === 'yes' || m.op === 'no') && isString(m.peer, 60) && isEncounterKindId(m.kind) ? { type: 'encounter', op: m.op, peer: m.peer, kind: m.kind } : null;
    case 'tableFocus':
      if (m.zone === null) return { type: 'tableFocus', zone: null, at: null };
      if (typeof m.zone !== 'string' || !TABLE_ZONE_PATTERN.test(m.zone) || !(m.at === null || isInt(m.at, 0, TABLE_AT_MAX))) return null;
      return { type: 'tableFocus', zone: m.zone, at: m.zone === 'hand' ? null : (m.at as number | null) };
    case 'say':
      return isString(m.phrase, 40) ? { type: 'say', phrase: m.phrase } : null;
    case 'placeMember':
      return isString(m.memberId, 60) && isInt(m.index, 0, MAX_SEATS - 1) ? { type: 'placeMember', memberId: m.memberId, index: m.index } : null;
    case 'countdown':
      return typeof m.on === 'boolean' ? { type: 'countdown', on: m.on } : null;
    case 'start':
      return { type: 'start', ...(typeof m.rotate === 'boolean' ? { rotate: m.rotate } : {}) };
    case 'pushSubscribe': {
      const subscription = parsePushSubscription(m.subscription, push);
      return subscription ? { type: 'pushSubscribe', subscription } : null;
    }
    case 'leaveSeat':
    case 'fillSeats':
    case 'shuffleTeams':
    case 'toLobby':
    case 'resign':
    case 'returnSeat':
    case 'takeBack':
    case 'leave':
    case 'pushUnsubscribe':
    case 'ping':
      return { type: m.type };
    case 'xr':
    case 'voice':
      return typeof m.on === 'boolean' ? { type: m.type, on: m.on } : null;
    case 'reportVoice':
      if (m.member === undefined) return { type: 'reportVoice' };
      return isString(m.member, 20) ? { type: 'reportVoice', member: m.member } : null;
    case 'setVoice':
      return typeof m.allowed === 'boolean' ? { type: 'setVoice', allowed: m.allowed } : null;
    case 'releaseVoice':
      if (m.member === undefined) return { type: 'releaseVoice' };
      return isString(m.member, 20) ? { type: 'releaseVoice', member: m.member } : null;
    case 'setQuiet':
      return typeof m.on === 'boolean' ? { type: 'setQuiet', on: m.on } : null;
    case 'worldMode':
      return isWorldMode(m.want) ? { type: 'worldMode', want: m.want } : null;
    case 'worldModeVote':
      return typeof m.yes === 'boolean' ? { type: 'worldModeVote', yes: m.yes } : null;
    case 'closeVillage':
      return { type: 'closeVillage' };
    case 'tableRound': {
      if (!isTableOrt(m.ort)) return null;
      if (m.code === null) return { type: 'tableRound', ort: m.ort, code: null };
      const code = isString(m.code, 100) ? parseRoomCode(m.code) : null;
      return code && isString(m.gameId, 60) ? { type: 'tableRound', ort: m.ort, code, gameId: m.gameId } : null;
    }
    case 'gather':
      return { type: 'gather' };
    case 'partyInvite': {
      const party = isString(m.party, 100) ? parseRoomCode(m.party) : null;
      return party && isString(m.member, 20) ? { type: 'partyInvite', member: m.member, party } : null;
    }
    case 'reportMember':
      return isString(m.member, 20) ? { type: 'reportMember', member: m.member } : null;
    case 'rtc': {
      const signal = parseRtcSignal(m.signal);
      return isString(m.to, 20) && signal ? { type: 'rtc', to: m.to, signal } : null;
    }
    case 'pose':
      return Array.isArray(m.head) && m.head.length === POSE_LENGTH && m.head.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 100)
        ? { type: 'pose', head: m.head.map((n) => Math.round((n as number) * 1000) / 1000) }
        : null;
    case 'world':
      return typeof m.on === 'boolean' ? { type: 'world', on: m.on, ...(isBauStand(m.bau) ? { bau: m.bau } : {}) } : null;
    case 'worldPose':
      return isString(m.packet, WORLD_POSE_MAX) && m.packet.length > 0 ? { type: 'worldPose', packet: m.packet } : null;
    case 'worldEvent':
      return isString(m.payload, WORLD_EVENT_MAX) && m.payload.length > 0 && (m.to === undefined || isString(m.to, 20))
        ? { type: 'worldEvent', payload: m.payload, ...(m.to !== undefined ? { to: m.to } : {}) }
        : null;
    case 'worldItemSpawn': {
      if (!Array.isArray(m.items) || m.items.length === 0 || m.items.length > WORLD_ITEM_SPAWN_BATCH) return null;
      const items: { item: string; count: number; pos: [number, number, number]; src: WorldItemSource }[] = [];
      for (const raw of m.items as Record<string, unknown>[]) {
        if (!raw || typeof raw !== 'object') return null;
        const pos = cleanWorldItemPos(raw.pos);
        if (!isWorldItemKind(raw.item) || !isWorldItemCount(raw.count) || !pos || !(WORLD_ITEM_SOURCES as readonly unknown[]).includes(raw.src)) return null;
        items.push({ item: raw.item, count: raw.count, pos, src: raw.src as WorldItemSource });
      }
      return { type: 'worldItemSpawn', items };
    }
    case 'worldItemPickup':
      return isWorldItemId(m.id) && typeof m.op === 'string' && WORLD_ITEM_OP_PATTERN.test(m.op) ? { type: 'worldItemPickup', id: m.id, op: m.op } : null;
    case 'worldChest': {
      if (typeof m.op !== 'string' || !CHEST_OP_PATTERN.test(m.op) || !m.action || typeof m.action !== 'object') return null;
      const a = m.action as Record<string, unknown>;
      const slotOk = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 64;
      let action: ChestClientAction | null = null;
      if (a.act === 'put' && isChestItem(a.item) && isChestCount(a.count)) action = { act: 'put', item: a.item, count: a.count };
      else if (a.act === 'take' && slotOk(a.slot) && isChestCount(a.count)) action = { act: 'take', slot: a.slot, count: a.count };
      else if (a.act === 'split' && slotOk(a.slot)) action = { act: 'split', slot: a.slot };
      else if (a.act === 'role' && isString(a.member, 40) && (CHEST_ROLES as readonly unknown[]).includes(a.role)) action = { act: 'role', member: a.member, role: a.role as ChestRole };
      else if (a.act === 'config') {
        const config = cleanChestConfig(a.config);
        if (config) action = { act: 'config', config };
      } else if (a.act === 'sync') action = { act: 'sync' };
      else if (a.act === 'ack' && typeof a.grant === 'string' && /^g[a-z0-9]{1,8}$/.test(a.grant)) action = { act: 'ack', grant: a.grant };
      return action ? { type: 'worldChest', op: m.op, action } : null;
    }
    case 'worldOfen': {
      if (typeof m.op !== 'string' || !OFEN_OP_PATTERN.test(m.op)) return null;
      const action = cleanOfenAction(m.action);
      return action ? { type: 'worldOfen', op: m.op, action } : null;
    }
    case 'worldTrade': {
      if (typeof m.op !== 'string' || !TRADE_OP_PATTERN.test(m.op) || !m.action || typeof m.action !== 'object') return null;
      const a = m.action as Record<string, unknown>;
      let action: TradeClientAction | null = null;
      if (a.act === 'invite' && isString(a.to, 40)) action = { act: 'invite', to: a.to };
      else if ((a.act === 'offer' || a.act === 'withdraw') && isChestItem(a.item) && isChestCount(a.count)) action = { act: a.act, item: a.item, count: a.count };
      else if (a.act === 'accept' || a.act === 'decline' || a.act === 'confirm' || a.act === 'cancel' || a.act === 'sync') action = { act: a.act };
      else if (a.act === 'ack' && isTradeGrantId(a.grant)) action = { act: 'ack', grant: a.grant };
      return action ? { type: 'worldTrade', op: m.op, action } : null;
    }
    case 'figur': {
      const action = cleanAction(m.action);
      return action ? { type: 'figur', action } : null;
    }
    case 'figurPose': {
      const p = m.p;
      if (!isInt(m.round, 0, 1_000_000_000) || !Array.isArray(p) || p.length !== 3 || !p.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 1000)) return null;
      if (typeof m.yaw !== 'number' || !Number.isFinite(m.yaw) || Math.abs(m.yaw) > 1000 || (m.a !== undefined && !isClipId(m.a))) return null;
      const round2 = (n: number) => Math.round(n * 100) / 100;
      return { type: 'figurPose', round: m.round, p: [round2(p[0] as number), round2(p[1] as number), round2(p[2] as number)], yaw: round2(m.yaw), ...(m.a !== undefined ? { a: m.a as string } : {}) };
    }
    default:
      return null;
  }
}
