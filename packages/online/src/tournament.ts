import type { SeriesEntry } from './series-book';
import { OPEN_ROOM_REFRESH_MS } from './lobby';
import { AVATARS } from './avatars';
import { cleanAvatar, cleanName, DELETED_PASS_AVATAR, DELETED_PASS_NAME } from './names';
import { can } from './capabilities';
import { orgCapabilities, type OrgRole } from './org-roles';
import type { OpenRoomListing } from './protocol';
import { FORMATS, placementRanking, type FormatContext, type TournamentFormatRules } from './tournament/formats';
import { upgradeSnapshot, type StoredTournamentSnapshot } from './tournament/migrate';
import { SCHEDULE_MAX_MINUTES, assignFields, isLocal, outcomeFromEntry, plannedStarts, type ResultEntry } from './tournament/local-play';
import type { PointRules } from './tournament/protocol';
import { deadlineOutcome, dueAt, roomRequest, setReady, sideOfSeat, type MatchRoomRequest, type RoomReport } from './tournament/online-play';
import { TABLE_SIZE_MAX, TABLE_SIZE_MIN, autoStartTables, decideTable, isTables, rerank, setTableReady, tableDeadlinePlaces, tableRoomRequest, tableSizes, tableStandings, validPlaces, placesFromScores } from './tournament/table-rounds';
import { chooseDisciplines, hasDisciplines, matchGame, needsPick, pickGame, setWishes, wishCounts } from './tournament/disciplines';
import { bestOfStage, checkSeriesScore } from './tournament/best-of';
import { autoStart, completedStages, isEvening, isHeld, roundInProgress, scoredView, startStage, startableStage, timeIsUp } from './tournament/evening';
import { seededShuffle } from './tournament/pairing';
import { formTeams, isTeamed, ownsToken } from './tournament/teams';
import { isLives, livesRows } from './tournament/lives';
import { dypRows, isDyp } from './tournament/dyp';
import { lateJoinPossible, seatLatePlayer, supportsLateJoin } from './tournament/late-join';
import { defaultScoring, standings } from './tournament/scoring';
import {
  DAY_MS,
  ENTRANT_NAME_LENGTH,
  HELPER_MAX_DEVICES,
  TOURNAMENT_MAX_HELPERS,
  type HelperRole,
  type TournamentSchedule,
  type TournamentHelper,
  LEAGUE_KEEP_MS,
  TOURNAMENT_MAX_FIELDS,
  LEADER_TRANSFER_ATTEMPTS,
  LEADER_TRANSFER_MS,
  LEAGUE_ONLINE_MAX_PLAYERS,
  TOURNAMENT_MAX_PLAYERS,
  TOURNAMENT_IDLE_MS,
  TOURNAMENT_KEEP_MS,
  TOURNAMENT_LISTING_IDLE_MS,
  type MatchOutcome,
  type MatchScore,
  type MatchSide,
  type MatchSlot,
  type MatchStatus,
  type SlotSource,
  type StandingRow,
  type TableGame,
  type TournamentMatch,
  type TournamentPhase,
  type TournamentPlayer,
  type TournamentSettings,
  type TournamentSnapshot,
  type TournamentView,
  type TournamentOperatorEntry,
} from './tournament/types';

export * from './tournament/types';
export * from './tournament/pairing';
export * from './tournament/scoring';
export * from './tournament/formats';
export * from './tournament/online-play';
export * from './tournament/local-play';
export * from './tournament/evening';
export * from './tournament/disciplines';
export * from './tournament/table-rounds';
export * from './tournament/best-of';
export * from './tournament/teams';
export * from './tournament/lives';
export * from './tournament/dyp';
export * from './tournament/late-join';
export * from './tournament/dispatch';
export * from './tournament/migrate';
export * from './tournament/protocol';

/**
 * Turniere (W-053) ohne Anbieterbindung: Einschreibung, Auslosung, Tabellen, Baum und
 * Stichtage. Der Cloudflare-Adapter hält ein `Tournament` in einem Durable Object, legt
 * für jede Partie einen normalen Spielraum an und meldet das Ergebnis zurück.
 *
 * Aufgeteilt (W-058 Stufe 0): Formen in `tournament/formats.ts`, Wertung in `scoring.ts`,
 * Austragung online in `online-play.ts`, vor Ort in `local-play.ts` (Stufe 1); diese Klasse hält Zustand, Rollen, Fristen und Sichten.
 */

export interface TournamentDeps {
  now(): number;
  /** Zufallscode für die Neuausstellung durch die Leitung. */
  randomClaim(): string;
  /** Der veröffentlichte Regelstand eines Spiels. */
  ruleVersion?(gameId: string): number | undefined;
}

/**
 * Nach dem Ende lassen sich nur fertige Ergebnisse berichtigen (SRV-C-7): Nach einem vorzeitigen Ende zählen
 * offene Partien nicht mehr (#1643), sie werden auch nicht mehr entschieden.
 */
/** Meldung an die Serie (SRV-C-10): erster Wiederholversuch nach 30 s, dann doppelt so lange, höchstens 1 h, 12 Versuche. */
export const SERIES_RETRY_MS = 30_000;
export const SERIES_RETRY_MAX_MS = 60 * 60 * 1000;
export const SERIES_REPORT_ATTEMPTS = 12;

/** Höchstens so viele entfernte Kennungen merkt sich ein Turnier (SRV-C-3). */
const TOURNAMENT_REMOVED_MAX = 200;

const TOURNAMENT_OVER = 'Das Turnier ist beendet; offene Partien werden nicht mehr entschieden.';

/** Die Einstellungen ohne den Code der Organisation. */
function withoutOrg(settings: TournamentSettings): TournamentSettings {
  if (settings.org === undefined) return settings;
  const { org: _org, ...rest } = settings;
  return rest;
}

export class Tournament {
  private constructor(
    private s: TournamentSnapshot,
    private deps: TournamentDeps,
  ) {}

  static create(code: string, seed: string, settings: TournamentSettings, leader: { token: string; name: string }, deps: TournamentDeps, fields = 0, points?: PointRules): Tournament {
    const now = deps.now();
    const local = settings.mode === 'local';
    // Mit Spielstand: vor Ort Tore/Sätze/Punkte, sonst bei „Best of N“ die gewonnenen Partien.
    const withScore = (local && settings.result !== undefined && settings.result !== 'winner') || (settings.bestOf ?? 1) > 1 || (settings.bestOfKo ?? 1) > 1 || Object.keys(settings.bestOfGames ?? {}).length > 0;
    return new Tournament(
      {
        version: 2,
        code,
        seed,
        settings,
        scoring: { ...defaultScoring(settings.format, withScore), ...(local && points ? points : {}) },
        leaderToken: leader.token,
        leaderName: cleanName(leader.name) ?? 'Leitung',
        phase: 'signup',
        players: [],
        nextPlayer: 1,
        groups: [],
        stages: [],
        matches: [],
        claims: {},
        createdAt: now,
        lastActivity: now,
        progressAt: now,
        finishedAt: null,
        ...(local ? { fields: Math.max(0, Math.min(TOURNAMENT_MAX_FIELDS, Math.floor(fields))) } : {}),
      },
      deps,
    );
  }

  /** Stellt ein gespeichertes Turnier wieder her; ältere Schnappschüsse werden dabei umgeschrieben. */
  static restore(snapshot: StoredTournamentSnapshot, deps: TournamentDeps): Tournament {
    return new Tournament(upgradeSnapshot(snapshot), deps);
  }

  /** Die Form dieses Turniers. */
  private get format(): TournamentFormatRules {
    return FORMATS[this.s.settings.format];
  }

  /** Was die Formen vom Turnier sehen dürfen. */
  private get ctx(): FormatContext {
    return {
      s: this.s,
      now: () => this.deps.now(),
      newMatch: (id, stage, group, slots, status) => this.newMatch(id, stage, group, slots, status),
      match: (id) => this.match(id),
      groupTable: (group) => this.groupTable(group),
      groupSettled: (group) => this.groupSettled(group),
      overallTable: () => this.overallTable(),
      isWithdrawn: (id) => this.isWithdrawn(id),
    };
  }

  snapshot(): TournamentSnapshot {
    return this.s;
  }

  get phase(): TournamentPhase {
    return this.s.phase;
  }

  get name(): string {
    return this.s.settings.name;
  }

  /**
   * Darf diese Kennung die Turnierseite sehen? Online in der Einschreibung jeder mit dem Link;
   * vor Ort nur die Leitung, mit Zuschaulink jeder.
   */
  maySee(token: string): boolean {
    if (this.orgCan(token, 'print') || this.orgCan(token, 'enterResult') || this.orgCan(token, 'entrants') || this.orgCan(token, 'checkin')) return true;
    if (isLocal(this.s)) return this.s.settings.spectators === true || this.isLeader(token) || this.helperOf(token) !== undefined;
    // Solange man noch einsteigen kann, ist die Seite wie bei der Einschreibung für jeden mit dem Link offen.
    return this.s.phase === 'signup' || this.lateJoinOpen() || this.isMember(token);
  }

  /** Gehört dieses Gerät zum Turnier (Leitung, Teilnehmer, wartende Anfrage)? */
  private isMember(token: string): boolean {
    return token === this.s.leaderToken || this.playerByToken(token) !== undefined || this.lateRequest(token) !== undefined;
  }

  private lateRequest(token: string): TournamentPlayer | undefined {
    return token ? this.s.lateRequests?.find((p) => p.token === token) : undefined;
  }

