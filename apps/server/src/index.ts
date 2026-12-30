import { DurableObject } from 'cloudflare:workers';
import { CLIENT_PARAM, FRIEND_DATA_MAX, Party, PARTY_IDLE_MS, PARTY_MAX_MEMBERS, type PartyServerMessage, type PartySnapshot, MessageBudget, PROTOCOL_VERSION, accessFor, budgetFor, FRIEND_SHARDS, friendShard, logCode, groupByShard, isFriendEntryStale, isFriendSlot, parseFriendRead, parseFriendWrite, addRingSub, claimRing, pruneRing, removeRingSub, parsePushSubscription, pushPayload, RING_TTL_S, type Access, type FriendEntry, type RingEntry,
  type TournamentOperatorEntry,
} from '@brett-und-blatt/online';
import { exchangeCode } from './oidc';
import { handleRedeem } from './redeem';
import { handleSession } from './sitzung';
import { classSheetAnswers, classSheetChange, sweepClassSheets } from './classSheets';
import { handleMailbox, type DepositOutcome } from './mailbox';
import { ackNotes, ackQuestItems, addNote, addQuestConfirmation, addQuestOffer, applyQuestSetting, applyReport, decideBind, decideRedeem, depositCode, dropRedeemed, emptyMailbox, mailboxExpired, mailboxView, mayOpenMailbox, parseMailboxPath, parseRedeemCode, touchMailbox, type MailboxNote, type MailboxQuest, type MailboxSettings, type MailboxStand, type MailboxState, type MailboxView, type MailboxVillage, type RedeemEntry, type RedeemOutcome } from '@brett-und-blatt/online';
import Anthropic from '@anthropic-ai/sdk';
import { BENCH_BODY_MAX, type BenchReport } from '@brett-und-blatt/online';
import { benchRuns, handleBenchReport, recordBench } from './benchmark';
import { LIMITS } from '@brett-und-blatt/weltbau';
import { AI_MAX_CARDS, AI_TOPIC_MAX, isAiMode, learnJob, sanitizeMix } from '@brett-und-blatt/engine';
import { FEATURE_OFF_MESSAGE, classFeatureBlocked, featureOnFor, featureOnForAll, featuresAnswer, featuresFromEnv, featuresMessage, testCodesFromEnv, ownTestCodesFromEnv, type Feature } from '@brett-und-blatt/online';
import { AI_PLATFORM_MODEL, AI_RESERVE_MICROS, aiCodeAllowed, aiCostMicros, allowedOrgsFromEnv, budgetFromEnv, checkAiQuota, classAiAllowance, orgAiAllowance, recordAiUse, rollAiQuota, teacherLimitFromEnv, usedBy, type AiCheck, type AiQuotaState, type AiWho } from '@brett-und-blatt/online';
import { WORLD_CHUNK_STORAGE_PREFIX } from '@brett-und-blatt/online';
import { ownEntry } from '@brett-und-blatt/online';
import { decodePath, openListAccepts, partyAccepts, tournamentHelloAttachment, type TournamentAttachment } from './attachments';
import { senderHash, senderSecret } from './senderHash';
import { catalogResponse } from './catalogResponse';
import { storePackFile, type UploadResult } from './libraryUpload';
import {
  FLOW_TTL_MS,
  TICKET_TTL_MS,
  ACCOUNT_PROVIDERS,
  accountLockId,
  buildAuthorizeUrl,
  createAccountLock,
  isAccountProvider,
  PAIRING_MAX_ENVELOPE,
  PAIRING_TTL_MS,
  createPairing,
  isPairingExpired,
  joinPairing,
  mayCancelPairing,
  pairingPublic,
  pairingStatus,
  parsePairingCode,
  putEnvelope,
  randomPairingCode,
  type PairingState,
  providerErrorReason,
  openAccountLock,
  randomToken,
  saveAccountLock,
  sha256Url,
  ticketValid,
  isPlausibleClientId,
  type AccountProvider,
  type AccountRecord,
  type FlowRecord,
  type TicketRecord,
  BACKUP_ID_PATTERN,
  BACKUP_TTL_MS,
  BACKUP_DELETED,
  isBackupTombstone,
  WORLD_BOX_ID_PATTERN,
  SHARED_WORLD_ID,
  sharedWorldAlwaysAllowed,
  WORLD_BOX_TTL_MS,
  WORLD_SLOT_MAX_CHARS,
  WORLD_SLOTS_PER_CLASS,
  WORLD_SLOTS_PER_PASS,
  classWorldDenied,
  isWorldSlotAction,
  WORLD_BAU_STAND,
  worldSlotAct,
  type WorldSlotStorage,
  CLASS_TTL_MS,
  addClassPack,
  SPEEDRUN_LEVELS,
  checkRunSubmission,
  mayUseRuns,
  recordRun,
  runBoard,
  emptyRankBoard,
  recordClassRank,
  emptyRank,
  sortRanking,
  recordPublicRank,
  nextPublicRankExpiry,
  prunePublicRank,
  publicRankView,
  type RankBoardState,
  type RankReport,
  type PublicRankState,
  type RunStore,
  announceClassRoom,
  closeClassRoom,
  aggregateDue,
  cleanDueReport,
  mayReportDue,
  clearProgress,
  markProgress,
  mayStoreProgress,
  removeClassPack,
  addClassTask,
  nextSheetExpiry,
  SHEET_BLOB_MAX_CHARS,
  removeClassTask,
  setClassPackWindow,
  PUBLIC_PACK_MAX_BYTES,
  decidePublicPack,
  emptyPublicLibrary,
  isPublicPackId,
  markUploaded,
  mayUploadPublic,
  operatorPublicPacks,
  ownPublicPacks,
  pruneUploads,
  anonymizePublicPacks,
  nextPublicLibraryWakeup,
  publicListing,
  removePublicPack,
  submitPublicPack,
  type PublicLibraryState,
  addClassTool,
  removeClassTool,
  pruneClassTools,
  findClassTool,
  classToolView,
  toolPutPack,
  toolPackWindow,
  setLeadKey,
  classRoles,
  OpenRoomDirectory,
  SeekingBoard,
  boardEligible,
  parseBoardMessage,
  type BoardServerMessage,
  type SeekMatch,
  Room,
  SERIES_CODE_PATTERN,
  SeriesBook,
  TOURNAMENT_CODE_PATTERN,
  Tournament,
  applyBackupPut,
  classView,
  configureClass,
  createClass,
  decide,
  enrollMember,
  classLoginList,
  maySeekSchool,
  classSchoolView,
  noteSchoolRequest,
  applySchool,
  askLogin,
  doneLogin,
  setMemberLogin,
  isClassExpired,
  joinClass,
  markSeen,
  clearSeen,
  leaveClass,
  isBlockedLead,
  mayDissolve,
  putCard,
  setClassGoal,
  giveToGoal,
  addClassCoop,
  removeClassCoop,
  reportCoop,
  hangMaibaumSign,
  parseClassCode,
  randomClassCode,
  removeMember,
  setLead,
  updateMember,
  listingNeedsSync,
  parseRoomCode,
  parseTableSeat,
  type TableSeat,
  parseTournamentMessage,
  parseTournamentSettings,
  parseFieldCount,
  applyTournamentMessage,
  parseEntrants,
  parseSeriesLink,
  parseSeed,
  parsePointRules,
  randomRoomCode,
  DORF_CAPACITY,
  MUTSCHELBACH_CAPACITY,
  MUTSCHELBACH_CODES,
  TAVERN_CAPACITY,
  TAVERN_CODES,
  mutschelbachInstances,
  isReservedRoomCode,
  pickMutschelbach,
  tavernNumber,
  serverBotRunner,
  type ClassState,
  type MatchRoomConfig,
  type OpenRoomListing,
  type OpenRoomsMessage,
  type RoomDeps,
  type RoomReport,
  type RoomSnapshot,
  type SeriesEntry,
  type SeriesRecord,
  type SeriesView,
  type PointScheme,
  type ServerMessage,
  type StoredBackup,
  type TournamentServerMessage,
  type TournamentSettings,
  type PointRules,
  type StoredTournamentSnapshot,
  BRAKE_GLOBAL_RULES,
  BRAKE_GLOBAL_SENDER,
  BRAKE_DAY_MS,
  BRAKE_HOUR_MS,
  BRAKE_RULES,
  brakeCount,
  brakeGlobalApplies,
  brakeHourCount,
  brakeWait,
  senderKey,
  ERROR_BODY_MAX,
  ERROR_KEEP_DAYS,
  type ErrorReport,
  type BrakeKind,
  type BrakeState,
} from '@brett-und-blatt/online';
import { parseIceProof } from './iceProof';
import { runWecker } from './wecker';
import { errorOverview, handleErrorReport, recordError, sweepErrors } from './errors';
import {
  PACKAGE_TTL_MS,
  authorizePackage,
  isPackageExpired,
  packageRecord,
  validPackageSize,
  type PackageRecord,
  SHARE_ID_PATTERN,
  SHARE_TTL_MS,
  isExpired,
  mayRemoveShare,
  putShare,
  type ShareRecord,
  LOCK_ID_PATTERN,
  LOCK_TTL_MS,
  changeLock,
  createLock,
  lockExpiresAt,
  mayRemoveLock,
  openLock,
  resetLock,
  saveLock,
  type LockOutcome,
  type LockRecord,
} from '@brett-und-blatt/online';
import {
  BOARD_PUSH_MAX_AGE_MS,
  boardPushFromJSON,
  boardPushKinds,
  boardPushToJSON,
  deliverBoardPush,
  newBoardPushState,
  type BoardPushState,
  type BoardSignature,
  claimSilently,
  forgetTournamentPush,
  DELETED_PASS_AVATAR,
  DELETED_PASS_NAME,
  deliverTurnPush,
  parseClientMessage,
  nextPushWakeup,
  ownsToken,
  pushStateFromJSON,
  pushStateToJSON,
  runTournamentPush,
  type PushSender,
  type PushSubscriptionData,
  type TournamentPushState,
} from '@brett-und-blatt/online';
import { BOT_BUDGET_MS, BOT_PAUSE_MS, BOT_STEP_MS } from './bots';
import { bibelQuiz } from './bibelquiz';
import { kompendium } from './kompendium';
import { ladeKataloge } from './kataloge';
import { wortspielKataloge } from './wortspiele';
import { onlineGames } from './games';
import { officialLearnFor } from './lernpakete';
import { GROUP_ID, GROUP_REQUEST_MAX_CHARS, groupActionAlwaysAllowed } from '@brett-und-blatt/werkort/group';
import { BuildSite } from './baustelle';
import { WorkGroup } from './gruppe';
import { CITY_ACTIONS, CITY_LEAVE, CityWork } from './stadtwelt';
import { changeCircleGroups, circleAct, type CircleChange } from './kreisgruppen';
import { MineSite } from './abbauberg';
import { MINE_KEY } from '@brett-und-blatt/abbauberg';
import { sharedMine } from '@brett-und-blatt/world-mutschelbach/abbauberge';
import { SharedWorld } from './weltGeteilt';
import { isOperator } from './operator';
import { mayReview, voiceReviewRoute } from './vorleserPruefung';
import { cleanupClass, cleanupMailboxes, cleanupOrder, cleanupPublicRank, cleanupRings, isClassCleanup, runCleanup, type Cleanup, type CleanupResult } from './aufraeumen';
import { BUILD_SITE_ID, REWIND_KINDS, rewindLogTarget, rewindLook, rewindOrder, rewindPrepare, rewindTarget, rewindTime, runRewind, type Rewindable, type RewindKind, type RewindPoint } from './rewind';

export { BuildSite, CityWork, MineSite, SharedWorld, WorkGroup };
import { allowLocalPush, makePushSender, pushConfigured } from './push';
import {
  answerOffer,
  decideRequest,
  emptyDesk,
  openRequests,
  requestsOf,
  nextDeskExpiry,
  pruneDesk,
  withdrawRequests,
  setApproved,
  submitRequest,
  type OrgDeskState,
  configureOrg,
  createInvite,
  createOrg,
  isOrgExpired,
  leaveOrg,
  mayDissolveOrg,
  decideClass,
  detachClass,
  addLibraryPack,
  removeLibraryPack,
  announceOrgRoom,
  mayReadPasses,
  storePasses,
  tokenOfMember,
  closeOrgRoom,
  dropClass,
  requestClass,
  schoolClassList,
  maySeeSchoolClass,
  offerRoles,
  ORG_TTL_MS,
  ORG_KINDS,
  orgView,
  parseOrgCode,
  randomOrgCode,
  redeemInvite,
  enrollOrgMember,
  removeOrgMember,
  revokeInvite,
  revokeRoles,
  rolesOf,
  orgCapabilities,
  isOrgRole,
  type OrgRole,
  updateOrgMember,
  type OrgState,
} from '@brett-und-blatt/online';

/**
 * Der Spieleserver auf Cloudflare – nur ein dünner Adapter: Die ganze Spiellogik
 * steckt in `packages/online` (Klasse `Room`) und in den Spielmodulen.
 *
 * - `POST /rooms` erstellt einen Raum und antwortet mit seinem Emoji-Code.
 * - `GET /rooms` bzw. `GET /rooms/open` liefert offene Spiele der letzten 60 Minuten;
 *   mit WebSocket-Upgrade kommt die Liste live (bei jeder Änderung neu).
 * - `GET /rooms/<code>` mit WebSocket-Upgrade betritt einen Raum.
 * - `GET /mutschelbach` zeigt den Füllstand der öffentlichen Stadt-Instanzen „Mutschelbach 1–7“, `POST /mutschelbach` nennt die erste mit freiem Platz (D2 #2161; legt sie bei Bedarf an). Das Dorf hat keine öffentlichen Instanzen mehr.
 * - `POST /taverne` nennt die erste öffentliche Taverne mit freiem Platz (#916; nur mit TURN-Schlüsseln).
 * - `POST /turniere` legt ein Turnier an, `GET /turniere/<Code>` mit WebSocket-Upgrade öffnet die Turnierseite.
 * - `GET /bibelquiz/fragen` liefert den Fragenkatalog des Bibel-Quiz (liegt nicht im Browser-Bundle).
 * - `GET /kompendium/fragen` liefert das Fragen-Kompendium (liegt nicht im Browser-Bundle, #1088).
 * - `GET /wortspiele/kategorien`, `/wer-bin-ich`, `/begriffe` liefern die Kataloge der Wortspiele.
 * - `PUT`/`DELETE /freunde/<Fach>` und `POST /freunde/lesen` (#1120): verschlüsselte Zettel von Freunden; der Server
 *   sieht nur undurchsichtige Fächer (`packages/online/src/friends.ts`).
 * - `GET`/`PUT /sicherung/<Kennung>` lädt bzw. schreibt eine im Browser verschlüsselte Sicherung
 *   (Narrenhof-Fortschritt). Der Server sieht nur Kennung und Datensalat.
 * - `POST /welten/<Kennung>` (#1850, Schalter `welten-speichern`): Welt-Plätze eines Passes anlegen, laden, überschreiben,
 *   löschen; Klassenwelten über `POST /klassen/<Code>` mit denselben Aktionen (`packages/online/src/worldSlots.ts`).
 * - `POST /welten-geteilt` gibt eine Welt frei, `POST /welten-geteilt/<Kennung>` führt eine Aktion darin aus (#1850, Schalter
 *   `welten-teilen`; `packages/online/src/sharedWorld.ts`).
 * - `POST /gruppen` legt eine Gruppe des Aufbauspiels an, `POST /gruppen/<Kennung>` führt eine Aktion darin aus (#2577, Schalter
 *   `aufbau-gruppen`; Rechte und Ablauf in `packages/werkort/src/group.ts`).
 * - `GET /gruppen/<Kennung>/runde` (WebSocket) baut gemeinsam am Werkort der Gruppe (`packages/werkort/src/live`).
 * - `GET /abbauberge/<Kennung>` (WebSocket) gräbt an einem gemeinsamen Abbauberg, `POST` mit `{ action: 'forget', key }` löscht das
 *   eigene Konto dort (#2577, Schalter `abbauberge`; `packages/abbauberg`).
 * - `GET /stadtwelt/offen/runde` und `/stadtwelt/klasse/<Code>/runde` (WebSocket) bauen am gemeinsamen Stand einer Stadt, `POST` ohne
 *   `/runde` lädt ihn oder führt eine Aufgabe der Leitung aus (#2577, Schalter `stadtwelt`; `stadtwelt.ts`).
 *
 * Jeder Raum ist ein eigenes Durable Object (ein kleiner Server mit Speicher),
 * angelegt in der EU.
 */

interface Env {
  ROOMS: DurableObjectNamespace<GameRoom>;
  /** Partys (#1875): dauerhafte Kreise neben den Spielräumen, Vermittlung für den Sprachchat. */
  PARTIES: DurableObjectNamespace<PartyRoom>;
  LOBBY_REGISTRY: DurableObjectNamespace<LobbyRegistry>;
  BACKUPS: DurableObjectNamespace<BackupVault>;
  /** Welt-Plätze eines Passes (#1850, Schalter `welten-speichern`). */
  WORLD_VAULTS: DurableObjectNamespace<WorldVault>;
  ATTEMPTS: DurableObjectNamespace<AttemptLimiter>;
  PASS_LOCKS: DurableObjectNamespace<PassLock>;
  SHARES: DurableObjectNamespace<PassShare>;
  /** Geteilte Anki-Pakete mit Medien (#101, L7): Verwaltung im Durable Object, die verschlüsselten Bytes in R2 (EU). */
  PACKAGE_SHARES: DurableObjectNamespace<PackageShare>;
  PACKAGES: R2Bucket;
  /** Vorgerenderte Vorleser-MP3s (#1444), Schlüssel = Hash des Sprechtexts; liegt außerhalb des Browser-Bundles. */
  VORLESER: R2Bucket;
  CLASSES: DurableObjectNamespace<ClassRoom>;
  SERIES: DurableObjectNamespace<SeriesRoom>;
  ORGS: DurableObjectNamespace<OrgRoom>;
  ORG_DESK: DurableObjectNamespace<OrgDesk>;
  ACCOUNT_FLOWS: DurableObjectNamespace<AccountFlow>;
  ACCOUNT_LOCKS: DurableObjectNamespace<AccountLockBox>;
  /** Pässe per QR-Code oder Kurzcode übertragen (#732): ein Objekt je Kurzcode, drei Minuten. */
  PAIRINGS: DurableObjectNamespace<PassPairing>;
  FRIENDS: DurableObjectNamespace<FriendBoard>;
  /** Monatsbudget und Kontingente der Plattform-KI (#1055): ein einziges Objekt. */
  AI_BUDGET: DurableObjectNamespace<AiBudget>;
  /** Öffentliche Lernpakete-Bibliothek (#1144). */
  PUBLIC_LIBRARY: DurableObjectNamespace<PublicLibrary>;
  /** Backzeit-Gutscheine aus den Hausaufträgen: eingelöste Kennungen (ein einziges Objekt). */
  REDEEMS: DurableObjectNamespace<RedeemLedger>;
  /**
   * Schlüssel der Backzeit-Gutscheine (64 Hex-Zeichen, `wrangler secret put BACKZEIT_KEY`); dieselben Bytes liegen in
   * Home Assistant. Fehlt er, gibt es `/einloesen` nicht (Plan `docs/spiele/hausauftraege-backzeit.md`).
   */
  BACKZEIT_KEY?: string;
  /** Plattform-Schlüssel für die KI-Erstellung (`wrangler secret put ANTHROPIC_API_KEY`). Fehlt er, gibt es die Plattform-KI nicht. */
  ANTHROPIC_API_KEY?: string;
  /** Monatsbudget in US-Cent (Vorgabe 1100 ≈ 10 €) und Anfragen je Lehrkraft im Monat (Vorgabe 20). */
  AI_BUDGET_USD_CENTS?: string;
  AI_TEACHER_MONTHLY?: string;
  /** Testbetrieb: nur diese Schul- und Klassencodes (durch Komma getrennt); leer oder fehlend = alle. Als Secret setzen (überlebt Deploys). */
  AI_ALLOWED_ORGS?: string;
  /** Nur für lokale Tests: andere Adresse statt api.anthropic.com (z. B. ein nachgebildeter Anbieter). */
  ANTHROPIC_BASE_URL?: string;
  /** Anmeldung mit Google (`wrangler secret put GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`). Fehlen sie, ist der Anbieter nicht eingerichtet. */
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  /** Anmeldung mit Microsoft (`MS_CLIENT_ID`/`MS_CLIENT_SECRET`). */
  MS_CLIENT_ID?: string;
  MS_CLIENT_SECRET?: string;
  /** Geheimer Pfeffer für die Schlösser der Ausweise (`wrangler secret put PASS_PEPPER`, lokal in `.dev.vars`). Fehlt er, melden die Schloss-Endpunkte 503. */
  PASS_PEPPER?: string;
  /** Gemeinsame Baustelle in Mutschelbach (#2116), Schalter `stadtbau`. */
  BUILD_SITE: DurableObjectNamespace<BuildSite>;
  /** Gruppenstand des Aufbauspiels (#2577), Schalter `aufbau-gruppen`. */
  WORK_GROUPS: DurableObjectNamespace<WorkGroup>;
  /** Gemeinsame Abbauberge (#2577), Schalter `abbauberge`. */
  SHARED_MINES: DurableObjectNamespace<MineSite>;
  /** Gemeinsamer Stand je Stadt (#2577), Schalter `stadtwelt`. */
  CITY_WORKS: DurableObjectNamespace<CityWork>;
  /** Freigegebene Welt-Plätze (#1850), Schalter `welten-teilen`. */
  SHARED_WORLDS: DurableObjectNamespace<SharedWorld>;
  /** Betreiber-Schlüssel (`wrangler secret put OPERATOR_KEY`): löscht per `DELETE /betreiber/…` Turniere und Klassen. Fehlt er, gibt es die Endpunkte nicht. */
  OPERATOR_KEY?: string;
  /** Eigener Schlüssel nur zum Lesen der Fehlerzähler (`/betreiber/fehler`); darf sonst nichts. */
  FEHLER_KEY?: string;
  /** Web Push (#242): privater Schlüssel als Secret (`wrangler secret put VAPID_PRIVATE_KEY`), öffentlicher Schlüssel und Absender als Variablen. Fehlt einer, ignoriert der Server Abos. */
  VAPID_PRIVATE_KEY?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_SUBJECT?: string;
  TOURNAMENTS: DurableObjectNamespace<TournamentRoom>;
  ALLOWED_ORIGINS: string;
  /**
   * VR-Treffpunkt (#351): TURN-Schlüssel von Cloudflare Realtime (`wrangler secret put TURN_KEY_ID` und
   * `TURN_KEY_API_TOKEN`). Fehlen sie, gibt `/rtc/ice` nur den freien STUN-Server aus.
   */
  TURN_KEY_ID?: string;
  TURN_KEY_API_TOKEN?: string;
  /** Nur zum Ausprobieren am eigenen Rechner (`wrangler dev --var TAVERN_WITHOUT_TURN:1`): öffentliche Taverne ohne TURN (#916). */
  TAVERN_WITHOUT_TURN?: string;
  /** Ordner `inhalte/` der Web-App (mit Schrägstrich am Ende): von dort liest der Server mitgelieferten Lernstoff für öffentliche Tische. */
  INHALTE_URL?: string;
  /** Wecker für die Veröffentlichungstermine (`wecker.ts`): Token als Secret, Ziel und Pause als Variablen. */
  GITHUB_WECKER_TOKEN?: string;
  WECKER_REPO?: string;
  WECKER_PAUSE_BIS?: string;
  /** Rückschalter (#1671): "0" schaltet die Bauprüfung in Welt-Räumen ab; sonst gilt sie. */
  WELT_PRUEFUNG?: string;
  /** Nur Entwicklung (`.dev.vars`): "1" lässt Figurenzauber schon ab zwei Mitspielenden starten. */
  FIGUR_TEST?: string;
  /** Rückschalter (#1672): "0" schaltet das Halten und Nachliefern des Weltstands im Raum ab. */
  WELT_STAND?: string;
  /** `0` schaltet die Weltgegenstände (Item-System, #2038) ab. */
  WELT_BEUTE?: string;
  /** "eu" im echten Betrieb. Nur der lokale Testserver kennt keine Jurisdiktionen und setzt "none". */
  ROOM_JURISDICTION: string;
  /**
   * Freigabepflichtige Schulfunktionen (#1359): eingeschaltete Schalter aus `packages/online/src/features.ts`, durch Komma getrennt,
   * oder `alle`. In `apps/server/wrangler.jsonc` stehen für die Produktion nur freigegebene Schalter (welche, steht dort); `dev` setzt `alle`.
   */
  FREIGABEN?: string;
  /** Testliste (#1359): Klassen- und Schulcodes, für die alle Schalter an sind. Als Secret setzen (Codes sind Zugänge). */
  FREIGABEN_TEST?: string;
  /** Eigene Testliste nur für `freunde-mitteilung` (`OWN_TEST_LIST`). */
  FREIGABEN_TEST_MITTEILUNG?: string;
}

/** Ist eine freigabepflichtige Schulfunktion eingeschaltet (#1359)? */
type TestEnv = Pick<Env, 'FREIGABEN' | 'FREIGABEN_TEST' | 'FREIGABEN_TEST_MITTEILUNG'>;
const testCodes = (env: TestEnv): ReadonlySet<string> => new Set([...testCodesFromEnv(env.FREIGABEN_TEST), ...ownTestCodesFromEnv('freunde-mitteilung', env.FREIGABEN_TEST_MITTEILUNG)]);
const featureOn = (env: TestEnv, feature: Feature, ...codes: (string | null | undefined)[]): boolean =>
  featureOnFor(featuresFromEnv(env.FREIGABEN), testCodes(env), feature, codes);
/** Über die Testliste nur, wenn alle Codes darauf stehen (Klasse und Schule zusammen, Audit SRV-A-6). */
const featureOnAll = (env: TestEnv, feature: Feature, ...codes: (string | null | undefined)[]): boolean =>
  featureOnForAll(featuresFromEnv(env.FREIGABEN), testCodes(env), feature, codes);
/** Hinweise aufs Gerät zu Turnier, Fernpartie und Brett (#242): Push-Schlüssel **und** Schalter `push-hinweise`. */
const hintsConfigured = (env: Env): boolean => pushConfigured(env) && featureOn(env, 'push-hinweise');
const makeHintSender = (env: Env): PushSender | null => (hintsConfigured(env) ? makePushSender(env) : null);
/** Antwort für eine ausgeschaltete Funktion: 403 mit deutschem Text und dem Namen des Schalters. */
const featureOff = (feature: Feature, headers: Record<string, string>): Response => json({ error: FEATURE_OFF_MESSAGE, feature }, 403, headers);

/** Was an jeder WebSocket-Verbindung hängt und auch das Schlafen des Raums übersteht. */
interface Attachment {
  id: string;
  memberId: string | null;
  /** Kennung eines Clients ohne Webseite (#334); fehlt bei der Web-App. */
  client?: string;
  /** VR-Brille, Sprachchat oder Echtzeit-Welt (#351, #352, #1616). */
  xr?: boolean;
  voice?: boolean;
  world?: boolean;
  bau?: boolean;
}

/** Kopf, mit dem der Worker dem Raum die geprüfte Client-Kennung weiterreicht (nie vom Client übernommen). */
const CLIENT_HEADER = 'X-Brett-Client';

const gamesById = new Map(onlineGames.map((m) => [m.info.id, m]));
const botRunner = serverBotRunner(onlineGames, { stepMs: BOT_STEP_MS });

function randomInt(n: number): number {
  return crypto.getRandomValues(new Uint32Array(1))[0]! % n;
}

function randomSeed(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
}

function roomStub(env: Env, code: string): DurableObjectStub<GameRoom> {
  // Kein stilles Ausweichen: Ohne ausdrückliches "none" werden Räume immer in der EU angelegt.
  const namespace = env.ROOM_JURISDICTION === 'none' ? env.ROOMS : env.ROOMS.jurisdiction('eu');
  return namespace.get(namespace.idFromName(code));
}

function partyStub(env: Env, code: string): DurableObjectStub<PartyRoom> {
  const namespace = env.ROOM_JURISDICTION === 'none' ? env.PARTIES : env.PARTIES.jurisdiction('eu');
  return namespace.get(namespace.idFromName(code));
}

function registryStub(env: Env): DurableObjectStub<LobbyRegistry> {
  const namespace = env.ROOM_JURISDICTION === 'none' ? env.LOBBY_REGISTRY : env.LOBBY_REGISTRY.jurisdiction('eu');
  return namespace.get(namespace.idFromName('global'));
}

/** Zähler der Fehlermeldungen: ein eigenes Objekt derselben Klasse, damit sie das Verzeichnis der offenen Räume nicht belasten. */
function errorStub(env: Env): DurableObjectStub<LobbyRegistry> {
  const namespace = env.ROOM_JURISDICTION === 'none' ? env.LOBBY_REGISTRY : env.LOBBY_REGISTRY.jurisdiction('eu');
  return namespace.get(namespace.idFromName('fehler'));
}

function benchStub(env: Env): DurableObjectStub<LobbyRegistry> {
  const namespace = env.ROOM_JURISDICTION === 'none' ? env.LOBBY_REGISTRY : env.LOBBY_REGISTRY.jurisdiction('eu');
  return namespace.get(namespace.idFromName('benchmark'));
}

/** Speicher, in denen die Daten eines Schalters liegen (`aufraeumen.ts`). */
function cleanupTargets(env: Env, order: { feature: Cleanup; ids: string[]; code: string | null }): { cleanup(feature: Cleanup, apply: boolean): Promise<CleanupResult> }[] {
  const { feature, ids, code } = order;
  const missing = { cleanup: async (): Promise<CleanupResult> => 'fehlt' };
  if (isClassCleanup(feature)) {
    const parsed = code === null ? null : parseClassCode(code);
    return code === null ? ids.map((id) => classStubById(env, id) ?? missing) : [parsed ? classStub(env, parsed) : missing];
  }
  if (feature === 'briefkasten-pass') return [redeemStub(env)];
  if (feature === 'freunde-mitteilung') return Array.from({ length: FRIEND_SHARDS }, (_, shard) => friendStub(env, shard));
  return [registryStub(env)];
}

function backupStub(env: Env, id: string): DurableObjectStub<BackupVault> {
  const namespace = env.ROOM_JURISDICTION === 'none' ? env.BACKUPS : env.BACKUPS.jurisdiction('eu');
  return namespace.get(namespace.idFromName(id));
}

function worldVaultStub(env: Env, id: string): DurableObjectStub<WorldVault> {
  const namespace = env.ROOM_JURISDICTION === 'none' ? env.WORLD_VAULTS : env.WORLD_VAULTS.jurisdiction('eu');
  return namespace.get(namespace.idFromName(id));
}

function mineStub(env: Env, id: string): DurableObjectStub<MineSite> {
  const namespace = env.ROOM_JURISDICTION === 'none' ? env.SHARED_MINES : env.SHARED_MINES.jurisdiction('eu');
  return namespace.get(namespace.idFromName(id));
}

function sharedWorldStub(env: Env, id: string): DurableObjectStub<SharedWorld> {
  const namespace = env.ROOM_JURISDICTION === 'none' ? env.SHARED_WORLDS : env.SHARED_WORLDS.jurisdiction('eu');
  return namespace.get(namespace.idFromName(id));
}

/** `city`: `offen` oder `klasse:<Code>`. */
function cityStub(env: Env, city: string): DurableObjectStub<CityWork> {
  const namespace = env.ROOM_JURISDICTION === 'none' ? env.CITY_WORKS : env.CITY_WORKS.jurisdiction('eu');
  return namespace.get(namespace.idFromName(city));
}

function workGroupStub(env: Env, id: string): DurableObjectStub<WorkGroup> {
  const namespace = env.ROOM_JURISDICTION === 'none' ? env.WORK_GROUPS : env.WORK_GROUPS.jurisdiction('eu');
  return namespace.get(namespace.idFromName(id));
}

/** Speicher eines Durable Objects als `WorldSlotStorage` (Welt-Plätze, #1850). */
function worldSlotStorage(storage: DurableObjectStorage): WorldSlotStorage {
  return {
    get: <T,>(key: string) => storage.get<T>(key),
    put: (entries) => storage.put(entries),
    delete: async (keys) => void (await storage.delete(keys)),
    list: (prefix) => storage.list({ prefix }),
  };
}

function lockStub(env: Env, id: string): DurableObjectStub<PassLock> {
  const namespace = env.ROOM_JURISDICTION === 'none' ? env.PASS_LOCKS : env.PASS_LOCKS.jurisdiction('eu');
  return namespace.get(namespace.idFromName(id));
}

function shareStub(env: Env, id: string): DurableObjectStub<PassShare> {
  const namespace = env.ROOM_JURISDICTION === 'none' ? env.SHARES : env.SHARES.jurisdiction('eu');
  return namespace.get(namespace.idFromName(id));
}

function packageStub(env: Env, id: string): DurableObjectStub<PackageShare> {
  const namespace = env.ROOM_JURISDICTION === 'none' ? env.PACKAGE_SHARES : env.PACKAGE_SHARES.jurisdiction('eu');
  return namespace.get(namespace.idFromName(id));
}

function classStub(env: Env, code: string): DurableObjectStub<ClassRoom> {
  const namespace = env.ROOM_JURISDICTION === 'none' ? env.CLASSES : env.CLASSES.jurisdiction('eu');
  return namespace.get(namespace.idFromName(code));
}

/** Klasse nach der Kennung ihres Speichers statt nach ihrem Code (Betreiber, `aufraeumen.ts`); `null`, wenn es keine Kennung dieser Art ist. */
function classStubById(env: Env, id: string): DurableObjectStub<ClassRoom> | null {
  try {
    return env.CLASSES.get(env.CLASSES.idFromString(id));
  } catch {
    return null;
  }
}

/** Rollen eines Geräts in einer Organisation; bei Fehlern keine (lieber zu wenig Recht als zu viel). */
async function orgRolesOf(env: Env, orgCode: string, token: string): Promise<OrgRole[]> {
  try {
    let parsed = JSON.parse(await orgStub(env, orgCode).rolesOf(token)) as unknown;
    // Gibt es keine Organisation unter dem Code, kann er einer Klasse gehören (#232): Lehrkräfte sind dort Betreiber und Leitung.
    if (parsed === null) parsed = JSON.parse(await classStub(env, orgCode).rolesOf(token)) as unknown;
    return Array.isArray(parsed) ? parsed.filter(isOrgRole) : [];
  } catch (err) {
    console.error('Organisation nicht erreichbar:', err);
    return [];
  }
}

function redeemStub(env: Env): DurableObjectStub<RedeemLedger> {
  const namespace = env.ROOM_JURISDICTION === 'none' ? env.REDEEMS : env.REDEEMS.jurisdiction('eu');
  return namespace.get(namespace.idFromName('backzeit'));
}

function aiBudgetStub(env: Env): DurableObjectStub<AiBudget> {
  const namespace = env.ROOM_JURISDICTION === 'none' ? env.AI_BUDGET : env.AI_BUDGET.jurisdiction('eu');
  return namespace.get(namespace.idFromName('ki'));
}

/** Wege zur Plattform-KI (#1055, #1057): als Lehrkraft einer Schule oder als Schüler einer Klasse mit Freigabe. */
interface AiRoute {
  type: 'school' | 'class';
  code: string;
  name: string;
  who: AiWho;
}

async function aiRoutesFor(env: Env, token: string, schools: unknown, classes: unknown): Promise<AiRoute[]> {
  const list = (value: unknown) => (Array.isArray(value) ? [...new Set(value.filter((v): v is string => typeof v === 'string' && v.length > 0 && v.length <= 64))].slice(0, 10) : []);
  const teacherLimit = teacherLimitFromEnv(env.AI_TEACHER_MONTHLY);
  const allowed = allowedOrgsFromEnv(env.AI_ALLOWED_ORGS);
  const out: AiRoute[] = [];
  // Schalter (#1359): ohne Freigabe gibt es den Weg gar nicht; `AI_ALLOWED_ORGS` grenzt danach weiter ein.
  for (const code of list(schools).filter((c) => featureOn(env, 'ki-lehrkraefte', c) && aiCodeAllowed(allowed, c))) {
    const found = JSON.parse(await orgStub(env, code).aiAllowance(token)) as { member: string; school: string } | null;
    if (found) out.push({ type: 'school', code, name: found.school, who: { key: `t:${code}:${found.member}`, limit: teacherLimit, period: 'month' } });
  }
  for (const code of list(classes).filter((c) => featureOn(env, 'ki-schueler', c) && aiCodeAllowed(allowed, c))) {
    const found = JSON.parse(await classStub(env, code).aiAllowance(token)) as { member: string; perWeek: number; name: string } | null;
    if (found) out.push({ type: 'class', code, name: found.name, who: { key: `s:${code}:${found.member}`, limit: found.perWeek, period: 'week' } });
  }
  return out;
}

const AI_IMAGE_MAX_CHARS = 3_000_000;

/**
 * Plattform-KI (#1055, #1057): `status` nennt die Wege mit Verbrauch, `generate` baut den Auftrag selbst (keine fremden Anweisungen)
 * und ruft Claude Haiku mit dem Plattform-Schlüssel. Inhalt wird nicht gespeichert und nicht protokolliert; verbucht werden nur
 * Anzahl und Kosten.
 */
async function handleAi(request: Request, env: Env, cors: Record<string, string>): Promise<Response> {
  const noStore = { ...cors, 'Cache-Control': 'no-store' };
  if (!originAllowed(request, env)) return json({ error: 'origin' }, 403, cors);
  let body: Record<string, unknown>;
  try {
    const text = await request.text();
    if (text.length > AI_IMAGE_MAX_CHARS + 20_000) return json({ error: 'size' }, 413, noStore);
    body = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return json({ error: 'body' }, 400, noStore);
  }
  const token = typeof body.token === 'string' && body.token.length >= 8 && body.token.length <= 128 ? body.token : null;
  if (!env.ANTHROPIC_API_KEY || !token) return json({ available: false, routes: [] }, 200, noStore);
  const budget = budgetFromEnv(env.AI_BUDGET_USD_CENTS);
  const routes = await aiRoutesFor(env, token, body.schools, body.classes);
  const stub = aiBudgetStub(env);
  if (body.action === 'status') {
    const state = JSON.parse(await stub.usage(JSON.stringify(routes.map((r) => r.who)))) as { used: number[]; spent: number };
    return json({ available: true, budgetLeft: state.spent < budget, routes: routes.map((r, i) => ({ type: r.type, code: r.code, name: r.name, limit: r.who.limit, period: r.who.period, used: state.used[i] ?? 0 })) }, 200, noStore);
  }
  if (body.action !== 'generate') return json({ error: 'action' }, 400, noStore);
  const route = routes.find((r) => r.type === body.routeType && r.code === body.routeCode);
  if (!route) return json({ error: 'Für diesen Weg gibt es keine KI-Anfragen.' }, 403, noStore);
  const kind = isAiMode(body.kind) ? body.kind : null;
  const topic = typeof body.topic === 'string' ? body.topic.slice(0, AI_TOPIC_MAX) : '';
  const level = typeof body.level === 'string' ? body.level.slice(0, 60) : '';
  const count = typeof body.count === 'number' && Number.isInteger(body.count) ? Math.max(1, Math.min(AI_MAX_CARDS, body.count)) : 15;
  // Fotos nur für Lehrkräfte (Entscheidung: Schüler zunächst nur mit Thema), nur JPEG aus `aiImage.ts`.
  const image = route.type === 'school' && featureOn(env, 'fotos', route.code) && typeof body.image === 'string' && body.image.length <= AI_IMAGE_MAX_CHARS && /^[A-Za-z0-9+/]+=*$/.test(body.image) ? body.image : null;
  if (!kind || (!topic.trim() && !image)) return json({ error: 'Lernart und Thema fehlen.' }, 400, noStore);
  const check = (await stub.begin(JSON.stringify({ who: route.who, budget, reserve: AI_RESERVE_MICROS }))) as AiCheck;
  if (check === 'budget') return json({ error: 'Das KI-Budget von Brett & Blatt ist für diesen Monat aufgebraucht. Mit einem eigenen Schlüssel geht es weiter.' }, 429, noStore);
  if (check === 'limit') return json({ error: route.who.period === 'week' ? 'Deine KI-Anfragen für diese Woche sind aufgebraucht.' : 'Deine KI-Anfragen für diesen Monat sind aufgebraucht. Mit einem eigenen Schlüssel geht es weiter.' }, 429, noStore);
  const { system, user, schema } = learnJob({ mode: kind, mix: sanitizeMix(body.mix), topic, level, count, image: image !== null });
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 1, timeout: 90_000, ...(env.ANTHROPIC_BASE_URL ? { baseURL: env.ANTHROPIC_BASE_URL } : {}) });
  let settled = false;
  try {
    const message = await client.messages.create({
      model: AI_PLATFORM_MODEL,
      max_tokens: 16000,
      system,
      messages: [{ role: 'user', content: image ? [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image } }, { type: 'text', text: user }] : user }],
      output_config: { effort: 'low', format: { type: 'json_schema', schema } },
    });
    await stub.finish(JSON.stringify({ cost: aiCostMicros(message.usage), reserve: AI_RESERVE_MICROS }));
    settled = true;
    if (message.stop_reason === 'refusal') return json({ error: 'Die KI hat diese Anfrage abgelehnt. Thema umformulieren und noch einmal versuchen.' }, 422, noStore);
    if (message.stop_reason === 'max_tokens') return json({ error: 'Die Antwort war zu lang. Bitte weniger Karten auf einmal erzeugen.' }, 422, noStore);
    const text = message.content.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('');
    return json({ text, used: (JSON.parse(await stub.usage(JSON.stringify([route.who]))) as { used: number[] }).used[0] ?? 0, limit: route.who.limit }, 200, noStore);
  } catch (error) {
    // Erst nach dem Verbuchen der echten Kosten gibt es nichts mehr zurückzubuchen (SRV-A-10).
    if (!settled) await stub.refund(JSON.stringify({ who: route.who, reserve: AI_RESERVE_MICROS }));
    const status = error instanceof Anthropic.APIError ? error.status : undefined;
    return json({ error: status === 429 || status === 529 ? 'Die KI ist gerade ausgelastet. Bitte gleich noch einmal versuchen.' : 'Die KI ist gerade nicht erreichbar. Bitte später noch einmal versuchen.' }, 502, noStore);
  }
}

function orgDeskStub(env: Env): DurableObjectStub<OrgDesk> {
  const namespace = env.ROOM_JURISDICTION === 'none' ? env.ORG_DESK : env.ORG_DESK.jurisdiction('eu');
  return namespace.get(namespace.idFromName('antraege'));
}

function orgStub(env: Env, code: string): DurableObjectStub<OrgRoom> {
  const namespace = env.ROOM_JURISDICTION === 'none' ? env.ORGS : env.ORGS.jurisdiction('eu');
  return namespace.get(namespace.idFromName(code));
}

function seriesStub(env: Env, code: string): DurableObjectStub<SeriesRoom> {
  const namespace = env.ROOM_JURISDICTION === 'none' ? env.SERIES : env.SERIES.jurisdiction('eu');
  return namespace.get(namespace.idFromName(code));
}

function friendStub(env: Env, shard: number): DurableObjectStub<FriendBoard> {
  const namespace = env.ROOM_JURISDICTION === 'none' ? env.FRIENDS : env.FRIENDS.jurisdiction('eu');
  return namespace.get(namespace.idFromName(`freunde:${shard}`));
}

function pairingStub(env: Env, code: string): DurableObjectStub<PassPairing> {
  const namespace = env.ROOM_JURISDICTION === 'none' ? env.PAIRINGS : env.PAIRINGS.jurisdiction('eu');
  return namespace.get(namespace.idFromName(`kopplung:${code}`));
}

function flowStub(env: Env, name: string): DurableObjectStub<AccountFlow> {
  const namespace = env.ROOM_JURISDICTION === 'none' ? env.ACCOUNT_FLOWS : env.ACCOUNT_FLOWS.jurisdiction('eu');
  return namespace.get(namespace.idFromName(name));
}

function accountLockStub(env: Env, id: string): DurableObjectStub<AccountLockBox> {
  const namespace = env.ROOM_JURISDICTION === 'none' ? env.ACCOUNT_LOCKS : env.ACCOUNT_LOCKS.jurisdiction('eu');
  return namespace.get(namespace.idFromName(id));
}

/** Zugangsdaten des Anbieters aus den Secrets; null, wenn er nicht eingerichtet ist. */
function providerCredentials(env: Env, provider: AccountProvider): { clientId: string; clientSecret: string } | null {
  const [rawId, rawSecret] = provider === 'google' ? [env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET] : [env.MS_CLIENT_ID, env.MS_CLIENT_SECRET];
  const clientId = rawId?.trim();
  const clientSecret = rawSecret?.trim();
  if (!clientId || !clientSecret) return null;
  // Sicherung gegen vertauschte Werte: Ein Geheimnis in der ID-Zeile würde sonst in der Adresse an den Anbieter gehen.
  return isPlausibleClientId(provider, clientId) ? { clientId, clientSecret } : null;
}

/** Absender einer Anfrage für die Bremse (#321): IPv4 einzeln, IPv6 je /56-Netz. */
function senderOf(request: Request): string {
  return senderKey(request.headers.get('CF-Connecting-IP'));
}

/**
 * Täglich wechselnder Hash des Absenders für Meldungen und Sperren in öffentlichen Räumen (Audit SRV-B-12): Er bleibt
 * nur im Speicher des Raums, ist an Raum und Tag gebunden und wird mit geheimer Zutat gebildet (`senderHash.ts`).
 */
async function sourceHash(env: Env, request: Request, code: string): Promise<string | undefined> {
  const ip = request.headers.get('CF-Connecting-IP');
  if (!ip) return undefined;
  return senderHash(senderSecret(env.PASS_PEPPER ?? env.OPERATOR_KEY), `raum:${code}`, senderKey(ip), Date.now(), 12);
}

/** Füllstand der Stadt-Instanzen, je Worker-Instanz für kurze Zeit gemerkt: So weckt nicht jeder Abruf alle Räume. */
const DORF_COUNTS_MS = 10_000;
let dorfCounts: { at: number; counts: number[] } | null = null;

async function cachedDorfCounts(load: () => Promise<number[]>, now: number): Promise<number[]> {
  if (!dorfCounts || now - dorfCounts.at >= DORF_COUNTS_MS) dorfCounts = { at: now, counts: await load() };
  return dorfCounts.counts;
}

/** Zähler der Bremse für den Absender einer Anfrage (oder `BRAKE_GLOBAL_SENDER` für alle zusammen). */
function attemptStub(env: Env, from: Request | string): DurableObjectStub<AttemptLimiter> {
  const namespace = env.ROOM_JURISDICTION === 'none' ? env.ATTEMPTS : env.ATTEMPTS.jurisdiction('eu');
  return namespace.get(namespace.idFromName(typeof from === 'string' ? from : senderOf(from)));
}

/**
 * Gesperrte Absender merkt sich jede Worker-Instanz bis zum Ende der Sperre, damit eine Flut von Anfragen
 * nicht jedes Mal das Durable Object weckt und dabei selbst das Tageskontingent aufbraucht (#321).
 */
const brakeMemo = new Map<string, number>();

function memoWait(kind: BrakeKind, sender: string): number {
  const key = `${kind}|${sender}`;
  const until = brakeMemo.get(key);
  if (until === undefined) return 0;
  const left = Math.ceil((until - Date.now()) / 1000);
  if (left > 0) return left;
  brakeMemo.delete(key);
  return 0;
}

function memoBlock(kind: BrakeKind, sender: string, seconds: number): void {
  if (brakeMemo.size > 5000) brakeMemo.clear();
  brakeMemo.set(`${kind}|${sender}`, Date.now() + seconds * 1000);
}

function rateLimited(seconds: number, headers: Record<string, string>): Response {
  return json({ error: 'rate', message: 'Zu viele Versuche von diesem Anschluss. Bitte etwas warten und dann noch einmal versuchen.' }, 429, { ...headers, 'Cache-Control': 'no-store', 'Retry-After': String(seconds) });
}

/** Wartezeit in Sekunden, bevor dieser Absender wieder Codes dieser Art probieren darf (0: frei). */
async function brakeWaitFor(env: Env, request: Request, kind: BrakeKind): Promise<number> {
  const sender = senderOf(request);
  const memo = memoWait(kind, sender);
  if (memo) return memo;
  const seconds = await attemptStub(env, sender).wait(kind);
  if (seconds) memoBlock(kind, sender, seconds);
  return seconds;
}

/** Zählt einen Fehlversuch dieser Art. */
async function brakeMiss(env: Env, request: Request, kind: BrakeKind): Promise<void> {
  await attemptStub(env, senderOf(request)).miss(kind);
}

/**
 * Anlegen (#321): zählt je Absender und für alle zusammen und lässt nur durch, solange beide Grenzen frei sind.
 * Gibt die Antwort `429` zurück oder null, wenn es weitergehen darf.
 */
async function brakeTake(env: Env, request: Request, kind: CreateBrakeKind, headers: Record<string, string>): Promise<Response | null> {
  const seconds = await brakeTakeSeconds(env, request, kind);
  return seconds ? rateLimited(seconds, headers) : null;
}

type CreateBrakeKind = 'createRoom' | 'create' | 'upload' | 'uploadPackage' | 'ice' | 'worldBox' | 'lock' | 'error';

/**
 * Wie `brakeTake`, aber nur die Wartezeit in Sekunden (0: es darf weitergehen), etwa für den Briefkasten. Ist die Grenze für
 * alle zusammen erreicht, wartet nur, wer in dieser Stunde schon über dem Sockel liegt (`BRAKE_GLOBAL_FLOOR`).
 */
async function brakeTakeSeconds(env: Env, request: Request, kind: CreateBrakeKind): Promise<number> {
  const sender = senderOf(request);
  const memo = memoWait(kind, sender);
  if (memo) return memo;
  const own = await attemptStub(env, sender).takeCounted(kind);
  if (own.wait) {
    memoBlock(kind, sender, own.wait);
    return own.wait;
  }
  if (BRAKE_GLOBAL_RULES[kind]) {
    let all = memoWait(kind, BRAKE_GLOBAL_SENDER);
    if (!all) {
      all = await attemptStub(env, BRAKE_GLOBAL_SENDER).take(kind, true);
      if (all) {
        memoBlock(kind, BRAKE_GLOBAL_SENDER, all);
        console.log(JSON.stringify({ bremse: 'global', art: kind, sekunden: all, am: new Date().toISOString() }));
      }
    }
    if (all && brakeGlobalApplies(own.hour)) {
      // Ab jetzt ohne weiteren Aufruf abweisen, bis die Gesamtgrenze wieder frei ist.
      memoBlock(kind, sender, all);
      return all;
    }
  }
  return 0;
}

/**
 * Interner Status der Speicher-Objekte (nie an Clients): Die Kennung gibt es noch nicht, und Anlegen war nicht erlaubt.
 * Der Worker zählt dann das Neuanlegen in der Bremse (Audit SRV-A-5) und fragt mit Erlaubnis noch einmal.
 */
const NEEDS_CREATE = 428;

function tournamentStub(env: Env, code: string): DurableObjectStub<TournamentRoom> {
  const namespace = env.ROOM_JURISDICTION === 'none' ? env.TOURNAMENTS : env.TOURNAMENTS.jurisdiction('eu');
  return namespace.get(namespace.idFromName(code));
}

/** Zeichen ohne 0, 1, I und O, wie bei den Sicherungscodes. */
const CODE_LETTERS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

function randomLetters(length: number): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(length)), (b) => CODE_LETTERS[b & 31]).join('');
}

function corsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get('Origin') ?? '';
  const allowed = env.ALLOWED_ORIGINS.split(',').map((o) => o.trim());
  return allowed.includes(origin)
    ? {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Geheimnis',
        Vary: 'Origin',
      }
    : {};
}

/** Nur die eigene Web-App darf diese Wege nutzen (Schwarzes Brett, Turniere, Konten …). */
function originAllowed(request: Request, env: Env): boolean {
  const origin = request.headers.get('Origin');
  return origin !== null && env.ALLOWED_ORIGINS.split(',').map((o) => o.trim()).includes(origin);
}

function publicLibraryStub(env: Env): DurableObjectStub<PublicLibrary> {
  const namespace = env.ROOM_JURISDICTION === 'none' ? env.PUBLIC_LIBRARY : env.PUBLIC_LIBRARY.jurisdiction('eu');
  return namespace.get(namespace.idFromName('bibliothek'));
}

/** Ablageschlüssel und Höchstgröße der Standardstadt von Mutschelbach (#2116). `-2` seit dem Neustart der Stadt am 28.12.2026. */
const WELT_STANDARD_KEY = 'welt-standard/mutschelbach-2.json';
const WELT_STANDARD_MAX_CHARS = LIMITS.zeichen;

function buildSiteStub(env: Env): DurableObjectStub<BuildSite> {
  const namespace = env.ROOM_JURISDICTION === 'none' ? env.BUILD_SITE : env.BUILD_SITE.jurisdiction('eu');
  return namespace.get(namespace.idFromName(BUILD_SITE_ID));
}

/** Objekt zum Zurückspulen (`rewind.ts`); je Aufruf eine frische Verbindung. */
function rewindStub(env: Env, kind: RewindKind, target: string): Rewindable {
  switch (kind) {
    case 'klasse':
      return classStub(env, target);
    case 'org':
      return orgStub(env, target);
    case 'sicherung':
      return backupStub(env, target);
    case 'welt':
      return worldVaultStub(env, target);
    case 'baustelle':
      return buildSiteStub(env);
    case 'gruppe':
      return workGroupStub(env, target);
    case 'abbauberg':
      return mineStub(env, target);
    case 'stadt':
      return cityStub(env, target);
  }
}

const publicFile = (id: string): string => `bibliothek/${id}.apkg`;

const sha256Hex = async (text: string): Promise<string> => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, '0')).join('');

/**
 * Öffentliche Bibliothek (#1144): `GET /bibliothek` Verzeichnis, `GET /bibliothek/<id>/datei` Paket (nur freigegebene),
 * `POST /bibliothek` einreichen, eigene sehen und zurückziehen, `PUT /bibliothek/<id>/datei` Datei zur Einreichung.
 * Der Betreiber sieht unter `/betreiber/bibliothek` auch Wartendes, entscheidet und entfernt.
 */
async function handlePublicLibrary(request: Request, url: URL, env: Env, cors: Record<string, string>): Promise<Response> {
  const noStore = { ...cors, 'Cache-Control': 'no-store' };
  if (!originAllowed(request, env)) return json({ error: 'origin' }, 403, cors);
  const library = publicLibraryStub(env);
  const limiter = attemptStub(env, request);
  const send = async (id: string) => {
    const object = await env.PACKAGES.get(publicFile(id));
    return object ? new Response(object.body, { status: 200, headers: { ...noStore, 'Content-Type': 'application/octet-stream', 'Content-Length': String(object.size) } }) : json({ error: 'missing' }, 404, noStore);
  };

  const operator = /^\/betreiber\/bibliothek(?:\/([0-9a-f]{16})(\/datei)?)?$/.exec(url.pathname);
  if (url.pathname.startsWith('/betreiber/')) {
    if (!env.OPERATOR_KEY) return json({ error: 'aus' }, 404, cors);
    { const blockedFor = await limiter.wait(); if (blockedFor) return json({ error: 'rate' }, 429, { ...noStore, 'Retry-After': String(blockedFor) }); }
    if (!(await isOperator(request, env.OPERATOR_KEY))) {
      await limiter.miss();
      return json({ error: 'nicht erlaubt' }, 401, noStore);
    }
    if (!operator) return json({ error: 'missing' }, 404, noStore);
    const id = operator[1];
    if (!id) return request.method === 'GET' ? json({ packs: JSON.parse(await library.operatorList()) as unknown }, 200, noStore) : json({ error: 'method' }, 405, cors);
    if (operator[2]) return request.method === 'GET' ? send(id) : json({ error: 'method' }, 405, cors);
    if (request.method !== 'POST') return json({ error: 'method' }, 405, cors);
    const body = await readJson(request, 2048);
    if (!body) return json({ error: 'body' }, 400, noStore);
    const result = JSON.parse(body.remove === true ? await library.remove(id, null) : await library.decide(id, body.approve === true, typeof body.reason === 'string' ? body.reason : '')) as { error?: string };
    console.log(JSON.stringify({ betreiber: 'bibliothek', ziel: id, entfernt: body.remove === true, freigabe: body.approve === true, am: new Date().toISOString(), ok: !result.error }));
    return json(result, result.error ? 409 : 200, noStore);
  }

  const file = /^\/bibliothek\/([0-9a-f]{16})\/datei$/.exec(url.pathname);
  if (file) {
    const id = file[1]!;
    if (request.method === 'GET') return (await library.isPublic(id)) ? send(id) : json({ error: 'missing' }, 404, noStore);
    if (request.method !== 'PUT') return json({ error: 'method' }, 405, cors);
    const token = /^Bearer (\S{8,128})$/.exec(request.headers.get('Authorization') ?? '')?.[1];
    if (!token) return json({ error: 'token' }, 401, noStore);
    const owner = await sha256Hex(token);
    const length = Number(request.headers.get('Content-Length'));
    if (!Number.isInteger(length) || length < 22 || length > PUBLIC_PACK_MAX_BYTES || !request.body) return json({ error: 'size' }, 413, noStore);
    if (!(await library.mayUpload(id, owner))) {
      await limiter.miss();
      return json({ error: 'Zu dieser Einreichung kannst du nichts hochladen.' }, 403, noStore);
    }
    const result = await library.storeFile(id, owner, await request.arrayBuffer(), length);
    if (result === 'invalid') return json({ error: 'Das ist keine .apkg-Datei.' }, 400, noStore);
    if (result === 'denied') return json({ error: 'Zu dieser Einreichung kannst du nichts hochladen.' }, 403, noStore);
    return json({ ok: true }, 200, noStore);
  }

  if (url.pathname !== '/bibliothek') return json({ error: 'missing' }, 404, noStore);
  if (request.method === 'GET') return json({ packs: JSON.parse(await library.list()) as unknown }, 200, noStore);
  if (request.method !== 'POST') return json({ error: 'method' }, 405, cors);
  const body = await readJson(request, 2048);
  const token = body && typeof body.token === 'string' && body.token.length >= 8 && body.token.length <= 128 ? body.token : null;
  if (!body || !token) return json({ error: 'body' }, 400, noStore);
  const owner = await sha256Hex(token);
  if (body.action === 'mine') return json({ packs: JSON.parse(await library.mine(owner)) as unknown }, 200, noStore);
  if (body.action === 'withdraw') {
    const result = JSON.parse(await library.remove(typeof body.id === 'string' ? body.id : '', owner)) as { error?: string };
    return json(result, result.error ? 409 : 200, noStore);
  }
  if (body.action !== 'submit') return json({ error: 'action' }, 400, noStore);
  { const blockedFor = await limiter.wait(); if (blockedFor) return json({ error: 'rate' }, 429, { ...noStore, 'Retry-After': String(blockedFor) }); }
  // Einreichen ist freigabepflichtig (#1359); Ansehen, Herunterladen, eigene Einreichungen sehen und zurückziehen bleiben.
  if (!featureOn(env, 'bibliothek', typeof body.school === 'string' ? body.school : null)) return featureOff('bibliothek', noStore);
  const school = parseOrgCode(typeof body.school === 'string' ? body.school : '');
  // Einreichen dürfen nur Lehrkräfte, Leitung oder Betreiber einer aktiven Schule (dieselben Rollen wie in der Schul-Bibliothek).
  const teacher = school ? (JSON.parse(await orgStub(env, school).aiAllowance(token)) as unknown) : null;
  if (!school || !teacher) {
    await limiter.miss();
    return json({ error: 'Einreichen können nur Lehrkräfte einer bestätigten Schule.' }, 403, noStore);
  }
  const result = JSON.parse(await library.submit(JSON.stringify(body), owner, school)) as { id?: string; error?: string };
  return json(result, result.error ? 409 : 201, noStore);
}

/**
 * Legt ein verschlüsseltes Paket in R2 ab; das Schreibgeheimnis verwaltet das Durable Object der Kennung. `brake`: Neuanlegen
 * zählt die Bremse (anonymes `/pakete/…`, Audit SRV-A-5); der Werkzeug-Zugang einer Klasse ist schon ausgewiesen.
 */
async function putPackage(request: Request, env: Env, id: string, secret: string | null, headers: Record<string, string>, brake = false): Promise<Response> {
  const stub = packageStub(env, id);
  const length = Number(request.headers.get('Content-Length'));
  if (!validPackageSize(length) || !request.body) return json({ error: 'size' }, length > 0 ? 413 : 400, headers);
  let allowed = await stub.authorize(secret, !brake);
  if (allowed === NEEDS_CREATE) {
    const braked = await brakeTake(env, request, 'uploadPackage', headers);
    if (braked) return braked;
    allowed = await stub.authorize(secret, true);
  }
  if (allowed !== 200) return json({}, allowed, headers);
  await env.PACKAGES.put(id, request.body, { httpMetadata: { contentType: 'application/octet-stream' } });
  const stored = await env.PACKAGES.head(id);
  const status = stored && stored.size === length ? await stub.commit(id, secret, length) : 400;
  if (status !== 200) await env.PACKAGES.delete(id);
  return json({}, status, headers);
}

/**
 * Räume anlegen, betreten und offene Räume ansehen dürfen auch Programme ohne Webseite (#334):
 * ohne `Origin`, aber mit öffentlicher Kennung `?client=…`. Siehe `packages/online/src/access.ts`.
 */
function roomAccess(request: Request, url: URL, env: Env): Access | null {
  return accessFor(request.headers.get('Origin'), url.searchParams.get(CLIENT_PARAM), env.ALLOWED_ORIGINS.split(',').map((o) => o.trim()));
}

/** Reicht die Anfrage an den Raum weiter; die Client-Kennung kommt nur vom Worker, nie vom Client. */
function forwardWithAccess(request: Request, access: Access): Request {
  const headers = new Headers(request.headers);
  headers.delete(CLIENT_HEADER);
  if (access.kind === 'client') headers.set(CLIENT_HEADER, access.client);
  return new Request(request, { headers });
}

/** Liest einen kleinen JSON-Körper; null bei Fehlern oder zu großer Länge. */
async function readJson(request: Request, maxLength: number): Promise<Record<string, unknown> | null> {
  try {
    const text = await request.text();
    if (text.length > maxLength) return null;
    const body = JSON.parse(text) as unknown;
    return typeof body === 'object' && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Kurzform einer Geräte-Kennung: erkennt dieselbe Person über Turniere hinweg, verrät die Kennung nicht. */
async function personKey(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${token}/serie`));
  return Array.from(new Uint8Array(digest).slice(0, 8), (b) => b.toString(16).padStart(2, '0')).join('');
}

const STUN_SERVERS = [{ urls: 'stun:stun.cloudflare.com:3478' }];

/** Gültigkeit der TURN-Zugangsdaten: reicht für eine Sitzung; lange Sitzungen holen vorher neue (`apps/web`: Party und Sprachchat). */
const ICE_TTL_SECONDS = 2 * 60 * 60;

/** ICE-Server für WebRTC (#351): immer STUN, dazu TURN von Cloudflare Realtime, wenn der Schlüssel eingerichtet ist. */
async function iceServers(env: Env): Promise<unknown[]> {
  if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) return STUN_SERVERS;
  try {
    const response = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(env.TURN_KEY_ID)}/credentials/generate-ice-servers`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttl: ICE_TTL_SECONDS }),
    });
    if (!response.ok) return STUN_SERVERS;
    const data = (await response.json()) as { iceServers?: unknown };
    const servers = Array.isArray(data.iceServers) ? data.iceServers : data.iceServers ? [data.iceServers] : [];
    return servers.length ? servers : STUN_SERVERS;
  } catch {
    return STUN_SERVERS;
  }
}

function json(data: unknown, status: number, headers: Record<string, string>): Response {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', ...headers } });
}

/** Startseite des Servers: wohin fremde Clients schauen (#334). */
const SERVER_INFO = [
  'Brett & Blatt – Spieleserver',
  '',
  'Quellcode (AGPL-3.0): https://github.com/ichthys2k/brett-und-blatt',
  `Protokoll (Version ${PROTOCOL_VERSION}) für eigene Clients: https://github.com/ichthys2k/brett-und-blatt/blob/main/docs/protokoll.md`,
  '',
  'Eigene Clients sind willkommen: kostenlos, ohne Anmeldung und ohne Gewähr.',
  'Programme ohne Webseite hängen ?client=<name> an (3–40 Zeichen: a–z, 0–9, -).',
  '',
].join('\n');

export default {
  /**
   * Zeitplan aus `wrangler.jsonc` (`triggers.crons`): stößt den Workflow „Veröffentlichungstermin“ an und räumt die
   * einzelnen Objekte mit Löschfristen ab (Anträge, Bibliothek, öffentliche Rangliste), damit auch Stände ohne Wecker verfallen.
   */
  async scheduled(_event: unknown, env: Env): Promise<void> {
    const result = await runWecker(env, Date.now()).catch(() => 'fehler 0');
    if (result.startsWith('fehler')) console.log(JSON.stringify({ wecker: result }));
    const swept = await Promise.allSettled([
      (async () => orgDeskStub(env).sweep())(),
      (async () => publicLibraryStub(env).sweep())(),
      (async () => registryStub(env).sweepRank())(),
    ]);
    const failed = swept.filter((s) => s.status === 'rejected').length;
    if (failed) console.log(JSON.stringify({ fristen: 'fehler', anzahl: failed }));
  },

  async fetch(request: Request, env: Env, ctx?: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const cors = corsHeaders(request, env);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    if (url.pathname === '/rooms' && request.method === 'POST') {
      if (!roomAccess(request, url, env)) return json({ error: 'origin' }, 403, cors);
      const braked = await brakeTake(env, request, 'createRoom', cors);
      if (braked) return braked;
      let isPublic = true;
      let world = false;
      let hub: string | undefined;
      let voice = false;
      let table = false;
      let tableAt: TableSeat | undefined;
      let classTable = false;
      let figurenzauber = false;
      let partyName: string | undefined;
      let party: string | undefined;
      let circle: RoomCircle | undefined;
      try {
        const body = (await request.json()) as { classCode?: unknown; orgCode?: unknown; isPublic?: boolean; world?: boolean; hub?: string; voice?: boolean; table?: boolean; classTable?: boolean; partyName?: string; party?: string; tableAt?: unknown; figurenzauber?: boolean };
        if (typeof body?.isPublic === 'boolean') isPublic = body.isPublic;
        // Welt-Raum (#1669): nur als privater Raum, damit die große Runde nicht in der offenen Liste landet.
        if (typeof body?.hub === 'string' && /^[a-z0-9-]{1,32}$/.test(body.hub)) hub = body.hub;
        if (body?.world === true && (!isPublic || hub)) world = true;
        if (body?.voice === true && !isPublic) voice = true;
        // Tisch-Raum am Dorf (D2 #1896): nur öffentlich und ohne 3D-Kennung; Fantasienamen, keine Sprache.
        if (body?.table === true && isPublic && !hub) table = true;
        // Tisch in Mutschelbach: nur zusammen mit einem Tisch-Raum, Ungültiges wird übergangen.
        if (table) tableAt = parseTableSeat(body.tableAt) ?? undefined;
        // Tischrunde der Klassenstadt: privat, aber mit so vielen Zuschauer-Bildschirmen wie eine öffentliche Tischrunde.
        if (body?.classTable === true && !isPublic) classTable = true;
        // Party-Raum (#1971): nur privat; der Party-Code (Emoji) erscheint am Beamer.
        if (typeof body?.party === 'string' && !isPublic) party = parseRoomCode(body.party) ?? undefined;
        // Raum für eine Klasse oder einen Verein: Deren Mitglieder kommen ohne Anklopfen herein.
        if (!isPublic) {
          const classCode = typeof body?.classCode === 'string' ? parseClassCode(body.classCode) : null;
          const orgCode = typeof body?.orgCode === 'string' ? parseOrgCode(body.orgCode) : null;
          if (classCode || orgCode) circle = { ...(classCode ? { class: classCode } : {}), ...(orgCode ? { org: orgCode } : {}) };
        }
        // Figurenzauber (verdeckte Rollen): nur privat und ohne Welt oder 3D-Kennung.
        if (body?.figurenzauber === true && !isPublic && !hub && !world) figurenzauber = true;
        // Party-Name (#1971): nur private Räume; gesäubert wird im Raum.
        if (typeof body?.partyName === 'string' && !isPublic) partyName = body.partyName.slice(0, 64);
      } catch {
        // Leerer Body: Standard beibehalten
      }
      // Raum einer Party vom Schwarzen Brett: bleibt wie die Party ohne Sprache und ohne eigene Texte.
      const openGroup = party ? await partyStub(env, party).isSilent().catch(() => false) : false;
      // Ein freier Code ist fast immer der erste; zur Sicherheit ein paar Versuche.
      for (let attempt = 0; attempt < 5; attempt++) {
        const code = randomRoomCode(randomInt);
        // Die Codes der öffentlichen Tavernen sind reserviert (#916).
        if (isReservedRoomCode(code)) continue;
        const stub = roomStub(env, code);
        if (await stub.create(code, isPublic, world, hub, voice, table, partyName, party, tableAt, classTable, circle, openGroup, figurenzauber)) {
          const invite = isPublic ? null : await stub.inviteKey();
          return json({ code, ...(invite ? { invite } : {}) }, 201, invite ? { ...cors, 'Cache-Control': 'no-store' } : cors);
        }
      }
      return json({ error: 'busy' }, 503, cors);
    }

    // Öffentliche Taverne (VR-Taverne T9, #916): erste Taverne mit freiem Platz. Nur mit TURN-Schlüsseln,
    // denn Posen mit Fremden laufen ausschließlich über den Umweg-Server (Entscheidung T8, #915).
    if (url.pathname === '/taverne' && request.method === 'POST') {
      if (!roomAccess(request, url, env)) return json({ error: 'origin' }, 403, cors);
      if ((!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) && env.TAVERN_WITHOUT_TURN !== '1') return json({ error: 'noTurn', message: 'Die öffentliche Taverne ist noch nicht eingerichtet.' }, 503, cors);
      for (const code of TAVERN_CODES) {
        if ((await roomStub(env, code).openTavern(code)) < TAVERN_CAPACITY) return json({ code, number: tavernNumber(code) }, 200, cors);
      }
      return json({ error: 'full', message: 'Alle Tavernen sind gerade voll.' }, 503, cors);
    }

    // Öffentliche Stadt (D2 #2161, vorher Dorf #1837): Füllstand aller Instanzen („Mutschelbach 1 · 12/32“) und Zuweisung der
    // ersten mit freiem Platz. Ohne Konto und ohne Raumcode; Posen laufen wie in jedem Welt-Raum über den Server, es braucht kein TURN.
    if (url.pathname === '/mutschelbach' && (request.method === 'GET' || request.method === 'POST')) {
      if (!roomAccess(request, url, env)) return json({ error: 'origin' }, 403, cors);
      // Nur die Anzeige darf ein paar Sekunden alt sein; die Zuweisung (`POST`) fragt immer frisch.
      const fresh = () => Promise.all(MUTSCHELBACH_CODES.map((code) => roomStub(env, code).dorfCount(code)));
      const counts = request.method === 'GET' ? await cachedDorfCounts(fresh, Date.now()) : await fresh();
      if (request.method === 'GET') return json({ instances: mutschelbachInstances(counts), capacity: MUTSCHELBACH_CAPACITY }, 200, cors);
      // Lücken zuerst; ist die Zuweisung inzwischen voll (Wettlauf), die nächste versuchen.
      for (let number = pickMutschelbach(counts); number !== null; number = pickMutschelbach(counts)) {
        const code = MUTSCHELBACH_CODES[number - 1]!;
        counts[number - 1] = await roomStub(env, code).openDorf(code);
        if (counts[number - 1]! < MUTSCHELBACH_CAPACITY) return json({ code, number, count: counts[number - 1]! + 1, capacity: MUTSCHELBACH_CAPACITY }, 200, cors);
      }
      return json({ error: 'full', message: 'Alle Mutschelbach-Instanzen sind gerade voll.' }, 503, cors);
    }

    // Klassenstadt (Refs Klassenstadt in Mutschelbach): jede Klasse hat eine feste, geschlossene Stadt. Der Raumcode wird beim
    // ersten Betreten vergeben und in der Klasse gemerkt; hineinkommt nur, wer Mitglied der Klasse ist (Prüfung hier und bei jedem
    // Verbindungsaufbau im Raum, `GameRoom.klasseDarf`). Keine Daten je Kind außer dem Raumcode in der Klasse.
    if (url.pathname === '/klassenstadt' && request.method === 'POST') {
      if (!roomAccess(request, url, env)) return json({ error: 'origin' }, 403, cors);
      const noStore = { ...cors, 'Cache-Control': 'no-store' };
      let body: { classCode?: unknown; token?: unknown };
      try {
        body = (await request.json()) as typeof body;
      } catch {
        return json({ error: 'body' }, 400, noStore);
      }
      const classCode = typeof body.classCode === 'string' ? parseClassCode(body.classCode) : null;
      const token = typeof body.token === 'string' && body.token.length >= 16 && body.token.length <= 200 ? body.token : null;
      if (!classCode || !token) return json({ error: 'code' }, 400, noStore);
      const limiter = attemptStub(env, request);
      { const blockedFor = await limiter.wait(); if (blockedFor) return json({ error: 'rate' }, 429, { ...noStore, 'Retry-After': String(blockedFor) }); }
      const klasse = classStub(env, classCode);
      let known = await klasse.stadtCode(token);
      if (known === 'denied') return json({ error: 'notMember', message: 'Du gehörst nicht zu dieser Klasse.' }, 403, noStore);
      // Was die Klasse zuletzt gemerkt hatte: Nur dagegen wird ein neuer Code eingetragen (der erste gewinnt).
      let seen = known;
      // Den gemerkten Raum wieder anlegen (er verfällt nach langer Pause) oder, beim ersten Mal und bei einer Kollision, einen neuen Code wählen.
      for (let attempt = 0; attempt < 6; attempt++) {
        let code = known;
        if (!code) {
          const braked = await brakeTake(env, request, 'createRoom', cors);
          if (braked) return braked;
          code = randomRoomCode(randomInt);
          if (isReservedRoomCode(code)) continue;
        }
        if ((await roomStub(env, code).openKlassenstadt(code, classCode)) === 'ok') {
          if (code === known) return json({ code }, 200, noStore);
          const current = await klasse.setStadtCode(token, code, seen);
          if (current === null || current === code) return json({ code }, 200, noStore);
          // Jemand war schneller: Alle gehen in dessen Stadt; der eigene, leere Raum verfällt von selbst.
          if ((await roomStub(env, current).openKlassenstadt(current, classCode)) === 'ok') return json({ code: current }, 200, noStore);
          seen = current;
        }
        known = null;
      }
      return json({ error: 'busy' }, 503, noStore);
    }

    // Schwarzes Brett „Wer hat Lust?“ (#65): live per WebSocket, ohne Upgrade nur die Zahl der Zettel. Die Zahl dürfen auch
    // Programme ohne Webseite mit `?client=` abfragen (Browser-Erweiterung #1027: Chrome schickt bei GET keinen `Origin`).
    if (url.pathname === '/brett' && request.method === 'GET') {
      if (request.headers.get('Upgrade') === 'websocket') {
        if (!originAllowed(request, env)) return new Response('Origin nicht erlaubt', { status: 403 });
        return registryStub(env).fetch(request);
      }
      if (!roomAccess(request, url, env)) return json({ error: 'origin' }, 403, cors);
      return json({ count: await registryStub(env).boardCount() }, 200, { ...cors, 'Cache-Control': 'no-store' });
    }

    if ((url.pathname === '/rooms' || url.pathname === '/rooms/open') && request.method === 'GET') {
      if (request.headers.get('Upgrade') === 'websocket') {
        if (!roomAccess(request, url, env)) return new Response('Origin nicht erlaubt', { status: 403 });
        return registryStub(env).fetch(request);
      }
      if (!roomAccess(request, url, env)) return json({ error: 'origin' }, 403, cors);
      const rooms = await registryStub(env).listOpen();
      return json(rooms, 200, cors);
    }

    // VR-Treffpunkt (#351): Server für den Verbindungsaufbau zwischen Brillen. STUN ist frei; TURN nur mit
    // eingerichtetem Schlüssel, die Zugangsdaten gelten `ICE_TTL_SECONDS` und werden je Abruf neu erzeugt.
    // TURN kostet Geld (Audit SRV-B-09): Zugangsdaten gibt es nur gegen den Nachweis, in einem Raum angemeldet zu sein
    // (`POST` mit Raumcode und Gerätetoken im Text, einfache Anfrage ohne Vorabprüfung), und nur mit Bremse je Absender.
    // Ein `GET` und jeder Nachweis, der nicht stimmt, bekommen nur die freien STUN-Server.
    if (url.pathname === '/rtc/ice' && (request.method === 'GET' || request.method === 'POST')) {
      if (!roomAccess(request, url, env)) return json({ error: 'origin' }, 403, cors);
      const headers = { ...cors, 'Cache-Control': 'no-store' };
      if (request.method === 'GET') return json({ iceServers: STUN_SERVERS }, 200, headers);
      const proof = parseIceProof(await request.text());
      if (!proof) return json({ iceServers: STUN_SERVERS }, 200, headers);
      // Erst die Bremse, dann das Raum- oder Party-Objekt wecken.
      const braked = await brakeTake(env, request, 'ice', cors);
      if (braked) return braked;
      const member = await (proof.party ? partyStub(env, proof.code).hasMember(proof.token) : roomStub(env, proof.code).hasMember(proof.token));
      if (!member) return json({ iceServers: STUN_SERVERS }, 200, headers);
      return json({ iceServers: await iceServers(env) }, 200, headers);
    }

    // Vorleser (#1444): vorgerenderte MP3s des Lernstoffs liegen in R2 statt im Browser-Bundle, sonst würde jeder
    // Deploy mit jedem neuen Sprechtext größer. Der Dateiname ist der Hash des Sprechtexts (inhaltsadressiert),
    // darum darf die Antwort unbegrenzt im Cache bleiben. Kein Origin-Check: <audio src> schickt keinen
    // verlässlichen Origin-Header, und die Dateien sind ohnehin öffentlicher Lernstoff ohne Nutzerbezug.
    const vorleserFile = /^\/vorleser\/([0-9a-f]{16}(?:-[0-9]{1,3})?)\.mp3$/.exec(url.pathname);
    if (vorleserFile && request.method === 'GET') {
      // Unveränderliche Dateien: aus dem Zwischenspeicher von Cloudflare, sonst aus R2 (ohne ihn, etwa auf workers.dev, immer R2).
      const cache = typeof caches === 'undefined' ? undefined : (caches as unknown as { default?: Cache }).default;
      const key = `${url.origin}${url.pathname}`;
      const hit = await cache?.match(key);
      if (hit) return hit;
      const object = await env.VORLESER.get(`${vorleserFile[1]}.mp3`);
      if (!object) return json({ error: 'missing' }, 404, cors);
      const response = new Response(object.body, { status: 200, headers: { 'Content-Type': 'audio/mpeg', 'Content-Length': String(object.size), 'Cache-Control': 'public, max-age=31536000, immutable', 'Access-Control-Allow-Origin': '*' } });
      if (cache && ctx) ctx.waitUntil(cache.put(key, response.clone()));
      return response;
    }

    if (url.pathname === '/bibelquiz/fragen' && request.method === 'GET') {
      if (!originAllowed(request, env)) return json({ error: 'origin' }, 403, cors);
      // Die Fragen ändern sich selten; fünf Minuten frisch genügt und spart Anfragen.
      return catalogResponse(request, bibelQuiz().katalog, cors);
    }

    if (url.pathname === '/kompendium/fragen' && request.method === 'GET') {
      if (!originAllowed(request, env)) return json({ error: 'origin' }, 403, cors);
      return catalogResponse(request, kompendium().katalog, cors);
    }

    const sonderKatalog = url.pathname.startsWith('/kompendium/') ? kompendium().sonderKataloge[url.pathname] : undefined;
    if (sonderKatalog !== undefined && request.method === 'GET') {
      if (!originAllowed(request, env)) return json({ error: 'origin' }, 403, cors);
      return catalogResponse(request, sonderKatalog, cors);
    }

    const wortspiel = /^\/(wortspiele|klassenspiele)\//.test(url.pathname) ? wortspielKataloge()[url.pathname] : undefined;
    if (wortspiel !== undefined && request.method === 'GET') {
      if (!originAllowed(request, env)) return json({ error: 'origin' }, 403, cors);
      return catalogResponse(request, wortspiel as object, cors);
    }

    // Freigabepflichtige Schulfunktionen (#1359): welche Schalter an sind; der Browser blendet den Rest aus.
    if (url.pathname === '/freigaben' && (request.method === 'GET' || request.method === 'POST')) {
      if (!originAllowed(request, env)) return json({ error: 'origin' }, 403, cors);
      if (request.method === 'GET') return json(featuresMessage(featuresFromEnv(env.FREIGABEN)), 200, { ...cors, 'Cache-Control': 'no-store' });
      // POST mit `codes`: dazu, welche dieser Klassen- und Schulcodes auf der Testliste stehen (nur wer den Code kennt, erfährt es).
      const body = await readJson(request, 4096);
      return json(featuresAnswer(featuresFromEnv(env.FREIGABEN), testCodes(env), body?.codes), 200, { ...cors, 'Cache-Control': 'no-store' });
    }

    // Technische Fehlermeldungen der App: geprüft, bereinigt und nur gezählt (errors.ts). Der Browser schickt sie als `text/plain`.
    if (url.pathname === '/fehler' && request.method === 'POST') {
      if (!originAllowed(request, env)) return json({ error: 'origin' }, 403, cors);
      const noStore = { ...cors, 'Cache-Control': 'no-store' };
      if (Number(request.headers.get('Content-Length') ?? 0) > 4 * ERROR_BODY_MAX) return json({ error: 'size' }, 413, noStore);
      const result = await handleErrorReport(await request.text(), {
        brake: () => brakeTakeSeconds(env, request, 'error'),
        record: (id, report) => errorStub(env).noteError(id, JSON.stringify(report)),
      });
      if (result.status === 204) return new Response(null, { status: 204, headers: noStore });
      if (result.status === 429) return rateLimited(result.retryAfter ?? 60, cors);
      return json({ error: result.status === 413 ? 'size' : 'body' }, result.status, noStore);
    }
    // Zähler dazu für den Betreiber: `?stunden=` (1 bis 720, Vorgabe 72).
    if (url.pathname === '/betreiber/fehler') {
      const noStore = { ...cors, 'Cache-Control': 'no-store' };
      if (!env.OPERATOR_KEY && !env.FEHLER_KEY) return json({ error: 'aus' }, 404, noStore);
      if (request.method !== 'GET') return json({ error: 'method' }, 405, noStore);
      const limiter = attemptStub(env, request);
      { const blockedFor = await limiter.wait(); if (blockedFor) return json({ error: 'rate' }, 429, { ...noStore, 'Retry-After': String(blockedFor) }); }
      // Lesen dürfen der Betreiber-Schlüssel und der engere `FEHLER_KEY`, der sonst nichts erlaubt.
      const mayRead = (env.OPERATOR_KEY ? await isOperator(request, env.OPERATOR_KEY) : false) || (env.FEHLER_KEY ? await isOperator(request, env.FEHLER_KEY) : false);
      if (!mayRead) {
        await limiter.miss();
        return json({ error: 'nicht erlaubt' }, 401, noStore);
      }
      const hours = Number(url.searchParams.get('stunden') ?? 72);
      if (!Number.isInteger(hours) || hours < 1 || hours > ERROR_KEEP_DAYS * 24) return json({ error: 'stunden' }, 400, noStore);
      return new Response(await errorStub(env).errorCounts(hours), { status: 200, headers: { ...noStore, 'Content-Type': 'application/json' } });
    }

    // Benchmark (benchmark.ts): technische Messwerte ohne Namen und Kennungen, lesbar für alle.
    if (url.pathname === '/benchmark') {
      const noStore = { ...cors, 'Cache-Control': 'no-store' };
      if (request.method === 'GET') return new Response(await benchStub(env).benchRuns(), { status: 200, headers: { ...noStore, 'Content-Type': 'application/json' } });
      if (!originAllowed(request, env)) return json({ error: 'origin' }, 403, cors);
      if (Number(request.headers.get('Content-Length') ?? 0) > BENCH_BODY_MAX) return json({ error: 'size' }, 413, noStore);
      const result = await handleBenchReport(await request.text(), {
        brake: () => brakeTakeSeconds(env, request, 'upload'),
        record: (report) => benchStub(env).noteBench(JSON.stringify(report)),
      });
      if (result.status === 204) return new Response(null, { status: 204, headers: noStore });
      if (result.status === 429) return rateLimited(result.retryAfter ?? 60, cors);
      return json({ error: result.status === 413 ? 'size' : 'body' }, result.status, noStore);
    }

    // Öffentliche Rangliste der Tafelrunde: Schalter `tafelrunde-rangliste-offen` (Produktion aus). Austreten geht immer.
    if (url.pathname === '/rangliste/tafelrunde' && request.method === 'POST') {
      if (!originAllowed(request, env)) return json({ error: 'origin' }, 403, cors);
      const noStore = { ...cors, 'Cache-Control': 'no-store' };
      const body = await readJson(request, 1000);
      const action = body?.action === 'report' || body?.action === 'forget' ? body.action : 'board';
      const token = typeof body?.token === 'string' && body.token.length >= 8 && body.token.length <= 100 ? body.token : null;
      if (!token) return json({ error: 'body' }, 400, noStore);
      if (action !== 'forget' && !featureOn(env, 'tafelrunde-rangliste-offen')) return featureOff('tafelrunde-rangliste-offen', noStore);
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`rang:${token}`));
      const key = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
      const roomCode = action === 'report' && typeof body?.roomCode === 'string' ? parseRoomCode(body.roomCode) : null;
      const report = roomCode ? await roomStub(env, roomCode).rankReport(token) : null;
      return json({ board: JSON.parse(await registryStub(env).publicRank(action, key, token, report)) as unknown }, 200, noStore);
    }

    // Plattform-KI für Lernkarten (#1055, #1057).
    if (url.pathname === '/ki' && request.method === 'POST') return handleAi(request, env, cors);

    // Backzeit-Gutscheine aus den Hausaufträgen: Unterschrift prüfen, Kennung einmal vergeben.
    if (url.pathname === '/einloesen' && request.method === 'POST') {
      const noStore = { ...cors, 'Cache-Control': 'no-store' };
      if (!originAllowed(request, env)) return json({ ok: false, error: 'origin' }, 403, noStore);
      const result = await handleRedeem(await request.text(), { key: env.BACKZEIT_KEY, ledger: () => redeemStub(env), limiter: () => attemptStub(env, request) });
      return json(result.reply, result.status, result.retryAfter ? { ...noStore, 'Retry-After': String(result.retryAfter) } : noStore);
    }

    // Bezahlte Spielzeit-Sitzung (Startseite → Seiten): Link prüfen, Restzeit nennen.
    if (url.pathname === '/sitzung' && request.method === 'POST') {
      const noStore = { ...cors, 'Cache-Control': 'no-store' };
      if (!originAllowed(request, env)) return json({ ok: false, error: 'origin' }, 403, noStore);
      const result = await handleSession(await request.text(), { key: env.BACKZEIT_KEY, limiter: () => attemptStub(env, request) });
      return json(result.reply, result.status, result.retryAfter ? { ...noStore, 'Retry-After': String(result.retryAfter) } : noStore);
    }

    // Backzeit-Briefkasten: Home Assistant wirft Gutscheine ein (ohne `Origin`), die verbundene App holt sie ab.
    const mailbox = request.method === 'POST' ? parseMailboxPath(url.pathname) : null;
    if (mailbox) {
      const noStore = { ...cors, 'Cache-Control': 'no-store' };
      // Einwerfen und Lob schützt die Unterschrift, Lesen verrät nur Passbild und Dorfstand (Home Assistant, ohne `Origin`);
      // alles andere nur von den eigenen Seiten.
      if (mailbox.action !== 'einwerfen' && mailbox.action !== 'lob' && mailbox.action !== 'lesen' && !originAllowed(request, env)) return json({ ok: false, error: 'origin' }, 403, noStore);
      const result = await handleMailbox(mailbox.action, mailbox.id, await request.text(), { key: env.BACKZEIT_KEY, passOn: featureOn(env, 'briefkasten-pass'), store: () => redeemStub(env), limiter: () => attemptStub(env, request), createBrake: () => brakeTakeSeconds(env, request, 'upload') });
      return json(result.reply, result.status, result.retryAfter ? { ...noStore, 'Retry-After': String(result.retryAfter) } : noStore);
    }

    // Anträge auf Organisationen (#228): Antragsteller stellen und fragen ab, der Betreiber entscheidet und sperrt.
    if (url.pathname === '/org-antrag' && request.method === 'POST') {
      if (!originAllowed(request, env)) return json({ error: 'origin' }, 403, cors);
      const noStore = { ...cors, 'Cache-Control': 'no-store' };
      let body: Record<string, unknown>;
      try {
        const text = await request.text();
        if (text.length > 4000) return json({ error: 'size' }, 413, noStore);
        body = JSON.parse(text) as Record<string, unknown>;
      } catch {
        return json({ error: 'body' }, 400, noStore);
      }
      const limiter = attemptStub(env, request);
      { const blockedFor = await limiter.wait(); if (blockedFor) return json({ error: 'rate' }, 429, { ...noStore, 'Retry-After': String(blockedFor) }); }
      if (body.action === 'status') return json({ requests: JSON.parse(await orgDeskStub(env).mine(String(body.token ?? ''))) as unknown }, 200, noStore);
      if (body.action === 'withdraw') return json({ removed: await orgDeskStub(env).withdraw(String(body.token ?? '')) }, 200, noStore);
      if (body.action !== 'submit') return json({ error: 'action' }, 400, noStore);
      // Auch angenommene Anträge zählen (Audit SRV-C-4), wie beim Anlegen von Turnieren und Serien.
      const braked = await brakeTake(env, request, 'create', noStore);
      if (braked) return braked;
      // Offene Anträge je Absender-Netz begrenzt; gespeichert wird nur ein Hash des Netzes (mit dem Betreiber-Schlüssel gewürzt,
      // damit er sich nicht über alle IPv4-Adressen zurückrechnen lässt), nie die Adresse, und nur bis zur Entscheidung.
      const sender = (await sha256Hex(`org-antrag:${env.OPERATOR_KEY ?? ''}:${senderOf(request)}`)).slice(0, 32);
      const result = JSON.parse(await orgDeskStub(env).submit(JSON.stringify({ ...body, sender }))) as { error?: string; id?: string };
      if (result.error) {
        await limiter.miss();
        return json({ error: result.error }, 409, noStore);
      }
      return json({ id: result.id }, 201, noStore);
    }

    // Öffentliche Lernpakete-Bibliothek (#1144). Logik in `packages/online/src/public-library.ts`.
    if (url.pathname === '/bibliothek' || url.pathname.startsWith('/bibliothek/') || url.pathname === '/betreiber/bibliothek' || url.pathname.startsWith('/betreiber/bibliothek/')) {
      return handlePublicLibrary(request, url, env, cors);
    }

    // Markierungen falsch eingesprochener Sätze (docs/spiele/vorleser.md).
    const voiceReview = /^\/betreiber\/vorleser(?:\/([0-9a-f]{16}))?$/.exec(url.pathname);
    if (voiceReview) {
      const noStore = { ...cors, 'Cache-Control': 'no-store' };
      if (!originAllowed(request, env) && request.headers.get('Origin')) return json({ error: 'origin' }, 403, cors);
      if (!env.OPERATOR_KEY) return json({ error: 'aus' }, 404, cors);
      const limiter = attemptStub(env, request);
      { const blockedFor = await limiter.wait(); if (blockedFor) return json({ error: 'rate' }, 429, { ...noStore, 'Retry-After': String(blockedFor) }); }
      if (!(await mayReview(request, env.OPERATOR_KEY))) {
        await limiter.miss();
        return json({ error: 'nicht erlaubt' }, 401, noStore);
      }
      const done = await voiceReviewRoute(request, voiceReview[1], env.VORLESER);
      return json(done.body, done.status, noStore);
    }

    const operatorDesk = /^\/betreiber\/(antraege|antrag\/([0-9a-f]{12})|org-sperre\/([^/]+))$/.exec(url.pathname);
    if (operatorDesk) {
      const noStore = { ...cors, 'Cache-Control': 'no-store' };
      if (!env.OPERATOR_KEY) return json({ error: 'aus' }, 404, cors);
      const limiter = attemptStub(env, request);
      { const blockedFor = await limiter.wait(); if (blockedFor) return json({ error: 'rate' }, 429, { ...noStore, 'Retry-After': String(blockedFor) }); }
      const wanted = operatorDesk[1] === 'antraege' ? 'GET' : 'POST';
      if (request.method !== wanted) return json({ error: 'method' }, 405, cors);
      if (!(await isOperator(request, env.OPERATOR_KEY))) {
        await limiter.miss();
        return json({ error: 'nicht erlaubt' }, 401, noStore);
      }
      if (operatorDesk[1] === 'antraege') return json({ antraege: JSON.parse(await orgDeskStub(env).list()) as unknown }, 200, noStore);
      let body: Record<string, unknown> = {};
      try {
        const text = await request.text();
        if (text.length > 4000) return json({ error: 'size' }, 413, noStore);
        if (text) body = JSON.parse(text) as Record<string, unknown>;
      } catch {
        return json({ error: 'body' }, 400, noStore);
      }
      if (operatorDesk[3]) {
        const code = parseOrgCode(decodePath(operatorDesk[3]));
        if (!code || typeof body.blocked !== 'boolean') return json({ error: 'code' }, 400, noStore);
        const done = await orgStub(env, code).setBlocked(body.blocked);
        console.log(JSON.stringify({ betreiber: 'org-sperre', ziel: logCode(code), gesperrt: body.blocked, am: new Date().toISOString(), ok: done }));
        return json({ ok: done }, done ? 200 : 404, noStore);
      }
      const id = operatorDesk[2]!;
      const approve = body.approve === true;
      const decided = JSON.parse(await orgDeskStub(env).decide(id, approve, body.note ?? '')) as { error?: string; request?: { token: string; name: string; avatar: string; crest?: string; orgName: string; kind: string } };
      if (decided.error || !decided.request) return json({ error: decided.error ?? 'missing' }, 409, noStore);
      if (!approve) return json({ ok: true }, 200, noStore);
      const req = decided.request;
      for (let attempt = 0; attempt < 8; attempt++) {
        const code = randomOrgCode((n) => crypto.getRandomValues(new Uint32Array(1))[0]! % n);
        if (await classStub(env, code).exists()) continue;
        const created = await orgStub(env, code).create(code, JSON.stringify({ name: req.orgName, kind: req.kind, founder: { token: req.token, name: req.name, avatar: req.avatar, crest: req.crest } }));
        if (created === 'taken') continue;
        if (created !== 'ok') return json({ error: created }, 400, noStore);
        await orgDeskStub(env).approved(id, code);
        console.log(JSON.stringify({ betreiber: 'org-freigabe', antrag: id, am: new Date().toISOString() }));
        return json({ ok: true, code }, 200, noStore);
      }
      return json({ error: 'busy' }, 503, noStore);
    }

    // Betreiber-Endpunkte (Schlüssel `OPERATOR_KEY`): Liste der offenen Turniere und Löschen von Turnieren und Klassen.
    const operator = /^\/betreiber\/(turnier|klasse|serie|org|liste|sicherung|schloss)(?:\/([^/]+))?$/.exec(url.pathname);
    if (operator) {
      if (!env.OPERATOR_KEY) return json({ error: 'aus' }, 404, cors);
      const wanted = operator[1] === 'liste' ? 'GET' : 'DELETE';
      if (request.method !== wanted) return json({ error: 'method' }, 405, cors);
      const limiter = attemptStub(env, request);
      { const blockedFor = await limiter.wait(); if (blockedFor) return json({ error: 'rate' }, 429, { ...cors, 'Retry-After': String(blockedFor) }); }
      if (!(await isOperator(request, env.OPERATOR_KEY))) {
        await limiter.miss();
        return json({ error: 'nicht erlaubt' }, 401, cors);
      }
      if (operator[1] === 'liste') {
        const rooms = await registryStub(env).listOpen();
        const turniere = rooms.filter((room) => room.tournament);
        const alle = await registryStub(env).listTournaments();
        // Ausschreibungen, die sich seit dieser Liste noch nicht im Verzeichnis aller Turniere gemeldet haben, gehören trotzdem dazu.
        const known = new Set(alle.map((entry) => entry.code));
        for (const room of turniere) {
          if (!known.has(room.code)) alle.push({ code: room.code, name: room.gameName, leaderName: room.hostName, phase: 'signup', players: room.filledSeats, createdAt: room.createdAt, isPublic: true, local: false });
        }
        alle.sort((a, b) => b.createdAt - a.createdAt);
        return json({ turniere, alle }, 200, { ...cors, 'Cache-Control': 'no-store' });
      }
      if (!operator[2]) return json({ error: 'code' }, 400, cors);
      const target = decodePath(operator[2]);
      let done = false;
      if (operator[1] === 'turnier') {
        if (!TOURNAMENT_CODE_PATTERN.test(target)) return json({ error: 'code' }, 400, cors);
        done = await tournamentStub(env, target).operatorDelete();
      } else if (operator[1] === 'org') {
        const code = parseOrgCode(target);
        if (!code) return json({ error: 'code' }, 400, cors);
        done = await orgStub(env, code).operatorDelete();
      } else if (operator[1] === 'sicherung') {
        if (!BACKUP_ID_PATTERN.test(target)) return json({ error: 'code' }, 400, cors);
        done = await backupStub(env, target).operatorErase();
      } else if (operator[1] === 'schloss') {
        if (!LOCK_ID_PATTERN.test(target)) return json({ error: 'code' }, 400, cors);
        done = await lockStub(env, target).operatorDelete();
      } else if (operator[1] === 'serie') {
        if (!SERIES_CODE_PATTERN.test(target)) return json({ error: 'code' }, 400, cors);
        done = await seriesStub(env, target).operatorDelete();
      } else {
        const code = parseClassCode(target);
        if (!code) return json({ error: 'code' }, 400, cors);
        done = await classStub(env, code).operatorDissolve();
        await cityStub(env, `klasse:${code}`).sync().catch(() => undefined);
      }
      // Ohne den Schlüssel: Spur im Protokoll, was wann gelöscht wurde.
      // Klassen- und Schulcodes sind zugleich der Zugang: nur gekürzt ins Protokoll (Audit SRV-A-13).
      console.log(JSON.stringify({ betreiber: operator[1], ziel: ['klasse', 'org', 'sicherung', 'schloss'].includes(operator[1]!) ? logCode(target) : target, am: new Date().toISOString(), geloescht: done }));
      return json({ ok: done }, done ? 200 : 404, { ...cors, 'Cache-Control': 'no-store' });
    }

    // Zurückspulen eines einzelnen Objekts (docs/betreiber.md, „Wiederherstellen“): Lesezeichen ansehen oder das Objekt zurücksetzen.
    const rewind = /^\/betreiber\/(zeitpunkt|zuruecksetzen)\/([a-z]+)\/([^/]+)$/.exec(url.pathname);
    if (rewind && (REWIND_KINDS as readonly string[]).includes(rewind[2]!)) {
      const noStore = { ...cors, 'Cache-Control': 'no-store' };
      if (!env.OPERATOR_KEY) return json({ error: 'aus' }, 404, noStore);
      const reset = rewind[1] === 'zuruecksetzen';
      if (request.method !== (reset ? 'POST' : 'GET')) return json({ error: 'method' }, 405, noStore);
      const limiter = attemptStub(env, request);
      { const blockedFor = await limiter.wait(); if (blockedFor) return json({ error: 'rate' }, 429, { ...noStore, 'Retry-After': String(blockedFor) }); }
      if (!(await isOperator(request, env.OPERATOR_KEY))) {
        await limiter.miss();
        return json({ error: 'nicht erlaubt' }, 401, noStore);
      }
      const kind = rewind[2] as RewindKind;
      const target = rewindTarget(kind, decodePath(rewind[3]!));
      if (!target) return json({ error: 'code' }, 400, noStore);
      const stub = () => rewindStub(env, kind, target);
      if (!reset) {
        const at = rewindTime(url.searchParams.get('zeit'), Date.now());
        if (typeof at !== 'number') return json(at, 400, noStore);
        const seen = await runRewind(stub, { look: at });
        return json(seen.body, seen.status, noStore);
      }
      const body = await readJson(request, 2048);
      if (!body) return json({ error: 'body' }, 400, noStore);
      const order = rewindOrder(kind, target, body, Date.now());
      if ('error' in order) return json(order, 400, noStore);
      const done = await runRewind(stub, { reset: order });
      // Spur ohne Schlüssel und ohne ganzen Code; das Lesezeichen davor ist der Rückweg, falls die Antwort verloren geht.
      console.log(JSON.stringify({ betreiber: 'zuruecksetzen', art: kind, ziel: rewindLogTarget(kind, target), am: new Date().toISOString(), ok: done.body.ok === true, lesezeichen: done.body.lesezeichen, davor: done.body.lesezeichenDavor }));
      return json(done.body, done.status, noStore);
    }

    // Daten eines ausgeschalteten Schalters zählen oder löschen (docs/betreiber.md, „Daten ausgeschalteter Funktionen löschen“).
    const cleanup = /^\/betreiber\/aufraeumen\/([a-z-]{1,40})$/.exec(url.pathname);
    if (cleanup) {
      const noStore = { ...cors, 'Cache-Control': 'no-store' };
      if (!env.OPERATOR_KEY) return json({ error: 'aus' }, 404, noStore);
      if (request.method !== 'POST') return json({ error: 'method' }, 405, noStore);
      const limiter = attemptStub(env, request);
      { const blockedFor = await limiter.wait(); if (blockedFor) return json({ error: 'rate' }, 429, { ...noStore, 'Retry-After': String(blockedFor) }); }
      if (!(await isOperator(request, env.OPERATOR_KEY))) {
        await limiter.miss();
        return json({ error: 'nicht erlaubt' }, 401, noStore);
      }
      const body = await readJson(request, 8192);
      if (!body) return json({ error: 'body' }, 400, noStore);
      const order = cleanupOrder(cleanup[1]!, body);
      // Fehlt nur das Ziel, geht „Schalter an“ vor: So erfährt es das Skript, bevor es alle Klassen auflistet.
      if ('error' in order && order.error !== 'ziel') return json(order, 400, noStore);
      const feature = cleanup[1] as Cleanup;
      // Eine eigene Testliste (Mitteilung unter Freunden) lässt sich keinem Eintrag zuordnen: Dann gilt der Schalter als an.
      if (featureOn(env, feature) || (feature === 'freunde-mitteilung' && testCodesFromEnv(env.FREIGABEN_TEST_MITTEILUNG).size > 0)) {
        return json({ error: 'an', hinweis: 'Der Schalter ist noch an. Aufgeräumt wird erst, wenn er aus ist.' }, 409, noStore);
      }
      if ('error' in order) return json(order, 400, noStore);
      const { expected } = order;
      const done = await runCleanup(feature, cleanupTargets(env, order), expected);
      if (expected !== null) console.log(JSON.stringify({ betreiber: 'aufraeumen', schalter: feature, am: new Date().toISOString(), status: done.status, geloescht: done.body.geloescht ?? 0 }));
      return json(done.body, done.status, noStore);
    }

    // Standardstadt von Mutschelbach (#2116): der vom Betreiber im Welt-Editor veröffentlichte Bau (Klartext, ohne Personenbezug), den alle Spieler
    // in der Mehrspieler-Welt sehen. Lesen darf die eigene Web-App, Schreiben und Löschen nur der Betreiber-Schlüssel. Ablage in R2 (`PACKAGES`).
    if (url.pathname === '/welt-standard/mutschelbach') {
      if (!originAllowed(request, env)) return json({ error: 'origin' }, 403, cors);
      if (request.method === 'GET') {
        const object = await env.PACKAGES.get(WELT_STANDARD_KEY);
        if (!object) return json({ error: 'missing' }, 404, { ...cors, 'Cache-Control': 'no-store' });
        return new Response(object.body, { status: 200, headers: { ...cors, 'Cache-Control': 'public, max-age=60', 'Content-Type': 'application/json' } });
      }
      if (request.method !== 'PUT' && request.method !== 'DELETE') return json({ error: 'method' }, 405, cors);
      const noStore = { ...cors, 'Cache-Control': 'no-store' };
      if (!env.OPERATOR_KEY) return json({ error: 'aus' }, 404, noStore);
      const limiter = attemptStub(env, request);
      { const blockedFor = await limiter.wait(); if (blockedFor) return json({ error: 'rate' }, 429, { ...noStore, 'Retry-After': String(blockedFor) }); }
      if (!(await isOperator(request, env.OPERATOR_KEY))) {
        await limiter.miss();
        return json({ error: 'nicht erlaubt' }, 401, noStore);
      }
      if (request.method === 'DELETE') {
        await env.PACKAGES.delete(WELT_STANDARD_KEY);
        console.log(JSON.stringify({ betreiber: 'welt-standard', aktion: 'geloescht', am: new Date().toISOString() }));
        return json({ ok: true }, 200, noStore);
      }
      const text = await request.text();
      if (text.length === 0 || text.length > WELT_STANDARD_MAX_CHARS) return json({ error: 'size' }, 413, noStore);
      try {
        const doc = JSON.parse(text) as unknown;
        if (typeof doc !== 'object' || doc === null || Array.isArray(doc)) return json({ error: 'body' }, 400, noStore);
      } catch {
        return json({ error: 'body' }, 400, noStore);
      }
      await env.PACKAGES.put(WELT_STANDARD_KEY, text, { httpMetadata: { contentType: 'application/json' } });
      console.log(JSON.stringify({ betreiber: 'welt-standard', aktion: 'veroeffentlicht', zeichen: text.length, am: new Date().toISOString() }));
      return json({ ok: true }, 200, noStore);
    }

    // Gemeinsame Baustelle (#2116): WebSocket zum Zusehen und (mit Einladung) Bauen, Verwaltung nur mit Betreiber-Schlüssel.
    if (url.pathname === '/baustelle') {
      if (!originAllowed(request, env)) return json({ error: 'origin' }, 403, cors);
      if (!featureOn(env, 'stadtbau')) return featureOff('stadtbau', { ...cors, 'Cache-Control': 'no-store' });
      return buildSiteStub(env).fetch(request);
    }
    if (url.pathname === '/betreiber/baustelle') {
      const noStore = { ...cors, 'Cache-Control': 'no-store' };
      if (!originAllowed(request, env)) return json({ error: 'origin' }, 403, cors);
      if (request.method !== 'POST') return json({ error: 'method' }, 405, cors);
      if (!env.OPERATOR_KEY || !featureOn(env, 'stadtbau')) return json({ error: 'aus' }, 404, noStore);
      const limiter = attemptStub(env, request);
      { const blockedFor = await limiter.wait(); if (blockedFor) return json({ error: 'rate' }, 429, { ...noStore, 'Retry-After': String(blockedFor) }); }
      if (!(await isOperator(request, env.OPERATOR_KEY))) {
        await limiter.miss();
        return json({ error: 'nicht erlaubt' }, 401, noStore);
      }
      const body = await readJson(request, 2048);
      if (!body) return json({ error: 'body' }, 400, noStore);
      const result = await buildSiteStub(env).leitung(JSON.stringify(body));
      if (body.action !== 'personen' && body.action !== 'sicherungen') console.log(JSON.stringify({ betreiber: 'baustelle', aktion: body.action, am: new Date().toISOString() }));
      return new Response(result.body, { status: result.status, headers: { ...noStore, 'Content-Type': 'application/json' } });
    }

    if (url.pathname === '/turniere' && request.method === 'POST') {
      if (!originAllowed(request, env)) return json({ error: 'origin' }, 403, cors);
      let body: { settings?: unknown; token?: unknown; name?: unknown; entrants?: unknown; seed?: unknown };
      try {
        const text = await request.text();
        if (text.length > 12_000) return json({ error: 'size' }, 413, cors);
        body = JSON.parse(text) as typeof body;
      } catch {
        return json({ error: 'body' }, 400, cors);
      }
      const settings = parseTournamentSettings(body.settings, (id) => gamesById.get(id));
      if (!settings || typeof body.token !== 'string' || body.token.length < 16 || body.token.length > 100 || typeof body.name !== 'string') return json({ error: 'body' }, 400, cors);
      const braked = await brakeTake(env, request, 'create', cors);
      if (braked) return braked;
      // Ein Turnier unter dem Namen einer Organisation (#230) darf nur anlegen, wer dort das Recht dazu hat.
      if (settings.org) {
        const roles = await orgRolesOf(env, settings.org, body.token);
        if (!orgCapabilities(roles).includes('createTournament')) return json({ error: 'Du darfst in dieser Gruppe keine Turniere anlegen.' }, 403, cors);
      }
      for (let attempt = 0; attempt < 5; attempt++) {
        const code = randomLetters(8);
        if (await tournamentStub(env, code).create(code, settings, { token: body.token, name: body.name }, parseFieldCount(body.settings), parsePointRules(body.settings), parseEntrants(body.entrants), settings.mode === 'local' ? parseSeed(body.seed) : undefined)) return json({ code }, 201, cors);
      }
      return json({ error: 'busy' }, 503, cors);
    }

    const tournament = /^\/turniere\/([^/]+)$/.exec(url.pathname);
    if (tournament && request.method === 'GET') {
      const code = tournament[1]!;
      if (!TOURNAMENT_CODE_PATTERN.test(code)) return json({ error: 'code' }, 404, cors);
      if (!originAllowed(request, env)) return new Response('Origin nicht erlaubt', { status: 403 });
      if (request.headers.get('Upgrade') !== 'websocket') return json({ exists: await tournamentStub(env, code).exists() }, 200, cors);
      return tournamentStub(env, code).fetch(request);
    }

    // Serien (#205): `POST /serien` legt eine an, `GET`/`POST`/`DELETE /serien/<Code>` zeigen und verwalten sie (Kennung der Leitung als `Authorization: Bearer`).
    if (url.pathname === '/serien' && request.method === 'POST') {
      if (!originAllowed(request, env)) return json({ error: 'origin' }, 403, cors);
      const body = await readJson(request, 2_000);
      if (!body || typeof body.name !== 'string' || typeof body.token !== 'string' || (body.scheme !== 'linear' && body.scheme !== 'f1')) return json({ error: 'body' }, 400, cors);
      const braked = await brakeTake(env, request, 'create', cors);
      if (braked) return braked;
      // Eine Serie der Gruppe (#231) darf nur anlegen, wer dort Turniere anlegen darf.
      let org: string | undefined;
      if (body.org !== undefined && body.org !== '') {
        org = typeof body.org === 'string' ? (parseOrgCode(body.org) ?? undefined) : undefined;
        if (!org) return json({ error: 'org' }, 400, cors);
        if (!orgCapabilities(await orgRolesOf(env, org, body.token)).includes('createTournament')) return json({ error: 'Du darfst in dieser Gruppe keine Serien anlegen.' }, 403, cors);
      }
      for (let attempt = 0; attempt < 5; attempt++) {
        const code = randomLetters(8);
        const error = await seriesStub(env, code).create(code, body.name, body.scheme, body.token, org);
        if (error === null) return json({ code }, 201, cors);
        if (error !== 'belegt') return json({ error }, 400, cors);
      }
      return json({ error: 'busy' }, 503, cors);
    }

    const series = /^\/serien\/([^/]+)$/.exec(url.pathname);
    if (series) {
      if (!originAllowed(request, env)) return json({ error: 'origin' }, 403, cors);
      const code = series[1]!.toUpperCase();
      if (!SERIES_CODE_PATTERN.test(code)) return json({ error: 'code' }, 404, cors);
      const noStore = { ...cors, 'Cache-Control': 'no-store' };
      const bearer = /^Bearer (.{16,100})$/.exec(request.headers.get('Authorization') ?? '')?.[1] ?? null;
      const stub = seriesStub(env, code);
      if (request.method === 'GET') {
        const view = await stub.view(bearer);
        return view ? json(view, 200, noStore) : json({ error: 'missing' }, 404, noStore);
      }
      if (!bearer) return json({ error: 'token' }, 401, noStore);
      if (request.method === 'DELETE') {
        const error = await stub.deleteByLeader(bearer);
        return error ? json({ error }, 403, noStore) : json({ ok: true }, 200, noStore);
      }
      if (request.method === 'POST') {
        const body = await readJson(request, 2_000);
        if (!body || typeof body.action !== 'string') return json({ error: 'body' }, 400, noStore);
        if (body.action === 'forgetMe') {
          const count = await stub.forgetMe(bearer);
          return count === null ? json({ error: 'missing' }, 404, noStore) : json({ ok: true, count }, 200, noStore);
        }
        if (body.action === 'transfer') {
          const issued = await stub.issueTransfer(bearer);
          return 'error' in issued ? json({ error: issued.error }, 400, noStore) : json(issued, 200, noStore);
        }
        if (body.action === 'take') {
          // Fehlversuche je Absender zählen, damit sich der Code nicht durchprobieren lässt.
          const limiter = attemptStub(env, request);
          { const blockedFor = await limiter.wait(); if (blockedFor) return json({ error: 'rate' }, 429, { ...noStore, 'Retry-After': String(blockedFor) }); }
          const failure = await stub.takeLeadership(bearer, typeof body.code === 'string' ? body.code.slice(0, 20) : '');
          if (failure) {
            await limiter.miss();
            return json({ error: failure }, 400, noStore);
          }
          return json({ ok: true }, 200, noStore);
        }
        const error = await stub.manage(bearer, { action: body.action, name: typeof body.name === 'string' ? body.name : undefined, scheme: body.scheme === 'linear' || body.scheme === 'f1' ? body.scheme : undefined, tournament: typeof body.tournament === 'string' ? body.tournament : undefined });
        return error ? json({ error }, 400, noStore) : json({ ok: true }, 200, noStore);
      }
      return json({ error: 'method' }, 405, cors);
    }

    // Freunde und Anwesenheit (#1120): nur Webseiten der Plattform; Fächer und Zettel sind für den Server undurchsichtig.
    if (url.pathname === '/freunde/lesen' || url.pathname.startsWith('/freunde/')) {
      if (!originAllowed(request, env)) return json({ error: 'origin' }, 403, cors);
      const noStore = { ...cors, 'Cache-Control': 'no-store' };
      if (url.pathname === '/freunde/lesen') {
        if (request.method !== 'POST') return json({ error: 'method' }, 405, cors);
        const slots = parseFriendRead(await readJson(request, 8 * 1024));
        if (!slots) return json({ error: 'body' }, 400, noStore);
        const found: Record<string, FriendEntry> = {};
        await Promise.all([...groupByShard(slots)].map(async ([shard, list]) => Object.assign(found, await friendStub(env, shard).read(list))));
        return json({ found }, 200, noStore);
      }
      // Mitteilung bei einer Einladung (#2383): Abmelden geht immer, alles andere nur mit Schalter und VAPID-Schlüsseln.
      const ring = /^\/freunde\/klingel\/([^/]+)$/.exec(url.pathname)?.[1];
      if (ring !== undefined) {
        if (!isFriendSlot(ring)) return json({ error: 'slot' }, 404, noStore);
        const board = friendStub(env, friendShard(ring));
        if (request.method === 'DELETE') {
          const body = await readJson(request, 2_000);
          await board.ringRemove(ring, typeof body?.endpoint === 'string' ? body.endpoint : null);
          return json({ ok: true }, 200, noStore);
        }
        const body = await readJson(request, 2_000);
        // Eigene Testliste (`FREIGABEN_TEST_MITTEILUNG`): Das Gerät nennt nur Codes, die darauf stehen.
        const codes = Array.isArray(body?.codes) ? body.codes.filter((c): c is string => typeof c === 'string' && c.length <= 64).slice(0, 5) : [];
        if (!featureOn(env, 'freunde-mitteilung', ...codes) || !pushConfigured(env)) return featureOff('freunde-mitteilung', noStore);
        if (request.method === 'PUT') {
          const sub = parsePushSubscription(body?.subscription, { allowLocal: allowLocalPush(env) });
          if (!sub) return json({ error: 'body' }, 400, noStore);
          if (!(await board.ringRegister(ring, sub, false))) {
            const braked = await brakeTake(env, request, 'upload', noStore);
            if (braked) return braked;
            await board.ringRegister(ring, sub, true);
          }
          return json({ ok: true }, 200, noStore);
        }
        // Immer dieselbe Antwort: ob dort ein Abo liegt, erfährt auch der Freund nicht.
        if (request.method === 'POST') {
          await board.ring(ring);
          return json({ ok: true }, 200, noStore);
        }
        return json({ error: 'method' }, 405, cors);
      }
      const slot = /^\/freunde\/([^/]+)$/.exec(url.pathname)?.[1];
      if (!isFriendSlot(slot)) return json({ error: 'slot' }, 404, noStore);
      if (request.method === 'PUT') {
        const data = parseFriendWrite(await readJson(request, FRIEND_DATA_MAX + 256));
        if (!data) return json({ error: 'body' }, 400, noStore);
        const board = friendStub(env, friendShard(slot));
        // Ein neues Fach zählt die Bremse (Audit SRV-A-5), das Überschreiben des eigenen nicht.
        if (!(await board.write(slot, data, false))) {
          const braked = await brakeTake(env, request, 'upload', noStore);
          if (braked) return braked;
          await board.write(slot, data, true);
        }
        return json({ ok: true }, 200, noStore);
      }
      if (request.method === 'DELETE') {
        await friendStub(env, friendShard(slot)).remove(slot);
        return json({ ok: true }, 200, noStore);
      }
      return json({ error: 'method' }, 405, cors);
    }

    const backup = /^\/sicherung\/([^/]+)$/.exec(url.pathname);
    if (backup) {
      // Schreiben (und Lesen per Konflikt) dürfen auch Programme ohne Webseite mit `?client=` (Plasma-Widget #1028): Den
      // `Origin` kann außerhalb des Browsers ohnehin jeder setzen; er schützt nur vor fremden Webseiten. GET bleibt Webseiten vorbehalten.
      if (!originAllowed(request, env) && !(request.method === 'PUT' && roomAccess(request, url, env)?.kind === 'client')) return json({ error: 'origin' }, 403, cors);
      const id = backup[1]!;
      if (!BACKUP_ID_PATTERN.test(id)) return json({ error: 'id' }, 404, cors);
      const noStore = { ...cors, 'Cache-Control': 'no-store' };
      // Fehlversuche je Absender zählen: Spielercodes sind kurz und dürfen nicht durchprobiert werden – beim Lesen (GET)
      // wie beim Lesen über einen Konflikt (PUT mit falschem Stand, Audit SRV-A-8).
      const limiter = attemptStub(env, request);
      if (request.method === 'GET') {
        { const blockedFor = await limiter.wait(); if (blockedFor) return json({ error: 'rate' }, 429, { ...noStore, 'Retry-After': String(blockedFor) }); }
        const stored = await backupStub(env, id).load();
        if (!stored) {
          await limiter.miss();
          return json({ error: 'missing' }, 404, noStore);
        }
        return json({ data: stored.data, rev: stored.rev }, 200, noStore);
      }
      if (request.method === 'PUT') {
        const length = Number(request.headers.get('Content-Length') ?? 0);
        if (length > 80 * 1024) return json({ error: 'size' }, 413, noStore);
        let body: unknown;
        try {
          const text = await request.text();
          if (text.length > 80 * 1024) return json({ error: 'size' }, 413, noStore);
          body = JSON.parse(text);
        } catch {
          return json({ error: 'body' }, 400, noStore);
        }
        { const blockedFor = await limiter.wait(); if (blockedFor) return json({ error: 'rate' }, 429, { ...noStore, 'Retry-After': String(blockedFor) }); }
        const vault = backupStub(env, id);
        let result = await vault.save(body, false);
        if (result.status === NEEDS_CREATE) {
          // Eine neue Sicherung zählt die Bremse fürs Anlegen (Audit SRV-A-5), das Fortschreiben einer bestehenden nicht.
          const braked = await brakeTake(env, request, 'upload', noStore);
          if (braked) return braked;
          result = await vault.save(body, true);
        }
        if (result.status === NEEDS_CREATE) return json({ error: 'busy' }, 503, noStore);
        if (result.status === 200) return json({ rev: result.stored.rev }, 200, noStore);
        if (result.status === 409) {
          // Konflikt ohne Sicherung: ein Lesen ins Leere wie ein GET mit 404, zählt also als Fehlversuch. Die Erweiterung
          // stößt darauf höchstens einmal je Pass (sie legt den Block danach an).
          if (!result.current) await limiter.miss();
          return json(result.current ? { data: result.current.data, rev: result.current.rev } : { rev: 0 }, 409, noStore);
        }
        if (result.status === 410) return json({ error: result.reason }, 410, noStore);
        return json({ error: result.error }, 400, noStore);
      }
      return json({ error: 'method' }, 405, cors);
    }

    // Welt-Plätze eines Passes (#1850): `POST /welten/<Kennung>` mit `worldList`, `worldLoad`, `worldSave`, `worldDelete`
    // oder `worldDeleteAll`. Die Kennung leitet der Browser aus einem Geheimnis des Passes ab. Ohne Schalter `welten-speichern`
    // wird nichts gespeichert und nichts gezeigt (403); Löschen geht immer.
    const worldBox = /^\/welten\/([^/]+)$/.exec(url.pathname);
    if (worldBox) {
      if (!originAllowed(request, env)) return json({ error: 'origin' }, 403, cors);
      if (request.method !== 'POST') return json({ error: 'method' }, 405, cors);
      const noStore = { ...cors, 'Cache-Control': 'no-store' };
      const id = worldBox[1]!;
      if (!WORLD_BOX_ID_PATTERN.test(id)) return json({ error: 'id' }, 404, noStore);
      let body: Record<string, unknown>;
      try {
        const text = await request.text();
        if (text.length > WORLD_SLOT_MAX_CHARS) return json({ error: 'size' }, 413, noStore);
        body = JSON.parse(text) as Record<string, unknown>;
        if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('body');
        if (text.length > 4000 && body.action !== 'worldSave') return json({ error: 'size' }, 413, noStore);
      } catch {
        return json({ error: 'body' }, 400, noStore);
      }
      const deleting = body.action === 'worldDelete' || body.action === 'worldDeleteAll';
      if (!deleting && !featureOn(env, 'welten-speichern')) return featureOff('welten-speichern', noStore);
      if (!deleting && !isWorldSlotAction(body.action)) return json({ error: 'action' }, 400, noStore);
      const vault = worldVaultStub(env, id);
      if (body.action === 'worldSave' && !(await vault.exists())) {
        // Eine neue Welt-Kiste zählt eine eigene, knappere Bremse fürs Anlegen, das Überschreiben nicht.
        const braked = await brakeTake(env, request, 'worldBox', noStore);
        if (braked) return braked;
      }
      const done = await vault.act(JSON.stringify(body));
      return json(JSON.parse(done.body) as Record<string, unknown>, done.status, noStore);
    }

    // Gemeinsame Abbauberge (#2577): graben nur mit Schalter `abbauberge`, das eigene Konto löschen geht immer.
    const mineRoute = /^\/(betreiber\/)?abbauberge\/([^/]+)$/.exec(url.pathname);
    if (mineRoute) {
      const noStore = { ...cors, 'Cache-Control': 'no-store' };
      const id = mineRoute[2]!;
      if (mineRoute[1]) {
        if (request.method !== 'POST') return json({ error: 'method' }, 405, cors);
        if (!env.OPERATOR_KEY) return json({ error: 'aus' }, 404, noStore);
        const limiter = attemptStub(env, request);
        const blockedFor = await limiter.wait();
        if (blockedFor) return json({ error: 'rate' }, 429, { ...noStore, 'Retry-After': String(blockedFor) });
        if (!(await isOperator(request, env.OPERATOR_KEY))) {
          await limiter.miss();
          return json({ error: 'nicht erlaubt' }, 401, noStore);
        }
        if (!sharedMine(id)) return json({ error: 'missing' }, 404, noStore);
        const body = await readJson(request, 2048);
        if (!body) return json({ error: 'body' }, 400, noStore);
        const done = await mineStub(env, id).manage(id, body.action);
        if (body.action !== 'stand') console.log(JSON.stringify({ betreiber: 'abbauberg', ziel: id, aktion: body.action, am: new Date().toISOString(), status: done.status }));
        return json(done.body, done.status, noStore);
      }
      if (!originAllowed(request, env)) return json({ error: 'origin' }, 403, cors);
      if (!sharedMine(id)) return json({ error: 'missing' }, 404, noStore);
      if (request.method === 'POST') {
        const body = await readJson(request, 2048);
        if (body?.action !== 'forget' || typeof body.key !== 'string' || !MINE_KEY.test(body.key)) return json({ error: 'body' }, 400, noStore);
        await mineStub(env, id).forget(body.key);
        return json({ ok: true }, 200, noStore);
      }
      if (!featureOn(env, 'abbauberge')) return featureOff('abbauberge', noStore);
      return mineStub(env, id).fetch(request);
    }

    // Freigegebene Welten (#1850). Ohne Schalter `welten-teilen` wird nichts gespeichert und nichts gezeigt (403); Verlassen und
    // Beenden gehen immer.
    const sharedWorld = /^\/welten-geteilt(?:\/([^/]+))?$/.exec(url.pathname);
    if (sharedWorld) {
      if (!originAllowed(request, env)) return json({ error: 'origin' }, 403, cors);
      if (request.method !== 'POST') return json({ error: 'method' }, 405, cors);
      const noStore = { ...cors, 'Cache-Control': 'no-store' };
      const id = sharedWorld[1];
      if (id !== undefined && !SHARED_WORLD_ID.test(id)) return json({ error: 'missing' }, 404, noStore);
      const on = featureOn(env, 'welten-teilen');
      const body = await readJson(request, on ? WORLD_SLOT_MAX_CHARS : 4000);
      if (!body) return json({ error: 'body' }, 400, noStore);
      if (!on && !(id && sharedWorldAlwaysAllowed(body.action))) return featureOff('welten-teilen', noStore);
      if (!id) {
        const braked = await brakeTake(env, request, 'worldBox', noStore);
        if (braked) return braked;
        const fresh = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
        const made = await sharedWorldStub(env, fresh).create(JSON.stringify(body));
        if (made === 'taken') return json({ error: 'taken' }, 409, noStore);
        const value = JSON.parse(made.body) as Record<string, unknown>;
        return json(made.status === 201 ? { ...value, id: fresh } : value, made.status, noStore);
      }
      const done = await sharedWorldStub(env, id).act(JSON.stringify(body));
      return json(JSON.parse(done.body) as Record<string, unknown>, done.status, noStore);
    }

    // Gemeinsamer Stand je Stadt (#2577, Schalter `stadtwelt`): `/stadtwelt/offen` und `/stadtwelt/klasse/<Code>`, mit `/runde` als WebSocket.
    // Schlüssel und Klassenausweis stehen nie in der Adresse, sondern in der ersten Nachricht bzw. im Körper.
    const cityWork = /^\/stadtwelt\/(offen|klasse\/([^/]+))(\/runde)?$/.exec(url.pathname);
    if (cityWork) {
      if (!originAllowed(request, env)) return json({ error: 'origin' }, 403, cors);
      const noStore = { ...cors, 'Cache-Control': 'no-store' };
      const code = cityWork[2] === undefined ? null : parseClassCode(decodePath(cityWork[2]));
      if (cityWork[2] !== undefined && !code) return json({ error: 'missing' }, 404, noStore);
      const city = code ? `klasse:${code}` : 'offen';
      if (cityWork[3]) {
        if (!featureOn(env, 'stadtwelt')) return featureOff('stadtwelt', noStore);
        const inner = new Request(request);
        inner.headers.set('X-Stadt', city);
        return cityStub(env, city).fetch(inner);
      }
      if (request.method !== 'POST') return json({ error: 'method' }, 405, noStore);
      const body = await readJson(request, 4000);
      if (!body || typeof body.key !== 'string' || typeof body.action !== 'string' || !CITY_ACTIONS.has(body.action)) return json({ error: 'body' }, 400, noStore);
      // Das eigene Verschwinden geht immer.
      if (body.action !== 'forget' && !featureOn(env, 'stadtwelt')) return featureOff('stadtwelt', noStore);
      const limiter = attemptStub(env, request);
      const blockedFor = await limiter.wait();
      if (blockedFor) return json({ error: 'rate' }, 429, { ...noStore, 'Retry-After': String(blockedFor) });
      const done = await cityStub(env, city).act(city, JSON.stringify(body));
      if (done.status === 403 && done.body.includes('"denied"')) await limiter.miss();
      return new Response(done.body, { status: done.status, headers: { 'Content-Type': 'application/json', ...noStore } });
    }
    // Dieselben Aufgaben der Leitung in der öffentlichen Stadt, nur mit Betreiber-Schlüssel.
    if (url.pathname === '/betreiber/stadtwelt') {
      const noStore = { ...cors, 'Cache-Control': 'no-store' };
      if (!originAllowed(request, env)) return json({ error: 'origin' }, 403, cors);
      if (request.method !== 'POST') return json({ error: 'method' }, 405, cors);
      if (!env.OPERATOR_KEY || !featureOn(env, 'stadtwelt')) return json({ error: 'aus' }, 404, noStore);
      const limiter = attemptStub(env, request);
      const blockedFor = await limiter.wait();
      if (blockedFor) return json({ error: 'rate' }, 429, { ...noStore, 'Retry-After': String(blockedFor) });
      if (!(await isOperator(request, env.OPERATOR_KEY))) {
        await limiter.miss();
        return json({ error: 'nicht erlaubt' }, 401, noStore);
      }
      const body = await readJson(request, 2048);
      if (!body) return json({ error: 'body' }, 400, noStore);
      const done = await cityStub(env, 'offen').act('offen', JSON.stringify(body), true);
      if (['revert', 'ban', 'unplot'].includes(String(body.action))) console.log(JSON.stringify({ betreiber: 'stadtwelt', aktion: body.action, am: new Date().toISOString() }));
      return new Response(done.body, { status: done.status, headers: { ...noStore, 'Content-Type': 'application/json' } });
    }

    // Gruppen des Aufbauspiels (#2577). Ohne Schalter `aufbau-gruppen` wird nichts gespeichert und nichts gezeigt (403); Verlassen und
    // Löschen gehen immer.
    const groupRound = /^\/gruppen\/([^/]+)\/runde$/.exec(url.pathname);
    if (groupRound) {
      if (!originAllowed(request, env)) return json({ error: 'origin' }, 403, cors);
      if (!featureOn(env, 'aufbau-gruppen')) return featureOff('aufbau-gruppen', cors);
      if (!GROUP_ID.test(groupRound[1]!)) return json({ error: 'missing' }, 404, cors);
      return workGroupStub(env, groupRound[1]!).fetch(request);
    }

    // Gruppen einer Klasse oder privaten Lobby: ansehen, anlegen, ohne Link beitreten.
    if (url.pathname === '/gruppen/kreis') {
      if (!originAllowed(request, env)) return json({ error: 'origin' }, 403, cors);
      if (request.method !== 'POST') return json({ error: 'method' }, 405, cors);
      const noStore = { ...cors, 'Cache-Control': 'no-store' };
      if (!featureOn(env, 'aufbau-gruppen')) return featureOff('aufbau-gruppen', noStore);
      const body = await readJson(request, 4000);
      const code = body?.circle === 'class' ? parseClassCode(String(body.code)) : body?.circle === 'room' ? parseRoomCode(String(body.code)) : null;
      if (!body || !code || typeof body.token !== 'string') return json({ error: 'body' }, 400, noStore);
      const limiter = attemptStub(env, request);
      const blockedFor = await limiter.wait();
      if (blockedFor) return json({ error: 'rate' }, 429, { ...noStore, 'Retry-After': String(blockedFor) });
      const { token } = body;
      const circle = (change?: CircleChange): Promise<string[] | null> => (body.circle === 'class' ? classStub(env, code) : roomStub(env, code)).circleGroups(token, change);
      const { status, value, miss } = await circleAct(circle, (id) => workGroupStub(env, id), body);
      if (miss) await limiter.miss();
      return json(value, status, noStore);
    }

    const workGroup = /^\/gruppen(?:\/([^/]+))?$/.exec(url.pathname);
    if (workGroup) {
      if (!originAllowed(request, env)) return json({ error: 'origin' }, 403, cors);
      if (request.method !== 'POST') return json({ error: 'method' }, 405, cors);
      const noStore = { ...cors, 'Cache-Control': 'no-store' };
      const id = workGroup[1];
      if (id !== undefined && !GROUP_ID.test(id)) return json({ error: 'missing' }, 404, noStore);
      const on = featureOn(env, 'aufbau-gruppen');
      const body = await readJson(request, on && id ? GROUP_REQUEST_MAX_CHARS : 4000);
      if (!body) return json({ error: 'body' }, 400, noStore);
      if (!on && !(id && groupActionAlwaysAllowed(body.action))) return featureOff('aufbau-gruppen', noStore);
      if (!id) {
        const braked = await brakeTake(env, request, 'worldBox', noStore);
        if (braked) return braked;
        const fresh = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
        const made = await workGroupStub(env, fresh).create(JSON.stringify(body));
        if (made === 'taken') return json({ error: 'busy' }, 503, noStore);
        return json({ ...(JSON.parse(made.body) as Record<string, unknown>), ...(made.status === 201 ? { id: fresh } : {}) }, made.status, noStore);
      }
      // Beitreten zählt Fehlversuche; alles andere braucht einen Schlüssel aus 128 Bit und bleibt ohne Bremse schnell.
      const limiter = body.action === 'join' ? attemptStub(env, request) : null;
      const blockedFor = await limiter?.wait();
      if (blockedFor) return json({ error: 'rate' }, 429, { ...noStore, 'Retry-After': String(blockedFor) });
      const done = await workGroupStub(env, id).act(JSON.stringify(body));
      if (done.status === 404) await limiter?.miss();
      return new Response(done.body, { status: done.status, headers: { 'Content-Type': 'application/json', ...noStore } });
    }

    if (url.pathname === '/klassen' && request.method === 'POST') {
      if (!originAllowed(request, env)) return json({ error: 'origin' }, 403, cors);
      let body: Record<string, unknown>;
      try {
        const text = await request.text();
        if (text.length > 4000) return json({ error: 'size' }, 413, cors);
        body = JSON.parse(text) as Record<string, unknown>;
      } catch {
        return json({ error: 'body' }, 400, cors);
      }
      const braked = await brakeTake(env, request, 'create', cors);
      if (braked) return braked;
      for (let attempt = 0; attempt < 8; attempt++) {
        const code = randomClassCode((n) => crypto.getRandomValues(new Uint32Array(1))[0]! % n);
        // Klassen und Organisationen teilen die Form des Codes; ein Code gehört nur einer von beiden (#232).
        if (await orgStub(env, code).exists()) continue;
        const created = await classStub(env, code).create(code, JSON.stringify(body));
        if (created === 'taken') continue;
        if (created !== 'ok') return json({ error: created }, 400, { ...cors, 'Cache-Control': 'no-store' });
        return json({ code }, 201, { ...cors, 'Cache-Control': 'no-store' });
      }
      return json({ error: 'busy' }, 503, cors);
    }

    const klasse = /^\/klassen\/([^/]+)$/.exec(url.pathname);
    if (klasse) {
      if (!originAllowed(request, env)) return json({ error: 'origin' }, 403, cors);
      if (request.method !== 'POST') return json({ error: 'method' }, 405, cors);
      const noStore = { ...cors, 'Cache-Control': 'no-store' };
      const code = parseClassCode(decodePath(klasse[1]!));
      if (!code) return json({ error: 'code' }, 404, noStore);
      let body: Record<string, unknown>;
      try {
        const text = await request.text();
        // Klassenwelten (#1850) dürfen bis `WORLD_SLOT_MAX_CHARS` groß sein, alles andere höchstens 70 000 Zeichen.
        if (text.length > WORLD_SLOT_MAX_CHARS) return json({ error: 'size' }, 413, noStore);
        body = JSON.parse(text) as Record<string, unknown>;
        if (text.length > 70_000 && body.action !== 'worldSave') return json({ error: 'size' }, 413, noStore);
        // Nur der verschlüsselte Lernstand (Aktion `progress`) darf groß sein.
        if (text.length > 4000 && body.action !== 'progress' && body.action !== 'setPasses' && body.action !== 'runSubmit' && body.action !== 'worldSave' && body.action !== 'sheetSubmit') return json({ error: 'size' }, 413, noStore);
        // Arbeitsblatt-Abgabe (#2247): der verschlüsselte Block plus Hülle.
        if (text.length > SHEET_BLOB_MAX_CHARS + 2000 && body.action === 'sheetSubmit') return json({ error: 'size' }, 413, noStore);
        // Speedrun-Meldung (#1765): Aufzeichnung höchstens 32 000 Zeichen.
        if (text.length > 36_000 && body.action === 'runSubmit') return json({ error: 'size' }, 413, noStore);
      } catch {
        return json({ error: 'body' }, 400, noStore);
      }
      // Ein Klassencode hat 16,7 Millionen Möglichkeiten; dennoch zählen Fehlversuche je Absender wie beim Spielercode.
      const limiter = attemptStub(env, request);
      { const blockedFor = await limiter.wait(); if (blockedFor) return json({ error: 'rate' }, 429, { ...noStore, 'Retry-After': String(blockedFor) }); }
      // Schulzuordnung ist freigabepflichtig (#1359).
      // Über die Testliste müssen Klasse und Schule beide darauf stehen; der Code aus dem Body allein schaltet nichts frei.
      if ((body.action === 'seekSchool' || body.action === 'schoolView') && !featureOnAll(env, 'schulzuordnung', code, typeof body.org === 'string' ? body.org : null)) return featureOff('schulzuordnung', noStore);
      // Schule zuordnen (#741): Klasse prüft die Leitung, die Schule prüft die Lehrkraft und legt den Antrag an, die Klasse vermerkt ihn.
      if (body.action === 'seekSchool') {
        const orgCode = parseOrgCode(typeof body.org === 'string' ? body.org : '');
        if (!orgCode || typeof body.token !== 'string') return json({ error: 'Das ist kein Schulcode.' }, 400, noStore);
        const seek = await classStub(env, code).seekSchool(body.token);
        if ('error' in seek) return json({ error: seek.error }, 409, noStore);
        const asked = await orgStub(env, orgCode).requestClass(body.token, code, seek.name);
        if ('error' in asked) return json({ error: asked.error }, 409, noStore);
        await classStub(env, code).noteSchool(asked.code, asked.name);
        const viewed = await classStub(env, code).act(JSON.stringify({ action: 'view', token: body.token }));
        return json(JSON.parse(viewed.body) as Record<string, unknown>, viewed.status, noStore);
      }
      // Schulleitung sieht eine Klasse ihrer Schule (#742): Rolle in der Schule prüfen, dann die Schulsicht der Klasse.
      if (body.action === 'schoolView') {
        const orgCode = parseOrgCode(typeof body.org === 'string' ? body.org : '');
        if (!orgCode || typeof body.token !== 'string' || !(await orgStub(env, orgCode).maySeeClass(body.token, code))) return json({ error: 'Das darf nur die Schulleitung.' }, 403, noStore);
        const seen = await classStub(env, code).schoolView(orgCode);
        if (!seen) return json({ error: 'Diese Klasse gehört nicht (mehr) zur Schule.' }, 404, noStore);
        return json({ view: JSON.parse(seen) as Record<string, unknown> }, 200, noStore);
      }
      const result = await classStub(env, code).act(JSON.stringify(body));
      if (result.status === 404) await limiter.miss();
      const parsed = JSON.parse(result.body) as Record<string, unknown>;
      // Aufgelöste Klasse fällt aus ihrer Schule (#741).
      if (body.action === 'dissolve' && result.status === 200 && typeof parsed.school === 'string') {
        await orgStub(env, parsed.school).dropClass(code).catch(() => undefined);
        delete parsed.school;
      }
      // Wer die Klasse verlässt, verschwindet auch aus dem gemeinsamen Stand ihrer Stadt, mit der Klasse der ganze Stand.
      if (result.status === 200 && CITY_LEAVE.has(String(body.action))) await cityStub(env, `klasse:${code}`).sync().catch(() => undefined);
      return json(parsed, result.status, noStore);
    }

    // Organisationen (#217): Anlegen nur mit dem Betreiber-Schlüssel, bis Antrag und Freigabe (#228) folgen.
    if (url.pathname === '/org' && request.method === 'POST') {
      if (!originAllowed(request, env)) return json({ error: 'origin' }, 403, cors);
      const noStore = { ...cors, 'Cache-Control': 'no-store' };
      if (!env.OPERATOR_KEY) return json({ error: 'aus' }, 404, cors);
      const limiter = attemptStub(env, request);
      { const blockedFor = await limiter.wait(); if (blockedFor) return json({ error: 'rate' }, 429, { ...noStore, 'Retry-After': String(blockedFor) }); }
      if (!(await isOperator(request, env.OPERATOR_KEY))) {
        await limiter.miss();
        return json({ error: 'nicht erlaubt' }, 401, noStore);
      }
      let body: Record<string, unknown>;
      try {
        const text = await request.text();
        if (text.length > 4000) return json({ error: 'size' }, 413, noStore);
        body = JSON.parse(text) as Record<string, unknown>;
      } catch {
        return json({ error: 'body' }, 400, noStore);
      }
      for (let attempt = 0; attempt < 8; attempt++) {
        const code = randomOrgCode((n) => crypto.getRandomValues(new Uint32Array(1))[0]! % n);
        if (await classStub(env, code).exists()) continue;
        const created = await orgStub(env, code).create(code, JSON.stringify(body));
        if (created === 'taken') continue;
        if (created !== 'ok') return json({ error: created }, 400, noStore);
        return json({ code }, 201, noStore);
      }
      return json({ error: 'busy' }, 503, noStore);
    }

    const org = /^\/org\/([^/]+)$/.exec(url.pathname);
    if (org) {
      if (!originAllowed(request, env)) return json({ error: 'origin' }, 403, cors);
      if (request.method !== 'POST') return json({ error: 'method' }, 405, cors);
      const noStore = { ...cors, 'Cache-Control': 'no-store' };
      const code = parseOrgCode(decodePath(org[1]!));
      if (!code) return json({ error: 'code' }, 404, noStore);
      let body: Record<string, unknown>;
      try {
        const text = await request.text();
        if (text.length > 4000) return json({ error: 'size' }, 413, noStore);
        body = JSON.parse(text) as Record<string, unknown>;
      } catch {
        return json({ error: 'body' }, 400, noStore);
      }
      const limiter = attemptStub(env, request);
      { const blockedFor = await limiter.wait(); if (blockedFor) return json({ error: 'rate' }, 429, { ...noStore, 'Retry-After': String(blockedFor) }); }
      // Klassen bestätigen und die Klassenliste für Schulgeräte gibt es nur mit der Schulzuordnung (#1359); Lösen geht immer.
      // Die Klassenliste zählt nur den Code der Schule, das Bestätigen braucht Schule und Klasse auf der Testliste (Audit SRV-A-6).
      if (body.action === 'classList' && !featureOn(env, 'schulzuordnung', code)) return featureOff('schulzuordnung', noStore);
      if (body.action === 'acceptClass' && !featureOnAll(env, 'schulzuordnung', code, typeof body.classCode === 'string' ? body.classCode : null)) return featureOff('schulzuordnung', noStore);
      const result = await orgStub(env, code).act(JSON.stringify(body));
      // Ein falscher Einladungscode (409) zählt wie ein unbekannter Code (Audit SRV-A-2).
      if (result.status === 404 || (body.action === 'redeem' && result.status === 409)) await limiter.miss();
      const parsed = JSON.parse(result.body) as Record<string, unknown>;
      // Klassen der Schule (#741): Entscheidung der Schule in die Klasse tragen; gibt es die Klasse nicht mehr, fällt sie aus der Schule.
      const sync = parsed.classSync as { classCode?: unknown; school?: { code: string; name: string } | null } | undefined;
      if (sync && typeof sync.classCode === 'string') {
        const classCode = parseClassCode(sync.classCode);
        const exists = classCode ? await classStub(env, classCode).setSchool(code, sync.school ?? null).catch(() => false) : false;
        if (!exists && sync.school) await orgStub(env, code).dropClass(sync.classCode);
        delete parsed.classSync;
      }
      if (body.action === 'dissolve' && Array.isArray(parsed.classCodes)) {
        for (const classCode of parsed.classCodes) {
          const parsedCode = typeof classCode === 'string' ? parseClassCode(classCode) : null;
          if (parsedCode) await classStub(env, parsedCode).setSchool(code, null).catch(() => false);
        }
        delete parsed.classCodes;
      }
      return json(parsed, result.status, noStore);
    }

    const share = /^\/teilen\/([^/]+)(?:\/(loeschen))?$/.exec(url.pathname);
    if (share) {
      if (!originAllowed(request, env)) return json({ error: 'origin' }, 403, cors);
      const id = share[1]!;
      if (!SHARE_ID_PATTERN.test(id)) return json({ error: 'id' }, 404, cors);
      const noStore = { ...cors, 'Cache-Control': 'no-store' };
      const stub = shareStub(env, id);
      if (request.method === 'GET' && !share[2]) {
        // Lesen ist für alle mit dem Link möglich; Anfragen an nicht vorhandene Schnappschüsse zählen je Absender wie bei Sicherungen.
        const limiter = attemptStub(env, request);
        { const blockedFor = await limiter.wait(); if (blockedFor) return json({ error: 'rate' }, 429, { ...noStore, 'Retry-After': String(blockedFor) }); }
        const data = await stub.read();
        if (data === null) {
          await limiter.miss();
          return json({ error: 'missing' }, 404, noStore);
        }
        return json({ data }, 200, noStore);
      }
      if (request.method !== 'PUT' && request.method !== 'POST') return json({ error: 'method' }, 405, cors);
      let body: unknown;
      try {
        const text = await request.text();
        if (text.length > 64 * 1024) return json({ error: 'size' }, 413, noStore);
        body = JSON.parse(text);
      } catch {
        return json({ error: 'body' }, 400, noStore);
      }
      let status: number;
      if (share[2]) status = request.method === 'POST' ? await stub.remove(body) : 405;
      else if (request.method !== 'PUT') status = 405;
      else {
        // Neuanlegen zählt die Bremse (Audit SRV-A-5), Ersetzen eines bestehenden Schnappschusses nicht.
        status = await stub.write(body, false);
        if (status === NEEDS_CREATE) {
          const braked = await brakeTake(env, request, 'upload', noStore);
          if (braked) return braked;
          status = await stub.write(body, true);
        }
      }
      return json({}, status, noStore);
    }

    // Geteilte Anki-Pakete mit Medien (#101, L7): verschlüsselte Bytes in R2, Verwaltung im Durable Object. Gleiche Regeln wie `/teilen/…`.
    const packageShare = /^\/pakete\/([^/]+)(?:\/(loeschen))?$/.exec(url.pathname);
    if (packageShare) {
      if (!originAllowed(request, env)) return json({ error: 'origin' }, 403, cors);
      const id = packageShare[1]!;
      if (!SHARE_ID_PATTERN.test(id)) return json({ error: 'id' }, 404, cors);
      const noStore = { ...cors, 'Cache-Control': 'no-store' };
      const stub = packageStub(env, id);
      if (request.method === 'GET' && !packageShare[2]) {
        const limiter = attemptStub(env, request);
        { const blockedFor = await limiter.wait(); if (blockedFor) return json({ error: 'rate' }, 429, { ...noStore, 'Retry-After': String(blockedFor) }); }
        const size = await stub.touch();
        const object = size === null ? null : await env.PACKAGES.get(id);
        if (!object) {
          await limiter.miss();
          return json({ error: 'missing' }, 404, noStore);
        }
        return new Response(object.body, { status: 200, headers: { ...noStore, 'Content-Type': 'application/octet-stream', 'Content-Length': String(object.size) } });
      }
      const secret = request.headers.get('X-Geheimnis');
      if (packageShare[2]) {
        if (request.method !== 'POST') return json({}, 405, cors);
        const status = await stub.remove(secret);
        if (status === 200) await env.PACKAGES.delete(id);
        return json({}, status, noStore);
      }
      if (request.method !== 'PUT') return json({}, 405, cors);
      return putPackage(request, env, id, secret, noStore, true);
    }

    // Werkzeug-Zugang einer Klasse (#1145): für Programme der Klassenleitung, ohne Webseite und deshalb ohne `Origin`. Ausweis ist allein
    // das Zugangsgeheimnis im Kopf `Authorization`; es gibt keine Cookies, die eine fremde Seite mitschicken könnte.
    const tool = /^\/werkzeug\/klassen\/([^/]+)(?:\/paket\/([^/]+))?$/.exec(url.pathname);
    if (tool) {
      const noStore = { ...cors, 'Cache-Control': 'no-store' };
      const code = parseClassCode(decodePath(tool[1]!));
      if (!code) return json({ error: 'code' }, 404, noStore);
      const secret = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(request.headers.get('Authorization') ?? '')?.[1];
      const limiter = attemptStub(env, request);
      { const blockedFor = await limiter.wait(); if (blockedFor) return json({ error: 'rate' }, 429, { ...noStore, 'Retry-After': String(blockedFor) }); }
      if (!secret) return json({ error: 'Zugang fehlt.' }, 401, noStore);
      const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret)))].map((b) => b.toString(16).padStart(2, '0')).join('');
      const id = tool[2];
      if (id !== undefined) {
        // Das verschlüsselte Paket ablegen: erst der Zugang, dann dieselbe Ablage wie unter `/pakete/…`.
        if (request.method !== 'PUT') return json({ error: 'method' }, 405, noStore);
        const allowed = await classStub(env, code).tool(hash, JSON.stringify({ action: 'view' }));
        if (allowed.status !== 200) {
          await limiter.miss();
          return json(JSON.parse(allowed.body) as Record<string, unknown>, allowed.status, noStore);
        }
        if (!SHARE_ID_PATTERN.test(id)) return json({ error: 'id' }, 404, noStore);
        return putPackage(request, env, id, request.headers.get('X-Geheimnis'), noStore);
      }
      if (request.method !== 'POST') return json({ error: 'method' }, 405, noStore);
      const body = await readJson(request, 2048);
      if (!body) return json({ error: 'body' }, 400, noStore);
      const result = await classStub(env, code).tool(hash, JSON.stringify(body));
      if (result.status === 403) await limiter.miss();
      return json(JSON.parse(result.body) as Record<string, unknown>, result.status, noStore);
    }

    // Pässe per QR-Code oder Kurzcode übertragen (#732). Logik in `packages/online/src/pairing.ts`.
    if (url.pathname === '/kopplung' || url.pathname.startsWith('/kopplung/')) {
      if (!originAllowed(request, env)) return json({ error: 'origin' }, 403, cors);
      const noStore = { ...cors, 'Cache-Control': 'no-store' };
      const limiter = attemptStub(env, request);
      if (url.pathname === '/kopplung') {
        if (request.method !== 'POST') return json({ error: 'method' }, 405, cors);
        const body = await readJson(request, 2048);
        if (!body) return json({ error: 'body' }, 400, noStore);
        // Jede Kopplung ist ein neues Objekt (Audit SRV-A-5).
        const braked = await brakeTake(env, request, 'upload', noStore);
        if (braked) return braked;
        for (let attempt = 0; attempt < 5; attempt++) {
          const code = randomPairingCode();
          const token = randomToken(24);
          const status = await pairingStub(env, code).create(code, body, token);
          if (status === 200) return json({ code, token, expires: Date.now() + PAIRING_TTL_MS }, 200, noStore);
          if (status !== 409) return json({ error: 'body' }, status, noStore);
        }
        return json({ error: 'busy' }, 503, noStore);
      }
      const match = /^\/kopplung\/([^/]+)(?:\/(beitreten|stand|umschlag|abbrechen))?$/.exec(url.pathname);
      const code = match ? parsePairingCode(match[1]) : null;
      if (!match || !code) return json({ error: 'code' }, 404, noStore);
      const stub = pairingStub(env, code);
      const action = match[2];
      // Nachschlagen und Beitreten zählen Fehlversuche je Absender, damit niemand fremde Kurzcodes durchprobiert.
      if (!action || action === 'beitreten') {
        { const blockedFor = await limiter.wait(); if (blockedFor) return json({ error: 'rate' }, 429, { ...noStore, 'Retry-After': String(blockedFor) }); }
      }
      if (!action) {
        if (request.method !== 'GET') return json({ error: 'method' }, 405, cors);
        const view = await stub.view();
        if (!view) {
          await limiter.miss();
          return json({ error: 'missing' }, 404, noStore);
        }
        return json(view, 200, noStore);
      }
      if (request.method !== 'POST') return json({ error: 'method' }, 405, cors);
      const body = await readJson(request, action === 'umschlag' ? PAIRING_MAX_ENVELOPE + 1024 : 2048);
      if (!body) return json({ error: 'body' }, 400, noStore);
      const result = await stub.act(action, body, action === 'beitreten' ? randomToken(24) : '');
      if (result.status === 404 && action === 'beitreten') await limiter.miss();
      return json(result.reply ? (JSON.parse(result.reply) as Record<string, unknown>) : {}, result.status, noStore);
    }

    // Anmeldung mit Google oder Microsoft (#154): welche Anbieter sind eingerichtet?
    if (url.pathname === '/konto' && request.method === 'GET') {
      if (!originAllowed(request, env)) return json({ error: 'origin' }, 403, cors);
      const providers = ACCOUNT_PROVIDERS.filter((p) => providerCredentials(env, p) && env.PASS_PEPPER);
      return json({ providers }, 200, { ...cors, 'Cache-Control': 'no-store' });
    }

    const accountFlow = /^\/konto\/([a-z]+)\/(start|rueckruf)$/.exec(url.pathname);
    if (accountFlow) {
      const provider = accountFlow[1];
      if (!isAccountProvider(provider)) return json({ error: 'provider' }, 404, cors);
      const credentials = providerCredentials(env, provider);
      const redirectUri = `${url.origin}/konto/${provider}/rueckruf`;
      if (accountFlow[2] === 'start') {
        if (request.method !== 'POST') return json({ error: 'method' }, 405, cors);
        if (!originAllowed(request, env)) return json({ error: 'origin' }, 403, cors);
        if (!credentials || !env.PASS_PEPPER) return json({ error: 'not-configured' }, 503, { ...cors, 'Cache-Control': 'no-store' });
        const limiter = attemptStub(env, request);
        { const blockedFor = await limiter.wait(); if (blockedFor) return json({ error: 'rate' }, 429, { ...cors, 'Retry-After': String(blockedFor) }); }
        const body = await readJson(request, 1024);
        const binding = body?.binding;
        if (typeof binding !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(binding)) return json({ error: 'binding' }, 400, cors);
        // Jeder Start legt ein neues Vorgangs-Objekt an: Das zählt wie anderes Neuanlegen.
        const braked = await brakeTake(env, request, 'upload', { ...cors });
        if (braked) return braked;
        const state = randomToken(24);
        const verifier = randomToken(48);
        const nonce = randomToken(24);
        const flow: FlowRecord = { provider, verifier, nonce, binding, returnTo: request.headers.get('Origin')!, at: Date.now() };
        await flowStub(env, `flow:${state}`).put(JSON.stringify(flow), FLOW_TTL_MS);
        const authorize = buildAuthorizeUrl({ provider, clientId: credentials.clientId, redirectUri, state, nonce, challenge: await sha256Url(verifier) });
        return json({ url: authorize }, 200, { ...cors, 'Cache-Control': 'no-store' });
      }
      // Rückkehr vom Anbieter (Weiterleitung des Browsers, ohne Origin).
      if (request.method !== 'GET') return json({ error: 'method' }, 405, cors);
      const state = url.searchParams.get('state') ?? '';
      const code = url.searchParams.get('code') ?? '';
      // Ohne Code und ohne Fehlermeldung des Anbieters ist es keine Rückkehr; dafür wird kein Objekt geweckt.
      if (!/^[A-Za-z0-9_-]{32}$/.test(state) || (!code && !url.searchParams.has('error'))) return new Response('Ungültiger Anmeldevorgang', { status: 400 });
      const limiter = attemptStub(env, request);
      { const blockedFor = await limiter.wait(); if (blockedFor) return new Response('Zu viele Versuche. Bitte etwas warten.', { status: 429, headers: { 'Retry-After': String(blockedFor) } }); }
      const taken = await flowStub(env, `flow:${state}`).take();
      if (!taken) await limiter.miss();
      const flow = taken ? (JSON.parse(taken) as FlowRecord) : null;
      const back = (query: string): Response => Response.redirect(`${flow?.returnTo ?? env.ALLOWED_ORIGINS.split(',')[0]!.trim()}/#/konto?${query}`, 302);
      if (!flow || flow.provider !== provider || Date.now() > flow.at + FLOW_TTL_MS) return back('fehler=abgelaufen');
      const providerError = url.searchParams.get('error');
      if (providerError || !code || code.length > 2048) {
        const reason = providerErrorReason(providerError, url.searchParams.get('error_description'));
        return back(`fehler=abgebrochen${reason ? `&grund=${encodeURIComponent(reason)}` : ''}`);
      }
      if (!credentials || !env.PASS_PEPPER) return back('fehler=nicht-eingerichtet');
      const done = await exchangeCode({ provider, clientId: credentials.clientId, clientSecret: credentials.clientSecret, redirectUri, code, verifier: flow.verifier, nonce: flow.nonce });
      if (!done.ok) return back(`fehler=anmeldung&grund=${encodeURIComponent(`${done.reason}${'detail' in done && done.detail ? ` ${done.detail}` : ''}`)}`);
      const ticket = randomToken(24);
      const record: TicketRecord = { provider, lockId: await accountLockId(env.PASS_PEPPER, provider, done.accountKey), binding: flow.binding, at: Date.now() };
      await flowStub(env, `ticket:${ticket}`).put(JSON.stringify(record), TICKET_TTL_MS);
      return back(`ticket=${ticket}&anbieter=${provider}`);
    }

    // Dem Browser sagen, zu welchem Konto-Schloss sein Ticket gehört (nur mit dem Geheimnis, das er beim Start hatte).
    if (url.pathname === '/konto/ticket' && request.method === 'POST') {
      if (!originAllowed(request, env)) return json({ error: 'origin' }, 403, cors);
      const noStore = { ...cors, 'Cache-Control': 'no-store' };
      const limiter = attemptStub(env, request);
      { const blockedFor = await limiter.wait(); if (blockedFor) return json({ error: 'rate' }, 429, { ...noStore, 'Retry-After': String(blockedFor) }); }
      const body = await readJson(request, 1024);
      const ticketText = body && typeof body.ticket === 'string' && /^[A-Za-z0-9_-]{32}$/.test(body.ticket) ? await flowStub(env, `ticket:${body.ticket}`).peek() : null;
      const ticket = ticketText ? (JSON.parse(ticketText) as TicketRecord) : null;
      if (!ticket || !(await ticketValid(ticket, null, body?.binding, Date.now()))) {
        await limiter.miss();
        return json({ error: 'ticket' }, 401, noStore);
      }
      return json({ lockId: ticket.lockId, provider: ticket.provider }, 200, noStore);
    }

    const accountLock = /^\/konto-schloss\/([^/]+)\/([a-z]+)$/.exec(url.pathname);
    if (accountLock) {
      if (!originAllowed(request, env)) return json({ error: 'origin' }, 403, cors);
      const noStore = { ...cors, 'Cache-Control': 'no-store' };
      const id = accountLock[1]!;
      const action = accountLock[2]!;
      if (!/^[0-9a-f]{32}$/.test(id)) return json({ error: 'id' }, 404, cors);
      if (request.method !== 'POST' || !['status', 'anlegen', 'oeffnen', 'speichern', 'loeschen'].includes(action)) return json({ error: 'method' }, 405, cors);
      const limiter = attemptStub(env, request);
      { const blockedFor = await limiter.wait(); if (blockedFor) return json({ error: 'rate' }, 429, { ...noStore, 'Retry-After': String(blockedFor) }); }
      const body = await readJson(request, 80 * 1024);
      if (!body) return json({ error: 'body' }, 400, noStore);
      const ticketText = typeof body.ticket === 'string' && /^[A-Za-z0-9_-]{32}$/.test(body.ticket) ? await flowStub(env, `ticket:${body.ticket}`).peek() : null;
      const ticket = ticketText ? (JSON.parse(ticketText) as TicketRecord) : null;
      if (!(await ticketValid(ticket, id, body.binding, Date.now()))) {
        await limiter.miss();
        return json({ error: 'ticket' }, 401, noStore);
      }
      const result = (await accountLockStub(env, id).act(action, JSON.stringify(body), env.PASS_PEPPER)) as { status: number };
      if (result.status === 401) await limiter.miss();
      return json(result, result.status, noStore);
    }

    const lock = /^\/schloss\/([^/]+)(?:\/([a-z]+))?$/.exec(url.pathname);
    if (lock) {
      if (!originAllowed(request, env)) return json({ error: 'origin' }, 403, cors);
      const id = lock[1]!;
      if (!LOCK_ID_PATTERN.test(id)) return json({ error: 'id' }, 404, cors);
      const noStore = { ...cors, 'Cache-Control': 'no-store' };
      const limiter = attemptStub(env, request);
      { const blockedFor = await limiter.wait(); if (blockedFor) return json({ error: 'rate' }, 429, { ...noStore, 'Retry-After': String(blockedFor) }); }
      const stub = lockStub(env, id);
      if (request.method === 'GET' && !lock[2]) {
        const status = await stub.status(url.searchParams.get('gen'));
        if (!status.exists) await limiter.miss();
        return json(status, 200, noStore);
      }
      const actions = ['anlegen', 'oeffnen', 'speichern', 'aendern', 'zuruecksetzen', 'loeschen'] as const;
      type Action = (typeof actions)[number];
      const action = lock[2] as Action | undefined;
      if (request.method !== 'POST' || !action || !actions.includes(action)) return json({ error: 'method' }, 405, cors);
      let body: unknown;
      try {
        const text = await request.text();
        if (text.length > 80 * 1024) return json({ error: 'size' }, 413, noStore);
        body = JSON.parse(text);
      } catch {
        return json({ error: 'body' }, 400, noStore);
      }
      if (action === 'anlegen') {
        // Neue Schlösser zählen je Absender und für alle zusammen; vorhandene bleiben davon unberührt.
        const braked = await brakeTake(env, request, 'lock', noStore);
        if (braked) return braked;
      }
      const result = (await stub.act(action, body, env.PASS_PEPPER)) as { status: number };
      // Falsche Beweise, Anfragen an nicht vorhandene Schlösser und Anlegen an vergebener Stelle zählen auch je Absender.
      if (result.status === 401 || result.status === 404 || (action === 'anlegen' && result.status === 409)) await limiter.miss();
      return json(result, result.status, noStore);
    }

    // Party (#1875): legen (POST) und betreten (GET mit WebSocket-Upgrade). Der Party-Raum vermittelt nur.
    if (url.pathname === '/parties' && request.method === 'POST') {
      if (!roomAccess(request, url, env)) return json({ error: 'origin' }, 403, cors);
      const braked = await brakeTake(env, request, 'createRoom', cors);
      if (braked) return braked;
      for (let attempt = 0; attempt < 5; attempt++) {
        const code = randomRoomCode(randomInt);
        if (await partyStub(env, code).create(code)) return json({ code }, 201, cors);
      }
      return json({ error: 'busy' }, 503, cors);
    }

    const partyMatch = /^\/parties\/([^/]+)$/.exec(url.pathname);
    if (partyMatch && request.method === 'GET') {
      const code = parseRoomCode(decodePath(partyMatch[1]!));
      if (!code) return json({ error: 'code' }, 404, cors);
      const access = roomAccess(request, url, env);
      if (request.headers.get('Upgrade') !== 'websocket') {
        if (!access) return json({ error: 'origin' }, 403, cors);
        const blockedFor = await brakeWaitFor(env, request, 'room');
        if (blockedFor) return rateLimited(blockedFor, cors);
        const exists = await partyStub(env, code).exists();
        if (!exists) await brakeMiss(env, request, 'room');
        return json({ exists }, 200, { ...cors, 'Cache-Control': 'no-store' });
      }
      if (!access) return new Response('Origin nicht erlaubt', { status: 403 });
      const blockedFor = await brakeWaitFor(env, request, 'room');
      if (blockedFor) return new Response('Zu viele Versuche von diesem Anschluss. Bitte etwas warten.', { status: 429, headers: { 'Retry-After': String(blockedFor) } });
      const response = await partyStub(env, code).fetch(forwardWithAccess(request, access));
      if (response.status === 404) await brakeMiss(env, request, 'room');
      return response;
    }

    const match = /^\/rooms\/([^/]+)$/.exec(url.pathname);
    if (match && request.method === 'GET') {
      const code = parseRoomCode(decodePath(match[1]!));
      if (!code) return json({ error: 'code' }, 404, cors);
      const access = roomAccess(request, url, env);
      // Raumcodes sind kurz (16⁴): Abfrage und Beitritt nur von erlaubten Seiten bzw. benannten Clients, und Codes,
      // die ins Leere gehen, zählen je Absender (#321). Wer einen echten Code kennt, kommt immer sofort hinein.
      if (request.headers.get('Upgrade') !== 'websocket') {
        if (!access) return json({ error: 'origin' }, 403, cors);
        const blockedFor = await brakeWaitFor(env, request, 'room');
        if (blockedFor) return rateLimited(blockedFor, cors);
        const exists = await roomStub(env, code).exists();
        if (!exists) await brakeMiss(env, request, 'room');
        const gameId = exists ? await roomStub(env, code).classTableGame() : null;
        return json({ exists, ...(gameId ? { gameId } : {}) }, 200, { ...cors, 'Cache-Control': 'no-store' });
      }
      if (!access) return new Response('Origin nicht erlaubt', { status: 403 });
      const blockedFor = await brakeWaitFor(env, request, 'room');
      if (blockedFor) return new Response('Zu viele Versuche von diesem Anschluss. Bitte etwas warten.', { status: 429, headers: { 'Retry-After': String(blockedFor) } });
      const response = await roomStub(env, code).fetch(forwardWithAccess(request, access));
      if (response.status === 404) await brakeMiss(env, request, 'room');
      return response;
    }

    if (url.pathname === '/') return new Response(SERVER_INFO, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    return new Response('Nicht gefunden', { status: 404 });
  },
} satisfies ExportedHandler<Env>;

/**
 * Ein Raum als Durable Object. Der Raum selbst liegt im Speicher und zusätzlich als
 * Schnappschuss im Speicher des Objekts. Legt Cloudflare den Raum schlafen, bleiben
 * die WebSocket-Verbindungen offen; beim Aufwachen wird der Raum aus dem Schnappschuss
 * neu aufgebaut und die Verbindungen werden wieder zugeordnet.
 */
/** Hinweis an Fremde; die Web-App erkennt ihn am Wortlaut (`KLASSENSTADT_FREMD` in `apps/web/src/lib/online.ts`). */
const KLASSENSTADT_FREMD = 'Das ist nicht deine Klassenstadt.';

/** Klasse und/oder Verein, für die ein privater Raum angelegt wurde. */
interface RoomCircle {
  class?: string;
  org?: string;
}

export class GameRoom extends DurableObject<Env> {
  private room: Room | null = null;
  private sockets = new Map<string, WebSocket>();
  /** Ratenbegrenzung je Verbindung eines Clients ohne Webseite; nur im Speicher, beim Aufwachen frisch. */
  private budgets = new Map<string, { budget: MessageBudget; warnedAt: number }>();
  /** Zuletzt ans Verzeichnis gemeldete Karte (undefined: seit dem Aufwachen noch nicht). */
  private lastListing: OpenRoomListing | null | undefined = undefined;
  /** Web Push (#242, nur Fernpartien): Abos und Spam-Schutz unter dem eigenen Schlüssel `push`; weg mit dem Raum. */
  private pushState: TournamentPushState | null = null;
  private pushSenderCache: PushSender | null = null;
  /** Klassenstadt: Code der Klasse, deren Mitglieder allein hinein dürfen (eigener Speicherschlüssel `klasse`). */
  private klassenCode: string | null = null;
  /** Kreis, für den der Raum angelegt wurde (eigener Speicherschlüssel `kreis`): Seine Mitglieder klopfen nicht an. */
  private circle: RoomCircle | null = null;
  /** Verbindungen der Klassenstadt, deren Gerät schon als Mitglied bestätigt ist (nur im Speicher; nach dem Aufwachen zählt `memberId`). */
  private klasseGeprueft = new Set<string>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Spielräume, Serien und Turniere brauchen die Fragen der Quizspiele; gelesen wird hier statt beim Start.
    ladeKataloge();
    ctx.blockConcurrencyWhile(async () => {
      this.klassenCode = (await ctx.storage.get<string>('klasse')) ?? null;
      this.circle = (await ctx.storage.get<RoomCircle>('kreis')) ?? null;
      const snapshot = await ctx.storage.get<RoomSnapshot>('room');
      if (!snapshot) return;
      this.room = Room.restore(snapshot, this.deps());
      this.room.setClassLeads((await ctx.storage.get<string[]>('klasseLeitung')) ?? []);
      // Welt-Räume (WA-I1): Chunk-Abbilder liegen unter eigenen Schlüsseln; sie gehen alten Delta-Listen im Schnappschuss vor.
      if (snapshot.world) this.room.restoreWorldChunks(await ctx.storage.list({ prefix: WORLD_CHUNK_STORAGE_PREFIX }));
      for (const ws of ctx.getWebSockets()) {
        const attachment = ws.deserializeAttachment() as Attachment;
        this.sockets.set(attachment.id, ws);
        if (attachment.memberId) this.room.reattach(attachment.id, attachment.memberId);
        else this.room.connect(attachment.id);
        if (attachment.xr || attachment.voice || attachment.world) {
          this.room.restoreFlags(attachment.id, { xr: attachment.xr, voice: attachment.voice, world: attachment.world, bau: attachment.bau });
        }
      }
      // Älterer Stand ohne Einladungsschlüssel: den neuen gleich festhalten, damit verschickte Links das Schlafen überstehen.
      if (snapshot.invite === undefined) await ctx.storage.put('room', this.room.snapshot());
    });
  }

  /** Legt den Raum an. false, wenn es ihn unter diesem Code schon gibt. */
  async create(code: string, isPublic = true, world = false, hub?: string, voice = false, table = false, partyName?: string, party?: string, tableAt?: TableSeat, classTable = false, circle?: RoomCircle, openGroup = false, figurenzauber = false): Promise<boolean> {
    if (this.room) return false;
    if (circle) {
      this.circle = circle;
      await this.ctx.storage.put('kreis', circle);
    }
    this.room = new Room(code, this.deps(), isPublic);
    if (world) this.room.makeWorld();
    if (hub) this.room.makeHub(hub);
    if (voice) this.room.allowVoice();
    if (table) this.room.makeTable(tableAt);
    if (classTable) this.room.makeClassTable();
    if (partyName !== undefined) this.room.setPartyName(partyName);
    if (party) this.room.setParty(party);
    if (openGroup) this.room.makeOpenGroup();
    if (figurenzauber) this.room.makeFigurenzauber();
    await this.persist();
    return true;
  }

  /** Einladungsschlüssel des frisch angelegten Raums, nur für die Antwort an die Person, die ihn anlegt. */
  async inviteKey(): Promise<string | null> {
    return this.room?.inviteKey ?? null;
  }

  /** Öffentliche Taverne (#916): legt sie bei Bedarf an und meldet, wie viele gerade da sind. Ein normaler Raum mit diesem Code gilt als voll. */
  async openTavern(code: string): Promise<number> {
    if (!this.room) {
      const room = new Room(code, this.deps(), true);
      room.makeTavern();
      this.room = room;
      await this.persist();
    }
    return this.room.isTavern() ? this.room.presentCount() : TAVERN_CAPACITY;
  }

  /** Öffentliche Stadt-Instanz (Raumtyp „dorf“, #1837/D2 #2161): wie viele gerade da sind, ohne den Raum anzulegen. Ein normaler Raum unter diesem Code gilt als voll. */
  async dorfCount(_code: string): Promise<number> {
    if (!this.room) return 0;
    return this.room.isDorf() ? this.room.presentCount() : DORF_CAPACITY;
  }

  /** Öffentliche Stadt-Instanz (Raumtyp „dorf“, #1837/D2 #2161): legt die Instanz bei Bedarf an und meldet, wie viele gerade da sind. */
  async openDorf(code: string): Promise<number> {
    if (!this.room) {
      const room = new Room(code, this.deps(), true);
      room.makeDorf();
      this.room = room;
      await this.persist();
    }
    return this.room.isDorf() ? this.room.presentCount() : DORF_CAPACITY;
  }

  /**
   * Klassenstadt: legt den privaten Welt-Raum der Klasse an, falls es ihn nicht (mehr) gibt. `taken`, wenn der Code
   * einem anderen Raum gehört; dann wählt der Aufrufer einen neuen.
   */
  async openKlassenstadt(code: string, classCode: string): Promise<'ok' | 'taken'> {
    if (this.room) return this.klassenCode === classCode ? 'ok' : 'taken';
    this.klassenCode = classCode;
    const room = new Room(code, this.deps(), false);
    room.makeKlassenstadt();
    this.room = room;
    await this.ctx.storage.put('klasse', classCode);
    await this.persist();
    return 'ok';
  }

  /** Legt den Raum für eine Gruppe vom Schwarzen Brett an: Spiel gewählt, die Verfasserin wird Raumleitung (#65). */
  async createSeeking(code: string, gameId: string, hostToken: string | null, tokens: string[] = []): Promise<boolean> {
    if (this.room) return false;
    const room = new Room(code, this.deps(), false);
    if (!room.preset(gameId, hostToken)) return false;
    room.expect(tokens);
    this.room = room;
    await this.persist();
    return true;
  }

  /** Legt den Raum für eine Turnierpartie an. false, wenn es den Code schon gibt. */
  async createMatch(code: string, config: MatchRoomConfig): Promise<boolean> {
    if (this.room) return false;
    const room = new Room(code, this.deps(), false);
    if (!room.setupMatch(config)) return false;
    this.room = room;
    await this.persist();
    return true;
  }

  async exists(): Promise<boolean> {
    return this.room !== null;
  }

  /** Gruppen des Aufbauspiels in dieser privaten Lobby (`kreisgruppen.ts`); `null`: gehört nicht dazu. Verschwindet mit dem Raum. */
  async circleGroups(token: string, change: CircleChange = {}): Promise<string[] | null> {
    return this.room?.inPrivateLobby(token) ? changeCircleGroups(this.ctx.storage, change) : null;
  }

  /** Klasse, für die eine Tischrunde angelegt wurde; für alle anderen Räume `null`. */
  async classTableClass(): Promise<string | null> {
    return this.room?.isClassTable() ? (this.circle?.class ?? null) : null;
  }

  async classTableGame(): Promise<string | null> {
    return this.room?.classTableGame() ?? null;
  }

  /** Ranglisten: bestätigtes Ergebnis als JSON für eine Klasse oder die öffentliche Liste (nur server-zu-server). */
  async rankReport(token: string): Promise<string | null> {
    const report = this.room?.rankReport(token) ?? null;
    return report ? JSON.stringify(report) : null;
  }

  /** Hat sich jemand mit diesem Token im Raum angemeldet? Grundlage für die TURN-Ausgabe (Audit SRV-B-09). */
  async hasMember(token: string): Promise<boolean> {
    return this.room?.hasMemberToken(token) ?? false;
  }

  override async fetch(request: Request): Promise<Response> {
    if (!this.room) return new Response('Diesen Tisch gibt es nicht (mehr).', { status: 404 });
    // Obergrenze je Raum (SRV-B-14): offene, nie angemeldete Verbindungen sollen ihn nicht fluten.
    if (!this.room.acceptsConnection()) return new Response('Zu viele Verbindungen zu diesem Tisch.', { status: 503, headers: { 'Retry-After': '10' } });
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair) as [WebSocket, WebSocket];
    const id = crypto.randomUUID();
    this.ctx.acceptWebSocket(server);
    const clientId = request.headers.get(CLIENT_HEADER) ?? undefined;
    server.serializeAttachment({ id, memberId: null, ...(clientId ? { client: clientId } : {}) } satisfies Attachment);
    this.sockets.set(id, server);
    this.room.connect(id, await sourceHash(this.env, request, this.room.code));
    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== 'string') return;
    if (!this.withinBudget(ws)) return;
    if (this.klassenCode && !(await this.klasseDarf(ws, message))) return;
    if (this.klassenCode && message.includes('"tableRound"') && !(await this.tischrundeDarf(message))) {
      return this.send(this.idOf(ws), { type: 'error', code: 'notAllowed', message: 'Das ist gerade nicht möglich.' });
    }
    // Hinweise aufs Gerät (#242) gehören nicht in die Spielleitung: Abos bleiben im Adapter.
    if (message.includes('"push') && (await this.handlePush(this.idOf(ws), message))) return;
    await this.vouch(this.idOf(ws), message);
    this.room?.receive(this.idOf(ws), message);
  }

  /**
   * Anmeldung, die sonst anklopfen müsste: Gehört das Gerät zu der Party, der Klasse oder dem Verein, für die der Raum angelegt
   * wurde? Maßgeblich ist die Zuordnung des Raums, nicht die Angabe der Person. Antwortet die Gegenstelle nicht, wird angeklopft.
   */
  private async vouch(id: string, message: string): Promise<void> {
    const room = this.room;
    if (!room || (!this.circle && !room.partyOfRoom)) return;
    if (!message.includes('"hello"') && !message.includes('"display"')) return;
    const hello = parseClientMessage(message);
    if (!hello || (hello.type !== 'hello' && hello.type !== 'display') || !room.wouldKnock(hello)) return;
    const { token } = hello;
    const proof = hello.type === 'hello' ? hello.party : undefined;
    const checks: Promise<boolean>[] = [];
    if (proof && proof.code === room.partyOfRoom) checks.push(partyStub(this.env, proof.code).hasMember(proof.key));
    if (token && this.circle?.class) checks.push(classStub(this.env, this.circle.class).isMember(token));
    if (token && this.circle?.org) checks.push(orgStub(this.env, this.circle.org).isMember(token));
    const answers = await Promise.all(checks.map((check) => check.catch(() => false)));
    if (answers.includes(true)) room.admit(id);
  }

  /**
   * Klassenstadt: Nur Mitglieder der Klasse kommen hinein. Die erste Nachricht einer Verbindung muss ein `hello` sein, dessen
   * Gerätekennung zu einem Mitglied der Klasse gehört; alles andere (auch Beamer-Fenster) wird verworfen.
   */
  private async klasseDarf(ws: WebSocket, message: string): Promise<boolean> {
    const id = this.idOf(ws);
    if (this.klasseGeprueft.has(id) || (ws.deserializeAttachment() as Attachment | null)?.memberId) return true;
    let token: string | null = null;
    try {
      const parsed = JSON.parse(message) as { type?: unknown; token?: unknown };
      if (parsed.type === 'hello' && typeof parsed.token === 'string') token = parsed.token;
    } catch {
      /* unlesbar: verwerfen */
    }
    const role = token && this.klassenCode ? await classStub(this.env, this.klassenCode).roleOf(token).catch(() => null) : null;
    if (token && role) {
      this.klasseGeprueft.add(id);
      await this.markKlassenLeitung(token, role === 'lead');
      return true;
    }
    if (token) {
      this.send(id, { type: 'error', code: 'notAllowed', message: KLASSENSTADT_FREMD });
      ws.close(1008, 'Kein Mitglied');
    }
    return false;
  }

  /** Klassenstadt: An einem Tisch wird nur ein Raum gemeldet, der als Tischrunde dieser Klasse angelegt wurde. */
  private async tischrundeDarf(message: string): Promise<boolean> {
    let parsed: { type?: unknown; code?: unknown };
    try {
      parsed = JSON.parse(message) as { type?: unknown; code?: unknown };
    } catch {
      return true; // unlesbar: Der Raum weist es selbst ab.
    }
    if (!parsed || parsed.type !== 'tableRound' || parsed.code === null) return true;
    const code = typeof parsed.code === 'string' ? parseRoomCode(parsed.code) : null;
    if (!code) return true;
    return roomStub(this.env, code)
      .classTableClass()
      .then((classCode) => classCode !== null && classCode === this.klassenCode)
      .catch(() => false);
  }

  /** Klassenstadt: Gerät als Klassenleitung vermerken (im Raum und im Speicher, damit es das Schlafen übersteht). */
  private async markKlassenLeitung(token: string, lead: boolean): Promise<void> {
    if (!this.room) return;
    const known = (await this.ctx.storage.get<string[]>('klasseLeitung')) ?? [];
    if (lead && !known.includes(token)) await this.ctx.storage.put('klasseLeitung', [...known, token].slice(-32));
    else if (!lead && known.includes(token)) await this.ctx.storage.put('klasseLeitung', known.filter((t) => t !== token));
    this.room.markClassLead(token, lead);
  }

  private pushSender(): PushSender | null {
    this.pushSenderCache ??= makeHintSender(this.env);
    return this.pushSenderCache;
  }

  private async loadPush(): Promise<TournamentPushState> {
    this.pushState ??= pushStateFromJSON(await this.ctx.storage.get('push'), { allowLocal: allowLocalPush(this.env) });
    return this.pushState;
  }

  private async savePush(): Promise<void> {
    if (this.pushState) await this.ctx.storage.put('push', pushStateToJSON(this.pushState));
  }

  /** `true`, wenn die Nachricht ein Push-Abo betraf und hier erledigt ist. */
  private async handlePush(connectionId: string, raw: string): Promise<boolean> {
    const room = this.room;
    const message = parseClientMessage(raw, { allowLocal: allowLocalPush(this.env) });
    if (!room || !message || (message.type !== 'pushSubscribe' && message.type !== 'pushUnsubscribe')) return false;
    const error = (text: string) => this.send(connectionId, { type: 'error', code: 'notAllowed', message: text });
    if (!hintsConfigured(this.env)) {
      error('Hinweise aufs Gerät sind hier nicht eingerichtet.');
      return true;
    }
    const token = room.tokenOfConnection(connectionId);
    if (!token) {
      this.send(connectionId, { type: 'error', code: 'notReady', message: 'Erst anmelden.' });
      return true;
    }
    const state = await this.loadPush();
    if (message.type === 'pushUnsubscribe') {
      state.book.remove(token);
      await this.savePush();
      this.send(connectionId, { type: 'pushState', enabled: false });
      return true;
    }
    if (room.isMatchRoom() || !room.isCorrespondence()) {
      error('Hinweise gibt es nur bei Fernpartien.');
      return true;
    }
    if (!state.book.set(token, message.subscription, Date.now())) {
      error('Es gibt schon zu viele Hinweis-Abos.');
      return true;
    }
    await this.savePush();
    this.send(connectionId, { type: 'pushState', enabled: true });
    return true;
  }

  /** Nach dem Anmelden: Sagt dem Gerät, ob für es Hinweise an sind. Die Abo-Daten gehen nie an jemanden. */
  private async sendPushState(connectionId: string, memberId: string): Promise<void> {
    const token = this.room?.tokenOfMember(memberId);
    if (!token) return;
    this.send(connectionId, { type: 'pushState', enabled: (await this.loadPush()).book.has(token) });
  }

  /** „Du bist am Zug“ an getrennte Mitglieder einer Fernpartie, im Hintergrund. */
  private async deliverTurn(tokens: string[]): Promise<void> {
    const sender = this.pushSender();
    const room = this.room;
    if (!sender || !room) return;
    try {
      const state = await this.loadPush();
      if (state.book.size === 0) return;
      await deliverTurnPush(state, tokens, room.code, sender, Date.now(), { persist: () => this.savePush() });
    } catch (err) {
      console.error('Web Push fehlgeschlagen:', err instanceof Error ? err.name : 'Fehler');
    }
  }

  override async webSocketClose(ws: WebSocket): Promise<void> {
    this.dropSocket(ws);
  }

  override async webSocketError(ws: WebSocket): Promise<void> {
    this.dropSocket(ws);
  }

  override async alarm(): Promise<void> {
    const room = this.room;
    if (!room) return;
    // Lange niemand da: Raum samt allen Daten löschen.
    // Ein Tisch, an den einen Tag lang niemand dazukam, geht auch dann, wenn er noch offen im Browser liegt.
    if (Date.now() >= room.expiresAt() && (room.connectionCount === 0 || room.abandoned())) {
      const code = room.code;
      for (const ws of this.sockets.values()) {
        try {
          ws.close(1000, 'Tisch entfernt');
        } catch {
          // Schon geschlossen.
        }
      }
      this.sockets.clear();
      this.room = null;
      this.klassenCode = null;
      this.klasseGeprueft.clear();
      this.pushState = null;
      await this.ctx.storage.deleteAll();
      await registryStub(this.env).removeRoom(code);
      return;
    }
    // Figurenzauber-Bots laufen mehrmals je Sekunde: dafür nur den Wecker neu stellen (Änderungen speichert `changed`).
    if (room.botStep()) {
      const wake = room.nextWakeup();
      if (wake !== null) await this.ctx.storage.setAlarm(Math.max(wake, Date.now() + 50));
      return;
    }
    // tick() meldet die Änderung selbst (changed → persist); ein zweites Speichern wäre doppelt.
    room.tick();
  }

  private dropSocket(ws: WebSocket): void {
    const id = this.idOf(ws);
    this.sockets.delete(id);
    this.budgets.delete(id);
    this.room?.disconnect(id);
  }

  /**
   * Ratenbegrenzung je Verbindung (#334, SRV-B-02): Clients ohne Webseite knapp, die Web-App großzügig
   * (ihr `Origin` lässt sich von Skripten fälschen). Zu schnelle Nachrichten werden verworfen; eine
   * Fehlermeldung geht höchstens einmal je Sekunde hinaus.
   */
  private withinBudget(ws: WebSocket): boolean {
    const attachment = ws.deserializeAttachment() as Attachment;
    const now = Date.now();
    let budget = this.budgets.get(attachment.id);
    if (!budget) this.budgets.set(attachment.id, (budget = { budget: budgetFor(attachment, now), warnedAt: 0 }));
    if (budget.budget.take(now)) return true;
    if (now - budget.warnedAt >= 1000) {
      budget.warnedAt = now;
      this.send(attachment.id, { type: 'error', code: 'tooFast', message: 'Zu viele Nachrichten – bitte langsamer.' });
    }
    return false;
  }

  private idOf(ws: WebSocket): string {
    return (ws.deserializeAttachment() as Attachment).id;
  }

  private deps(): RoomDeps {
    return {
      now: () => Date.now(),
      findGame: (id) => gamesById.get(id),
      // „Zufällig“ nach der Partie: ohne die Fassungen „Mit Fragen“ (#2216), sie brauchen Lernstoff und wären sonst jedes zweite Los.
      listGames: () => [...gamesById.values()].filter((m) => !m.info.learn?.hull),
      botRunner,
      botBudgetMs: BOT_BUDGET_MS,
      botPauseMs: BOT_PAUSE_MS,
      randomSeed,
      officialLearn: officialLearnFor(this.env.INHALTE_URL),
      send: (id, message) => this.send(id, message),
      close: (id) => {
        try {
          this.sockets.get(id)?.close(1000, 'Auf Wiedersehen');
        } catch {
          // Schon geschlossen.
        }
        this.sockets.delete(id);
      },
      changed: () => {
        void this.persist().catch((err) => console.error('Raum nicht gespeichert:', this.room?.code, err instanceof Error ? err.name : 'Fehler'));
      },
      worldChecks: this.env.WELT_PRUEFUNG !== '0',
      figurTestMode: this.env.FIGUR_TEST === '1',
      worldState: this.env.WELT_STAND !== '0',
      worldItems: this.env.WELT_BEUTE !== '0',
      worldChest: this.env.WELT_BEUTE !== '0',
      // Tauschfenster unter Freunden (#2041) nur mit Freigabe; Produktion: aus.
      worldTrade: featureOn(this.env, 'welten-tausch'),
      // Sprache in Welt-Räumen nur mit Freigabe (#1873); Produktion: aus.
      // In der Klassenstadt gilt der Schalter auch über die Testliste der Klasse.
      // Die Klassenstadt hat dafür zusätzlich den engeren Schalter `klassenstadt-sprache` (Freigabe 25.12.2026), der nur dort wirkt.
      worldVoice:
        featureOn(this.env, 'weltsprache', this.klassenCode ?? undefined) ||
        (this.klassenCode !== null && featureOn(this.env, 'klassenstadt-sprache', this.klassenCode)),
      // Freitext im Klassenchat der Klassenstadt (#1874): nur dort, nur mit Freigabe; Produktion: aus.
      chatFreitext: this.klassenCode !== null && featureOn(this.env, 'klassenstadt-freitext', this.klassenCode),
      // Freigabe-Optionen der Spiele (`GameModule.featureOptions`, z. B. getippte Antworten an der Wand in „Der große Preis“).
      featureOn: (feature) => featureOn(this.env, feature, this.klassenCode ?? undefined),
      worldChunksApart: true,
      worldBauMin: WORLD_BAU_STAND,
      // Brille, Sprachchat und Echtzeit-Welt (#351, #352, #1616) hängen an der Verbindung, damit sie das Schlafen des Raums überstehen.
      flagsChanged: (id, flags) => {
        const ws = this.sockets.get(id);
        if (!ws) return;
        const attachment = ws.deserializeAttachment() as Attachment;
        ws.serializeAttachment({
          ...attachment,
          xr: flags.xr || undefined,
          voice: flags.voice || undefined,
          world: flags.world || undefined,
          bau: flags.bau || undefined,
        } satisfies Attachment);
      },
      notifyTurn: (tokens) => {
        if (hintsConfigured(this.env)) this.ctx.waitUntil(this.deliverTurn(tokens));
      },
    };
  }

  private send(id: string, message: ServerMessage): void {
    const ws = this.sockets.get(id);
    if (!ws) return;
    // Nach der Anmeldung merkt sich die Verbindung ihr Mitglied – für das Aufwachen.
    if (message.type === 'welcome') {
      const { client, xr, voice, world } = ws.deserializeAttachment() as Attachment;
      // Beamer-Fenster der Raumleitung (#1399) merkt sich, für wen es handelt: „@display:<Mitglied>“.
      ws.serializeAttachment({
        id,
        memberId: message.leader ? `${message.you}:${message.leader}` : message.you,
        ...(client ? { client } : {}),
        ...(xr ? { xr } : {}),
        ...(voice ? { voice } : {}),
        ...(world ? { world } : {}),
      } satisfies Attachment);
      if (hintsConfigured(this.env)) void this.sendPushState(id, message.you);
    }
    try {
      ws.send(JSON.stringify(message));
    } catch {
      // Verbindung schon weg; webSocketClose räumt auf.
    }
  }

  /** Speichert den Raum und stellt den Wecker auf den nächsten fälligen Zeitpunkt. */
  private async persist(): Promise<void> {
    const room = this.room;
    if (!room) return;
    await this.writeWorldChunks(room);
    await this.ctx.storage.put('room', room.snapshot());
    const wake = room.nextWakeup();
    if (wake !== null) await this.ctx.storage.setAlarm(Math.max(wake, Date.now() + 50));
    await this.syncRegistry();
    await this.reportMatch();
  }

  /**
   * Welt-Räume (WA-I1): geänderte Chunk-Abbilder vor dem Schnappschuss schreiben, je Aufruf höchstens 128 Schlüssel
   * (Grenze des Durable-Object-Speichers); ein Abbild ist höchstens etwa 32 KB groß (unter 128 KiB je Wert).
   */
  private async writeWorldChunks(room: Room): Promise<void> {
    const writes = room.takeWorldChunkWrites();
    if (writes.size === 0) return;
    const puts = [...writes].filter((e): e is [string, string] => e[1] !== null);
    const deletes = [...writes].filter((e) => e[1] === null).map(([key]) => key);
    for (let i = 0; i < puts.length; i += 128) await this.ctx.storage.put(Object.fromEntries(puts.slice(i, i + 128)));
    for (let i = 0; i < deletes.length; i += 128) await this.ctx.storage.delete(deletes.slice(i, i + 128));
  }

  /** Meldet das Ergebnis einer Turnierpartie. Klappt das nicht, versucht es der Wecker erneut. */
  private async reportMatch(): Promise<void> {
    const room = this.room;
    const report = room?.matchReport();
    if (!room || !report) return;
    try {
      await tournamentStub(this.env, report.tournament).reportMatch(report.match, room.code, report.report);
      room.markMatchReported();
    } catch (err) {
      console.error('Turnier nicht erreichbar:', err);
      // Einen früheren Wecker (z. B. Pause einer Best-of-Serie) nicht nach hinten schieben (SRV-C-14).
      const existing = await this.ctx.storage.getAlarm();
      await this.ctx.storage.setAlarm(existing !== null && existing < Date.now() + 60_000 ? existing : Date.now() + 60_000);
    }
  }

  /** Meldet die Karte des Raums ans Verzeichnis – nur, wenn sie sich geändert hat. */
  private async syncRegistry(): Promise<void> {
    const room = this.room;
    if (!room) return;
    const listing = room.publicListing();
    if (!listingNeedsSync(this.lastListing, listing)) return;
    const previous = this.lastListing;
    this.lastListing = listing;
    try {
      const reg = registryStub(this.env);
      if (listing) await reg.updateRoom(listing);
      else await reg.removeRoom(room.code);
    } catch (err) {
      this.lastListing = previous; // Beim nächsten Mal erneut versuchen.
      console.error('LobbyRegistry sync failed:', err);
    }
  }
}

/** Was ein Brett-Browser am Socket hängen hat (Hibernation behält es). `owner` ist die Kurzkennung aus der Geräte-Kennung. */
interface BoardAttachment {
  kind: 'board';
  owner: string | null;
  /** Die geheime Geräte-Kennung – nur damit die Verfasserin beim Treffer die Raumleitung bekommt. */
  token: string | null;
  /** Gehashte Absenderadresse der Verbindung (nie die Adresse selbst), für die Obergrenze der Zettel je Adresse. */
  source?: string;
}

/** Je Brett-Verbindung: Nachrichten insgesamt und Push-Anmeldungen (im Speicher; nach dem Aufwachen beginnt es neu). */
const BOARD_MESSAGE_BURST = 20;
const BOARD_MESSAGE_PER_SECOND = 2;
const BOARD_PUSH_BURST = 3;
const BOARD_PUSH_PER_SECOND = 1 / 20;
/** Zusätzlich je Absenderadresse (Hash): viele Verbindungen mit Wegwerf-Kennungen teilen sich einen Eimer (SRV-B-10). */
const BOARD_SOURCE_BURST = 60;
const BOARD_SOURCE_PER_SECOND = 5;
/** Höchstens so viele Brett-Verbindungen je Absenderadresse zugleich. */
const BOARD_SOURCE_MAX_SOCKETS = 12;
const boardSourceBudgets = new Map<string, MessageBudget>();
const boardBudgets = new WeakMap<WebSocket, { messages: MessageBudget; push: MessageBudget }>();

function boardAttachment(ws: WebSocket): BoardAttachment | null {
  const attachment = ws.deserializeAttachment() as BoardAttachment | null;
  return attachment?.kind === 'board' ? attachment : null;
}

/** Absenderadresse der Brett-Verbindung als Hash (SRV-B-10): die Adresse selbst wird nie gespeichert. */
async function boardSourceId(env: Env, request: Request): Promise<string | undefined> {
  const sender = senderOf(request);
  if (!sender || sender === 'unbekannt') return undefined;
  return `s${await senderHash(senderSecret(env.PASS_PEPPER ?? env.OPERATOR_KEY), 'brett', sender, Date.now(), 6)}`;
}

/** Kurzkennung einer Person am Brett: ein Hash der Geräte-Kennung, nie die Kennung selbst. */
async function boardOwnerId(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`brett:${token}`));
  return `b${Array.from(new Uint8Array(digest).slice(0, 6), (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Das Brett kennt nur Spiele, die der Server online anbietet, die mindestens zwei spielen können und die ohne privaten Tisch gehen
 * (`boardEligible`): Eine Gruppe vom Brett spielt unter Fremden.
 */
function boardDeps(room: (code: string) => { gameId: string } | undefined, keepAway: (owner: string) => boolean) {
  const asGame = (m: (typeof onlineGames)[number]) => ({ id: m.info.id, min: m.info.players.min, max: m.info.players.max });
  // Die Fassungen „Mit Fragen“ sind spielbar, stehen aber nicht eigens in der Auswahl des Bretts.
  const playable = () => onlineGames.filter((m) => boardEligible(m.info) && !m.info.learn?.derived).map(asGame);
  return {
    now: () => Date.now(),
    game: (id: string) => onlineGames.filter((m) => boardEligible(m.info) && m.info.id === id).map(asGame)[0],
    games: playable,
    room,
    random: () => Math.random(),
    keepAway,
  };
}

/**
 * Zentrale Übersicht aller offenen Räume („Offene Runden“). Browser, die die Liste
 * ansehen, halten eine WebSocket-Verbindung (mit Hibernation: schlafende Verbindungen
 * kosten nichts) und bekommen bei jeder Änderung die ganze Liste. Veraltete Einträge
 * (> 60 min ohne Meldung) räumt ein Wecker ab.
 */
/**
 * Eine Party als Durable Object (#1875): dünner Adapter um `Party` aus `packages/online`. Verbindungen bleiben beim
 * Schlafen offen; beim Aufwachen wird die Party aus dem Schnappschuss aufgebaut und die Verbindungen werden wieder
 * zugeordnet. Ohne verbundene Person löscht der Wecker sie nach `PARTY_IDLE_MS`.
 */
export class PartyRoom extends DurableObject<Env> {
  private party: Party | null = null;
  private budgets = new Map<string, MessageBudget>();
  /** Verbindungen nach Kennung, damit nicht jede Sendung alle Anhänge liest. */
  private sockets = new Map<string, WebSocket>();
  /** Zuletzt gespeicherter Schnappschuss als Text: Reine Durchreichungen schreiben nichts. */
  private saved = '';

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      const snapshot = await ctx.storage.get<PartySnapshot>('party');
      if (!snapshot) return;
      this.party = Party.restore(snapshot, this.deps());
      this.saved = JSON.stringify(snapshot);
      for (const ws of ctx.getWebSockets()) {
        const known = ws.deserializeAttachment() as { id: string } | null;
        if (known) this.sockets.set(known.id, ws);
      }
      // Schnappschuss ohne das Feld `silent`: Hängt die Party gerade am Schwarzen Brett, bleibt sie ab jetzt still.
      // Antwortet das Brett nicht, gilt der Schutz.
      const silence = snapshot.silent === undefined && (await registryStub(env).hasPartyNote(snapshot.code).catch(() => true));
      for (const ws of ctx.getWebSockets()) {
        const attachment = ws.deserializeAttachment() as { id: string; memberId: string | null; voice?: boolean };
        this.party.reattach(attachment.id, attachment.memberId);
        if (attachment.memberId && attachment.voice) this.party.restoreVoice(attachment.memberId, true);
      }
      if (silence) this.party.silence();
      if (snapshot.silent === undefined) {
        await ctx.storage.put('party', this.party.snapshot());
        this.saved = JSON.stringify(this.party.snapshot());
      }
    });
  }

  /** `silent`: für eine Gruppe vom Schwarzen Brett, dauerhaft ohne Sprache. */
  async create(code: string, silent = false): Promise<boolean> {
    if (this.party) return false;
    this.party = new Party(code, this.deps());
    if (silent) this.party.silence();
    // Eine Party, der niemand beitritt, räumt der Wecker bald weg.
    await this.ctx.storage.put('party', this.party.snapshot());
    await this.ctx.storage.setAlarm(Date.now() + PARTY_IDLE_MS);
    return true;
  }

  async exists(): Promise<boolean> {
    return this.party !== null;
  }

  /** Ist die Party dauerhaft ohne Sprache (Gruppe vom Schwarzen Brett)? Ihr Raum bleibt dann ebenfalls still. */
  async isSilent(): Promise<boolean> {
    return this.party?.isSilent ?? false;
  }

  /** Gehört der Gerätschlüssel zu einem Mitglied der Party? Grundlage für die TURN-Ausgabe (Audit SRV-B-09). */
  async hasMember(key: string): Promise<boolean> {
    return this.party?.hasMemberKey(key) ?? false;
  }

  /** Das Schwarze Brett schreibt die Party aus: dauerhaft still, Plätze zählen (`null`: gibt es nicht, voll oder `key` gehört nicht der Leitung). */
  async advertise(key: string): Promise<{ free: number } | null> {
    const result = this.party?.advertise(key) ?? null;
    if (result) await this.save();
    return result;
  }

  override async fetch(): Promise<Response> {
    if (!this.party) return new Response('Diese Party gibt es nicht (mehr).', { status: 404 });
    if (!partyAccepts(this.ctx.getWebSockets().length, PARTY_MAX_MEMBERS)) return new Response('Zu viele Verbindungen zu dieser Party.', { status: 503, headers: { 'Retry-After': '10' } });
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair) as [WebSocket, WebSocket];
    const id = crypto.randomUUID();
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ id, memberId: null });
    this.sockets.set(id, server);
    this.party.connect(id);
    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const party = this.party;
    if (!party || typeof message !== 'string') return;
    const attachment = ws.deserializeAttachment() as { id: string; memberId: string | null; voice?: boolean };
    let budget = this.budgets.get(attachment.id);
    if (!budget) this.budgets.set(attachment.id, (budget = new MessageBudget(Date.now(), 120, 30)));
    if (!budget.take(Date.now())) return;
    party.receive(attachment.id, message);
    const memberId = party.memberOf(attachment.id);
    const voice = memberId ? party.isVoice(memberId) : false;
    if (memberId !== attachment.memberId || voice !== Boolean(attachment.voice)) ws.serializeAttachment({ id: attachment.id, memberId, voice });
    await this.save();
  }

  override async webSocketClose(ws: WebSocket): Promise<void> {
    await this.dropped(ws);
  }

  override async webSocketError(ws: WebSocket): Promise<void> {
    await this.dropped(ws);
  }

  private async dropped(ws: WebSocket): Promise<void> {
    const attachment = ws.deserializeAttachment() as { id: string } | null;
    if (!attachment || !this.party) return;
    this.budgets.delete(attachment.id);
    this.sockets.delete(attachment.id);
    this.party.disconnect(attachment.id);
    await this.save();
  }

  override async alarm(): Promise<void> {
    const party = this.party;
    if (!party) return;
    if (party.expired()) {
      this.party = null;
      await this.ctx.storage.deleteAll();
      return;
    }
    await this.ctx.storage.setAlarm(party.expiry() ?? Date.now() + PARTY_IDLE_MS);
  }

  private async save(): Promise<void> {
    if (!this.party) return;
    const snapshot = this.party.snapshot();
    const text = JSON.stringify(snapshot);
    if (text === this.saved) return;
    await this.ctx.storage.put('party', snapshot);
    this.saved = text;
    const expiry = this.party.expiry();
    if (expiry !== null) await this.ctx.storage.setAlarm(Math.max(expiry, Date.now() + 1000));
  }

  private deps() {
    return {
      now: () => Date.now(),
      randomId: () => crypto.randomUUID().replace(/-/g, '').slice(0, 8),
      send: (connection: string, message: PartyServerMessage) => {
        try {
          this.sockets.get(connection)?.send(JSON.stringify(message));
        } catch {
          // Verbindung schon weg: die Schließmeldung räumt auf.
        }
      },
      close: (connection: string) => {
        try {
          this.sockets.get(connection)?.close(1000, 'Party');
        } catch {
          // schon geschlossen
        }
      },
    };
  }
}

export class LobbyRegistry extends DurableObject<Env> {
  private directory = new OpenRoomDirectory();
  private board = this.makeBoard();
  /** Nächster Verfall in der öffentlichen Rangliste (`rang:tafelrunde`); teilt sich den Wecker mit Liste und Brett. */
  private rankExpiry: number | null = null;
  /** Web Push fürs Brett: Abos je Kurzkennung (nie die Geräte-Kennung) und Spam-Schutz, unter dem Schlüssel `boardPush`. */
  private boardPush: BoardPushState = newBoardPushState();
  private boardPushSender: PushSender | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Lebenszeichen der Browser beantwortet Cloudflare selbst, ohne das Objekt zu wecken.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => {
      const saved = await ctx.storage.get<Record<string, OpenRoomListing>>('listings');
      this.directory = new OpenRoomDirectory(saved);
      const board = await ctx.storage.get<ReturnType<SeekingBoard['toJSON']>>('board');
      if (board) this.board = this.makeBoard(board);
      this.boardPush = boardPushFromJSON(await ctx.storage.get('boardPush'), { allowLocal: allowLocalPush(env) });
      const rank = await ctx.storage.get<PublicRankState>('rang:tafelrunde');
      if (rank) this.rankExpiry = nextPublicRankExpiry(rank);
    });
  }

  private makeBoard(saved?: ReturnType<SeekingBoard['toJSON']>): SeekingBoard {
    // Eine offene Runde ist eine, die gerade im Verzeichnis steht (öffentlich, mit freien Plätzen, kein Turnier).
    return new SeekingBoard(
      boardDeps((code) => {
        const listing = this.directory.list().find((room) => room.code === code && !room.tournament);
        return listing ? { gameId: listing.gameId } : undefined;
      }, (owner) => this.boardPush.book.has(owner)),
      saved,
    );
  }

  /** Öffentliche Rangliste bzw. Hinweis-Abos des Schwarzen Bretts zählen oder löschen (`aufraeumen.ts`). */
  async cleanup(feature: Cleanup, apply: boolean): Promise<CleanupResult> {
    if (feature === 'tafelrunde-rangliste-offen') return cleanupPublicRank(this.ctx.storage, apply);
    if (feature !== 'push-hinweise') return 'fehlt';
    const count = this.boardPush.book.toJSON().length;
    if (apply) {
      this.boardPush = newBoardPushState();
      await this.ctx.storage.delete('boardPush');
    }
    return count;
  }

  /** Öffentliche Rangliste der Tafelrunde (Schalter `tafelrunde-rangliste-offen`). `key`: Prüfwert der Gerätekennung. */
  async publicRank(action: 'board' | 'report' | 'forget', key: string, token: string, reportJson: string | null): Promise<string> {
    const state = (await this.ctx.storage.get<PublicRankState>('rang:tafelrunde')) ?? { entries: {} };
    const now = Date.now();
    let changed = false;
    if (action === 'forget' && state.entries[key]) {
      delete state.entries[key];
      changed = true;
    }
    if (action === 'report' && reportJson) changed = recordPublicRank(state, key, JSON.parse(reportJson) as RankReport, token, now);
    if (changed) {
      await this.ctx.storage.put('rang:tafelrunde', state);
      this.rankExpiry = nextPublicRankExpiry(state);
      await this.scheduleExpiry();
    }
    return JSON.stringify(publicRankView(state, key, now));
  }

  override async fetch(request?: Request): Promise<Response> {
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair) as [WebSocket, WebSocket];
    // Grenzen werden vor der Annahme geprüft: Abgewiesene Verbindungen hängen nicht im Objekt.
    if (request && new URL(request.url).pathname === '/brett') {
      const source = await boardSourceId(this.env, request);
      if (source && this.ctx.getWebSockets().filter((ws) => boardAttachment(ws)?.source === source).length >= BOARD_SOURCE_MAX_SOCKETS) {
        return new Response('Zu viele Verbindungen', { status: 429 });
      }
      this.ctx.acceptWebSocket(server);
      server.serializeAttachment({ kind: 'board', owner: null, token: null, ...(source ? { source } : {}) } satisfies BoardAttachment);
      this.sendTo(server, this.boardMessage(null));
      return new Response(null, { status: 101, webSocket: client });
    }
    const source = request ? await boardSourceId(this.env, request) : undefined;
    const tag = source ? `liste:${source}` : 'liste';
    if (!openListAccepts(this.ctx.getWebSockets('liste-alle').length, source ? this.ctx.getWebSockets(tag).length : 0)) {
      return new Response('Zu viele Verbindungen', { status: 429, headers: { 'Retry-After': '30' } });
    }
    this.ctx.acceptWebSocket(server, source ? ['liste-alle', tag] : ['liste-alle']);
    await this.prune();
    this.sendTo(server, this.message());
    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    // Die Liste der offenen Runden kennt nur „ping“ (beantwortet Cloudflare selbst); das Schwarze Brett spricht mehr.
    const attachment = boardAttachment(ws);
    if (!attachment || typeof message !== 'string') return;
    const msg = parseBoardMessage(message, { allowLocal: allowLocalPush(this.env) });
    if (!msg) return this.sendTo(ws, JSON.stringify({ type: 'boardError', error: 'message' } satisfies BoardServerMessage));
    // Brems je Verbindung: Die Herkunft (Origin) ist für Skripte frei wählbar, jede Nachricht kostet aber Speichern und Rundsendung.
    const now = Date.now();
    let budgets = boardBudgets.get(ws);
    if (!budgets) boardBudgets.set(ws, (budgets = { messages: new MessageBudget(now, BOARD_MESSAGE_BURST, BOARD_MESSAGE_PER_SECOND), push: new MessageBudget(now, BOARD_PUSH_BURST, BOARD_PUSH_PER_SECOND) }));
    if (!budgets.messages.take(now)) return this.sendTo(ws, JSON.stringify({ type: 'boardError', error: 'rate' } satisfies BoardServerMessage));
    if (attachment.source) {
      let shared = boardSourceBudgets.get(attachment.source);
      if (!shared) {
        // Karte klein halten: volle Eimer sind von neuen nicht zu unterscheiden.
        if (boardSourceBudgets.size > 500) boardSourceBudgets.clear();
        boardSourceBudgets.set(attachment.source, (shared = new MessageBudget(now, BOARD_SOURCE_BURST, BOARD_SOURCE_PER_SECOND)));
      }
      if (!shared.take(now)) return this.sendTo(ws, JSON.stringify({ type: 'boardError', error: 'rate' } satisfies BoardServerMessage));
    }
    if (msg.type === 'hello') {
      const owner = await boardOwnerId(msg.token);
      // Eine Verbindung gehört einer Person: mit neuer Kennung auf derselben Verbindung wäre jede Nachricht ein neuer Teilnehmer.
      if (attachment.owner && attachment.owner !== owner) return this.sendTo(ws, JSON.stringify({ type: 'boardError', error: 'hello' } satisfies BoardServerMessage));
      ws.serializeAttachment({ kind: 'board', owner, token: msg.token, ...(attachment.source ? { source: attachment.source } : {}) } satisfies BoardAttachment);
      // Nur wenn sich am Brett etwas ändert, wird gespeichert und rundgesendet; sonst bekommt nur diese Verbindung ihre Sicht.
      if (this.board.markAway(owner, false)) await this.boardChanged();
      else this.sendTo(ws, this.boardMessage(owner));
      if (hintsConfigured(this.env)) this.sendTo(ws, JSON.stringify({ type: 'pushState', enabled: this.boardPush.book.has(owner) } satisfies BoardServerMessage));
      return;
    }
    const owner = attachment.owner;
    if (!owner) return this.sendTo(ws, JSON.stringify({ type: 'boardError', error: 'hello' } satisfies BoardServerMessage));
    if (msg.type === 'pushSubscribe' || msg.type === 'pushUnsubscribe') {
      if (msg.type === 'pushSubscribe' && !budgets.push.take(now)) return this.sendTo(ws, JSON.stringify({ type: 'boardError', error: 'rate' } satisfies BoardServerMessage));
      return this.handleBoardPush(ws, owner, msg);
    }
    const before = this.boardSignatures();
    let result;
    switch (msg.type) {
      case 'post':
        result = this.board.post(owner, msg, attachment.source);
        break;
      case 'postRoom':
        result = this.board.postRoom(owner, msg, attachment.source);
        break;
      case 'postParty': {
        const { key, ...note } = msg;
        const partyCode = parseRoomCode(msg.code);
        // Erst den Zettel prüfen: Still wird die Party nur, wenn er auch aufgehängt werden kann.
        const refused = this.board.partyNoteError(owner, note);
        const open = !refused && partyCode && key ? await partyStub(this.env, partyCode).advertise(key) : null;
        result = refused || (partyCode && open) ? this.board.postParty(owner, { ...note, party: partyCode ?? '' }, attachment.source) : { ok: false, error: 'party' as const, matches: [] };
        break;
      }
      case 'withdraw':
        result = this.board.withdraw(owner);
        break;
      case 'extend':
        result = this.board.extend(owner);
        break;
      case 'join':
        result = this.board.join(owner, msg.noteId, msg.gameId, msg.name);
        break;
      case 'unjoin':
        result = this.board.unjoin(owner, msg.noteId);
        break;
      case 'confirm':
        result = this.board.confirm(owner, msg.noteId, msg.ok);
        break;
    }
    if (!result.ok && result.error) this.sendTo(ws, JSON.stringify({ type: 'boardError', error: result.error } satisfies BoardServerMessage));
    // Eine abgelehnte Nachricht ändert nichts am Brett: nicht speichern, nicht an alle senden.
    if (result.ok || result.matches.length > 0) await this.boardChanged(result.matches, before);
  }

  // Web Push fürs Brett

  private pushSender(): PushSender | null {
    this.boardPushSender ??= makeHintSender(this.env);
    return this.boardPushSender;
  }

  private async saveBoardPush(): Promise<void> {
    await this.ctx.storage.put('boardPush', boardPushToJSON(this.boardPush));
  }

  private async handleBoardPush(ws: WebSocket, owner: string, msg: { type: 'pushSubscribe'; subscription: PushSubscriptionData } | { type: 'pushUnsubscribe' }): Promise<void> {
    if (!hintsConfigured(this.env)) return this.sendTo(ws, JSON.stringify({ type: 'pushState', enabled: false } satisfies BoardServerMessage));
    if (msg.type === 'pushUnsubscribe') this.boardPush.book.remove(owner);
    else if (!this.board.hasPresence(owner)) {
      // Hinweise gibt es nur für den eigenen Zettel oder die eigene Stimme (SRV-C-9); Wegwerf-Kennungen bekommen kein Abo.
      return this.sendTo(ws, JSON.stringify({ type: 'boardError', error: 'unknown' } satisfies BoardServerMessage));
    } else this.boardPush.book.set(owner, msg.subscription, Date.now());
    await this.saveBoardPush();
    this.sendTo(ws, JSON.stringify({ type: 'pushState', enabled: this.boardPush.book.has(owner) } satisfies BoardServerMessage));
    await this.scheduleExpiry();
  }

  /** Zustand je Person mit Abo, vor einer Änderung des Bretts – damit danach klar ist, was neu ist. */
  private boardSignatures(): Map<string, BoardSignature> {
    const out = new Map<string, BoardSignature>();
    if (!hintsConfigured(this.env)) return out;
    for (const { token: owner } of this.boardPush.book.toJSON()) out.set(owner, this.board.pushSignature(owner));
    return out;
  }

  /** Hat die Person gerade eine offene Brett-Seite? Dann übernimmt die Seite selbst (Benachrichtigung im Browser). */
  private boardConnected(owner: string): boolean {
    return this.ctx.getWebSockets().some((ws) => boardAttachment(ws)?.owner === owner);
  }

  private async pushBoard(before: Map<string, BoardSignature>, matches: { owners: string[]; code: string }[]): Promise<void> {
    const sender = this.pushSender();
    if (!sender || !hintsConfigured(this.env)) return;
    try {
      const now = Date.now();
      const opts = { persist: () => this.saveBoardPush() };
      for (const [owner, was] of before) {
        if (this.boardConnected(owner)) continue;
        for (const kind of boardPushKinds(was, this.board.pushSignature(owner))) await deliverBoardPush(this.boardPush, owner, kind, '#/brett', sender, now, opts);
      }
      for (const match of matches) for (const owner of match.owners) if (!this.boardConnected(owner)) await deliverBoardPush(this.boardPush, owner, 'boardRoom', `#/raum/${match.code}`, sender, now, opts);
    } catch (err) {
      console.error('Web Push (Brett) fehlgeschlagen:', err instanceof Error ? err.name : 'Fehler');
    }
  }

  override async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    const attachment = boardAttachment(ws);
    if (attachment?.owner) {
      // Hat die Verfasserin keine Verbindung mehr, nimmt das Brett ihren Zettel nach einer Weile ab.
      const stillThere = this.ctx.getWebSockets().some((other) => other !== ws && boardAttachment(other)?.owner === attachment.owner);
      if (!stillThere) {
        this.board.markAway(attachment.owner, true);
        await this.boardChanged();
      }
    }
    try {
      ws.close(code === 1005 ? 1000 : code, 'Tschüss');
    } catch {
      // Schon zu.
    }
  }

  async updateRoom(listing: OpenRoomListing): Promise<void> {
    if (this.directory.update(listing)) await this.changed();
  }

  async removeRoom(code: string): Promise<void> {
    if (this.directory.remove(code)) await this.changed();
  }

  /** Alle Turniere, die sich gemeldet haben (nur für die Betreiber-Liste); ein Schlüssel je Turnier. */
  async indexTournament(entry: TournamentOperatorEntry): Promise<void> {
    await this.ctx.storage.put(`turnier:${entry.code}`, entry);
  }

  async unindexTournament(code: string): Promise<void> {
    await this.ctx.storage.delete(`turnier:${code}`);
  }

  async listTournaments(): Promise<TournamentOperatorEntry[]> {
    return [...(await this.ctx.storage.list<TournamentOperatorEntry>({ prefix: 'turnier:' })).values()];
  }

  async listOpen(): Promise<OpenRoomListing[]> {
    await this.prune();
    return this.directory.list();
  }

  /**
   * Löscht Einträge der öffentlichen Rangliste nach einem Jahr ohne Meldung und stellt den Wecker; Wecker und Zeitplan des
   * Workers rufen das.
   */
  async sweepRank(): Promise<void> {
    const state = await this.ctx.storage.get<PublicRankState>('rang:tafelrunde');
    if (!state) return;
    if (prunePublicRank(state, Date.now())) await this.ctx.storage.put('rang:tafelrunde', state);
    this.rankExpiry = nextPublicRankExpiry(state);
    await this.scheduleExpiry();
  }

  override async alarm(): Promise<void> {
    await this.sweepRank();
    await this.prune();
    const before = this.boardSignatures();
    const matches = this.board.tick();
    await this.boardChanged(matches, before);
    await this.scheduleExpiry();
    // Nur das Objekt mit den Fehlerzählern hat hier etwas: Altes löschen und morgen wieder nachsehen.
    if (await sweepErrors(this.ctx.storage, Date.now())) await this.wakeForErrors();
  }

  /** Zählt eine geprüfte Fehlermeldung der App (Objekt `fehler`). */
  async noteError(id: string, report: string): Promise<void> {
    await recordError(this.ctx.storage, id, JSON.parse(report) as ErrorReport, Date.now(), (line) => console.log(line));
    await this.wakeForErrors();
  }

  /** Ein Benchmark-Lauf (Objekt `benchmark`). */
  async noteBench(report: string): Promise<void> {
    await recordBench(this.ctx.storage, JSON.parse(report) as BenchReport, Date.now());
  }

  /** Die gespeicherten Benchmark-Läufe als JSON, neueste zuerst. */
  async benchRuns(): Promise<string> {
    return JSON.stringify(await benchRuns(this.ctx.storage, Date.now()));
  }

  /** Fehlerzähler der letzten Stunden als JSON (Objekt `fehler`). */
  async errorCounts(hours: number): Promise<string> {
    return JSON.stringify(await errorOverview(this.ctx.storage, hours, Date.now()));
  }

  private async wakeForErrors(): Promise<void> {
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + 24 * 60 * 60 * 1000);
  }

  /** Zahl der Zettel – für den Hinweis am Brett im Hauptmenü. */
  async boardCount(): Promise<number> {
    // Nur zählen: `tick()` vollzieht Treffer, und die gehen hier verloren (SRV-C-1). Das erledigt der Wecker.
    return this.board.liveCount();
  }

  /** Hängt gerade ein Zettel „Party sucht Mitglieder“ für diese Party? */
  async hasPartyNote(party: string): Promise<boolean> {
    return this.board.hasPartyNote(party);
  }

  /** Das Brett hat sich geändert: Treffer zu Räumen machen, speichern, Wecker stellen und allen die neue Sicht schicken. */
  private async boardChanged(matches: SeekMatch[] = [], before: Map<string, BoardSignature> = new Map()): Promise<void> {
    const opened: { owners: string[]; code: string }[] = [];
    for (const match of matches) {
      const code = await this.openMatchedRoom(match);
      if (code) opened.push({ owners: match.owners, code });
    }
    if (this.boardPush.book.prune(BOARD_PUSH_MAX_AGE_MS, Date.now()) > 0) await this.saveBoardPush();
    await this.ctx.storage.put('board', this.board.toJSON());
    await this.scheduleExpiry();
    for (const ws of this.ctx.getWebSockets()) if (boardAttachment(ws)) this.sendTo(ws, this.boardMessage(boardAttachment(ws)!.owner));
    await this.pushBoard(before, opened);
    // Abos ohne Zettel und Stimme fallen mit ihnen weg (SRV-C-9) – erst nach dem Versand, damit „Raum steht“ noch ankommt.
    let pushChanged = false;
    for (const { token } of this.boardPush.book.toJSON()) {
      if (!this.board.hasPresence(token)) pushChanged = this.boardPush.book.remove(token) || pushChanged;
    }
    if (pushChanged) await this.saveBoardPush();
  }

  private boardMessage(owner: string | null): string {
    return JSON.stringify({ type: 'board', you: owner, ...this.board.view(owner) } satisfies BoardServerMessage);
  }

  /** Eine Gruppe hat sich gefunden: Raum anlegen (die Verfasserin wird Raumleitung) und allen Bescheid geben. */
  private async openMatchedRoom(match: SeekMatch): Promise<string | null> {
    const sockets = this.ctx.getWebSockets().filter((ws) => boardAttachment(ws)?.owner && match.owners.includes(boardAttachment(ws)!.owner!));
    const hostToken = sockets.map((ws) => boardAttachment(ws)!).find((a) => a.owner === match.host)?.token ?? null;
    const tokens = sockets.flatMap((ws) => boardAttachment(ws)!.token ?? []);
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = randomRoomCode(randomInt);
      if (isReservedRoomCode(code)) continue;
      if (await roomStub(this.env, code).createSeeking(code, match.gameId, hostToken, tokens)) {
        const party = await this.openMatchedParty(match.owners.length);
        for (const ws of sockets) this.sendTo(ws, JSON.stringify({ type: 'matched', code, gameId: match.gameId, ...(party ? { party } : {}) } satisfies BoardServerMessage));
        return code;
      }
    }
    console.error('Schwarzes Brett: Raum für einen Treffer ließ sich nicht anlegen');
    return null;
  }

  /**
   * „Zusammenbleiben?“: Für eine Gruppe vom Brett legt der Server zugleich eine leere Party an. Der Code geht nur an
   * die Gruppe; wer nicht beitritt, hat keine Party. Die Party bleibt dauerhaft ohne Sprache.
   */
  private async openMatchedParty(size: number): Promise<string | null> {
    if (size < 2 || size > PARTY_MAX_MEMBERS) return null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = randomRoomCode(randomInt);
      if (isReservedRoomCode(code)) continue;
      try {
        if (await partyStub(this.env, code).create(code, true)) return code;
      } catch {
        return null;
      }
    }
    return null;
  }

  private async prune(): Promise<void> {
    if (this.directory.prune(Date.now())) await this.changed();
  }

  /** Speichert, stellt den Wecker und schickt die neue Liste an alle Zuschauer. */
  private async changed(): Promise<void> {
    await this.ctx.storage.put('listings', this.directory.toJSON());
    await this.scheduleExpiry();
    const message = this.message();
    for (const ws of this.ctx.getWebSockets()) if (!boardAttachment(ws)) this.sendTo(ws, message);
    // Zettel für eine Runde, die nicht mehr offen ist, fallen vom Brett.
    const size = this.board.size;
    const signatures = this.boardSignatures();
    const matches = this.board.tick();
    if (matches.length > 0 || this.board.size !== size) await this.boardChanged(matches, signatures);
  }

  private async scheduleExpiry(): Promise<void> {
    const times = [this.directory.nextExpiry(), this.board.nextWakeup(), this.rankExpiry].filter((t): t is number => t !== null);
    const next = times.length > 0 ? Math.min(...times) : null;
    if (next === null) await this.ctx.storage.deleteAlarm();
    else await this.ctx.storage.setAlarm(Math.max(next + 1000, Date.now() + 1000));
  }

  private message(): string {
    return JSON.stringify({ type: 'openRooms', rooms: this.directory.list() } satisfies OpenRoomsMessage);
  }

  private sendTo(ws: WebSocket, message: string): void {
    try {
      ws.send(message);
    } catch {
      // Verbindung schon weg.
    }
  }
}

/**
 * Eine verschlüsselte Sicherung als eigenes Durable Object (eins je Kennung, in der EU).
 * Unbenutzt wird sie nach `BACKUP_TTL_MS` gelöscht; jedes Lesen und Schreiben verlängert die Frist.
 */
export class BackupVault extends DurableObject<Env> {
  async load(): Promise<StoredBackup | null> {
    const stored = (await this.ctx.storage.get<StoredBackup>('backup')) ?? null;
    if (stored) await this.touch({ ...stored, at: Date.now() });
    return stored;
  }

  /** Schreibt einen Stand; ohne `mayCreate` legt es keine neue Sicherung an (`NEEDS_CREATE`). */
  async save(body: unknown, mayCreate = true): Promise<ReturnType<typeof applyBackupPut> | { status: typeof NEEDS_CREATE }> {
    const current = (await this.ctx.storage.get<StoredBackup>('backup')) ?? null;
    const result = applyBackupPut(current, body, Date.now());
    if (result.status === 200 && !current && !mayCreate) return { status: NEEDS_CREATE };
    if (result.status === 200) await this.touch(result.stored);
    return result;
  }

  /** Löschen durch den Betreiber (`/betreiber/sicherung/<Kennung>`): Vermerk statt Block, auch wenn es noch keinen gab. */
  async operatorErase(): Promise<boolean> {
    const current = (await this.ctx.storage.get<StoredBackup>('backup')) ?? null;
    await this.touch({ data: BACKUP_DELETED, rev: (current?.rev ?? 0) + 1, at: Date.now() });
    return current !== null && !isBackupTombstone(current.data);
  }

  override async alarm(): Promise<void> {
    const stored = await this.ctx.storage.get<StoredBackup>('backup');
    if (!stored || Date.now() >= stored.at + BACKUP_TTL_MS) {
      await this.ctx.storage.deleteAll();
      return;
    }
    await this.ctx.storage.setAlarm(stored.at + BACKUP_TTL_MS);
  }

  /** Zurückspulen durch den Betreiber (`/betreiber/zuruecksetzen/…`, `rewind.ts`). */
  rewindLook(at: number): ReturnType<typeof rewindLook> {
    return rewindLook(this.ctx.storage, at);
  }

  rewindPrepare(point: RewindPoint): ReturnType<typeof rewindPrepare> {
    return rewindPrepare(this.ctx.storage, point);
  }

  async rewindRestart(): Promise<void> {
    this.ctx.abort('Zurückgespult durch den Betreiber');
  }

  /** Nach dem Zurückspulen die Löschfrist wieder stellen; `false`, wenn der Speicher leer ist. */
  async rewindSettle(): Promise<boolean> {
    const stored = await this.ctx.storage.get<StoredBackup>('backup');
    if (stored) await this.ctx.storage.setAlarm(stored.at + BACKUP_TTL_MS);
    return stored !== undefined;
  }

  private async touch(stored: StoredBackup): Promise<void> {
    await this.ctx.storage.put('backup', stored);
    await this.ctx.storage.setAlarm(stored.at + BACKUP_TTL_MS);
  }
}

/**
 * Ein geteilter Pass-Schnappschuss als eigenes Durable Object (eins je Kennung, in der EU). Logik in `packages/online/src/share.ts`;
 * hier nur Speicher und Frist (ein Jahr ohne Abruf).
 */
export class PassShare extends DurableObject<Env> {
  async read(): Promise<string | null> {
    const record = (await this.ctx.storage.get<ShareRecord>('share')) ?? null;
    if (!record || isExpired(record, Date.now())) return null;
    await this.put({ ...record, at: Date.now() });
    return record.data;
  }

  /** Anlegen oder Ersetzen; gibt den HTTP-Status zurück. Ohne `mayCreate` legt es nichts an (`NEEDS_CREATE`). */
  async write(body: unknown, mayCreate = true): Promise<number> {
    const stored = (await this.ctx.storage.get<ShareRecord>('share')) ?? null;
    const current = stored && !isExpired(stored, Date.now()) ? stored : null;
    if (!current && !mayCreate) return NEEDS_CREATE;
    const result = await putShare(current, body, Date.now());
    if (result.status !== 200) return result.status;
    await this.put(result.record);
    return 200;
  }

  async remove(body: unknown): Promise<number> {
    const current = (await this.ctx.storage.get<ShareRecord>('share')) ?? null;
    if (!current) return 404;
    if (!(await mayRemoveShare(current, body))) return 401;
    await this.ctx.storage.deleteAll();
    return 200;
  }

  override async alarm(): Promise<void> {
    const record = await this.ctx.storage.get<ShareRecord>('share');
    if (!record || isExpired(record, Date.now())) {
      await this.ctx.storage.deleteAll();
      return;
    }
    await this.ctx.storage.setAlarm(record.at + SHARE_TTL_MS);
  }

  private async put(record: ShareRecord): Promise<void> {
    await this.ctx.storage.put('share', record);
    await this.ctx.storage.setAlarm(record.at + SHARE_TTL_MS);
  }
}

/**
 * Ein geteiltes Anki-Paket (#101, L7) als eigenes Durable Object (eins je Kennung, in der EU): Schreibgeheimnis, Größe und Zeitpunkt des
 * letzten Abrufs. Die verschlüsselten Bytes liegen in R2 (`PACKAGES`, Schlüssel = Kennung); nach einem Jahr ohne Abruf löscht der Alarm beides.
 */
export class PackageShare extends DurableObject<Env> {
  private async record(): Promise<PackageRecord | null> {
    const record = (await this.ctx.storage.get<PackageRecord>('package')) ?? null;
    return record && !isPackageExpired(record, Date.now()) ? record : null;
  }

  /** Abruf: liefert die Größe und rückt die Frist vor; null, wenn es das Paket nicht (mehr) gibt. */
  async touch(): Promise<number | null> {
    const record = await this.record();
    if (!record) return null;
    await this.put({ ...record, at: Date.now() });
    return record.size;
  }

  /** Darf mit diesem Geheimnis geschrieben werden? Ohne `mayCreate` gilt eine neue Kennung als `NEEDS_CREATE`. */
  async authorize(secret: string | null, mayCreate = true): Promise<number> {
    const record = await this.record();
    if (!record && !mayCreate) return NEEDS_CREATE;
    return authorizePackage(record, secret);
  }

  /** Nach dem Hochladen: Eintrag anlegen oder ersetzen. */
  async commit(id: string, secret: string | null, size: number): Promise<number> {
    const current = await this.record();
    const status = await authorizePackage(current, secret);
    if (status !== 200) return status;
    await this.ctx.storage.put('id', id);
    await this.put(await packageRecord(current, secret as string, size, Date.now()));
    return 200;
  }

  async remove(secret: string | null): Promise<number> {
    const current = (await this.ctx.storage.get<PackageRecord>('package')) ?? null;
    if (!current) return 404;
    const status = await authorizePackage(current, secret);
    if (status !== 200) return status === 400 ? 401 : status;
    await this.ctx.storage.deleteAll();
    return 200;
  }

  override async alarm(): Promise<void> {
    const record = await this.ctx.storage.get<PackageRecord>('package');
    if (!record || isPackageExpired(record, Date.now())) {
      // Die Kennung ist der Schlüssel in R2; das Objekt merkt sie sich beim Schreiben (`commit`).
      const id = await this.ctx.storage.get<string>('id');
      if (id) await this.env.PACKAGES.delete(id);
      await this.ctx.storage.deleteAll();
      return;
    }
    await this.ctx.storage.setAlarm(record.at + PACKAGE_TTL_MS);
  }

  private async put(record: PackageRecord): Promise<void> {
    await this.ctx.storage.put('package', record);
    await this.ctx.storage.setAlarm(record.at + PACKAGE_TTL_MS);
  }
}

/** Verzeichnis und Prüfwarteschlange der öffentlichen Bibliothek (#1144); ein einziges Objekt. */
export class PublicLibrary extends DurableObject<Env> {
  private async load(): Promise<PublicLibraryState> {
    const state = (await this.ctx.storage.get<PublicLibraryState>('library')) ?? emptyPublicLibrary();
    const gone = pruneUploads(state, Date.now());
    for (const pack of gone) await this.env.PACKAGES.delete(publicFile(pack.id));
    if (anonymizePublicPacks(state, Date.now()) || gone.length) await this.save(state);
    return state;
  }

  private async save(state: PublicLibraryState): Promise<void> {
    await this.ctx.storage.put('library', state);
    await this.schedule(state);
  }

  private async schedule(state: PublicLibraryState): Promise<void> {
    const next = nextPublicLibraryWakeup(state);
    if (next === null) await this.ctx.storage.deleteAlarm();
    else await this.ctx.storage.setAlarm(Math.max(next, Date.now() + 1000));
  }

  /** Räumt Fälliges ab und stellt den Wecker; auch der Zeitplan des Workers ruft das (für Stände ohne Wecker). */
  async sweep(): Promise<void> {
    await this.schedule(await this.load());
  }

  override async alarm(): Promise<void> {
    await this.sweep();
  }

  async list(): Promise<string> {
    return JSON.stringify(publicListing(await this.load()));
  }

  async operatorList(): Promise<string> {
    return JSON.stringify(operatorPublicPacks(await this.load()));
  }

  async mine(owner: string): Promise<string> {
    return JSON.stringify(ownPublicPacks(await this.load(), owner));
  }

  async isPublic(id: string): Promise<boolean> {
    return publicListing(await this.load()).some((p) => p.id === id);
  }

  async submit(json: string, owner: string, school: string): Promise<string> {
    const state = await this.load();
    const result = submitPublicPack(state, JSON.parse(json) as Record<string, unknown>, { owner, school }, Date.now());
    if ('id' in result) await this.save(state);
    return JSON.stringify(result);
  }

  async mayUpload(id: string, owner: string): Promise<boolean> {
    return mayUploadPublic(await this.load(), id, owner);
  }

  private uploading = new Set<string>();

  async storeFile(id: string, owner: string, data: ArrayBuffer, announced: number): Promise<UploadResult> {
    return storePackFile(
      {
        mayUpload: () => this.mayUpload(id, owner),
        put: (bytes) => this.env.PACKAGES.put(publicFile(id), bytes, { httpMetadata: { contentType: 'application/octet-stream' } }),
        markUploaded: (size) => this.uploaded(id, owner, size),
        delete: () => this.env.PACKAGES.delete(publicFile(id)),
      },
      this.uploading,
      id,
      data,
      announced,
    );
  }

  private async uploaded(id: string, owner: string, size: number): Promise<boolean> {
    const state = await this.load();
    const done = markUploaded(state, id, owner, size, Date.now());
    if (done) await this.save(state);
    return done;
  }

  async decide(id: string, approve: boolean, reason: string): Promise<string> {
    const state = await this.load();
    const result = decidePublicPack(state, id, approve, reason, Date.now());
    if ('ok' in result) {
      await this.save(state);
      if (!approve) await this.env.PACKAGES.delete(publicFile(id));
    }
    return JSON.stringify(result);
  }

  async remove(id: string, owner: string | null): Promise<string> {
    const state = await this.load();
    if (!isPublicPackId(id) || !removePublicPack(state, id, owner)) return JSON.stringify({ error: 'Dieses Paket gibt es nicht.' });
    await this.save(state);
    await this.env.PACKAGES.delete(publicFile(id));
    return JSON.stringify({ ok: true });
  }
}

/**
 * Eine Klasse (#150) als eigenes Durable Object (eins je Code, in der EU). Logik in `packages/online/src/classroom.ts`;
 * hier nur Speicher, Frist (ein Jahr ohne Aktivität) und die Zuordnung der Aktionen.
 */
/**
 * Welt-Plätze eines Passes (#1850) als eigenes Durable Object (eins je Kennung, in der EU). Logik in
 * `packages/online/src/worldSlots.ts`; hier nur Speicher und Frist (rund 13 Monate ohne Zugriff, dann ist alles gelöscht).
 */
export class WorldVault extends DurableObject<Env> {
  async exists(): Promise<boolean> {
    return (await this.ctx.storage.list({ prefix: 'welt:', limit: 1 })).size > 0;
  }

  async act(json: string): Promise<{ status: number; body: string }> {
    const body = JSON.parse(json) as Record<string, unknown>;
    if (body.action === 'worldDeleteAll') {
      await this.ctx.storage.deleteAll();
      return { status: 200, body: JSON.stringify({ deleted: 'all' }) };
    }
    const done = await worldSlotAct(worldSlotStorage(this.ctx.storage), body, WORLD_SLOTS_PER_PASS, Date.now(), WORLD_BAU_STAND);
    if (await this.exists()) await this.ctx.storage.setAlarm(Date.now() + WORLD_BOX_TTL_MS);
    else await this.ctx.storage.deleteAll();
    return { status: done.status, body: JSON.stringify(done.value) };
  }

  /** Zurückspulen durch den Betreiber (`/betreiber/zuruecksetzen/…`, `rewind.ts`). */
  rewindLook(at: number): ReturnType<typeof rewindLook> {
    return rewindLook(this.ctx.storage, at);
  }

  rewindPrepare(point: RewindPoint): ReturnType<typeof rewindPrepare> {
    return rewindPrepare(this.ctx.storage, point);
  }

  async rewindRestart(): Promise<void> {
    this.ctx.abort('Zurückgespult durch den Betreiber');
  }

  /** Nach dem Zurückspulen die Löschfrist wieder stellen; `false`, wenn der Speicher leer ist. */
  async rewindSettle(): Promise<boolean> {
    const found = await this.exists();
    if (found) await this.ctx.storage.setAlarm(Date.now() + WORLD_BOX_TTL_MS);
    return found;
  }

  override async alarm(): Promise<void> {
    await this.ctx.storage.deleteAll();
  }
}

export class ClassRoom extends DurableObject<Env> {
  private queue: Promise<unknown> = Promise.resolve();

  /**
   * Eins nach dem anderen: Jede Änderung lädt den Stand, wartet unter Umständen auf andere Objekte (Schule, Spielraum) und
   * speichert ihn ganz zurück. Liefen zwei davon verschränkt, überschriebe die zweite, was die erste gespeichert hat.
   * Reine Abfragen (`roleOf`, `isMember`, `rolesOf` …) stehen nicht in der Reihe.
   */
  private inTurn<T>(run: () => Promise<T>): Promise<T> {
    const result = this.queue.then(run);
    this.queue = result.catch(() => undefined);
    return result;
  }

  create(code: string, json: string): Promise<string> {
    return this.inTurn(() => this.createNow(code, json));
  }

  private async createNow(code: string, json: string): Promise<string> {
    if (await this.ctx.storage.get('class')) return 'taken';
    const body = JSON.parse(json) as Record<string, unknown>;
    const state = createClass(code, body.className, { token: body.token, name: body.name, avatar: body.avatar, crest: body.crest, frame: body.frame }, Date.now());
    if (typeof state === 'string') return state;
    await this.save(state);
    return 'ok';
  }

  /** Schule suchen (#741): Leitet `token` die Klasse und hat sie noch keine Schule? Antwort mit dem Klassennamen. */
  async seekSchool(token: string): Promise<{ ok: true; name: string } | { error: string }> {
    const state = (await this.ctx.storage.get<ClassState>('class')) ?? null;
    if (!state || isClassExpired(state, Date.now())) return { error: 'Diese Klasse gibt es nicht.' };
    const outcome = maySeekSchool(state, token);
    return 'error' in outcome ? outcome : { ok: true, name: state.name };
  }

  /** Sicht der Schulleitung (#742), nur wenn die Klasse zu dieser Schule gehört; sonst `null`. */
  async schoolView(orgCode: string): Promise<string | null> {
    const state = (await this.ctx.storage.get<ClassState>('class')) ?? null;
    if (!state || isClassExpired(state, Date.now()) || state.school?.code !== orgCode) return null;
    return JSON.stringify(classSchoolView(state));
  }

  /** Antrag bei einer Schule vermerken (#741). */
  noteSchool(code: string, name: string): Promise<void> {
    return this.inTurn(async () => {
      const state = (await this.ctx.storage.get<ClassState>('class')) ?? null;
      if (!state) return;
      noteSchoolRequest(state, { code, name }, Date.now());
      await this.save(state);
    });
  }

  /** Entscheidung der Schule übernehmen (#741): zugeordnet, abgelehnt oder gelöst. `false`: Die Klasse gibt es nicht mehr. */
  setSchool(orgCode: string, school: { code: string; name: string } | null): Promise<boolean> {
    return this.inTurn(async () => {
      const state = (await this.ctx.storage.get<ClassState>('class')) ?? null;
      if (!state || isClassExpired(state, Date.now())) return false;
      const applied = applySchool(state, orgCode, school);
      if (applied) await this.save(state);
      return applied;
    });
  }

  /** Nimmt eine Aktion als JSON-Text; Antwort ebenfalls als Text (RPC kennt `unknown` nicht). */
  act(json: string): Promise<{ status: number; body: string }> {
    return this.inTurn(() => this.actNow(json));
  }

  private async actNow(json: string): Promise<{ status: number; body: string }> {
    const reply = (status: number, value: Record<string, unknown>) => ({ status, body: JSON.stringify(value) });
    const body = JSON.parse(json) as Record<string, unknown>;
    const state = (await this.ctx.storage.get<ClassState>('class')) ?? null;
    if (!state || isClassExpired(state, Date.now())) return reply(404, { error: 'missing' });
    const now = Date.now();
    const token = body.token;
    let outcome: { error: string } | { ok: true } = { ok: true };
    // Freigabepflichtige Schulfunktionen (#1359): ausgeschaltet antwortet die Klasse mit 403 und dem Namen des Schalters.
    const off = classFeatureBlocked(body, state, (f) => featureOn(this.env, f, state.code));
    if (off) return reply(403, { error: FEATURE_OFF_MESSAGE, feature: off });
    // Passtiere der Klasse (#1771): ohne Schalter wird nichts gemerkt, nichts gesendet; frühere Reste verschwinden beim nächsten Speichern.
    const companions = featureOn(this.env, 'stillarbeit-klassentiere', state.code);
    if (!companions) clearSeen(state);
    // Arbeitsblatt-Abgaben (#2247): abgelaufene zuerst löschen, damit sie nie mehr gelesen werden.
    await sweepClassSheets(state, this.ctx.storage, now);
    const sheetsOn = featureOn(this.env, 'blatt-abgabe', state.code);
    const viewOf = (blockedLeads: readonly string[]) => classView(state, token, now, blockedLeads, companions, sheetsOn);
    // Mitleitungen aus der Schule (#743): wer die Rolle dort verloren hat, bekommt keine Ausweise mehr.
    const blocked = await this.blockedLeads(state);
    // Mit der Rolle ruhen auch alle übrigen Leitungsrechte (SRV-A-7); ansehen und die Klasse verlassen bleibt möglich.
    if (isBlockedLead(state, token, blocked) && body.action !== 'view' && body.action !== 'leave') {
      return reply(403, { error: 'Deine Leitungsrechte ruhen: Du bist keine Lehrkraft der Schule mehr.' });
    }
    switch (body.action) {
      case 'view':
        return reply(200, { view: viewOf(blocked) });
      // Klassen-Login (#733): öffentliche Gesichterliste und Anmeldekennung durch die Leitung.
      case 'loginList':
        return reply(200, classLoginList(state));
      case 'login':
        outcome = setMemberLogin(state, token, body.member, body.login);
        break;
      // Lehrkraft bestätigt Anmeldungen (#735).
      case 'askLogin':
        outcome = askLogin(state, body.login, body.pairing, now);
        if ('ok' in outcome) {
          await this.save(state);
          return reply(200, { ok: true });
        }
        return reply(409, { error: outcome.error });
      case 'doneLogin':
        outcome = doneLogin(state, token, body.login);
        break;
      case 'join':
        outcome = joinClass(state, { token, name: body.name, avatar: body.avatar, crest: body.crest, frame: body.frame }, now);
        if (companions && 'ok' in outcome && ownEntry(state.members, token)) markSeen(state, token, body.pet, now);
        break;
      case 'seen':
        outcome = markSeen(state, token, body.pet, now);
        break;
      case 'enroll': {
        const who = (body.who && typeof body.who === 'object' ? body.who : {}) as Record<string, unknown>;
        outcome = enrollMember(state, token, { token: who.token, name: who.name, avatar: who.avatar }, now);
        break;
      }
      case 'update':
        outcome = updateMember(state, token, { name: body.name, avatar: body.avatar, ...('crest' in body ? { crest: body.crest } : {}), ...('frame' in body ? { frame: body.frame } : {}) }, now);
        break;
      case 'card':
        outcome = putCard(state, token, body.card, now);
        break;
      // Werkzeug-Zugänge (#1145): anlegen (nur der Prüfwert kommt an) und widerrufen.
      case 'toolAdd':
        outcome = addClassTool(state, token, { label: body.label, hash: body.hash }, now);
        break;
      case 'toolRemove':
        outcome = removeClassTool(state, token, body.id);
        break;
      case 'leave':
        outcome = leaveClass(state, token);
        if ('ok' in outcome && typeof token === 'string') {
          await this.ctx.storage.delete([`progress:${token}`, `due:${token}`, `runstart:${token}`]);
          await this.dropRuns(token);
          await this.dropRank(token);
        }
        break;
      case 'accept':
      case 'reject':
        outcome = decide(state, token, body.id, body.action === 'accept', now);
        break;
      case 'remove': {
        const gone = Object.entries(state.members).find(([, m]) => m.id === body.id)?.[0];
        outcome = removeMember(state, token, body.id);
        if ('ok' in outcome && gone) {
          await this.ctx.storage.delete([`progress:${gone}`, `due:${gone}`, `runstart:${gone}`]);
          await this.dropRuns(gone);
          await this.dropRank(gone);
        }
        break;
      }
      case 'lead': {
        // Gehört die Klasse zu einer Schule, darf nur eine Lehrkraft (Leitung, Betreiber) dieser Schule Mitleitung werden (#743).
        let viaSchool = false;
        const target = tokenOfMember(state, body.id);
        if (body.lead === true && state.school && target) viaSchool = (await orgRolesOf(this.env, state.school.code, target)).some((r) => r === 'teacher' || r === 'lead' || r === 'operator');
        outcome = setLead(state, token, body.id, body.lead === true, viaSchool);
        break;
      }
      // Klassenausweise der Leitungen (#743): ein verschlüsselter Block, nur Leitungen lesen und schreiben.
      case 'passes': {
        const denied = mayReadPasses(state, token, blocked);
        if ('error' in denied) return reply(403, { error: denied.error });
        const stored = (await this.ctx.storage.get<string>('passes')) ?? null;
        return reply(200, { blob: state.passes && stored ? stored : null, v: state.passes?.v ?? 0, at: state.passes?.at ?? 0 });
      }
      case 'setPasses': {
        outcome = storePasses(state, token, body.blob, body.base, blocked, now);
        if ('error' in outcome) return reply(outcome.error === 'stale' ? 409 : 403, { error: outcome.error, view: viewOf(blocked) });
        await this.ctx.storage.put('passes', body.blob as string);
        await this.save(state);
        return reply(200, { view: viewOf(blocked) });
      }
      case 'configure':
        outcome = configureClass(state, token, { name: body.name, open: body.open, approval: body.approval, sections: body.sections, leaderboard: body.leaderboard, frames: body.frames, brezelbach: body.brezelbach, seasons: body.seasons, story: body.story, shop: body.shop, learning: body.learning, dueCards: body.dueCards, aiPerWeek: body.aiPerWeek, subtraction: body.subtraction }, now);
        // Ausgeschalteter Lernstand: alles Abgelegte wird gelöscht.
        if ('ok' in outcome && body.learning === false) await this.ctx.storage.delete([...(await this.ctx.storage.list({ prefix: 'progress:' })).keys()]);
        if ('ok' in outcome && body.dueCards === false) await this.ctx.storage.delete([...(await this.ctx.storage.list({ prefix: 'due:' })).keys()]);
        break;
      case 'announceRoom':
        outcome = announceClassRoom(state, token, body.room, now);
        break;
      // Klassenziel von Brezelbach (#857): die Leitung wählt es, Mitglieder tragen Backzeit bei.
      case 'goal':
        outcome = setClassGoal(state, token, body.goal, now);
        break;
      case 'give':
        outcome = giveToGoal(state, token, body.seconds, now);
        break;
      // Gemeinsame Quests (Q6, #1658): die Leitung legt sie an, Mitglieder melden ihre eigene Gesamtzahl; ausgeliefert wird nur die Summe.
      case 'coop':
        outcome = addClassCoop(state, token, { id: body.id, spec: body.spec, target: body.target }, now);
        break;
      case 'coopRemove':
        outcome = removeClassCoop(state, token, body.id);
        break;
      case 'coopReport':
        outcome = reportCoop(state, token, body.id, body.n, now);
        break;
      // Klassen-Maibaum (#987): ein Zunftschild (Zahl 0 bis 5) an den gemeinsamen Baum hängen.
      case 'maibaum':
        outcome = hangMaibaumSign(state, token, body.guild, now);
        break;
      case 'closeRoom':
        outcome = closeClassRoom(state, token, body.room);
        break;
      case 'addPack':
        outcome = addClassPack(state, token, { name: body.name, key: body.key }, now);
        break;
      case 'removePack':
        outcome = removeClassPack(state, token, body.id);
        break;
      // Zeitfenster eines Klassenpakets (#1052): `from`/`until` in ms oder null.
      case 'packWindow':
        outcome = setClassPackWindow(state, token, body.id, { from: body.from, until: body.until }, now);
        break;
      // Aufgaben der Klasse (#798): Paket, Spiel, Frist.
      case 'addTask':
        outcome = addClassTask(state, token, { pack: body.pack, game: body.game, due: body.due, note: body.note, from: body.from, count: body.count, level: body.level, hints: body.hints }, now);
        break;
      case 'removeTask':
        outcome = removeClassTask(state, token, body.id);
        break;
      case 'leadKey':
        outcome = setLeadKey(state, token, body.key);
        break;
      // Arbeitsblätter mit Abgabe (#2247, Weg C, Schalter `blatt-abgabe` über `classFeatureBlocked`), Logik in `classSheets.ts`.
      case 'sheetAdd':
      case 'sheetRemove':
      case 'sheetSubmit':
      case 'sheetWithdraw':
        outcome = await classSheetChange(state, body, this.ctx.storage, now);
        break;
      case 'sheetAnswers': {
        const answers = await classSheetAnswers(state, body, this.ctx.storage);
        return reply(answers.status, answers.value);
      }
      case 'progress': {
        // Mitglied legt seinen verschlüsselten Lernstand ab (leerer Wert: widerrufen und löschen).
        if (typeof token !== 'string') return reply(400, { error: 'token' });
        if (body.blob === '') {
          await this.ctx.storage.delete(`progress:${token}`);
          clearProgress(state, token);
          break;
        }
        outcome = mayStoreProgress(state, token, body.blob);
        if ('ok' in outcome) {
          await this.ctx.storage.put(`progress:${token}`, { at: now, blob: body.blob });
          markProgress(state, token, now);
        }
        break;
      }
      case 'due': {
        // Ein Gerät meldet anonym, welche Karten bei ihm fällig sind (leere Liste: widerrufen). Der Server speichert die Meldung je Gerät,
        // damit eine neue Meldung die alte ersetzt, gibt aber nie heraus, von wem sie kommt.
        if (typeof token !== 'string') return reply(400, { error: 'token' });
        const cards = body.cards === undefined ? [] : cleanDueReport(body.cards);
        if (!cards) return reply(400, { error: 'cards' });
        if (cards.length === 0) {
          await this.ctx.storage.delete(`due:${token}`);
          break;
        }
        outcome = mayReportDue(state, token);
        if ('ok' in outcome) await this.ctx.storage.put(`due:${token}`, { at: now, cards });
        break;
      }
      // Speedrun-Bestenliste (#1765, Schalter `speedrun-liste`, nur Mitglieder und nur mit eingeschalteter Rangliste der Leitung).
      case 'runStart':
      case 'runSubmit':
      case 'runBoard': {
        const allowed = mayUseRuns(state, token);
        if ('error' in allowed) return reply(403, { error: allowed.error });
        const key = token as string;
        const level = typeof body.level === 'string' && SPEEDRUN_LEVELS[body.level] ? body.level : null;
        if (!level) return reply(400, { error: 'Diese Strecke gibt es nicht.' });
        if (body.action === 'runStart') {
          // Die Serverzeit des Starts: der Server vertraut keiner behaupteten Zeit, die länger dauert als er seither gewartet hat.
          await this.ctx.storage.put(`runstart:${key}`, { level, at: now });
          return reply(200, { ok: true, at: now });
        }
        const store = (await this.ctx.storage.get<RunStore>(`run:${level}`)) ?? {};
        if (body.action === 'runBoard') return reply(200, { board: runBoard(state, store, level, key) });
        const started = await this.ctx.storage.get<{ level: string; at: number }>(`runstart:${key}`);
        const checked = checkRunSubmission(body, started && started.level === level ? started.at : null, now);
        if ('error' in checked) return reply(409, { error: checked.error });
        // Ein Start gilt für genau einen Lauf.
        await this.ctx.storage.delete(`runstart:${key}`);
        const improved = recordRun(store, key, checked.run, now);
        if (improved) await this.ctx.storage.put(`run:${level}`, store);
        return reply(200, { improved, board: runBoard(state, store, level, key) });
      }
      // Rangliste der Tafelrunde (Schalter `tafelrunde-rangliste`): Das Gerät nennt nur den Raum, das Ergebnis kommt von dort.
      case 'rankReport':
      case 'rankBoard': {
        const member = ownEntry(state.members, token);
        if (!member) return reply(403, { error: 'Du bist nicht in dieser Klasse.' });
        if (state.leaderboard !== true) return reply(403, { error: 'Die Leitung hat Ranglisten nicht eingeschaltet.' });
        const board = (await this.ctx.storage.get<RankBoardState>('rank')) ?? emptyRankBoard();
        if (body.action === 'rankReport') {
          const roomCode = typeof body.roomCode === 'string' ? parseRoomCode(body.roomCode) : null;
          const json = roomCode ? await roomStub(this.env, roomCode).rankReport(token as string) : null;
          if (json && recordClassRank(board, JSON.parse(json) as RankReport, (t) => Boolean(ownEntry(state.members, t)), now)) await this.ctx.storage.put('rank', board);
        }
        const rows = Object.entries(state.members).map(([own, m]) => ({ id: m.id, name: m.name, avatar: m.avatar, mine: own === token, stats: board.entries[own]?.stats ?? emptyRank() }));
        return reply(200, { board: sortRanking(rows.filter((row) => row.stats.games > 0)) });
      }
      // Klassenwelten (#1850, Schalter `welten-speichern` über `classFeatureBlocked`): Mitglieder sehen, laden und sichern,
      // löschen darf nur die Leitung. Gespeichert werden nur Blöcke, Kisten und Startwert, nie wer gesichert hat.
      case 'worldList':
      case 'worldLoad':
      case 'worldSave':
      case 'worldDelete': {
        const denied = classWorldDenied(state, token, body.action);
        if (denied) return reply(denied.status, { error: denied.error });
        const done = await worldSlotAct(worldSlotStorage(this.ctx.storage), body, WORLD_SLOTS_PER_CLASS, now, WORLD_BAU_STAND);
        return reply(done.status, done.value);
      }
      case 'dueCards': {
        if (!mayDissolve(state, token)) return reply(403, { error: 'Das darf nur die Leitung.' });
        const stored = await this.ctx.storage.list<{ at: number; cards: string[] }>({ prefix: 'due:' });
        const live = [...stored].filter(([key]) => ownEntry(state.members, key.slice('due:'.length))).map(([, value]) => value);
        return reply(200, state.dueCards ? { ...aggregateDue(live, now), on: true } : { on: false, reporters: 0, cards: [] });
      }
      case 'getProgress': {
        // Nur die Leitung bekommt die verschlüsselten Stände; sie kann sie nur mit ihrem privaten Schlüssel öffnen.
        if (!mayDissolve(state, token)) return reply(403, { error: 'Das darf nur die Leitung.' });
        const stored = await this.ctx.storage.list<{ at: number; blob: string }>({ prefix: 'progress:' });
        const list = [...stored].flatMap(([key, value]) => {
          const member = ownEntry(state.members, key.slice('progress:'.length));
          return member && state.learning ? [{ id: member.id, at: value.at, blob: value.blob }] : [];
        });
        return reply(200, { progress: list });
      }
      case 'dissolve':
        if (!mayDissolve(state, token)) return reply(403, { error: 'Das darf nur die Leitung.' });
        await this.ctx.storage.deleteAll();
        // Die Schule streicht die Klasse (#741); der Worker sagt es ihr.
        return reply(200, { dissolved: true, ...(state.school ? { school: state.school.code } : state.schoolRequest ? { school: state.schoolRequest.code } : {}) });
      default:
        return reply(400, { error: 'action' });
    }
    if ('error' in outcome) return reply(409, { error: outcome.error, view: viewOf(blocked) });
    // Ging eine Leitung, ist der Ausweis-Block nicht mehr sicher: sofort löschen (#743).
    if (!state.passes) await this.ctx.storage.delete('passes');
    // Wer die Leitung abgibt oder geht, nimmt die eigenen Werkzeug-Zugänge mit (#1145).
    pruneClassTools(state);
    // Wer geht oder entfernt wird, nimmt seine Abgaben mit (#2247).
    await sweepClassSheets(state, this.ctx.storage, now);
    await this.save(state);
    return reply(200, { view: viewOf(blocked) });
  }

  /** Löscht alle Bestzeiten eines Geräts (Mitglied geht oder wird entfernt, #1765). */
  private async dropRank(token: string): Promise<void> {
    const board = await this.ctx.storage.get<RankBoardState>('rank');
    if (!board?.entries[token]) return;
    delete board.entries[token];
    await this.ctx.storage.put('rank', board);
  }

  private async dropRuns(token: string): Promise<void> {
    const stores = await this.ctx.storage.list<RunStore>({ prefix: 'run:' });
    for (const [key, store] of stores) {
      if (!store[token]) continue;
      delete store[token];
      await this.ctx.storage.put(key, store);
    }
  }

  /** Mitleitungen aus der Schule, die dort keine Lehrkraft mehr sind (#743): öffentliche Kennungen. Ohne Schule oder ohne solche Leitungen kostet es nichts. */
  private async blockedLeads(state: ClassState): Promise<string[]> {
    if (!state.school) return [];
    const via = Object.entries(state.members).filter(([, m]) => m.lead && m.viaSchool);
    const checked = await Promise.all(via.map(async ([token, m]) => ((await orgRolesOf(this.env, state.school!.code, token)).some((r) => r === 'teacher' || r === 'lead' || r === 'operator') ? null : m.id)));
    return checked.filter((id): id is string => id !== null);
  }

  /**
   * Ein Werkzeug-Zugang (#1145), ausgewiesen durch den Prüfwert seines Geheimnisses: `view`, `addPack`, `packWindow`.
   * 403: Zugang unbekannt oder widerrufen.
   */
  tool(hash: string, json: string): Promise<{ status: number; body: string }> {
    return this.inTurn(() => this.toolNow(hash, json));
  }

  private async toolNow(hash: string, json: string): Promise<{ status: number; body: string }> {
    const reply = (status: number, value: Record<string, unknown>) => ({ status, body: JSON.stringify(value) });
    const state = (await this.ctx.storage.get<ClassState>('class')) ?? null;
    const now = Date.now();
    const tool = state && !isClassExpired(state, now) ? findClassTool(state, hash) : null;
    if (!state || !tool) return reply(403, { error: 'Diesen Zugang gibt es nicht (mehr).' });
    // Auch eine gesperrte Mitleitung aus der Schule (#743) darf über ihren Zugang nichts mehr.
    if ((await this.blockedLeads(state)).includes(tool.by)) return reply(403, { error: 'Diesen Zugang gibt es nicht (mehr).' });
    const body = JSON.parse(json) as Record<string, unknown>;
    let extra: Record<string, unknown> = {};
    if (body.action === 'addPack') {
      const added = toolPutPack(state, tool, { name: body.name, key: body.key, from: body.from, until: body.until }, now);
      if ('error' in added) return reply(409, { error: added.error });
      extra = { id: added.id };
    } else if (body.action === 'packWindow') {
      const outcome = toolPackWindow(state, tool, body.id, { from: body.from, until: body.until }, now);
      if ('error' in outcome) return reply(409, { error: outcome.error });
    } else if (body.action !== 'view') {
      return reply(400, { error: 'action' });
    }
    tool.used = now;
    await this.save(state);
    return reply(200, { ...classToolView(state, tool, now), ...extra });
  }

  /** Klassenstadt: Rolle von `token` in dieser Klasse (`'lead'`, `'member'`) oder `null`, wenn es kein Mitglied ist. */
  async roleOf(token: string): Promise<'lead' | 'member' | null> {
    const state = await this.ctx.storage.get<ClassState>('class');
    const member = state && !isClassExpired(state, Date.now()) ? ownEntry(state.members, token) : undefined;
    return member ? (member.lead ? 'lead' : 'member') : null;
  }

  /** Klassenstadt: Ist `token` Mitglied dieser Klasse? */
  async isMember(token: string): Promise<boolean> {
    const state = await this.ctx.storage.get<ClassState>('class');
    return Boolean(state && !isClassExpired(state, Date.now()) && ownEntry(state.members, token));
  }

  /** Gruppen des Aufbauspiels in dieser Klasse (`kreisgruppen.ts`); `null`: gehört nicht dazu. */
  async circleGroups(token: string, change: CircleChange = {}): Promise<string[] | null> {
    return (await this.isMember(token)) ? this.inTurn(() => changeCircleGroups(this.ctx.storage, change)) : null;
  }

  /** Gemeinsamer Stand der Klassenstadt (`stadtwelt.ts`): Wer ist das, und gehört die Person zur Leitung? `null`: kein Mitglied. */
  async cityMember(token: string): Promise<{ id: string; lead: boolean } | null> {
    const state = await this.ctx.storage.get<ClassState>('class');
    const member = state && !isClassExpired(state, Date.now()) ? ownEntry(state.members, token) : undefined;
    return member ? { id: member.id, lead: member.lead === true } : null;
  }

  /** Alle Mitglieder mit Kennung und Namen, nur für den Stand der Klassenstadt; `null`: Die Klasse gibt es nicht mehr. */
  async cityMembers(): Promise<{ id: string; name: string }[] | null> {
    const state = await this.ctx.storage.get<ClassState>('class');
    return state && !isClassExpired(state, Date.now()) ? Object.values(state.members).map(({ id, name }) => ({ id, name })) : null;
  }

  /** Klassenstadt: gemerkter Raumcode der Stadt (oder `null`, noch keiner); `'denied'`, wenn `token` kein Mitglied ist. */
  async stadtCode(token: string): Promise<string | null> {
    if (!(await this.isMember(token))) return 'denied';
    return (await this.ctx.storage.get<string>('stadt')) ?? null;
  }

  /**
   * Klassenstadt: Raumcode merken, nur auf Wunsch eines Mitglieds. Der erste gewinnt, damit zwei Kinder nie zwei Städte anlegen:
   * Eingetragen wird nur, wenn noch gilt, was der Aufrufer gesehen hat (`seen`, `null` = noch keiner). Antwort: der Code, der
   * danach gilt, oder `null`, wenn nichts eingetragen werden durfte.
   */
  async setStadtCode(token: string, code: string, seen: string | null = null): Promise<string | null> {
    if (!(await this.isMember(token))) return null;
    if (parseRoomCode(code) === null) return null;
    return this.inTurn(async () => {
      const current = (await this.ctx.storage.get<string>('stadt')) ?? null;
      if (current !== seen) return current;
      await this.ctx.storage.put('stadt', code);
      return code;
    });
  }

  /** Rollen eines Geräts in dieser Klasse im Rollenmodell der Organisationen (#232); 'null', wenn es die Klasse nicht gibt. */
  async rolesOf(token: string): Promise<string> {
    const state = await this.ctx.storage.get<ClassState>('class');
    if (!state || isClassExpired(state, Date.now())) return 'null';
    return JSON.stringify(classRoles(state, token));
  }

  /** Darf `token` als Schüler die Plattform-KI nutzen (#1057)? JSON mit Kennung, Wochengrenze und Klassenname oder `null`. */
  async aiAllowance(token: string): Promise<string> {
    const state = await this.ctx.storage.get<ClassState>('class');
    if (!state || isClassExpired(state, Date.now())) return 'null';
    const found = classAiAllowance(state, token);
    return JSON.stringify(found ? { ...found, name: state.name } : null);
  }

  async exists(): Promise<boolean> {
    return (await this.ctx.storage.get('class')) !== undefined;
  }

  /** Auflösen durch den Betreiber (`/betreiber/klasse/<Code>`). */
  async operatorDissolve(): Promise<boolean> {
    if (!(await this.ctx.storage.get('class'))) return false;
    await this.ctx.storage.deleteAll();
    return true;
  }

  /** Daten eines ausgeschalteten Schalters zählen oder löschen (`aufraeumen.ts`); steht die Klasse auf der Testliste, bleibt alles. */
  cleanup(feature: Cleanup, apply: boolean): Promise<CleanupResult> {
    return this.inTurn(async () => {
      const state = await this.ctx.storage.get<ClassState>('class');
      if (!state || !isClassCleanup(feature)) return 'fehlt';
      if (featureOn(this.env, feature, state.code)) return 'an';
      return cleanupClass(feature, this.ctx.storage, apply);
    });
  }

  /** Zurückspulen durch den Betreiber (`/betreiber/zuruecksetzen/…`, `rewind.ts`). */
  rewindLook(at: number): ReturnType<typeof rewindLook> {
    return rewindLook(this.ctx.storage, at);
  }

  rewindPrepare(point: RewindPoint): ReturnType<typeof rewindPrepare> {
    return rewindPrepare(this.ctx.storage, point);
  }

  async rewindRestart(): Promise<void> {
    this.ctx.abort('Zurückgespult durch den Betreiber');
  }

  /** Nach dem Zurückspulen die Löschfrist wieder stellen; `false`, wenn der Speicher leer ist. */
  async rewindSettle(): Promise<boolean> {
    const state = await this.ctx.storage.get<ClassState>('class');
    if (state) await this.ctx.storage.setAlarm(Math.min(state.lastActive + CLASS_TTL_MS, nextSheetExpiry(state) ?? Infinity));
    return state !== undefined;
  }

  override alarm(): Promise<void> {
    return this.inTurn(async () => {
      const state = await this.ctx.storage.get<ClassState>('class');
      if (!state || isClassExpired(state, Date.now())) {
        await this.ctx.storage.deleteAll();
        return;
      }
      await sweepClassSheets(state, this.ctx.storage, Date.now());
      await this.save(state);
    });
  }

  private async save(state: ClassState): Promise<void> {
    await this.ctx.storage.put('class', state);
    await this.ctx.storage.setAlarm(Math.min(state.lastActive + CLASS_TTL_MS, nextSheetExpiry(state) ?? Infinity));
  }
}

/**
 * Der Schalter für Anträge auf Organisationen (#228): ein einziges Durable Object (in der EU), das die offenen und kürzlich
 * entschiedenen Anträge hält. Logik in `packages/online/src/org-requests.ts`; Antworten gehen als JSON-Text.
 */
export class OrgDesk extends DurableObject<Env> {
  private async load(): Promise<OrgDeskState> {
    const desk = (await this.ctx.storage.get<OrgDeskState>('desk')) ?? emptyDesk();
    if (pruneDesk(desk, Date.now())) await this.save(desk);
    return desk;
  }

  /** Speichert und stellt den Wecker auf den nächsten Verfall (30 Tage nach der Entscheidung, offen 90 Tage). */
  private async save(desk: OrgDeskState): Promise<void> {
    await this.ctx.storage.put('desk', desk);
    await this.schedule(desk);
  }

  private async schedule(desk: OrgDeskState): Promise<void> {
    const next = nextDeskExpiry(desk);
    if (next === null) await this.ctx.storage.deleteAlarm();
    else await this.ctx.storage.setAlarm(Math.max(next, Date.now() + 1000));
  }

  /** Räumt Abgelaufenes ab und stellt den Wecker; auch der Zeitplan des Workers ruft das (für Stände ohne Wecker). */
  async sweep(): Promise<void> {
    await this.schedule(await this.load());
  }

  override async alarm(): Promise<void> {
    await this.sweep();
  }

  /** Zieht alle Anträge dieser Kennung zurück. */
  async withdraw(token: string): Promise<number> {
    const desk = await this.load();
    const removed = withdrawRequests(desk, token);
    if (removed) await this.save(desk);
    return removed;
  }

  async submit(json: string): Promise<string> {
    const body = JSON.parse(json) as Record<string, unknown>;
    const desk = await this.load();
    const result = submitRequest(desk, { token: body.token, name: body.name, avatar: body.avatar, crest: body.crest, orgName: body.orgName, kind: body.kind, purpose: body.purpose, sender: body.sender }, Date.now());
    if ('ok' in result) await this.save(desk);
    return JSON.stringify(result);
  }

  async mine(token: string): Promise<string> {
    return JSON.stringify(requestsOf(await this.load(), token));
  }

  async list(): Promise<string> {
    return JSON.stringify(openRequests(await this.load()));
  }

  async decide(id: string, approve: boolean, note: unknown): Promise<string> {
    const desk = await this.load();
    const result = decideRequest(desk, id, approve, note, Date.now());
    if ('ok' in result && !approve) await this.save(desk);
    return JSON.stringify(result);
  }

  async approved(id: string, code: string): Promise<void> {
    const desk = await this.load();
    setApproved(desk, id, code, Date.now());
    await this.save(desk);
  }
}

/**
 * Eine Organisation als Durable Object (eins je Code, in der EU, #217). Die Logik steht in `packages/online/src/org.ts`;
 * hier nur Speicher und Frist (ein Jahr nach der letzten Aktivität).
 */
export class OrgRoom extends DurableObject<Env> {
  async create(code: string, json: string): Promise<string> {
    if (await this.ctx.storage.get('org')) return 'taken';
    const body = JSON.parse(json) as Record<string, unknown>;
    const founder = (body.founder && typeof body.founder === 'object' ? body.founder : {}) as Record<string, unknown>;
    if (!ORG_KINDS.some((k) => k === body.kind)) return 'Art der Organisation fehlt.';
    const state = createOrg(code, { name: body.name, kind: body.kind }, { token: founder.token, name: founder.name, avatar: founder.avatar, crest: founder.crest }, Date.now());
    if (typeof state === 'string') return state;
    await this.save(state);
    return 'ok';
  }

  /** Nimmt eine Aktion als JSON-Text; Antwort ebenfalls als Text (RPC kennt `unknown` nicht). */
  async act(json: string): Promise<{ status: number; body: string }> {
    const reply = (status: number, value: Record<string, unknown>) => ({ status, body: JSON.stringify(value) });
    const body = JSON.parse(json) as Record<string, unknown>;
    const state = (await this.ctx.storage.get<OrgState>('org')) ?? null;
    const now = Date.now();
    if (!state || isOrgExpired(state, now)) return reply(404, { error: 'missing' });
    const token = body.token;
    let outcome: { error: string } | { ok: true } = { ok: true };
    let extra: Record<string, unknown> = {};
    switch (body.action) {
      case 'view':
        return reply(200, { view: orgView(state, token, now) });
      case 'redeem':
        outcome = redeemInvite(state, { token, name: body.name, avatar: body.avatar, crest: body.crest }, body.invite, now);
        break;
      case 'invite': {
        const made = createInvite(state, token, body.roles, now);
        if ('error' in made) outcome = made;
        else extra = { invite: { id: made.id, code: made.code, expiresAt: made.expiresAt } };
        break;
      }
      case 'enroll': {
        // Leitung trägt eine Person ein (#816), z. B. nach dem Scannen ihrer Rettungskarte.
        const who = (body.who && typeof body.who === 'object' ? body.who : {}) as Record<string, unknown>;
        const made = enrollOrgMember(state, token, { token: who.token, name: who.name, avatar: who.avatar, crest: who.crest }, now);
        if ('error' in made) outcome = made;
        else extra = { added: made.added };
        break;
      }
      case 'revokeInvite':
        outcome = revokeInvite(state, token, body.id, now);
        break;
      case 'offer':
        outcome = offerRoles(state, token, body.id, body.roles, now);
        break;
      case 'accept':
      case 'decline':
        outcome = answerOffer(state, token, body.action === 'accept', now);
        break;
      case 'revoke':
        outcome = revokeRoles(state, token, body.id, body.roles, now);
        break;
      case 'remove':
        outcome = removeOrgMember(state, token, body.id, now);
        break;
      case 'leave':
        outcome = leaveOrg(state, token, now);
        break;
      case 'configure':
        outcome = configureOrg(state, token, { name: body.name, leaderMayGrant: body.leaderMayGrant }, now);
        break;
      case 'update':
        outcome = updateOrgMember(state, token, { name: body.name, avatar: body.avatar, ...('crest' in body ? { crest: body.crest } : {}) }, now);
        break;
      // Schulgeräte (#744): öffentliche Klassenliste, ohne Kennung.
      case 'classList': {
        const list = schoolClassList(state);
        return list ? reply(200, list) : reply(404, { error: 'missing' });
      }
      // Klassen einer Schule (#741): bestätigen, ablehnen, lösen. Die Klasse selbst ändert der Worker danach (`classSync`).
      case 'acceptClass':
      case 'rejectClass': {
        const decided = decideClass(state, token, body.classCode, body.action === 'acceptClass', now);
        outcome = decided;
        if ('ok' in decided) extra = { classSync: { classCode: body.classCode, school: body.action === 'acceptClass' ? { code: state.code, name: state.name } : null } };
        break;
      }
      case 'detachClass':
        outcome = detachClass(state, token, body.classCode);
        if ('ok' in outcome) extra = { classSync: { classCode: body.classCode, school: null } };
        break;
      // Paket-Bibliothek der Schule (#1056): Lehrkräfte stellen geteilte Pakete ein oder ziehen sie zurück.
      case 'libraryAdd':
        outcome = addLibraryPack(state, token, { name: body.name, key: body.key, subject: body.subject, level: body.level, cards: body.cards }, now);
        break;
      case 'libraryRemove':
        outcome = removeLibraryPack(state, token, body.id);
        break;
      // Offene Räume des Vereins (#756)
      case 'announceRoom':
        outcome = announceOrgRoom(state, token, body.room, now);
        break;
      case 'closeRoom':
        outcome = closeOrgRoom(state, token, body.room);
        break;
      case 'dissolve':
        if (!mayDissolveOrg(state, token)) return reply(403, { error: 'Das darf nur der Betreiber.' });
        await this.ctx.storage.deleteAll();
        // Die Klassen verlieren ihre Schule (#741); der Worker sagt es ihnen.
        return reply(200, { dissolved: true, classCodes: [...Object.keys(state.classes ?? {}), ...Object.keys(state.classRequests ?? {})] });
      default:
        return reply(400, { error: 'action' });
    }
    if ('error' in outcome) {
      // Fehlversuche beim Einlösen müssen bleiben, sonst greift die Sperre nach fünf Versuchen nie (Audit SRV-A-2).
      if (body.action === 'redeem') await this.save(state);
      return reply(409, { error: outcome.error, view: orgView(state, token, now) });
    }
    await this.save(state);
    return reply(200, { view: orgView(state, token, now), ...extra });
  }

  /** Antrag einer Klasse (#741); der Worker hat geprüft, dass `token` die Klasse leitet. Antwort: Name der Schule oder Fehler. */
  async requestClass(token: string, classCode: string, className: string): Promise<{ ok: true; name: string; code: string } | { error: string }> {
    const state = await this.ctx.storage.get<OrgState>('org');
    if (!state || isOrgExpired(state, Date.now())) return { error: 'Diese Schule gibt es nicht.' };
    if (state.kind !== 'schule') return { error: 'Das ist keine Schule.' };
    const outcome = requestClass(state, token, classCode, className, Date.now());
    if ('error' in outcome) return outcome;
    await this.save(state);
    return { ok: true, name: state.name, code: state.code };
  }

  /** Darf `token` als Schulleitung diese Klasse ansehen (#742)? */
  async maySeeClass(token: string, classCode: string): Promise<boolean> {
    const state = await this.ctx.storage.get<OrgState>('org');
    return Boolean(state && !isOrgExpired(state, Date.now()) && maySeeSchoolClass(state, token, classCode));
  }

  /** Eine Klasse fällt aus Liste und Anträgen (aufgelöst oder anderswo). */
  async dropClass(classCode: string): Promise<void> {
    const state = await this.ctx.storage.get<OrgState>('org');
    if (state && dropClass(state, classCode)) await this.save(state);
  }

  /** Ist `token` Mitglied dieser (nicht gesperrten) Organisation? */
  async isMember(token: string): Promise<boolean> {
    const state = await this.ctx.storage.get<OrgState>('org');
    return Boolean(state && !isOrgExpired(state, Date.now()) && state.status === 'active' && ownEntry(state.members, token));
  }

  /** Rollen eines Geräts in dieser Organisation (für Turniere, #230); leer in gesperrten, unbekannten und für Fremde. */
  async rolesOf(token: string): Promise<string> {
    const state = await this.ctx.storage.get<OrgState>('org');
    if (!state || isOrgExpired(state, Date.now())) return 'null';
    if (state.status !== 'active') return '[]';
    return JSON.stringify(rolesOf(state, token));
  }

  /** Darf `token` als Lehrkraft das KI-Kontingent der Schule nutzen (#1055)? JSON mit Kennung und Schulname oder `null`. */
  async aiAllowance(token: string): Promise<string> {
    const state = await this.ctx.storage.get<OrgState>('org');
    if (!state || isOrgExpired(state, Date.now())) return 'null';
    return JSON.stringify(orgAiAllowance(state, token));
  }

  async exists(): Promise<boolean> {
    return (await this.ctx.storage.get('org')) !== undefined;
  }

  /** Sperrt oder gibt eine Organisation wieder frei (Betreiber der Plattform); gesperrt gelten keine Rollen und keine Einladungen. */
  async setBlocked(blocked: boolean): Promise<boolean> {
    const state = await this.ctx.storage.get<OrgState>('org');
    if (!state) return false;
    state.status = blocked ? 'blocked' : 'active';
    await this.save(state);
    return true;
  }

  /** Auflösen durch den Betreiber der Plattform (`/betreiber/org/<Code>`). */
  async operatorDelete(): Promise<boolean> {
    if (!(await this.ctx.storage.get('org'))) return false;
    await this.ctx.storage.deleteAll();
    return true;
  }

  /** Zurückspulen durch den Betreiber (`/betreiber/zuruecksetzen/…`, `rewind.ts`). */
  rewindLook(at: number): ReturnType<typeof rewindLook> {
    return rewindLook(this.ctx.storage, at);
  }

  rewindPrepare(point: RewindPoint): ReturnType<typeof rewindPrepare> {
    return rewindPrepare(this.ctx.storage, point);
  }

  async rewindRestart(): Promise<void> {
    this.ctx.abort('Zurückgespult durch den Betreiber');
  }

  /** Nach dem Zurückspulen die Löschfrist wieder stellen; `false`, wenn der Speicher leer ist. */
  async rewindSettle(): Promise<boolean> {
    const state = await this.ctx.storage.get<OrgState>('org');
    if (state) await this.ctx.storage.setAlarm(state.lastActive + ORG_TTL_MS);
    return state !== undefined;
  }

  override async alarm(): Promise<void> {
    const state = await this.ctx.storage.get<OrgState>('org');
    if (!state || isOrgExpired(state, Date.now())) {
      await this.ctx.storage.deleteAll();
      return;
    }
    await this.ctx.storage.setAlarm(state.lastActive + ORG_TTL_MS);
  }

  private async save(state: OrgState): Promise<void> {
    await this.ctx.storage.put('org', state);
    await this.ctx.storage.setAlarm(state.lastActive + ORG_TTL_MS);
  }
}

/**
 * Das Schloss eines Ausweises als eigenes Durable Object (eins je Kennung, in der EU).
 * Logik und Zähler in `packages/online/src/lock.ts`; hier nur Speicher und Frist.
 */
export class PassLock extends DurableObject<Env> {
  async exists(): Promise<boolean> {
    const record = await this.ctx.storage.get<LockRecord>('lock');
    return !!record && record.data !== '';
  }

  /**
   * Gibt es das Schloss, und welche Spielnamen-Anmeldung gilt? Fragt ein angemeldetes Gerät mit seiner Nummer (`gen`) und
   * stimmt sie, zählt das als Nutzung, damit die Anmeldung eines täglich benutzten Geräts nicht verfällt.
   */
  async status(asked: string | null): Promise<{ exists: boolean; gen?: string }> {
    const record = await this.ctx.storage.get<LockRecord>('lock');
    if (!record || record.data === '') return { exists: false };
    if (record.gen && asked === record.gen && Date.now() - record.at > 24 * 60 * 60 * 1000) await this.put({ ...record, at: Date.now() });
    return { exists: true, ...(record.gen ? { gen: record.gen } : {}) };
  }

  async act(action: string, body: unknown, pepper: string | undefined): Promise<{ status: number } & Record<string, unknown>> {
    const now = Date.now();
    const stored = (await this.ctx.storage.get<LockRecord>('lock')) ?? null;
    if (action === 'anlegen') {
      if (stored) return { status: 409, current: null };
      const made = await createLock(body, pepper, now);
      if (made.status !== 200) return made;
      await this.put(made.record);
      return { status: 200, share: made.share };
    }
    if (!stored) return { status: 404 };
    let outcome: LockOutcome;
    if (action === 'oeffnen') outcome = await openLock(stored, body, pepper, now);
    else if (action === 'speichern') outcome = await saveLock(stored, body, pepper, now);
    else if (action === 'aendern') outcome = await changeLock(stored, body, pepper, now);
    else if (action === 'zuruecksetzen') outcome = await resetLock(stored, body, pepper, now);
    else {
      outcome = await mayRemoveLock(stored, body, pepper, now);
      if (outcome.result.status === 200) {
        await this.ctx.storage.deleteAll();
        return outcome.result;
      }
    }
    // Zähler und Fristen werden auch nach Fehlversuchen gespeichert.
    if (outcome.record) await this.put(outcome.record);
    return outcome.result;
  }

  /** Löschen durch den Betreiber (`/betreiber/schloss/<Kennung>`); `false`, wenn es keines gab. */
  async operatorDelete(): Promise<boolean> {
    if (!(await this.ctx.storage.get('lock'))) return false;
    await this.ctx.storage.deleteAll();
    return true;
  }

  override async alarm(): Promise<void> {
    const stored = await this.ctx.storage.get<LockRecord>('lock');
    if (!stored || Date.now() >= lockExpiresAt(stored)) {
      await this.ctx.storage.deleteAll();
      return;
    }
    await this.ctx.storage.setAlarm(lockExpiresAt(stored));
  }

  private async put(record: LockRecord): Promise<void> {
    await this.ctx.storage.put('lock', record);
    await this.ctx.storage.setAlarm(lockExpiresAt(record));
  }
}

/** Vorgänge und Tickets der Anmeldung mit Google oder Microsoft (#154): ein kurzlebiger Wert je Objekt, nach der Frist weg. */
export class AccountFlow extends DurableObject<Env> {
  async put(value: string, ttlMs: number): Promise<void> {
    await this.ctx.storage.put('value', value);
    await this.ctx.storage.setAlarm(Date.now() + ttlMs);
  }

  /** Einmal lesen und löschen (Vorgang). */
  async take(): Promise<string | null> {
    const value = (await this.ctx.storage.get<string>('value')) ?? null;
    await this.ctx.storage.deleteAll();
    return value;
  }

  /** Lesen, ohne zu löschen (Ticket gilt für mehrere Aufrufe bis zum Ablauf). */
  async peek(): Promise<string | null> {
    return (await this.ctx.storage.get<string>('value')) ?? null;
  }

  override async alarm(): Promise<void> {
    await this.ctx.storage.deleteAll();
  }
}

/** Das Konto-Schloss (#154), ein Objekt je Kennung. Logik in `packages/online/src/account.ts`; die Ticket-Prüfung geschieht vorher im Worker. */
export class AccountLockBox extends DurableObject<Env> {
  async act(action: string, bodyText: string, pepper: string | undefined): Promise<{ status: number } & Record<string, unknown>> {
    const body = JSON.parse(bodyText) as unknown;
    const now = Date.now();
    const stored = (await this.ctx.storage.get<AccountRecord>('lock')) ?? null;
    if (action === 'status') return { status: 200, exists: !!stored && stored.data !== '', pin: stored?.authMac != null };
    if (action === 'anlegen') {
      const made = await createAccountLock(body, pepper, now);
      if (made.status !== 200) return made;
      await this.put(made.record);
      return { status: 200, share: made.share };
    }
    if (action === 'loeschen') {
      await this.ctx.storage.deleteAll();
      return { status: 200 };
    }
    if (!stored) return { status: 404 };
    const outcome = action === 'oeffnen' ? await openAccountLock(stored, body, pepper, now) : await saveAccountLock(stored, body, pepper, now);
    if (outcome.record) await this.put(outcome.record);
    return outcome.result;
  }

  override async alarm(): Promise<void> {
    const stored = await this.ctx.storage.get<AccountRecord>('lock');
    if (!stored || Date.now() >= stored.at + LOCK_TTL_MS) {
      await this.ctx.storage.deleteAll();
      return;
    }
    await this.ctx.storage.setAlarm(stored.at + LOCK_TTL_MS);
  }

  private async put(record: AccountRecord): Promise<void> {
    await this.ctx.storage.put('lock', record);
    await this.ctx.storage.setAlarm(record.at + LOCK_TTL_MS);
  }
}

/**
 * Ein Kopplungsvorgang (#732): ein Objekt je Kurzcode, in der EU, höchstens drei Minuten. Nach dem Abholen des Umschlags
 * oder dem Abbrechen ist er sofort weg. Logik in `packages/online/src/pairing.ts`.
 */
/**
 * Monatsbudget und Kontingente der Plattform-KI (#1055): ein einziges Objekt für alle, damit das Budget nie mehrfach ausgegeben wird.
 * `begin` prüft und zählt die Anfrage vorab (gegen gleichzeitige Anfragen), `finish` verbucht die Kosten, `refund` nimmt eine
 * gescheiterte Anfrage zurück. Gespeichert werden nur Zähler und Kosten, nie Inhalte.
 */
/**
 * Eingelöste Backzeit-Gutscheine: je Kennung Zeitpunkt und Hash des Quittungs-Werts, sonst nichts. Gutscheine verfallen
 * nicht, deshalb bleiben die Einträge (je erledigter Aufgabe etwa 100 Bytes).
 */
export class RedeemLedger extends DurableObject<Env> {
  /** Passangaben in den Briefkästen zählen oder löschen (`aufraeumen.ts`); Gutscheine und Verbindungen bleiben. */
  async cleanup(feature: Cleanup, apply: boolean): Promise<CleanupResult> {
    return feature === 'briefkasten-pass' ? cleanupMailboxes(this.ctx.storage, apply) : 'fehlt';
  }

  async redeem(id: string, hashedClaim: string): Promise<RedeemOutcome> {
    const key = `code:${id}`;
    const outcome = decideRedeem(await this.ctx.storage.get<RedeemEntry>(key), hashedClaim);
    if (outcome === 'ok') await this.ctx.storage.put(key, { at: Date.now(), claim: hashedClaim } satisfies RedeemEntry);
    return outcome;
  }

  /*
   * Backzeit-Briefkästen (`box:<Kennung>`, Plan Abschnitt 9): im selben Objekt wie die eingelösten Kennungen, damit
   * „noch nicht eingelöst“ ohne Wettlauf gilt. Ein täglicher Wecker löscht Briefkästen nach 13 Monaten ohne Zugriff.
   */
  private async box(id: string): Promise<MailboxState | undefined> {
    const state = await this.ctx.storage.get<MailboxState>(`box:${id}`);
    return state && !mailboxExpired(state, Date.now()) ? state : undefined;
  }

  private async saveBox(id: string, state: MailboxState): Promise<void> {
    await this.ctx.storage.put(`box:${id}`, state);
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + 24 * 60 * 60 * 1000);
  }

  private async withoutRedeemed(state: MailboxState): Promise<MailboxState> {
    const ids = state.codes.map((c) => parseRedeemCode(c)?.id).filter((id): id is string => !!id);
    const found = ids.length ? await this.ctx.storage.get<RedeemEntry>(ids.map((id) => `code:${id}`)) : new Map<string, RedeemEntry>();
    return dropRedeemed(state, (id) => found.has(`code:${id}`));
  }

  async bind(id: string, keyHash: string): Promise<'ok' | 'again' | 'bound'> {
    const state = await this.box(id);
    const outcome = decideBind(state, keyHash);
    if (outcome === 'ok') await this.saveBox(id, { ...(state ?? emptyMailbox(Date.now())), keyHash, touched: Date.now() });
    return outcome;
  }

  async deposit(id: string, code: string, codeId: string): Promise<DepositOutcome> {
    const now = Date.now();
    const before = await this.withoutRedeemed((await this.box(id)) ?? emptyMailbox(now));
    if (await this.ctx.storage.get<RedeemEntry>(`code:${codeId}`)) return { outcome: 'used', open: before.codes.length, bound: !!before.keyHash };
    const parsed = parseRedeemCode(code);
    if (!parsed) return { outcome: 'used', open: before.codes.length, bound: !!before.keyHash };
    const { outcome, state } = depositCode(before, parsed, now);
    if (outcome === 'ok') await this.saveBox(id, state);
    return { outcome, open: state.codes.length, bound: !!state.keyHash };
  }

  async collect(id: string, keyHash: string, owner = false): Promise<{ codes: string[] } | 'key' | 'none'> {
    const state = await this.box(id);
    if (!state) return 'none';
    if (!mayOpenMailbox(state, keyHash, owner)) return 'key';
    // Briefkasten aus der Rettungskarte: beim ersten Abholen den Schlüssel merken, damit `einwerfen` „verbunden“ meldet.
    const base = owner && !state.keyHash ? { ...state, keyHash } : state;
    const cleaned = await this.withoutRedeemed(base);
    const touched = touchMailbox(cleaned, Date.now());
    if (touched || cleaned !== state) await this.saveBox(id, touched ?? cleaned);
    return { codes: cleaned.codes };
  }

  /** Abholen mit offenen Loben (#1578). */
  async collectAll(id: string, keyHash: string, owner = false): Promise<{ codes: string[]; notes: MailboxNote[]; quests?: MailboxQuest[]; confirmed?: string[]; settings?: MailboxSettings } | 'key' | 'none'> {
    const got = await this.collect(id, keyHash, owner);
    if (typeof got === 'string') return got;
    const state = await this.box(id);
    return { codes: got.codes, notes: state?.notes ?? [], ...(state?.quests ? { quests: state.quests } : {}), ...(state?.confirmed ? { confirmed: state.confirmed } : {}), ...(state?.settings ? { settings: state.settings } : {}) };
  }

  /** Meldung der App: Passbild und/oder Dorfstand (#1575, #1576). */
  async report(id: string, keyHash: string, owner: boolean, report: { avatar: string | null; figure?: string | null; village: MailboxVillage | null; stand?: MailboxStand[] | null }): Promise<'ok' | 'key' | 'none'> {
    const state = await this.box(id);
    if (!state) return 'none';
    if (!mayOpenMailbox(state, keyHash, owner)) return 'key';
    const next = applyReport(state, report, Date.now());
    if (next) await this.saveBox(id, next);
    return 'ok';
  }

  /** Für Home Assistant: Passbild, offene Gutscheine, Dorfstand – ändert nichts. */
  async view(id: string): Promise<MailboxView | 'none'> {
    const state = await this.box(id);
    return state ? mailboxView(await this.withoutRedeemed(state)) : 'none';
  }

  /** Ein geprüftes Lob einwerfen; den Briefkasten gibt es danach auch, wenn noch kein Gerät verbunden ist. */
  async note(id: string, note: Omit<MailboxNote, 'at'>): Promise<'ok' | 'again' | 'full'> {
    const now = Date.now();
    const { outcome, state } = addNote((await this.box(id)) ?? emptyMailbox(now), note, now);
    if (outcome === 'ok') await this.saveBox(id, state);
    return outcome;
  }

  /** Quittierte Lobe löschen. */
  async ack(id: string, keyHash: string, owner: boolean, ids: string[], more: { quests?: string[]; confirmed?: string[] } = {}): Promise<'ok' | 'key' | 'none'> {
    const state = await this.box(id);
    if (!state) return 'none';
    if (!mayOpenMailbox(state, keyHash, owner)) return 'key';
    const next = ackQuestItems(ackNotes(state, ids) ?? state, more) ?? ackNotes(state, ids);
    if (next) await this.saveBox(id, next);
    return 'ok';
  }

  /** Ein geprüftes Quest-Angebot von zu Hause einwerfen (Q3). */
  async offer(id: string, offer: Omit<MailboxQuest, 'at'>): Promise<'ok' | 'again' | 'full'> {
    const now = Date.now();
    const { outcome, state } = addQuestOffer((await this.box(id)) ?? emptyMailbox(now), offer, now);
    if (outcome === 'ok') await this.saveBox(id, state);
    return outcome;
  }

  /** Eine geprüfte Bestätigung der Eltern einwerfen (Q3). */
  async confirm(id: string, questId: string): Promise<'ok' | 'again' | 'full'> {
    const now = Date.now();
    const { outcome, state } = addQuestConfirmation((await this.box(id)) ?? emptyMailbox(now), questId, now);
    if (outcome === 'ok') await this.saveBox(id, state);
    return outcome;
  }

  /** Den Elternschalter setzen oder aufheben (Q3); nur Neueres überschreibt. */
  async setting(id: string, name: 'erst-aufgabe', on: boolean, zeit: number): Promise<'ok' | 'again'> {
    const now = Date.now();
    const { outcome, state } = applyQuestSetting((await this.box(id)) ?? emptyMailbox(now), name, on, zeit, now);
    if (outcome === 'ok') await this.saveBox(id, state);
    return outcome;
  }

  async release(id: string, keyHash: string, owner = false): Promise<'ok' | 'key' | 'none'> {
    const state = await this.box(id);
    if (!state) return 'none';
    if (!mayOpenMailbox(state, keyHash, owner)) return 'key';
    await this.ctx.storage.delete(`box:${id}`);
    return 'ok';
  }

  /** Täglich: verwaiste Briefkästen löschen; solange noch welche da sind, morgen wieder. */
  override async alarm(): Promise<void> {
    const now = Date.now();
    const kept = await sweepStale<MailboxState>(this.ctx.storage, 'box:', (state) => mailboxExpired(state, now));
    if (kept) await this.ctx.storage.setAlarm(now + 24 * 60 * 60 * 1000);
  }
}

export class AiBudget extends DurableObject<Env> {
  private async load(): Promise<AiQuotaState> {
    return rollAiQuota(await this.ctx.storage.get<AiQuotaState>('quota'), Date.now());
  }

  async begin(json: string): Promise<AiCheck> {
    const { who, budget, reserve } = JSON.parse(json) as { who: AiWho; budget: number; reserve?: number };
    const state = await this.load();
    const check = checkAiQuota(state, who, budget);
    // Die Höchstkosten werden vorab verbucht; `finish` verrechnet sie mit den echten Kosten.
    if (check === 'ok') await this.ctx.storage.put('quota', recordAiUse(state, who, Math.max(0, reserve ?? 0)));
    return check;
  }

  async finish(json: string): Promise<void> {
    const { cost, reserve } = JSON.parse(json) as { cost: number; reserve?: number };
    const state = await this.load();
    await this.ctx.storage.put('quota', { ...state, spentMicros: Math.max(0, state.spentMicros + Math.max(0, Math.round(cost)) - Math.max(0, reserve ?? 0)) });
  }

  async refund(json: string): Promise<void> {
    const { who, reserve } = JSON.parse(json) as { who: AiWho; reserve?: number };
    const loaded = await this.load();
    const state = { ...loaded, spentMicros: Math.max(0, loaded.spentMicros - Math.max(0, reserve ?? 0)) };
    const counts = { ...(who.period === 'month' ? state.monthly : state.weekly) };
    counts[who.key] = Math.max(0, (counts[who.key] ?? 0) - 1);
    await this.ctx.storage.put('quota', who.period === 'month' ? { ...state, monthly: counts } : { ...state, weekly: counts });
  }

  async usage(json: string): Promise<string> {
    const whos = JSON.parse(json) as AiWho[];
    const state = await this.load();
    return JSON.stringify({ used: whos.map((w) => usedBy(state, w)), spent: state.spentMicros });
  }
}

/**
 * Fächer der Freunde (#1120): je Speicher ein Teil der Fächer (nach dem ersten Zeichen). Nur Kennung, Datensalat und
 * Zeitpunkt; unberührte Fächer räumt ein täglicher Wecker nach `FRIEND_KEEP_MS` weg.
 */
export class FriendBoard extends DurableObject<Env> {
  /** Abos der Freundes-Mitteilung zählen oder löschen (`aufraeumen.ts`). */
  async cleanup(feature: Cleanup, apply: boolean): Promise<CleanupResult> {
    return feature === 'freunde-mitteilung' ? cleanupRings(this.ctx.storage, apply) : 'fehlt';
  }

  async read(slots: string[]): Promise<Record<string, FriendEntry>> {
    const stored = await this.ctx.storage.get<FriendEntry>(slots.map((slot) => `fach:${slot}`));
    const out: Record<string, FriendEntry> = {};
    for (const [key, entry] of stored) out[key.slice(5)] = entry;
    return out;
  }

  /** Schreibt das Fach; ohne `mayCreate` nur, wenn es schon da ist (false: nicht geschrieben). */
  async write(slot: string, data: string, mayCreate = true): Promise<boolean> {
    if (!mayCreate && (await this.ctx.storage.get<FriendEntry>(`fach:${slot}`)) === undefined) return false;
    await this.ctx.storage.put(`fach:${slot}`, { data, at: Date.now() } satisfies FriendEntry);
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + 24 * 60 * 60 * 1000);
    return true;
  }

  async remove(slot: string): Promise<void> {
    await this.ctx.storage.delete(`fach:${slot}`);
  }

  /** Merkt sich das Abo (#2383); ohne `mayCreate` nur bei vorhandenem Eintrag (false: nicht geschrieben). */
  async ringRegister(slot: string, sub: PushSubscriptionData, mayCreate: boolean): Promise<boolean> {
    const entry = (await this.ctx.storage.get<RingEntry>(`klingel:${slot}`)) ?? null;
    if (!entry && !mayCreate) return false;
    await this.ctx.storage.put(`klingel:${slot}`, addRingSub(entry, sub, Date.now()));
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + 24 * 60 * 60 * 1000);
    return true;
  }

  async ringRemove(slot: string, endpoint: string | null): Promise<void> {
    const entry = await this.ctx.storage.get<RingEntry>(`klingel:${slot}`);
    if (entry) await this.saveRing(slot, removeRingSub(entry, endpoint));
  }

  /** Schickt die feste Mitteilung an die Abos dieser Kennung, höchstens alle `RING_LIMIT_MS`. */
  async ring(slot: string): Promise<void> {
    const sender = makePushSender(this.env);
    const stored = await this.ctx.storage.get<RingEntry>(`klingel:${slot}`);
    const claimed = sender && stored ? claimRing(stored, Date.now()) : null;
    if (!sender || !claimed) return;
    await this.ctx.storage.put(`klingel:${slot}`, claimed);
    for (const { sub } of claimed.subs) {
      const result = await sender.send(sub, pushPayload('friendInvite', '#/freunde'), { ttl: RING_TTL_S });
      if (result === 'gone') await this.ringRemove(slot, sub.endpoint);
    }
  }

  private async saveRing(slot: string, entry: RingEntry | null): Promise<void> {
    if (entry) await this.ctx.storage.put(`klingel:${slot}`, entry);
    else await this.ctx.storage.delete(`klingel:${slot}`);
  }

  override async alarm(): Promise<void> {
    const now = Date.now();
    const keptNotes = await sweepStale<FriendEntry>(this.ctx.storage, 'fach:', (entry) => isFriendEntryStale(entry, now));
    const keptRings = await sweepStale<RingEntry>(this.ctx.storage, 'klingel:', (entry) => pruneRing(entry, now) === null);
    if (keptNotes || keptRings) await this.ctx.storage.setAlarm(now + 24 * 60 * 60 * 1000);
  }
}

export class PassPairing extends DurableObject<Env> {
  private async load(): Promise<PairingState | null> {
    const state = (await this.ctx.storage.get<PairingState>('pairing')) ?? null;
    if (state && isPairingExpired(state, Date.now())) {
      await this.ctx.storage.deleteAll();
      return null;
    }
    return state;
  }

  /** 200 angelegt, 409 Code schon vergeben, 400 ungültig. */
  async create(code: string, body: unknown, token: string): Promise<number> {
    if (await this.load()) return 409;
    const result = createPairing(code, body, token, Date.now());
    if ('status' in result) return result.status;
    await this.ctx.storage.put('pairing', result.state);
    await this.ctx.storage.setAlarm(result.state.createdAt + PAIRING_TTL_MS);
    return 200;
  }

  async view(): Promise<ReturnType<typeof pairingPublic> | null> {
    const state = await this.load();
    return state ? pairingPublic(state) : null;
  }

  async act(action: string, body: unknown, token: string): Promise<{ status: number; reply?: string }> {
    const state = await this.load();
    if (!state) return { status: 404 };
    if (action === 'beitreten') {
      const result = joinPairing(state, body, token);
      if ('status' in result) return { status: result.status };
      await this.ctx.storage.put('pairing', result.state);
      return { status: 200, reply: JSON.stringify({ token }) };
    }
    if (action === 'stand') {
      const result = pairingStatus(state, body);
      if (result.done) await this.ctx.storage.deleteAll();
      return { status: result.status, ...(result.reply ? { reply: JSON.stringify(result.reply) } : {}) };
    }
    if (action === 'umschlag') {
      const result = putEnvelope(state, body);
      if ('status' in result) return { status: result.status };
      await this.ctx.storage.put('pairing', result.state);
      return { status: 200 };
    }
    if (action === 'abbrechen') {
      if (!mayCancelPairing(state, body)) return { status: 401 };
      await this.ctx.storage.deleteAll();
      return { status: 200 };
    }
    return { status: 404 };
  }

  override async alarm(): Promise<void> {
    await this.ctx.storage.deleteAll();
  }
}

/**
 * Löscht abgelaufene Einträge mit diesem Präfix seitenweise (Audit SRV-A-5: nie alles auf einmal in den Speicher laden;
 * `delete` nimmt höchstens 128 Schlüssel). Gibt zurück, ob danach noch Einträge übrig sind.
 */
async function sweepStale<T>(storage: DurableObjectStorage, prefix: string, stale: (value: T) => boolean): Promise<boolean> {
  let startAfter: string | undefined;
  let kept = false;
  for (;;) {
    const page = await storage.list<T>({ prefix, limit: 1000, ...(startAfter ? { startAfter } : {}) });
    const gone = [...page].filter(([, value]) => stale(value)).map(([key]) => key);
    for (let i = 0; i < gone.length; i += 128) await storage.delete(gone.slice(i, i + 128));
    if (page.size > gone.length) kept = true;
    if (page.size < 1000) return kept;
    startAfter = [...page.keys()].pop();
  }
}

/** Zähler der gemeinsamen Bremse (#321) für einen Absender oder alle zusammen; Logik in `packages/online/src/brake.ts`. */
export class AttemptLimiter extends DurableObject<Env> {
  private async state(kind: BrakeKind): Promise<BrakeState | null> {
    return (await this.ctx.storage.get<BrakeState>(`brake:${kind}`)) ?? null;
  }

  private async count(kind: BrakeKind, state: BrakeState | null): Promise<void> {
    const now = Date.now();
    await this.ctx.storage.put(`brake:${kind}`, brakeCount(state, now));
    // Nach einer Stunde (bei Arten mit Tagesgrenze einem Tag) ohne Zählung ist jedes Fenster abgelaufen:
    // Dann darf alles weg. Ein schon später gestellter Wecker bleibt (SRV-B-08).
    const until = now + (BRAKE_RULES[kind].perDay !== undefined ? BRAKE_DAY_MS : BRAKE_HOUR_MS);
    const current = await this.ctx.storage.getAlarm();
    if (current === null || current < until) await this.ctx.storage.setAlarm(until);
  }

  /** Sekunden bis zum Ende einer Sperre (0: frei). Ohne Angabe: Fehlversuche bei Codes. */
  async wait(kind: BrakeKind = 'code'): Promise<number> {
    return brakeWait(await this.state(kind), BRAKE_RULES[kind], Date.now());
  }

  /** Einen Fehlversuch zählen. */
  async miss(kind: BrakeKind = 'code'): Promise<void> {
    await this.count(kind, await this.state(kind));
  }

  /** Prüfen und, wenn frei, sofort zählen (Anlegen). `global`: die Grenzen für alle Absender zusammen. */
  async take(kind: BrakeKind, global: boolean): Promise<number> {
    const rule = (global ? BRAKE_GLOBAL_RULES[kind] : undefined) ?? BRAKE_RULES[kind];
    const state = await this.state(kind);
    const seconds = brakeWait(state, rule, Date.now());
    if (seconds) return seconds;
    await this.count(kind, state);
    return 0;
  }

  /** Wie `take` für den einzelnen Absender, dazu sein Stand in der laufenden Stunde (nach dem Zählen). */
  async takeCounted(kind: BrakeKind): Promise<{ wait: number; hour: number }> {
    const now = Date.now();
    const state = await this.state(kind);
    const wait = brakeWait(state, BRAKE_RULES[kind], now);
    if (wait) return { wait, hour: brakeHourCount(state, now) };
    await this.count(kind, state);
    return { wait: 0, hour: brakeHourCount(state, now) + 1 };
  }

  override async alarm(): Promise<void> {
    await this.ctx.storage.deleteAll();
  }
}

/** Nachrichten mit Einmalcodes: Fehlversuche zählen je Absender (SRV-C-6). */
const TOURNAMENT_CODE_MESSAGES: ReadonlySet<string> = new Set(['takeLeader', 'claim', 'helper']);
/** Höchstens so viele gemerkte Organisationsrollen je Turnier (SRV-B-17). */
const TOURNAMENT_ORG_CACHE_MAX = 500;

/**
 * Ein Turnier als Durable Object (in der EU): hält Stand und Stichtage, legt für jede Partie
 * einen normalen Spielraum an und schickt jede Änderung an alle offenen Turnierseiten.
 */
/**
 * Eine Serie als eigenes Durable Object (eins je Code, in der EU, #205). Die Logik steht in `packages/online/src/series-book.ts`;
 * hier nur Speicher und Frist (ein Jahr nach der letzten Aktivität).
 */
export class SeriesRoom extends DurableObject<Env> {
  private book: SeriesBook | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Spielräume, Serien und Turniere brauchen die Fragen der Quizspiele; gelesen wird hier statt beim Start.
    ladeKataloge();
    ctx.blockConcurrencyWhile(async () => {
      const record = await ctx.storage.get<SeriesRecord>('series');
      if (record) this.book = SeriesBook.restore(record, this.deps());
    });
  }

  /** Legt die Serie an; gibt einen Fehlertext zurück, `'belegt'`, wenn der Code schon vergeben ist, sonst null. */
  async create(code: string, name: string, scheme: PointScheme, token: string, org?: string): Promise<string | null> {
    if (this.book) return 'belegt';
    const book = SeriesBook.create(code, name, scheme, token, this.deps(), org);
    if (typeof book === 'string') return book;
    this.book = book;
    await this.save();
    return null;
  }

  /** Trägt die Rollen aus der Gruppe der Serie für diese Kennung ein (#231), kurz gemerkt. */
  private async loadRoles(token: string | null): Promise<void> {
    const org = this.book?.org;
    if (!this.book || !org || !token) return;
    const cached = this.roleCache.get(token);
    if (!cached || Date.now() - cached.at > 15_000) this.roleCache.set(token, { roles: await orgRolesOf(this.env, org, token), at: Date.now() });
    this.book.setOrgRoles(token, this.roleCache.get(token)!.roles);
  }

  private roleCache = new Map<string, { roles: OrgRole[]; at: number }>();

  async view(token: string | null): Promise<SeriesView | null> {
    await this.loadRoles(token);
    return this.book ? this.book.view(token) : null;
  }

  async accepts(key: string): Promise<boolean> {
    return this.book?.accepts(key) ?? false;
  }

  async report(key: string, entry: SeriesEntry): Promise<string | null> {
    if (!this.book) return 'Diese Serie gibt es nicht (mehr).';
    const error = this.book.report(key, entry);
    if (!error) await this.save();
    return error;
  }

  async manage(token: string, request: { action: string; name?: string; scheme?: PointScheme; tournament?: string }): Promise<string | null> {
    const book = this.book;
    if (!book) return 'Diese Serie gibt es nicht (mehr).';
    await this.loadRoles(token);
    let error: string | null;
    switch (request.action) {
      case 'rename':
        error = book.rename(token, request.name ?? '');
        break;
      case 'scheme':
        error = request.scheme ? book.setScheme(token, request.scheme) : 'Unbekannte Punktewertung.';
        break;
      case 'remove':
        error = book.remove(token, request.tournament ?? '');
        break;
      case 'extend':
        error = book.extend(token);
        break;
      case 'newKey':
        error = book.newKey(token);
        break;
      default:
        error = 'Unbekannte Aktion.';
    }
    if (!error) await this.save();
    return error;
  }

  /** Übergabecode für ein anderes Gerät (nur die Leitung). */
  async issueTransfer(token: string): Promise<{ code: string; expiresAt: number } | { error: string }> {
    if (!this.book) return { error: 'Diese Serie gibt es nicht (mehr).' };
    await this.loadRoles(token);
    const issued = this.book.issueTransfer(token);
    if (!('error' in issued)) await this.save();
    return issued;
  }

  async takeLeadership(token: string, code: string): Promise<string | null> {
    if (!this.book) return 'Diese Serie gibt es nicht (mehr).';
    const error = this.book.takeLeadership(token, code);
    // Auch ein falscher Code zählt als Versuch und muss gespeichert werden.
    await this.save();
    return error;
  }

  /** „Pass überall löschen“: den eigenen Namen in allen gemeldeten Turnieren ersetzen. */
  async forgetMe(token: string): Promise<number | null> {
    if (!this.book) return null;
    const count = this.book.forget(await personKey(token));
    if (count) await this.save();
    return count;
  }

  async deleteByLeader(token: string): Promise<string | null> {
    if (!this.book) return 'Diese Serie gibt es nicht (mehr).';
    await this.loadRoles(token);
    if (!this.book.mayManage(token)) return 'Das darf nur die Leitung der Serie.';
    await this.wipe();
    return null;
  }

  async operatorDelete(): Promise<boolean> {
    if (!this.book) return false;
    await this.wipe();
    return true;
  }

  override async alarm(): Promise<void> {
    const book = this.book;
    if (!book) return;
    if (Date.now() >= book.expiresAt()) return this.wipe();
    await this.ctx.storage.setAlarm(book.expiresAt());
  }

  private async wipe(): Promise<void> {
    this.book = null;
    await this.ctx.storage.deleteAll();
  }

  private async save(): Promise<void> {
    if (!this.book) return;
    await this.ctx.storage.put('series', this.book.snapshot());
    await this.ctx.storage.setAlarm(this.book.expiresAt());
  }

  private deps() {
    return { now: () => Date.now(), randomKey: () => randomLetters(8) };
  }
}

export class TournamentRoom extends DurableObject<Env> {
  private tournament: Tournament | null = null;
  /** Rollen aus der Organisation je Kennung, kurz gemerkt (#230); sie ändern sich selten, die Abfrage soll nicht jede Nachricht bremsen. */
  private orgCache = new Map<string, { roles: OrgRole[]; at: number }>();
  private lastListing: OpenRoomListing | null | undefined = undefined;
  /** Zuletzt an die Betreiber-Liste gemeldeter Eintrag (als Text); nach dem Aufwachen wird einmal neu gemeldet. */
  private lastIndexed: string | undefined = undefined;
  /** Web Push (#242): Abos, Spam-Schutz und gesendete Meldungen; liegt unter dem eigenen Schlüssel `push`, nicht im Turnier-Stand. */
  private pushState: TournamentPushState | null = null;
  private pushSenderCache: PushSender | null = null;
  /** Ratenbegrenzung je Verbindung (SRV-B-17); nur im Speicher, beim Aufwachen frisch. */
  private budgets = new WeakMap<WebSocket, { budget: MessageBudget; warnedAt: number }>();
  /** Partien, deren Spielraum gerade angelegt wird (SRV-C-8): Während des Aufrufs kann schon die nächste Nachricht kommen. */
  private creatingRooms = new Set<string>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Spielräume, Serien und Turniere brauchen die Fragen der Quizspiele; gelesen wird hier statt beim Start.
    ladeKataloge();
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => {
      const snapshot = await ctx.storage.get<StoredTournamentSnapshot>('tournament');
      if (snapshot) this.tournament = Tournament.restore(snapshot, this.deps());
    });
  }

  async create(code: string, settings: TournamentSettings, leader: { token: string; name: string }, fields = 0, points?: PointRules, entrants: string[] = [], seed?: string): Promise<boolean> {
    if (this.tournament) return false;
    // Ein Turnier, das ohne Netz geleitet wurde, bringt seinen Startwert der Auslosung mit, damit die Wiedergabe dieselbe Auslosung ergibt.
    this.tournament = Tournament.create(code, seed ?? randomSeed(), settings, leader, this.deps(), fields, points);
    // Folgephase vor Ort: Die Teilnehmer der vorigen Phase stehen schon in der Reihenfolge der Setzliste auf der Liste.
    if (entrants.length > 0) this.tournament.addEntrants(leader.token, entrants);
    await this.changed();
    return true;
  }

  async exists(): Promise<boolean> {
    return this.tournament !== null;
  }

  async reportMatch(match: string, room: string, report: RoomReport): Promise<void> {
    if (this.tournament?.report(match, room, report)) await this.changed();
  }

  override async fetch(request: Request): Promise<Response> {
    if (!this.tournament) return new Response('Dieses Turnier gibt es nicht (mehr).', { status: 404 });
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair) as [WebSocket, WebSocket];
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ token: null, sender: senderOf(request) } satisfies TournamentAttachment);
    return new Response(null, { status: 101, webSocket: client });
  }

  /** Ratenbegrenzung je Verbindung (SRV-B-17): verwirft zu schnelle Nachrichten, meldet es höchstens einmal je Sekunde. */
  private withinBudget(ws: WebSocket): boolean {
    const now = Date.now();
    let entry = this.budgets.get(ws);
    if (!entry) this.budgets.set(ws, (entry = { budget: new MessageBudget(now), warnedAt: 0 }));
    if (entry.budget.take(now)) return true;
    if (now - entry.warnedAt >= 1000) {
      entry.warnedAt = now;
      this.sendTo(ws, { type: 'error', message: 'Zu viele Nachrichten – bitte langsamer.' });
    }
    return false;
  }

  /** Holt die Rollen aus der Organisation des Turniers für diese Kennungen (höchstens alle 15 Sekunden je Kennung). */
  private async loadOrgRoles(tokens: readonly (string | null | undefined)[]): Promise<void> {
    const t = this.tournament;
    const org = t?.snapshot().settings.org;
    if (!t || !org) return;
    const now = Date.now();
    for (const token of new Set(tokens)) {
      if (!token) continue;
      const cached = this.orgCache.get(token);
      if (!cached || now - cached.at > 15_000) {
        const roles = await orgRolesOf(this.env, org, token);
        // Nicht unbegrenzt wachsen (SRV-B-17): Jede neue Kennung im hello landet hier.
        if (this.orgCache.size >= TOURNAMENT_ORG_CACHE_MAX) this.orgCache.clear();
        this.orgCache.set(token, { roles, at: now });
      }
      t.setOrgRoles(token, this.orgCache.get(token)!.roles);
    }
  }

  override async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    const t = this.tournament;
    if (!t || typeof raw !== 'string') return;
    if (!this.withinBudget(ws)) return;
    const message = parseTournamentMessage(raw, { allowLocal: allowLocalPush(this.env) });
    if (!message) return this.sendTo(ws, { type: 'error', message: 'Unbekannte Nachricht.' });
    if (message.type === 'hello') {
      await this.loadOrgRoles([message.token]);
      ws.serializeAttachment(tournamentHelloAttachment(ws.deserializeAttachment(), message));
      await this.sendPushState(ws, message.token);
      if (t.greet(message.token, message.name, message.avatar)) return this.changed();
      // Ältere Turniere erscheinen so in der Betreiber-Liste, sobald jemand sie öffnet.
      await this.syncIndex(t);
      return this.sendView(ws);
    }
    const { token, name, avatar } = ws.deserializeAttachment() as TournamentAttachment;
    if (!token) return this.sendTo(ws, { type: 'error', message: 'Erst anmelden.' });
    await this.loadOrgRoles([token]);
    if (message.type === 'attachSeries' || message.type === 'detachSeries') return this.handleSeries(ws, t, token, message);
    if (message.type === 'pushSubscribe' || message.type === 'pushUnsubscribe') return this.handlePush(ws, t, token, message);
    // „Pass überall löschen“: Abo und Merker gehen mit, auch wenn Web Push gerade nicht eingerichtet ist.
    if (message.type === 'forgetMe') {
      forgetTournamentPush(await this.loadPush(), token);
      await this.savePush();
      this.orgCache.delete(token);
      ws.serializeAttachment({ ...(ws.deserializeAttachment() as TournamentAttachment), name: DELETED_PASS_NAME, avatar: DELETED_PASS_AVATAR });
    }
    // Einmalcodes (Übergabe, Gerätewechsel, Helfer): Fehlversuche zählen je Absender (SRV-C-6).
    const sender = (ws.deserializeAttachment() as TournamentAttachment).sender;
    const withCode = TOURNAMENT_CODE_MESSAGES.has(message.type) && sender !== undefined;
    if (withCode) {
      const wait = memoWait('code', sender) || (await attemptStub(this.env, sender).wait('code'));
      if (wait) {
        memoBlock('code', sender, wait);
        return this.sendTo(ws, { type: 'error', message: 'Zu viele Versuche von diesem Anschluss. Bitte etwas warten und dann noch einmal versuchen.' });
      }
    }
    const result = applyTournamentMessage(t, { token, name: name ?? '', avatar: avatar ?? '' }, message);
    if (result.kind === 'delete') return this.deleteTournament(t);
    if (result.kind === 'error') {
      if (withCode) await attemptStub(this.env, sender).miss('code');
      // Der Zähler der Übergabe steht im Turnierstand; ohne Speichern begänne er nach dem Schlafen von vorn.
      if (message.type === 'takeLeader') await this.ctx.storage.put('tournament', t.snapshot());
      return this.sendTo(ws, { type: 'error', message: result.message });
    }
    if (result.claim) this.sendTo(ws, { type: 'claimCode', player: result.claim.player, code: result.claim.code });
    if (result.leaderCode) this.sendTo(ws, { type: 'leaderCode', code: result.leaderCode.code, expiresAt: result.leaderCode.expiresAt });
    await this.changed();
  }

  override async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    try {
      ws.close(code === 1005 ? 1000 : code, 'Tschüss');
    } catch {
      // Schon zu.
    }
  }

  // -------------------------------------------------------------------------
  // Web Push (#242)

  private pushConfigured(): boolean {
    return hintsConfigured(this.env);
  }

  private pushSender(): PushSender | null {
    this.pushSenderCache ??= makeHintSender(this.env);
    return this.pushSenderCache;
  }

  private async loadPush(): Promise<TournamentPushState> {
    this.pushState ??= pushStateFromJSON(await this.ctx.storage.get('push'), { allowLocal: allowLocalPush(this.env) });
    return this.pushState;
  }

  private async savePush(): Promise<void> {
    if (this.pushState) await this.ctx.storage.put('push', pushStateToJSON(this.pushState));
  }

  /** Sagt dem Gerät, ob für es Hinweise eingeschaltet sind; die Abo-Daten selbst gehen nie an jemanden. */
  private async sendPushState(ws: WebSocket, token: string): Promise<void> {
    if (!this.pushConfigured()) return;
    this.sendTo(ws, { type: 'pushState', enabled: (await this.loadPush()).book.has(token) });
  }

  private async handlePush(ws: WebSocket, t: Tournament, token: string, message: { type: 'pushSubscribe'; subscription: PushSubscriptionData } | { type: 'pushUnsubscribe' }): Promise<void> {
    if (!this.pushConfigured()) return this.sendTo(ws, { type: 'error', message: 'Hinweise aufs Gerät sind hier nicht eingerichtet.' });
    const state = await this.loadPush();
    if (message.type === 'pushUnsubscribe') {
      state.book.remove(token);
      await this.savePush();
      return this.sendTo(ws, { type: 'pushState', enabled: false });
    }
    const snapshot = t.snapshot();
    if (!snapshot.players.some((p) => ownsToken(p, token))) return this.sendTo(ws, { type: 'error', message: 'Hinweise gibt es nur für Teilnehmer.' });
    if (!state.book.set(token, message.subscription, Date.now())) return this.sendTo(ws, { type: 'error', message: 'Es gibt schon zu viele Hinweis-Abos.' });
    // Wer sich erst jetzt anmeldet, bekommt nichts über Vergangenes.
    claimSilently(snapshot, state, token, Date.now());
    await this.savePush();
    this.sendTo(ws, { type: 'pushState', enabled: true });
    await this.ctx.storage.setAlarm(Math.max(Math.min(t.nextWakeup(), nextPushWakeup(snapshot, Date.now()) ?? Infinity), Date.now() + 1000));
  }

  /** Versand im Hintergrund: Der Turnierablauf wartet nie darauf, Fehler halten ihn nicht auf. */
  private async deliverPush(t: Tournament): Promise<void> {
    const sender = this.pushSender();
    if (!sender) return;
    const state = await this.loadPush();
    if (state.book.size === 0) return;
    try {
      const result = await runTournamentPush(t.snapshot(), state, sender, Date.now(), { persist: () => this.savePush() });
      if (result.more) {
        const soon = Date.now() + 10_000;
        const current = await this.ctx.storage.getAlarm();
        if (current === null || current > soon) await this.ctx.storage.setAlarm(soon);
      }
    } catch (err) {
      console.error('Web Push fehlgeschlagen:', err instanceof Error ? err.name : 'Fehler');
    }
  }

  /** Serie zuordnen oder lösen (#205): Der Zuordnungscode wird beim Serien-Objekt geprüft. */
  private async handleSeries(ws: WebSocket, t: Tournament, token: string, message: { type: 'attachSeries'; link: string } | { type: 'detachSeries' }): Promise<void> {
    if (message.type === 'detachSeries') {
      const error = t.detachSeries(token);
      if (error) return this.sendTo(ws, { type: 'error', message: error });
      return this.changed();
    }
    if (!t.mayDelete(token)) return this.sendTo(ws, { type: 'error', message: 'Das Turnier einer Serie zuordnen kann nur die Hauptleitung.' });
    const link = parseSeriesLink(message.link);
    if (!link) return this.sendTo(ws, { type: 'error', message: 'Bitte den Zuordnungscode der Serie eingeben (zweimal acht Zeichen).' });
    let accepted = false;
    try {
      accepted = await seriesStub(this.env, link.code).accepts(link.key);
    } catch (err) {
      console.error('Serie nicht erreichbar:', err);
    }
    if (!accepted) return this.sendTo(ws, { type: 'error', message: 'Diese Serie gibt es nicht, oder der Zuordnungscode passt nicht.' });
    t.attachSeries(token, link.code, link.key);
    return this.changed();
  }

  /** Nächster Versuch, die Serie zu erreichen (SRV-C-10); null, wenn keiner ansteht. */
  private seriesRetryAt: number | null = null;

  /**
   * Meldet ein beendetes Turnier an seine Serie. `true`: Der Stand hat sich geändert (gemeldet, abgelehnt oder
   * Fehlversuch gezählt). Bei Fehlern versucht es der Wecker mit wachsendem Abstand erneut (`seriesRetryAt`, SRV-C-10).
   */
  private async reportSeries(t: Tournament): Promise<boolean> {
    this.seriesRetryAt = null;
    const link = t.seriesLink();
    if (!link || !t.seriesDue()) return false;
    const source = t.seriesSource();
    if (!source) return false;
    try {
      const players = await Promise.all(source.entry.players.map(async (p) => ({ ...p, ...(source.tokens[p.id] ? { key: await personKey(source.tokens[p.id]!) } : {}) })));
      const error = await seriesStub(this.env, link.code).report(link.key, { ...source.entry, players });
      if (error) console.error('Serie hat das Ergebnis nicht angenommen:', error);
      // Eine abgelehnte Meldung (Serie weg, Schlüssel erneuert) wird nicht endlos wiederholt.
      t.markSeriesReported();
      return true;
    } catch (err) {
      console.error('Serie nicht erreichbar:', err);
      const delay = t.seriesFailed();
      if (delay !== null) this.seriesRetryAt = Date.now() + delay;
      return true;
    }
  }

  /** Löschen durch den Betreiber (`/betreiber/turnier/<Code>`). */
  async operatorDelete(): Promise<boolean> {
    const t = this.tournament;
    if (!t) return false;
    await this.deleteTournament(t, 'Vom Betreiber gelöscht');
    return true;
  }

  /** Löscht das Turnier samt Eintrag in „Offene Runden“; alle Verbindungen erfahren es. */
  private async deleteTournament(t: Tournament, reason = 'Turnier gelöscht'): Promise<void> {
    this.tournament = null;
    this.pushState = null;
    await registryStub(this.env).removeRoom(t.snapshot().code).catch(() => undefined);
    await registryStub(this.env).unindexTournament(t.snapshot().code).catch(() => undefined);
    await this.ctx.storage.deleteAll();
    for (const ws of this.ctx.getWebSockets()) {
      if (reason === 'Turnier gelöscht') this.sendTo(ws, { type: 'deleted' });
      ws.close(1000, reason);
    }
  }

  override async alarm(): Promise<void> {
    const t = this.tournament;
    if (!t) return;
    if (Date.now() >= t.expiresAt()) return this.deleteTournament(t, 'Turnier beendet');
    // Nur speichern und rundsenden, wenn sich etwas geändert hat (SRV-C-5); Wecker, Hinweise und Verzeichnis laufen immer.
    await this.changed(t.tick());
  }

  /**
   * Räume anlegen, speichern, Wecker stellen, allen den neuen Stand schicken. Mit `dirty = false` (Wecker ohne
   * Änderung) wird nur gespeichert und rundgesendet, wenn hier ein Raum angelegt oder die Serie bedient wurde.
   */
  private async changed(dirty = true): Promise<void> {
    const t = this.tournament;
    if (!t) return;
    let retry = false;
    for (const request of t.pendingRooms()) {
      if (this.creatingRooms.has(request.match)) continue;
      this.creatingRooms.add(request.match);
      try {
        const code = await this.createMatchRoom({ tournament: t.snapshot().code, match: request.match, gameId: request.gameId, time: request.time, options: request.options, tokens: request.tokens, label: request.label, ...(request.privateTournament ? { privateTournament: true as const } : {}), ...(request.bestOf ? { bestOf: request.bestOf } : {}), ...(request.teams ? { teams: request.teams } : {}) });
        if (code) {
          t.roomCreated(request.match, code);
          dirty = true;
        } else retry = true;
      } finally {
        this.creatingRooms.delete(request.match);
      }
    }
    if (await this.reportSeries(t)) dirty = true;
    if (dirty) await this.ctx.storage.put('tournament', t.snapshot());
    let wake = retry ? Date.now() + 30_000 : t.nextWakeup();
    if (this.seriesRetryAt !== null) wake = Math.min(wake, this.seriesRetryAt);
    if (this.pushConfigured() && (await this.loadPush()).book.size > 0) {
      // Erinnerung an die Frist (#242): der Wecker muss auch dann klingeln, wenn sonst nichts ansteht.
      wake = Math.min(wake, nextPushWakeup(t.snapshot(), Date.now()) ?? Infinity);
      this.ctx.waitUntil(this.deliverPush(t));
    }
    await this.ctx.storage.setAlarm(Math.max(wake, Date.now() + 1000));
    if (dirty) {
      await this.loadOrgRoles(this.ctx.getWebSockets().map((ws) => (ws.deserializeAttachment() as TournamentAttachment).token));
      for (const ws of this.ctx.getWebSockets()) this.sendView(ws);
    }
    await this.syncRegistry(t);
  }

  /** Schreibt das Turnier in „Offene Runden“ aus (oder nimmt es heraus) – nur bei sichtbarer Änderung. */
  /** Meldet das Turnier der Betreiber-Liste, wenn sich dort etwas ändert. */
  private async syncIndex(t: Tournament): Promise<void> {
    const entry = t.operatorEntry();
    const text = JSON.stringify(entry);
    if (text === this.lastIndexed) return;
    try {
      await registryStub(this.env).indexTournament(entry);
      this.lastIndexed = text;
    } catch (err) {
      console.error('LobbyRegistry sync failed (Betreiber-Liste):', err);
    }
  }

  private async syncRegistry(t: Tournament): Promise<void> {
    await this.syncIndex(t);
    const listing = t.publicListing();
    if (!listingNeedsSync(this.lastListing, listing)) return;
    const previous = this.lastListing;
    this.lastListing = listing;
    try {
      const reg = registryStub(this.env);
      if (listing) await reg.updateRoom(listing);
      else await reg.removeRoom(t.snapshot().code);
    } catch (err) {
      this.lastListing = previous;
      console.error('LobbyRegistry sync failed (Turnier):', err);
    }
  }

  private async createMatchRoom(config: MatchRoomConfig): Promise<string | null> {
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = randomRoomCode(randomInt);
      if (isReservedRoomCode(code)) continue;
      try {
        if (await roomStub(this.env, code).createMatch(code, config)) return code;
      } catch (err) {
        console.error('Spielraum nicht angelegt:', err);
      }
    }
    return null;
  }

  private sendView(ws: WebSocket): void {
    const t = this.tournament;
    if (!t) return;
    const token = (ws.deserializeAttachment() as TournamentAttachment).token;
    if (!token) return;
    this.sendTo(ws, t.maySee(token) ? { type: 'tournament', view: t.view(token) } : { type: 'closed', name: t.name });
  }

  private sendTo(ws: WebSocket, message: TournamentServerMessage): void {
    try {
      ws.send(JSON.stringify(message));
    } catch {
      // Verbindung schon weg.
    }
  }

  private deps() {
    return { now: () => Date.now(), randomClaim: () => randomLetters(8), ruleVersion: (gameId: string) => gamesById.get(gameId)?.info.ruleVersion };
  }
}