  private lateJoinOpen(): boolean {
    return this.s.settings.lateJoin === true && lateJoinPossible(this.s, this.deps.now());
  }

  /** Späteinstieg ein- oder ausschalten (Leitung), auch während das Turnier läuft. */
  setLateJoin(token: string, on: boolean): string | null {
    if (!this.isLeader(token)) return 'Das darf nur die Leitung.';
    if (this.s.phase === 'finished') return 'Das Turnier ist beendet.';
    if (!supportsLateJoin(this.s.settings)) return 'Späteinstieg gibt es nur im Schweizer System, im Bundesliga-Modus und am Spieleabend.';
    if (on) this.s.settings.lateJoin = true;
    else {
      delete this.s.settings.lateJoin;
      delete this.s.lateRequests;
    }
    this.touch();
    return null;
  }

  /** Nimmt einen Nachzügler auf und setzt seine Partien an. */
  private admitLate(player: TournamentPlayer): void {
    this.s.players.push({ ...player, late: true });
    seatLatePlayer(this.ctx, player.id);
    this.settle();
  }

  /**
   * Übergabe der Hauptleitung (#203): Die Hauptleitung erzeugt einen Einmalcode, mit dem ein anderes Gerät die
   * Hauptleitung übernimmt. Der Code gilt einen Tag, ein neuer ersetzt den alten.
   */
  issueLeaderTransfer(token: string): { code: string; expiresAt: number } | { error: string } {
    if (!this.mayDelete(token)) return { error: 'Die Leitung übergeben kann nur die Hauptleitung.' };
    const code = this.deps.randomClaim().toUpperCase();
    const expiresAt = this.deps.now() + LEADER_TRANSFER_MS;
    this.s.leaderTransfer = { code, expiresAt, attempts: 0 };
    this.touch();
    return { code, expiresAt };
  }

  /** Dieses Gerät übernimmt die Hauptleitung mit dem Einmalcode; das bisherige Gerät ist danach keine Leitung mehr. */
  takeLeadership(token: string, name: string, code: string): string | null {
    const transfer = this.s.leaderTransfer;
    if (!token) return 'Dieses Gerät kann die Leitung nicht übernehmen.';
    if (!transfer) return 'Es liegt keine Übergabe vor.';
    if (this.deps.now() >= transfer.expiresAt) {
      delete this.s.leaderTransfer;
      return 'Der Übergabecode ist abgelaufen. Die Leitung erzeugt einen neuen.';
    }
    if (token === this.s.leaderToken) return 'Dieses Gerät ist schon die Leitung.';
    if (code.trim().toUpperCase() !== transfer.code) {
      transfer.attempts++;
      if (transfer.attempts >= LEADER_TRANSFER_ATTEMPTS) delete this.s.leaderTransfer;
      return 'Dieser Übergabecode passt nicht.';
    }
    this.s.leaderToken = token;
    this.s.leaderName = cleanName(name) ?? this.s.leaderName;
    // Wer als Helfer eingetragen war, ist jetzt Hauptleitung.
    for (const helper of this.s.helpers ?? []) helper.tokens = helper.tokens.filter((t) => t !== token);
    delete this.s.leaderTransfer;
    this.touch();
    return null;
  }

  // ---------------------------------------------------------------------------
  // Serie (#205)

  /** Ordnet das Turnier einer Serie zu. Ob der Schlüssel stimmt, prüft vorher der Server beim Serien-Objekt. */
  attachSeries(token: string, code: string, key: string): string | null {
    if (!this.mayDelete(token)) return 'Das Turnier einer Serie zuordnen kann nur die Hauptleitung.';
    this.s.series = { code, key };
    this.touch();
    return null;
  }

  detachSeries(token: string): string | null {
    if (!this.mayDelete(token)) return 'Das Turnier aus einer Serie lösen kann nur die Hauptleitung.';
    delete this.s.series;
    this.touch();
    return null;
  }

  seriesLink(): { code: string; key: string; reportedAt?: number } | null {
    return this.s.series ?? null;
  }

  /** Ist das Turnier beendet und sein Ergebnis noch nicht an die Serie gemeldet? */
  seriesDue(): boolean {
    return !!this.s.series && this.s.phase === 'finished' && this.s.series.reportedAt === undefined;
  }

  markSeriesReported(): void {
    if (this.s.series) {
      this.s.series.reportedAt = this.deps.now();
      delete this.s.series.failures;
    }
  }

  /**
   * Die Serie war nicht erreichbar (SRV-C-10): Wartezeit bis zum nächsten Versuch, wachsend von 30 Sekunden
   * bis zu einer Stunde; nach `SERIES_REPORT_ATTEMPTS` Fehlschlägen gibt das Turnier auf (null).
   */
  seriesFailed(): number | null {
    const series = this.s.series;
    if (!series) return null;
    series.failures = (series.failures ?? 0) + 1;
    if (series.failures >= SERIES_REPORT_ATTEMPTS) {
      this.markSeriesReported();
      return null;
    }
    return Math.min(SERIES_RETRY_MAX_MS, SERIES_RETRY_MS * 2 ** (series.failures - 1));
  }

  /** Nach einer Berichtigung im beendeten Turnier meldet es sein Ergebnis neu; die Serie ersetzt den Eintrag (SRV-C-7). */
  private reportSeriesAgain(): void {
    if (this.s.phase === 'finished' && this.s.series?.reportedAt !== undefined) delete this.s.series.reportedAt;
  }

  /** Das Ergebnis für die Serie; die Kennungen der Teilnehmer gibt es getrennt, der Server macht daraus die Kurzform `key`. */
  seriesSource(): { entry: SeriesEntry; tokens: Record<string, string> } | null {
    const s = this.s;
    if (s.phase !== 'finished') return null;
    const singles = s.players.filter((p) => !p.pending);
    return {
      entry: {
        code: s.code,
        name: s.settings.name,
        at: s.finishedAt ?? this.deps.now(),
        players: singles.map((p) => ({ id: p.id, name: p.name, ...(p.pair ? { pair: true } : {}) })),
        matches: s.matches.map((m) => ({ stage: m.stage, id: m.id, slots: m.slots.map((slot) => ({ player: slot.player })), outcome: m.outcome ? { winner: m.outcome.winner ?? null, draw: m.outcome.draw === true, ...(m.outcome.bye ? { bye: true } : {}) } : null })),
        ranking: this.ranking(),
        ...(this.rankingTies() ? { ties: this.rankingTies()! } : {}),
      },
      tokens: Object.fromEntries(singles.filter((p) => !p.pair && !p.members && p.token).map((p) => [p.id, p.token])),
    };
  }

  /** Löschen darf nur, wer das Turnier angelegt hat – nicht Mitleitung oder Helfer. */
  mayDelete(token: string): boolean {
    return token !== '' && (token === this.s.leaderToken || this.orgCan(token, 'deleteTournament'));
  }

  /** Leitung oder Mitleitung. */
  isLeader(token: string): boolean {
    // Nach „Pass überall löschen“ ist die Kennung der Leitung eines beendeten Turniers leer.
    if (token === '') return false;
    return token === this.s.leaderToken || this.helperOf(token)?.role === 'coleader' || this.orgCan(token, 'tools');
  }

  /**
   * Rollen aus der Organisation des Turniers (#230): Der Server fragt sie je Kennung bei der Organisation ab und trägt sie vor
   * jeder Nachricht und jeder Sicht ein. Sie werden nicht gespeichert; ohne Organisation bleiben sie wirkungslos.
   */
  setOrgRoles(token: string, roles: readonly OrgRole[]): void {
    if (roles.length === 0) this.orgRoles.delete(token);
    else this.orgRoles.set(token, [...roles]);
  }

  private orgRoles = new Map<string, OrgRole[]>();

  private orgCan(token: string, cap: Parameters<typeof can>[1]): boolean {
    return this.s.settings.org !== undefined && token !== '' && can(orgCapabilities(this.orgRoles.get(token) ?? []), cap);
  }

  /** Teilnehmer eintragen, entfernen, freigeben: Leitung oder die Rolle „Anmeldung“. */
  private mayEntrants(token: string): boolean {
    return this.isLeader(token) || this.orgCan(token, 'entrants');
  }

  /** Anwesenheit setzen: Leitung, Helfer oder jede Rolle mit Check-in. */
  private mayCheckin(token: string): boolean {
    return this.mayEnter(token) || this.orgCan(token, 'checkin');
  }

  /** Darf Ergebnisse eintragen: Leitung, Mitleitung oder Helfer. */
  private mayEnter(token: string): boolean {
    return this.isLeader(token) || this.helperOf(token) !== undefined || this.orgCan(token, 'enterResult');
  }

  private helperOf(token: string): TournamentHelper | undefined {
    if (!token) return undefined;
    return this.s.helpers?.find((h) => h.tokens.includes(token));
  }

  /** Name und Bild beim Wiederkommen nachziehen. Sagt, ob sich etwas geändert hat. */
  greet(token: string, name: string, avatar: string): boolean {
    const player = this.playerByToken(token);
    const clean = cleanName(name);
    if (!player || !clean || player.members) return false;
    const nextAvatar = cleanAvatar(avatar);
    if (player.name === clean && player.avatar === nextAvatar) return false;
    player.name = clean;
    player.avatar = nextAvatar;
    return true;
  }

  // -------------------------------------------------------------------------
  // Handlungen. Ein Text bedeutet: abgelehnt, mit dieser Begründung.

  join(token: string, name: string, avatar: string): string | null {
    if (isLocal(this.s)) return 'Die Leitung trägt die Teilnehmer ein.';
    if (this.playerByToken(token) || this.lateRequest(token)) return null;
    const late = this.s.phase !== 'signup';
    if (late && !this.lateJoinOpen()) return 'Die Einschreibung ist beendet.';
    if (this.s.removed?.includes(token)) return 'Die Leitung hat dich aus diesem Turnier entfernt.';
    const all = [...this.s.players, ...(this.s.lateRequests ?? [])];
    if (all.length >= TOURNAMENT_MAX_PLAYERS) return 'Das Turnier ist voll.';
    // Bundesliga online: Jeder gegen jeden wird bei vielen Teilnehmern zu groß (#202).
    if (this.s.settings.format === 'league' && all.filter((p) => !p.pair).length >= LEAGUE_ONLINE_MAX_PLAYERS) return `Der Bundesliga-Modus ist online auf ${LEAGUE_ONLINE_MAX_PLAYERS} Teilnehmer begrenzt. Für mehr eignen sich die WM-Form (Gruppen) oder das Schweizer System.`;
    const clean = cleanName(name);
    if (!clean) return 'Bitte einen anderen Spitznamen wählen.';
    const player: TournamentPlayer = { id: `p${this.s.nextPlayer++}`, token, name: clean, avatar: cleanAvatar(avatar), withdrawn: false };
    if (!late) this.s.players.push({ ...player, ...(this.s.settings.approval ? { pending: true } : {}), ...(this.s.settings.checkin ? { present: false } : {}) });
    else if (this.s.settings.approval) (this.s.lateRequests ??= []).push(player);
    else this.admitLate(player);
    this.touch();
    return null;
  }

  /** Anmeldung mit Freigabe: Die Leitung lässt zu oder lehnt ab (dann ist der Eintrag weg). */
  approve(token: string, playerId: string, ok: boolean): string | null {
    if (!this.mayEntrants(token)) return 'Das darf nur die Leitung.';
    const request = this.s.phase === 'running' ? this.s.lateRequests?.find((p) => p.id === playerId) : undefined;
    if (request) {
      if (ok && !this.lateJoinOpen()) return 'Es gibt keine Runde mehr, in der jemand neu mitspielen kann.';
      this.s.lateRequests = this.s.lateRequests!.filter((p) => p !== request);
      if (ok) this.admitLate(request);
      this.touch();
      return null;
    }
    if (this.s.phase !== 'signup') return 'Die Einschreibung ist beendet.';
    const player = this.s.players.find((p) => p.id === playerId);
    if (!player?.pending) return 'Dazu gibt es keine offene Anfrage.';
    if (ok) delete player.pending;
    else this.s.players = this.s.players.filter((p) => p.id !== playerId);
    this.touch();
    return null;
  }

  /** Check-in: jeder für sich („Ich bin da“), Leitung und Helfer für alle. */
  setPresent(token: string, playerId: string | undefined, on: boolean): string | null {
    if (this.s.phase !== 'signup') return 'Die Einschreibung ist beendet.';
    if (!this.s.settings.checkin) return 'Bei diesem Turnier gibt es keinen Check-in.';
    const own = this.playerByToken(token);
    const target = playerId === undefined ? own : this.s.players.find((p) => p.id === playerId);
    if (!target) return 'Diesen Teilnehmer gibt es nicht.';
    if (target !== own && !this.mayCheckin(token)) return 'Das darf nur die Leitung.';
    target.present = on;
    this.touch();
    return null;
  }

  /** Längere Aufbewahrung ein- oder ausschalten (Leitung). */
  setKeepLong(token: string, on: boolean): string | null {
    if (!this.isLeader(token)) return 'Das darf nur die Leitung.';
    this.s.keepLong = on ? true : undefined;
    if (!on) delete this.s.keepLong;
    this.touch();
    return null;
  }

  leave(token: string): string | null {
    if (isLocal(this.s)) return 'Die Leitung trägt die Teilnehmer ein.';
    if (this.lateRequest(token)) {
      this.s.lateRequests = this.s.lateRequests!.filter((p) => p.token !== token);
      this.touch();
      return null;
    }
    if (this.s.phase !== 'signup') return 'Das Turnier läuft schon. Die Leitung kann dich zurückziehen.';
    const gone = this.playerByToken(token);
    this.s.players = this.s.players.filter((p) => p.token !== token);
    if (gone && this.s.wishes) delete this.s.wishes[gone.id];
    this.touch();
    return null;
  }

  /**
   * „Pass überall löschen“: ersetzt den eigenen Namen und das Bild durch „Gelöschter Pass“ und trennt die Kennung vom Eintrag;
   * Ergebnisse bleiben. In der Einschreibung (online) wird man ausgetragen; im laufenden Turnier zählt man danach als
   * zurückgezogen (Teams ganz). Die Leitung eines noch nicht beendeten Turniers behält ihre Kennung, damit es verwaltbar bleibt.
   * Die Hinweis-Abos entfernt der Server (`forgetTournamentPush`). Mehrfaches Aufrufen schadet nicht; die Aufbewahrungsfrist
   * verlängert sich dadurch nicht.
   */
  forgetMe(token: string): string | null {
    if (!token) return 'Ungültige Anmeldung.';
    const s = this.s;
    let changed = false;
    if (s.lateRequests?.some((p) => p.token === token)) {
      s.lateRequests = s.lateRequests.filter((p) => p.token !== token);
      changed = true;
    }
    if (s.removed?.includes(token)) s.removed = s.removed.filter((t) => t !== token);
    for (const helper of s.helpers ?? []) helper.tokens = helper.tokens.filter((t) => t !== token);
    const anonymize = (entry: { token: string; name: string; avatar: string }) => {
      entry.token = '';
      entry.name = DELETED_PASS_NAME;
      entry.avatar = DELETED_PASS_AVATAR;
      changed = true;
    };
    for (const player of s.roster ?? []) if (player.token === token) anonymize(player);
    const gone = s.players.filter((p) => ownsToken(p, token));
    for (const player of gone) {
      if (s.wishes) delete s.wishes[player.id];
      delete s.claims[player.id];
      if (player.members) {
        for (const member of player.members) if (member.token === token) anonymize(member);
        player.name = player.members.map((m) => m.name).join(' & ');
        player.avatar = player.members[0]!.avatar;
        player.token = player.members[0]!.token;
        changed = true;
      } else if (s.phase === 'signup' && !isLocal(s)) {
        s.players = s.players.filter((p) => p !== player);
        changed = true;
        continue;
      } else anonymize(player);
      if (s.phase === 'running') player.withdrawn = true;
    }
    // Zufallspartner (vor Ort): Der Name des Rundenteams setzt sich aus den Namen der Mitglieder zusammen.
    for (const pair of s.players.filter((p) => p.pair?.some((id) => gone.some((g) => g.id === id)))) {
      pair.name = pair.pair!.map((id) => s.players.find((p) => p.id === id)?.name ?? DELETED_PASS_NAME).join(' & ').slice(0, ENTRANT_NAME_LENGTH);
    }
    if (s.leaderToken === token) {
      s.leaderName = DELETED_PASS_NAME;
      if (s.phase === 'finished') {
        s.leaderToken = '';
        delete s.leaderTransfer;
      }
      changed = true;
    }
    if (!changed) return null;
    if (s.phase === 'running') this.settle();
    this.reportSeriesAgain();
    return null;
  }

  /** Spieleabend: eigene Wunschdisziplinen während der Einschreibung. */
  wish(token: string, ids: readonly string[]): string | null {
    const player = this.playerByToken(token);
    if (!player) return 'Schreib dich zuerst ein.';
    const error = setWishes(this.s, player.id, ids);
    if (error) return error;
    this.touch();
    return null;
  }

  /** Freie Spielwahl (#1644): Ein Spieler wählt das Spiel seiner Partie. */
  pick(token: string, matchId: string, discipline: string): string | null {
    const match = this.match(matchId);
    const side = match?.slots.findIndex((slot) => slot.player === this.playerByToken(token)?.id) ?? -1;
    if (!match || side < 0) return 'Das ist nicht deine Partie.';
    if (isHeld(this.s, match)) return 'Die Runde hat noch nicht begonnen.';
    const error = pickGame(this.s, match, side as MatchSide, discipline);
    if (error) return error;
    this.settle();
    this.touch();
    return null;
  }

  /** Neues Gerät über den Einmalcode der Leitung: Die Kennung wechselt, das alte Gerät ist draußen. */
  claim(token: string, code: string): string | null {
    const playerId = Object.keys(this.s.claims).find((id) => this.s.claims[id] === code.trim().toUpperCase());
    const player = this.s.players.find((p) => p.id === playerId);
    if (!player) return 'Dieser Code passt nicht.';
    if (this.playerByToken(token)) return 'Du bist in diesem Turnier schon eingeschrieben.';
    player.token = token;
    delete this.s.claims[player.id];
    this.touch();
    return null;
  }

  start(token: string): string | null {
    if (!this.isLeader(token)) return 'Das darf nur die Leitung.';
    if (this.s.phase !== 'signup') return 'Das Turnier läuft schon.';
    const { days } = this.s.settings;
    const { minPlayers } = this.format;
    const waiting = this.s.players.filter((p) => p.pending).length;
    if (waiting > 0) return waiting === 1 ? 'Noch 1 Anmeldung wartet auf deine Freigabe.' : `Noch ${waiting} Anmeldungen warten auf deine Freigabe.`;
    // Erst auf Kopien prüfen, den Stand erst nach bestandenen Prüfungen ändern (ein Fehlstart darf nichts verlieren).
    let players = this.s.players;
    let roster: TournamentPlayer[] | undefined;
    // Check-in: Wer fehlt, spielt nicht mit.
    if (this.s.settings.checkin) {
      const here = players.filter((p) => p.present);
      if (here.length < minPlayers) return `Es braucht mindestens ${minPlayers} Anwesende (${here.length} eingecheckt).`;
      players = here;
    }
    if (isTeamed(this.s)) {
      // Teams: erst nach dem Los zu Teams zusammenfassen, dann zählt die Zahl der Teams.
      const teams = formTeams({ ...this.s, players });
      if (typeof teams === 'string') return teams;
      if (teams.length < minPlayers) return `Es braucht mindestens ${minPlayers} Teams (${minPlayers * (this.s.settings.teamSize ?? 2)} Spieler).`;
      roster = players;
      players = teams;
    }
    if (players.length < minPlayers) return `Es braucht mindestens ${minPlayers} Spieler.`;
    if (isTables(this.s) && !tableSizes(players.length, this.s.settings.tableSize ?? 4, this.s.settings.tableMin ?? TABLE_SIZE_MIN, this.s.settings.tableMax ?? TABLE_SIZE_MAX)) return 'So viele Spieler lassen sich nicht auf Tische verteilen.';
    this.s.players = players;
    if (roster) this.s.roster = roster;
    const now = this.deps.now();
    // Am Turnierabend gibt es Fristen erst, wenn die Leitung eine Runde startet.
    const deadline = (index: number) => (isEvening(this.s) ? 0 : now + (index + 1) * days * DAY_MS);
    // Setzliste: Die Reihenfolge der Teilnehmerliste gilt, 1 ist der Beste; sonst entscheidet das Los.
    const ids = this.s.settings.seeded ? this.s.players.map((p) => p.id) : seededShuffle(this.s.players.map((p) => p.id), `${this.s.seed}/auslosung`);
    if (hasDisciplines(this.s)) this.s.disciplineOrder = chooseDisciplines(this.s);
    this.format.setup(this.ctx, ids, deadline);
    const ruleVersion = isLocal(this.s) || hasDisciplines(this.s) ? undefined : this.deps.ruleVersion?.(this.s.settings.gameId);
    if (ruleVersion !== undefined) this.s.ruleVersion = ruleVersion;
    this.s.phase = 'running';
    if (isEvening(this.s) && this.s.settings.endMinutes) this.s.endsAt = now + this.s.settings.endMinutes * 60_000;
    this.settle();
    this.touch();
    return null;
  }

  ready(token: string, matchId: string, ready: boolean): string | null {
    if (isLocal(this.s)) return 'Vor Ort ruft die Leitung die Partien auf.';
    const table = this.table(matchId);
    if (table) {
      const seat = table.seats.indexOf(this.playerByToken(token)?.id ?? '');
      if (seat < 0) return 'Das ist nicht dein Tisch.';
      if (isHeld(this.s, { stage: table.stage } as TournamentMatch)) return 'Die Runde hat noch nicht begonnen.';
      const error = setTableReady(this.s, table, seat, ready, this.deps.now());
      if (error) return error;
      this.touch();
      return null;
    }
    const match = this.match(matchId);
    const side = match?.slots.findIndex((slot) => slot.player === this.playerByToken(token)?.id) ?? -1;
    if (!match || side < 0) return 'Das ist nicht deine Partie.';
    if (isHeld(this.s, match)) return 'Die Runde hat noch nicht begonnen.';
    const error = setReady(this.s, match, side as MatchSide, ready, this.deps.now());
    if (error) return error;
    this.touch();
    return null;
  }

  /** Aufträge für Spielräume: Partien, die laufen sollen und noch keinen Raum haben. */
  pendingRooms(): MatchRoomRequest[] {
    return [...this.s.matches.flatMap((m) => roomRequest(this.s, m) ?? []), ...(this.s.tables ?? []).flatMap((t) => tableRoomRequest(this.s, t) ?? [])];
  }

  roomCreated(matchId: string, code: string): void {
    const table = this.table(matchId);
    if (table?.status === 'running' && !table.roomCode) {
      table.roomCode = code;
      this.touch(false);
      return;
    }
    const match = this.match(matchId);
    if (match?.status === 'running' && !match.roomCode) {
      match.roomCode = code;
      this.touch(false);
    }
  }

  /** Ergebnis aus einem Spielraum. Veraltete Meldungen (anderer Raum) zählen nicht. */
  report(matchId: string, roomCode: string, report: RoomReport): boolean {
    const table = this.table(matchId);
    if (table) {
      if (this.s.phase !== 'running' || table.status !== 'running' || table.roomCode !== roomCode || report.kind !== 'placed' || report.places.length !== table.seats.length) return false;
      decideTable(this.s, table, rerank(report.places), this.deps.now(), report.walkover ? { walkover: true } : {});
      this.settle();
      this.touch(!report.walkover);
      return true;
    }
    const match = this.match(matchId);
    if (this.s.phase !== 'running') return false;
    if (!match || match.status !== 'running' || match.roomCode !== roomCode || report.kind === 'placed') return false;
    const winner = sideOfSeat(match, report.winner);
    // Best of N: Stand der Serie in der Reihenfolge der Seiten (nach einem Tausch umgedreht).
    const score: MatchScore | undefined = report.kind === 'played' && report.score ? (match.replays % 2 === 1 ? [report.score[1], report.score[0]] : [report.score[0], report.score[1]]) : undefined;
    if (report.kind === 'noShow') {
      if (winner === null) this.reopen(match);
      else this.decide(match, { winner, draw: false, walkover: true });
    } else if (winner !== null) {
      this.decide(match, { winner, draw: false, walkover: false, ...(score ? { score } : {}) });
    } else if (this.needsWinner(match)) {
      // K.-o. braucht einen Sieger: neu ansetzen, Farben getauscht, schnelle Zeit.
      match.replays++;
      this.reopen(match);
    } else {
      this.decide(match, { winner: null, draw: true, walkover: false, ...(score ? { score } : {}) });
    }
    this.settle();
    this.touch(report.kind !== 'noShow');
    return true;
  }

  setResult(token: string, matchId: string, winner: MatchSide | 'draw' | 'none'): string | null {
    if (!this.isLeader(token)) return 'Das darf nur die Leitung.';
    const match = this.match(matchId);
    if (!match || match.status === 'waiting') return 'Diese Partie steht noch nicht fest.';
    if (this.s.phase === 'finished' && match.status !== 'done') return TOURNAMENT_OVER;
    if (!this.mayChange(match)) return 'Daran hängen schon weitere Partien.';
    if (winner === 'draw' && this.needsWinner(match)) return 'Im K.-o.-Spiel braucht es einen Sieger.';
    this.rewind(match);
    match.status = 'open';
    match.roomCode = null;
    this.decide(match, winner === 'draw' ? { winner: null, draw: true, walkover: false, byLeader: true } : winner === 'none' ? { winner: null, draw: false, walkover: true, byLeader: true } : { winner, draw: false, walkover: true, byLeader: true });
    this.settle();
    this.reportSeriesAgain();
    this.touch();
    return null;
  }

  /** „Am Tisch spielen“ ein- oder ausschalten (Leitung), auch während das Turnier läuft. */
  setTablePlay(token: string, on: boolean): string | null {
    if (!this.isLeader(token)) return 'Das darf nur die Leitung.';
    if (this.s.phase === 'finished') return 'Das Turnier ist beendet.';
    if (this.s.settings.format !== 'league' || isLocal(this.s)) return '„Am Tisch spielen“ gibt es nur im Bundesliga-Modus online.';
    if (on) this.s.settings.tablePlay = true;
    else {
      delete this.s.settings.tablePlay;
      for (const match of this.s.matches) delete match.tableReport;
    }
    this.touch();
    return null;
  }

  private tableSide(token: string, matchId: string): { match: TournamentMatch; side: MatchSide } | string {
    const match = this.match(matchId);
    const side = match?.slots.findIndex((slot) => slot.player === this.playerByToken(token)?.id) ?? -1;
    if (!match || side < 0) return 'Das ist nicht deine Partie.';
    if (!this.s.settings.tablePlay) return 'In diesem Turnier wird nur in der App gespielt.';
    if (this.s.phase !== 'running' || (match.status !== 'open' && match.status !== 'running')) return 'Diese Partie ist gerade nicht spielbar.';
    if (isHeld(this.s, match)) return 'Die Runde hat noch nicht begonnen.';
    return { match, side: side as MatchSide };
  }

  /** Am Tisch gespielt: Eine Seite meldet das Ergebnis; es zählt erst mit `answerTable` der anderen. */
  reportTable(token: string, matchId: string, winner: MatchSide | 'draw' | null, game?: string): string | null {
    const found = this.tableSide(token, matchId);
    if (typeof found === 'string') return found;
    const { match, side } = found;
    if (match.tableReport && match.tableReport.side !== side) return 'Dein Gegenüber hat schon gemeldet. Bitte erst darauf antworten.';
    if (winner === null) {
      delete match.tableReport;
      this.touch();
      return null;
    }
    if (winner === 'draw' && this.needsWinner(match)) return 'Im K.-o.-Spiel braucht es einen Sieger.';
    if (needsPick(this.s, match) && !this.s.settings.disciplines?.includes(game ?? '')) return 'Bitte wähle, was ihr gespielt habt.';
    match.tableReport = { side, winner, ...(needsPick(this.s, match) ? { game: game! } : {}) };
    this.touch();
    return null;
  }

  answerTable(token: string, matchId: string, ok: boolean): string | null {
    const found = this.tableSide(token, matchId);
    if (typeof found === 'string') return found;
    const { match, side } = found;
    const report = match.tableReport;
    if (!report || report.side === side) return 'Hier gibt es nichts zu bestätigen.';
    if (!ok) {
      delete match.tableReport;
      this.touch();
      return null;
    }
    if (report.game !== undefined && match.gameId === undefined) match.gameId = report.game;
    // Ein schon geöffneter Spielraum wird damit gegenstandslos; seine Meldung zählt nicht mehr.
    match.roomCode = null;
    this.decide(match, { winner: report.winner === 'draw' ? null : report.winner, draw: report.winner === 'draw', walkover: false });
    this.settle();
    this.reportSeriesAgain();
    this.touch();
    return null;
  }

  /** Stichtage verschieben; am Turnierabend nur die laufende Runde, um Minuten. */
  extend(token: string, days: number, minutes?: number): string | null {
    if (!this.isLeader(token)) return 'Das darf nur die Leitung.';
    if (isLocal(this.s)) return 'Vor Ort gibt es keine Stichtage.';
    if (this.s.phase !== 'running') return 'Das Turnier läuft nicht.';
    const current = this.currentStage();
    if (isEvening(this.s)) {
      const stage = this.s.stages[current];
      if (!minutes || stage?.startedAt === undefined) return 'Die Runde hat noch nicht begonnen.';
      // Ab dem spätesten Zeitpunkt, der jetzt gilt – auch für Partien, die spät aufgegangen sind.
      const latest = this.s.matches.filter((m) => m.stage === current && m.status === 'open').map((m) => dueAt(this.s, m));
      stage.deadline = Math.max(stage.deadline, this.deps.now(), ...latest) + minutes * 60_000;
      this.touch();
      return null;
    }
    if (minutes) return 'Hier gelten Tage, keine Minuten.';
    this.s.stages.forEach((stage, index) => {
      if (index >= current) stage.deadline += days * DAY_MS;
    });
    this.touch();
    return null;
  }

  /** Turnierabend: Die Leitung startet die nächste Runde; alle Partien darin beginnen zugleich. */
  startRound(token: string): string | null {
    if (!this.isLeader(token)) return 'Das darf nur die Leitung.';
    if (timeIsUp(this.s, this.deps.now())) return 'Die Endzeit ist erreicht, es beginnt keine neue Runde mehr.';
    const index = startableStage(this.s, this.currentStage());
    if (index === null) return 'Gerade gibt es keine Runde zu starten.';
    startStage(this.s, index, this.deps.now());
    this.settle();
    this.touch();
    return null;
  }

  /**
   * Turnier beenden (#1643): Die Leitung beendet es jederzeit. Es gilt die Tabelle nach der letzten vollständig
   * gespielten Runde; angefangene Runden zählen nicht. Laufende Räume werden nicht mehr gewertet.
   * Ausnahme Bundesliga-Modus ohne Turnierabend: Dort sind alle Spieltage zugleich offen und jeder spielt, gegen wen
   * er gerade kann – es zählen alle entschiedenen Partien.
   */
  endTournament(token: string): string | null {
    if (!this.isLeader(token)) return 'Das darf nur die Leitung.';
    if (this.s.phase !== 'running') return 'Das Turnier läuft nicht.';
    this.finishEarly(true);
    this.touch();
    return null;
  }

  private finishEarly(byLeader: boolean): void {
    const now = this.deps.now();
    const all = this.s.settings.format === 'league' && !isEvening(this.s);
    this.s.ended = { at: now, byLeader, stages: all ? this.s.stages.length : completedStages(this.s), ...(all ? { all: true as const } : {}) };
    this.s.phase = 'finished';
    this.s.finishedAt = now;
  }

  /** Spiele, die in die Tabellen zählen: nach vorzeitigem Ende nur die vollständigen Runden. */
  private scoredMatches(): TournamentMatch[] {
    const ended = this.s.ended;
    return ended ? this.s.matches.filter((m) => m.stage < ended.stages) : this.s.matches;
  }

  /** Rückzug: Offene Partien gehen kampflos an den Gegner, gespielte bleiben stehen. */
  withdraw(token: string, playerId: string): string | null {
    if (!this.isLeader(token)) return 'Das darf nur die Leitung.';
    const player = this.s.players.find((p) => p.id === playerId);
    if (!player || this.s.phase !== 'running') return 'Das geht gerade nicht.';
    player.withdrawn = true;
    this.settle();
    this.touch();
    return null;
  }

  /** Einmalcode für ein neues Gerät eines Spielers. */
  reissue(token: string, playerId: string): { code: string } | { error: string } {
    if (!this.isLeader(token)) return { error: 'Das darf nur die Leitung.' };
    if (!this.s.players.some((p) => p.id === playerId)) return { error: 'Diesen Spieler gibt es nicht.' };
    const code = this.deps.randomClaim();
    this.s.claims[playerId] = code;
    this.touch();
    return { code };
  }

  // -------------------------------------------------------------------------
  // Vor Ort (W-058 Stufe 1): Die Leitung trägt Teilnehmer und Ergebnisse ein.

  /** Teilnehmer eintragen, einer je Name. Ohne Kennung: Sie brauchen kein Gerät. */
  addEntrants(token: string, names: readonly string[]): string | null {
    if (!this.mayEntrants(token)) return 'Das darf nur die Leitung.';
    if (!isLocal(this.s)) return 'Online schreiben sich die Spieler selbst ein.';
    // Nachmelden: im Schweizer System immer (wer neu ist, wird ab der nächsten Runde gepaart), sonst mit Späteinstieg.
    const late = this.s.phase === 'running' && (this.s.settings.format === 'swiss' || this.lateJoinOpen());
    if (this.s.phase !== 'signup' && !late) return 'Die Einschreibung ist beendet.';
    const clean = names.map((name) => cleanName(name, ENTRANT_NAME_LENGTH));
    if (clean.some((name) => name === null)) return 'Bitte einen anderen Namen wählen.';
    if (this.s.players.length + clean.length > TOURNAMENT_MAX_PLAYERS) return `Höchstens ${TOURNAMENT_MAX_PLAYERS} Teilnehmer.`;
    const taken = new Set(this.s.players.map((p) => p.name.toLocaleLowerCase('de')));
    for (const name of clean as string[]) {
      if (taken.has(name.toLocaleLowerCase('de'))) return `„${name}“ steht schon auf der Liste.`;
      taken.add(name.toLocaleLowerCase('de'));
    }
    for (const name of clean as string[]) {
      const number = this.s.nextPlayer++;
      const player = { id: `p${number}`, token: '', name, avatar: AVATARS[(number - 1) % AVATARS.length]!, withdrawn: false };
      if (late) this.admitLate(player);
      else this.s.players.push({ ...player, ...(this.s.settings.checkin ? { present: false } : {}) });
    }
    this.touch();
    return null;
  }

  /**
   * Eintrag aus der Einschreibung entfernen. Online (SRV-C-3) auch für Beigetretene; ihre Kennung kann danach
   * nicht wieder beitreten, Wünsche und Gerätewechsel-Codes fallen mit weg.
   */
  removeEntrant(token: string, playerId: string): string | null {
    if (!this.mayEntrants(token)) return 'Das darf nur die Leitung.';
    if (this.s.phase !== 'signup') return 'Das geht gerade nicht.';
    const target = this.s.players.find((p) => p.id === playerId);
    if (!isLocal(this.s) && target) {
      if (target.token === token) return 'Mit „Austragen“ verlässt du das Turnier selbst.';
      if (target.token) this.s.removed = [...(this.s.removed ?? []).filter((t) => t !== target.token), target.token].slice(-TOURNAMENT_REMOVED_MAX);
    }
    this.s.players = this.s.players.filter((p) => p.id !== playerId);
    if (this.s.wishes) delete this.s.wishes[playerId];
    delete this.s.claims[playerId];
    this.touch();
    return null;
  }

  /** Ergebnis vom Tisch: Spielstand oder Sieger. Auch zum Berichtigen, solange nichts daran hängt. */
  enterResult(token: string, matchId: string, entry: ResultEntry): string | null {
    if (!this.mayEnter(token)) return 'Das dürfen nur Leitung und Helfer.';
    if (!isLocal(this.s)) return 'Online meldet der Spielraum das Ergebnis.';
    const match = this.match(matchId);
    if (!match || match.status === 'waiting' || match.slots.some((slot) => !slot.player)) return 'Diese Partie steht noch nicht fest.';
    if (this.s.phase === 'finished' && match.status !== 'done') return TOURNAMENT_OVER;
    if (match.outcome?.bye) return 'Ein Freilos hat kein Ergebnis.';
    if (!this.mayChange(match)) return 'Daran hängen schon weitere Partien.';
    // Best of N vor Ort: Der Stand in gewonnenen Partien muss zur Begegnung passen.
    const bestOf = bestOfStage(this.s, match.stage);
    if (bestOf > 1 && 'score' in entry) {
      const wrong = checkSeriesScore(entry.score, bestOf);
      if (wrong) return wrong;
    }
    const outcome = outcomeFromEntry(entry, this.s.settings.draws === true && !this.needsWinner(match));
    if (typeof outcome === 'string') return outcome;
    this.rewind(match);
    this.decide(match, outcome);
    this.settle();
    this.reportSeriesAgain();
    this.touch();
    return null;
  }

  /**
   * Ergebnis eines Tisches: Plätze (0 = erster) oder Punkte im Spiel je Sitz. Vor Ort Leitung
   * und Helfer, online nur die Leitung (z. B. wenn ein Raum hängt).
   */
  enterTable(token: string, tableId: string, entry: { places?: number[]; scores?: number[] }): string | null {
    if (isLocal(this.s) ? !this.mayEnter(token) : !this.isLeader(token)) return isLocal(this.s) ? 'Das dürfen nur Leitung und Helfer.' : 'Das darf nur die Leitung.';
    const table = this.table(tableId);
    if (!table) return 'Diesen Tisch gibt es nicht.';
    if (this.s.phase === 'finished' && table.status !== 'done') return TOURNAMENT_OVER;
    const n = table.seats.length;
    let places = entry.places;
    if (entry.scores) {
      if (entry.scores.length !== n || !entry.scores.every((v) => Number.isInteger(v) && Math.abs(v) <= 99_999)) return 'Bitte für jeden Sitz Punkte eintragen.';
      places = placesFromScores(entry.scores, this.s.settings.lowWins === true);
    }
    if (!places || !validPlaces(places, n)) return 'Diese Plätze passen nicht.';
    const later = (this.s.tables ?? []).some((t) => t.stage > table.stage);
    if (later && table.status !== 'done') return 'Diese Runde ist schon vorbei.';
    table.roomCode = null;
    decideTable(this.s, table, places, this.deps.now(), { ...(entry.scores ? { scores: entry.scores } : {}), byLeader: true });
    this.settle();
    this.reportSeriesAgain();
    this.touch();
    return null;
  }

  /** Neuer Helferlink. Der Code steht danach in der Sicht der Leitung. */
  addHelper(token: string, name: string, role: HelperRole): string | null {
    if (!this.isLeader(token)) return 'Das darf nur die Leitung.';
    if (!isLocal(this.s)) return 'Helfer gibt es nur vor Ort.';
    const clean = cleanName(name, ENTRANT_NAME_LENGTH);
    if (!clean) return 'Bitte einen anderen Namen wählen.';
    const helpers = (this.s.helpers ??= []);
    if (helpers.length >= TOURNAMENT_MAX_HELPERS) return `Höchstens ${TOURNAMENT_MAX_HELPERS} Helfer.`;
    const number = (this.s.nextHelper ?? 1);
    this.s.nextHelper = number + 1;
    helpers.push({ id: `h${number}`, name: clean, role, code: this.deps.randomClaim(), tokens: [] });
    this.touch();
    return null;
  }

  /** Entfernt einen Helfer; seine Geräte verlieren sofort den Zugang. */
  removeHelper(token: string, helperId: string): string | null {
    if (!this.isLeader(token)) return 'Das darf nur die Leitung.';
    const helper = this.s.helpers?.find((h) => h.id === helperId);
    if (!helper) return 'Diesen Helfer gibt es nicht.';
    if (helper.tokens.includes(token)) return 'Du kannst dich nicht selbst entfernen.';
    this.s.helpers = this.s.helpers!.filter((h) => h.id !== helperId);
    this.touch();
    return null;
  }

  /** Helferlink einlösen: Dieses Gerät darf danach eintragen. */
  joinAsHelper(token: string, code: string): string | null {
    const helper = this.s.helpers?.find((h) => h.code === code.trim().toUpperCase());
    if (!helper) return 'Dieser Helferlink gilt nicht (mehr).';
    if (token === this.s.leaderToken || helper.tokens.includes(token)) return null;
    if (this.helperOf(token)) return 'Dieses Gerät hilft schon mit.';
    if (helper.tokens.length >= HELPER_MAX_DEVICES) return `Ein Helferlink gilt für höchstens ${HELPER_MAX_DEVICES} Geräte.`;
    helper.tokens.push(token);
    this.touch();
    return null;
  }

  /** Zeitplan setzen oder mit null entfernen. */
  setSchedule(token: string, schedule: TournamentSchedule | null): string | null {
    if (!this.isLeader(token)) return 'Das darf nur die Leitung.';
    if (!isLocal(this.s)) return 'Einen Zeitplan gibt es nur vor Ort.';
    if (schedule) {
      const { start, matchMinutes, breakMinutes } = schedule;
      const minutes = (n: number, min: number) => Number.isInteger(n) && n >= min && n <= SCHEDULE_MAX_MINUTES;
      if (!Number.isFinite(start) || !minutes(matchMinutes, 1) || !minutes(breakMinutes, 0)) return 'Bitte gültige Zeiten eintragen.';
      this.s.schedule = { start, matchMinutes, breakMinutes };
    } else delete this.s.schedule;
    this.touch();
    return null;
  }

  /** Teams pfeifen gegenseitig: gilt für alle Partien, die danach aufgerufen werden. */
  setReferees(token: string, on: boolean): string | null {
    if (!this.isLeader(token)) return 'Das darf nur die Leitung.';
    if (!isLocal(this.s)) return 'Schiedsrichter gibt es nur vor Ort.';
    this.s.referees = on;
    this.touch();
    return null;
  }

  /** Zuschaulink nachträglich ein- oder ausschalten (#553); nur Turniere vor Ort. */
  setSpectators(token: string, on: boolean): string | null {
    if (!this.isLeader(token)) return 'Das darf nur die Leitung.';
    if (!isLocal(this.s)) return 'Einen Zuschaulink gibt es nur vor Ort.';
    this.s.settings.spectators = on;
    this.touch();
    return null;
  }

  /** Zahl der Tische oder Felder; 0 schaltet den Aufruf ab. */
  setFields(token: string, count: number): string | null {
    if (!this.isLeader(token)) return 'Das darf nur die Leitung.';
    if (!isLocal(this.s)) return 'Online gibt es keine Tische.';
    if (!Number.isInteger(count) || count < 0 || count > TOURNAMENT_MAX_FIELDS) return `Zwischen 0 und ${TOURNAMENT_MAX_FIELDS}.`;
    this.s.fields = count;
    if (this.s.phase === 'running') assignFields(this.s, this.deps.now());
    this.touch();
    return null;
  }

  // -------------------------------------------------------------------------
  // Zeit

  /** Erledigt fällige Stichtage und räumt ab. Sagt, ob sich etwas geändert hat. */
  /** Erledigt Fälliges; sagt, ob sich der Stand geändert hat (dann muss gespeichert werden, SRV-C-5). */
  tick(): boolean {
    if (this.s.phase !== 'running') return false;
    // Ganzer Stand, nicht nur die Partien: Auch Tische und Rundenstarts können sich ändern.
    const before = JSON.stringify(this.s);
    this.settle();
    const changed = before !== JSON.stringify(this.s);
    if (changed) this.touch(false);
    return changed;
  }

  /** Wann `tick` wieder etwas tun kann, oder wann das Turnier gelöscht wird. */
  nextWakeup(): number {
    const times = [this.expiresAt()];
    if (isLocal(this.s)) return times[0]!;
    if (this.s.endsAt !== undefined && this.s.phase === 'running') times.push(this.s.endsAt);
    for (const match of this.s.matches) if (match.status === 'open' && !isHeld(this.s, match)) times.push(dueAt(this.s, match));
    // Liga nach Kalender: der nächste Spieltag, der noch nicht begonnen hat.
    for (const match of this.s.matches) if (match.status === 'waiting') { const at = this.s.stages[match.stage]?.startsAt; if (at !== undefined) times.push(at); }
    for (const table of this.s.tables ?? []) if (table.status === 'open' && !isHeld(this.s, { stage: table.stage } as TournamentMatch)) times.push(this.tableDue(table));
    // Die Ausschreibung muss sich regelmäßig neu melden, sonst fällt sie aus der Liste.
    if (this.publicListing()) times.push(this.deps.now() + OPEN_ROOM_REFRESH_MS);
    return Math.min(...times);
  }

  /** Karte für „Offene Runden“: nur öffentlich und nur, solange man sich einschreiben kann. */
  publicListing(): OpenRoomListing | null {
    if (this.s.phase !== 'signup' || this.s.settings.isPublic === false || isLocal(this.s)) return null;
    // Vergessene Ausschreibungen fallen nach einer Woche ohne Aktivität aus der Liste (SRV-C-5).
    if (this.deps.now() - this.s.lastActivity >= TOURNAMENT_LISTING_IDLE_MS) return null;
    return {
      code: this.s.code,
      gameId: this.s.settings.gameId,
      gameName: this.s.settings.name,
      gameEmoji: '🏆',
      hostName: this.s.leaderName,
      hostAvatar: '🏆',
      totalSeats: TOURNAMENT_MAX_PLAYERS,
      filledSeats: this.s.players.length,
      createdAt: this.s.createdAt,
      updatedAt: this.deps.now(),
      tournament: true,
    };
  }

  /** Kurzangaben für die Betreiber-Liste, auch für laufende und nicht öffentliche Turniere. */
  operatorEntry(): TournamentOperatorEntry {
    return {
      code: this.s.code,
      name: this.s.settings.name,
      leaderName: this.s.leaderName,
      phase: this.s.phase,
      players: this.s.players.filter((p) => !p.withdrawn && !p.pair && !p.pending).length,
      createdAt: this.s.createdAt,
      isPublic: this.s.settings.isPublic !== false,
      local: isLocal(this.s),
    };
  }

  /** Ab dann darf das Turnier samt allen Daten verschwinden. */
  expiresAt(): number {
    // Ligen laufen über Monate und bleiben ein Jahr nach der letzten Aktivität; die Leitung kann das für jedes Turnier verlangen.
    if (this.s.keepLong === true) return (this.s.finishedAt ?? this.s.lastActivity) + LEAGUE_KEEP_MS;
    const played = this.hasResults();
    // Nie gespielt oder nicht weitergetrieben: eine Woche (oder eine längere Rundenfrist). Gespielte Ligen und
    // beendete Turniere mit Ergebnissen behalten ihre Fristen; ebenso gespielte Turniere von vor dieser Regel.
    if (!played || (this.s.progressAt !== undefined && this.s.phase !== 'finished' && this.s.settings.format !== 'league')) {
      const roundDays = Math.max(this.s.settings.days ?? 0, this.s.settings.leagueDays ?? 0);
      const since = Math.max(this.s.progressAt ?? this.s.lastActivity, this.s.settings.leagueStart ?? 0);
      return since + Math.max(TOURNAMENT_IDLE_MS, roundDays * DAY_MS);
    }
    if (this.s.settings.format === 'league') return this.s.lastActivity + LEAGUE_KEEP_MS;
    return (this.s.finishedAt ?? this.s.lastActivity) + TOURNAMENT_KEEP_MS;
  }

  // -------------------------------------------------------------------------
  // Sicht

  view(token: string | null): TournamentView {
    const s = this.s;
    const planned = s.schedule && s.phase !== 'signup' ? plannedStarts(s, s.schedule) : null;
    const you = token ? ((this.playerByToken(token) ?? this.lateRequest(token))?.id ?? null) : null;
    const leads = token !== null && this.isLeader(token);
    const sees = leads || (token !== null && (this.helperOf(token) !== undefined || (this.orgRoles.get(token)?.length ?? 0) > 0));
    // Wer nur wegen des offenen Späteinstiegs mitliest, bekommt keine Raumcodes.
    const stranger = s.phase === 'running' && !isLocal(s) && (token === null || (!this.isMember(token) && !leads && this.helperOf(token) === undefined && (this.orgRoles.get(token)?.length ?? 0) === 0));
    const waiting = (s.lateRequests ?? []).filter((p) => leads || p.id === you).map((p) => ({ ...p, pending: true }));
    return {
      code: s.code,
      // Der Code der Schule oder Klasse ist zugleich deren Zugang: Ihn sehen nur Leitung, Helfer und wer dort eine Rolle hat.
      settings: sees ? s.settings : withoutOrg(s.settings),
      leaderName: s.leaderName,
      phase: s.phase,
      // Wer auf Freigabe wartet, sehen nur die Leitung und er selbst.
      players: [...s.players, ...(s.phase === 'running' ? waiting : [])].filter((p) => !p.pending || p.id === you || leads).map(({ id, name, avatar, withdrawn, members, pair, pending, present }) => ({ id, name, avatar, withdrawn, ...(members ? { members: members.map((m) => m.name) } : {}), ...(pair ? { pair: true } : {}), ...(pending ? { pending: true } : {}), ...(present !== undefined ? { present } : {}) })),
      groups: s.groups.map((players, group) => ({ players, table: this.groupTable(group), settled: this.groupSettled(group) })),
      swissTable: s.settings.format === 'swiss' && s.phase !== 'signup' ? this.overallTable() : [],
      table: this.tableRows(),
      fields: s.fields ?? 0,
      stages: s.stages,
      currentStage: this.currentStage(),
      endsAt: s.endsAt ?? null,
      ended: s.ended ?? null,
      startableStage: startableStage(s, this.currentStage()),
      disciplines: hasDisciplines(s) ? (s.disciplineOrder ? s.disciplineOrder.map((id) => ({ id, wishes: wishCounts(s).find((c) => c.id === id)?.wishes ?? 0 })) : wishCounts(s)) : [],
      yourWishes: (you ? s.wishes?.[you] : undefined) ?? [],
      disciplineTables: hasDisciplines(s) && s.phase !== 'signup' ? this.disciplineTables() : [],
      tableGames: (s.tables ?? []).map(({ everReady: _hidden, ...table }) => table),
      matches: s.matches.map(({ everReady: _hidden, ...match }) => ({ ...match, ...(stranger ? { roomCode: null } : {}), ...(planned?.has(match.id) ? { plannedAt: planned.get(match.id)! } : {}) })),
      schedule: s.schedule ?? null,
      referees: s.referees === true,
      podium: this.podium(),
      ranking: this.ranking(),
      keepLong: s.keepLong === true,
      series: s.series?.code ?? null,
      lateJoinOpen: this.lateJoinOpen(),
      you,
      isLeader: token !== null && this.isLeader(token),
      mayDelete: token !== null && this.mayDelete(token),
      helperRole: token ? (this.helperOf(token)?.role ?? null) : null,
      orgRoles: token ? [...(this.orgRoles.get(token) ?? [])] : [],
      helpers: token !== null && this.isLeader(token) ? (s.helpers ?? []).map(({ id, name, role, code, tokens }) => ({ id, name, role, code, devices: tokens.length })) : [],
      rulesChanged: s.ruleVersion !== undefined && s.phase === 'running' && this.deps.ruleVersion?.(s.settings.gameId) !== s.ruleVersion,
      serverNow: this.deps.now(),
    };
  }

  // -------------------------------------------------------------------------
  // Aufbau

  private newMatch(id: string, stage: number, group: number | null, slots: [MatchSlot, MatchSlot], status: MatchStatus): TournamentMatch {
    return { id, stage, group, slots, status, openedAt: status === 'open' ? this.deps.now() : null, readyAt: [null, null], everReady: [false, false], roomCode: null, replays: 0, outcome: null };
  }

  // -------------------------------------------------------------------------
  // Fortschritt

  /**
   * Bringt alles auf den Stand: Rückzüge, Stichtage, Gruppen in den Baum, Sieger weiter,
   * nächste Schweizer Runde, Turnierende. Läuft, bis sich nichts mehr bewegt, weil eine
   * kampflose Partie die nächste auslösen kann.
   */
  private settle(): void {
    const now = this.deps.now();
    for (let pass = 0; pass < 200; pass++) {
      let moved = false;
      for (const match of this.s.matches) {
        // Vor Ort läuft eine aufgerufene Partie am Tisch; ein Rückzug entscheidet auch sie.
        if (match.status !== 'open' && !(isLocal(this.s) && match.status === 'running')) continue;
        const gone = match.slots.map((slot) => slot.player === null || this.s.players.find((p) => p.id === slot.player)?.withdrawn === true);
        if (gone[0] || gone[1]) {
          // Ein leerer Platz ist ein Freilos, ein Rückzug kampflos.
          const bye = match.slots.some((slot) => slot.player === null);
          this.decide(match, { winner: gone[0] && gone[1] ? null : gone[0] ? 1 : 0, draw: false, walkover: true, ...(bye ? { bye } : {}) });
          moved = true;
        } else if (!isLocal(this.s) && !isHeld(this.s, match) && now >= dueAt(this.s, match)) {
          this.decide(match, deadlineOutcome(match));
          moved = true;
        }
      }
      if (this.settleTables(now)) moved = true;
      if (this.fillBracket()) moved = true;
      if (this.format.advance(this.ctx)) moved = true;
      if (!moved) break;
    }
    if (isLocal(this.s)) assignFields(this.s, now);
    autoStart(this.s, now);
    if (isEvening(this.s)) autoStartTables(this.s, now, (stage) => this.s.stages[stage]?.startedAt === undefined);
    this.checkFinished();
    // Endzeit (#1643): Ist keine Runde mehr im Gang, endet das Turnier; sonst wird die laufende zu Ende gespielt.
    if (this.s.phase === 'running' && timeIsUp(this.s, now) && !roundInProgress(this.s)) this.finishEarly(false);
  }

  /**
   * Tische, die sich von selbst entscheiden: alle Sitze zurückgezogen bis auf höchstens einen,
   * oder (online) die Frist ist abgelaufen.
   */
  private settleTables(now: number): boolean {
    let moved = false;
    for (const table of this.s.tables ?? []) {
      if (table.status === 'done') continue;
      const gone = table.seats.map((id) => this.isWithdrawn(id));
      const remaining = gone.filter((g) => !g).length;
      if (table.status === 'open' && remaining <= 1) {
        decideTable(this.s, table, rerank(gone.map((g) => (g ? 1 : 0))), now, { walkover: true });
        moved = true;
      } else if (table.status === 'open' && !isLocal(this.s) && !isHeld(this.s, { stage: table.stage } as TournamentMatch) && now >= this.tableDue(table)) {
        decideTable(this.s, table, tableDeadlinePlaces(table), now, { walkover: true });
        moved = true;
      }
    }
    return moved;
  }

  private tableDue(table: TableGame): number {
    return dueAt(this.s, { stage: table.stage, openedAt: table.openedAt } as TournamentMatch);
  }

  private table(id: string): TableGame | undefined {
    return this.s.tables?.find((t) => t.id === id);
  }

  private fillBracket(): boolean {
    let moved = false;
    for (const match of this.s.matches) {
      if (match.status !== 'waiting') continue;
      // Liga nach Kalender: Der Spieltag hat noch nicht begonnen.
      if ((this.s.stages[match.stage]?.startsAt ?? 0) > this.deps.now() && this.s.settings.mode !== 'local') continue;
      let known = true;
      for (const slot of match.slots) {
        const source = slot.from;
        if (!source) continue;
        const resolved = this.resolveSource(source);
        if (resolved === undefined) known = false;
        else slot.player = resolved;
      }
      if (known) {
        match.status = 'open';
        match.openedAt = this.deps.now();
        moved = true;
      }
    }
    return moved;
  }

  /** Der Spieler einer Herkunft; null: niemand kam weiter; undefined: noch nicht entschieden. */
  private resolveSource(source: SlotSource): string | null | undefined {
    if (source.kind === 'groupPlace') {
      if (!this.groupSettled(source.group)) return undefined;
      return this.groupTable(source.group).filter((row) => !this.isWithdrawn(row.player))[source.place]?.player ?? null;
    }
    if (source.kind === 'bestThird') {
      // Erst wenn alle Gruppen feststehen, lassen sich die Dritten vergleichen.
      if (!this.s.groups.every((_, group) => this.groupSettled(group))) return undefined;
      const thirds = this.s.groups.flatMap((_, group) => {
        const row = this.groupTable(group).filter((r) => !this.isWithdrawn(r.player))[2];
        return row ? [row] : [];
      });
      const lot = new Map(seededShuffle(thirds.map((r) => r.player), `${this.s.seed}/dritte`).map((p, i) => [p, i]));
      thirds.sort((a, b) => b.points - a.points || b.scored - b.conceded - (a.scored - a.conceded) || b.scored - a.scored || b.wins - a.wins || lot.get(a.player)! - lot.get(b.player)!);
      return thirds[source.rank]?.player ?? null;
    }
    const match = this.match(source.match);
    if (!match?.outcome) return undefined;
    const { winner } = match.outcome;
    if (winner === null) return null;
    return match.slots[source.kind === 'winner' ? winner : 1 - winner]!.player;
  }

  private checkFinished(): void {
    if (this.s.phase !== 'running') return;
    const allDone = this.s.matches.every((m) => m.outcome);
    if (allDone && !this.format.moreRounds(this.ctx)) {
      this.s.phase = 'finished';
      this.s.finishedAt = this.deps.now();
    }
  }

  private decide(match: TournamentMatch, outcome: MatchOutcome): void {
    delete match.tableReport;
    match.outcome = outcome;
    match.status = 'done';
    match.finishedAt = this.deps.now();
    match.readyAt = [null, null];
    // Vor Ort ist die Partie vom Tisch; die Nummer bleibt zur Anzeige stehen.
    delete match.calledAt;
  }

  private reopen(match: TournamentMatch): void {
    match.status = 'open';
    match.roomCode = null;
    match.readyAt = [null, null];
    match.openedAt = this.deps.now();
  }

  /** Ein festgelegtes Ergebnis darf nichts umstoßen, woran schon andere Partien hängen. */
  private mayChange(match: TournamentMatch): boolean {
    return match.status !== 'done' || this.format.mayChangeDone(this.ctx, match);
  }

  /** Berichtigt eine Partie, nach der schon die nächste Runde ausgelost wurde: Die Folgerunde wird verworfen und neu ausgelost. */
  private rewind(match: TournamentMatch): void {
    if (match.status === 'done' && this.format.rewind && match.stage < lastStageOf(this.s)) this.format.rewind(this.ctx, match);
  }

  private needsWinner(match: TournamentMatch): boolean {
    return this.format.needsWinner(this.ctx, match);
  }

  private currentStage(): number {
    const openTable = this.s.tables?.find((t) => t.status !== 'done');
    if (openTable) return openTable.stage;
    const open = this.s.matches.find((m) => !m.outcome);
    return open ? open.stage : Math.max(0, this.s.stages.length - 1);
  }

  private groupMatches(group: number): TournamentMatch[] {
    return this.s.matches.filter((m) => m.group === group);
  }

  private groupSettled(group: number): boolean {
    const matches = this.groupMatches(group);
    return matches.length > 0 && matches.every((m) => m.outcome);
  }

  private groupTable(group: number): StandingRow[] {
    return standings(this.s.groups[group] ?? [], this.groupMatches(group), this.s.seed, this.s.scoring);
  }

  /** Spieleabend: Tabelle je Disziplin aus den Partien ihrer Spieltage. */
  private disciplineTables(): { id: string; table: StandingRow[] }[] {
    const ids = this.s.players.map((p) => p.id);
    return (this.s.disciplineOrder ?? []).map((id) => ({ id, table: standings(ids, this.scoredMatches().filter((m) => matchGame(this.s, m) === id), this.s.seed, this.s.scoring) }));
  }

  private overallTable(): StandingRow[] {
    return standings(this.s.players.map((p) => p.id), this.scoredMatches(), this.s.seed, this.s.scoring);
  }

  /** Tabelle der Formen mit Gesamttabelle (Schweizer System, Liga, Tischrunden, Last One Standing, Zufallspartner). */
  private tableRows(): StandingRow[] {
    const s = this.s;
    if (s.phase === 'signup') return [];
    if (isTables(s)) return tableStandings(scoredView(s));
    if (isLives(s)) return livesRows(scoredView(s));
    if (isDyp(s)) return dypRows(scoredView(s));
    return s.settings.format === 'swiss' || s.settings.format === 'league' ? this.overallTable() : [];
  }

  /**
   * Gesamtrangliste am Ende (für „Nächste Phase“ und Platzierungsspiele): bei Tabellenformen die Tabelle, mit
   * Platzierungsspielen deren Plätze, sonst Podium und danach, wer im Baum weiter kam.
   */
  private ranking(): string[] {
    return this.rankingWithTies().ranking;
  }

  /** Gleiche Zahl = gleicher Platz (Verlierer derselben K.-o.-Runde, TUR-7); nur im K.-o.-Zweig ohne Platzierungsspiele. */
  private rankingTies(): number[] | undefined {
    return this.rankingWithTies().ties;
  }

  private rankingWithTies(): { ranking: string[]; ties?: number[] } {
    const s = this.s;
    if (s.phase !== 'finished') return { ranking: [] };
    if (s.settings.placements) return { ranking: placementRanking(s) };
    const singles = s.players.filter((p) => !p.pair);
    const table = this.tableRows();
    // Zurückgezogene stehen am Ende, nicht vorn (TUR-6); die Reihenfolge sonst bleibt.
    if (table.length > 0) return { ranking: table.map((r) => r.player).sort((a, b) => (isWithdrawnId(s, a) ? 1 : 0) - (isWithdrawnId(s, b) ? 1 : 0)) };
    const depth = new Map<string, number>();
    const wins = new Map<string, number>();
    for (const m of s.matches) {
      m.slots.forEach((slot, side) => {
        if (!slot.player || !m.outcome || m.outcome.bye) return;
        depth.set(slot.player, Math.max(depth.get(slot.player) ?? 0, m.stage));
        if (m.outcome.winner === side) wins.set(slot.player, (wins.get(slot.player) ?? 0) + 1);
      });
    }
    const lot = new Map(seededShuffle(singles.map((p) => p.id), `${s.seed}/rang`).map((id, i) => [id, i]));
    const podium = this.podium();
    const rest = singles
      .map((p) => p.id)
      .filter((id) => !podium.includes(id))
      .sort((a, b) => (isWithdrawnId(s, a) ? 1 : 0) - (isWithdrawnId(s, b) ? 1 : 0) || (depth.get(b) ?? -1) - (depth.get(a) ?? -1) || (wins.get(b) ?? 0) - (wins.get(a) ?? 0) || lot.get(a)! - lot.get(b)!);
    // Wer in derselben Runde ausschied und gleich viele Siege hat, teilt sich den Platz (das Los ordnet nur die Anzeige).
    const group = (id: string) => `${isWithdrawnId(s, id) ? 1 : 0}/${depth.get(id) ?? -1}/${wins.get(id) ?? 0}`;
    const groups = new Map<string, number>();
    const ties = [...podium.map((_, i) => i), ...rest.map((id) => {
      const key = group(id);
      if (!groups.has(key)) groups.set(key, podium.length + groups.size);
      return groups.get(key)!;
    })];
    return { ranking: [...podium, ...rest], ties };
  }

  private podium(): string[] {
    return this.s.phase === 'finished' ? this.format.podium(this.ctx) : [];
  }

  private match(id: string): TournamentMatch | undefined {
    return this.s.matches.find((m) => m.id === id);
  }

  private playerByToken(token: string): TournamentPlayer | undefined {
    // Teilnehmer vor Ort haben keine Kennung.
    if (!token) return undefined;
    return this.s.players.find((p) => ownsToken(p, token));
  }

  private isWithdrawn(id: string): boolean {
    return this.s.players.find((p) => p.id === id)?.withdrawn === true;
  }

  /** `progress`: Ein Mensch hat das Turnier vorangebracht (Gegenteil: Fristablauf, Raumanlage). */
  private touch(progress = true): void {
    this.s.lastActivity = this.deps.now();
    if (progress && this.s.progressAt !== undefined) this.s.progressAt = this.s.lastActivity;
  }

  /** Wurde in diesem Turnier wirklich etwas gespielt? Freilose und Fristabläufe zählen nicht, Einträge der Leitung schon. */
  private hasResults(): boolean {
    return (
      this.s.matches.some((m) => m.outcome && (!m.outcome.walkover || (m.outcome.byLeader === true && m.outcome.winner !== null))) ||
      (this.s.tables ?? []).some((t) => t.status === 'done' && (!t.walkover || t.byLeader === true))
    );
  }
}

const lastStageOf = (s: TournamentSnapshot): number => Math.max(...s.matches.map((m) => m.stage));

function isWithdrawnId(s: TournamentSnapshot, id: string): boolean {
  return s.players.find((p) => p.id === id)?.withdrawn === true;
}
