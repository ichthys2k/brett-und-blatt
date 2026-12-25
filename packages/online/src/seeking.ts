import type { GameInfo } from '@brett-und-blatt/engine';
import { cleanAvatar, cleanPersonName } from './names';
import { PARTY_KEY_PATTERN } from './party';
import { parsePushSubscription, type ParsePushOptions, type PushSubscriptionData } from './push';

/**
 * Das Schwarze Brett „Wer hat Lust?“ (#65): Zettel mit Wunschspielen, „Bin dabei“ und ein Vorschlag,
 * sobald sich genug Leute für ein Spiel finden. Reine Logik ohne Anbieterbindung – der Cloudflare-Adapter hält sie
 * im Verzeichnis (`LobbyRegistry`) und legt bei einem Treffer den Raum an.
 *
 * **Kein freier Text:** Ein Zettel besteht aus Auswahllisten (Spiele, Spielerzahl, Stimmung); nur Name und Bild kommen
 * aus dem Profil und laufen durch denselben Filter wie überall (`cleanPersonName`).
 */

/** So lange hängt ein Zettel, wenn niemand ihn verlängert. */
export const SEEK_NOTE_MS = 30 * 60 * 1000;
/** So lange haben alle Zeit, einen Vorschlag zu bestätigen. */
export const SEEK_PROPOSAL_MS = 60 * 1000;
/** Ist die Verfasserin oder der Verfasser so lange nicht mehr verbunden, nimmt das Brett den Zettel ab. */
export const SEEK_AWAY_MS = 2 * 60 * 1000;
/** Höchstens so viele Zettel hängen zugleich; der älteste fällt zuerst heraus. */
export const SEEK_MAX_NOTES = 200;
/** Höchstens so viele Zettel je Absenderadresse (SRV-B-10); der älteste dieser Adresse fällt zuerst heraus. */
export const SEEK_MAX_NOTES_PER_SOURCE = 5;
/** Höchstens so viele Wunschspiele je Zettel. */
export const SEEK_MAX_GAMES = 3;
/** Höchstens so viele Zustimmende je Zettel (SRV-C-2): mit Wegwerf-Kennungen füllt sich sonst das Speicherobjekt. */
export const SEEK_MAX_VOTERS_PER_NOTE = 30;
/** Höchstens so viele Namen von Zustimmenden im ganzen Brett (SRV-C-2). */
export const SEEK_MAX_NAMES = 600;
/** „Bin dabei“ höchstens so oft je Minute und Person. */
export const SEEK_VOTES_PER_MINUTE = 5;
/** Ein neuer Zettel frühestens so lange nach dem letzten Versuch. */
export const SEEK_POST_GAP_MS = 10 * 1000;
/** Kennung für „Egal, überrascht mich“ – beim Treffer zieht das Brett ein passendes Spiel. */
export const SEEK_ANY = 'random';

export const SEEK_MOODS = ['relaxed', 'serious', 'kids', 'learning'] as const;
export type SeekMood = (typeof SEEK_MOODS)[number];
export const SEEK_SEATS = ['any', '2', '3-4', '5+'] as const;
export type SeekSeats = (typeof SEEK_SEATS)[number];

/** Was das Brett über ein Spiel wissen muss – kommt vom Spieleserver. */
export interface SeekGame {
  id: string;
  min: number;
  max: number;
}

/**
 * Darf ein Spiel aufs Brett? Es braucht mindestens zwei Plätze; Spiele mit Freitext (`GameInfo.freeText`, auch in der Fassung „Mit Fragen“)
 * gibt es nur an privaten Tischen, eine Gruppe vom Brett spielt unter Fremden (docs/jugendschutz.md).
 */
export const boardEligible = (info: Pick<GameInfo, 'players' | 'freeText'>): boolean => info.players.max >= 2 && !info.freeText;

export interface SeekDeps {
  now(): number;
  /** Ein online angebotenes Spiel (kein Entwurf) oder undefined. */
  game(id: string): SeekGame | undefined;
  /** Alle online angebotenen Spiele – für „Egal“. */
  games(): SeekGame[];
  /** Eine offene Runde (öffentlich, mit freien Plätzen) oder undefined – für Zettel, die auf einen Raum zeigen. */
  room(code: string): { gameId: string } | undefined;
  random(): number;
  /** Hat diese Person Hinweise aufs Gerät eingeschaltet? Dann bleibt ihr Zettel auch bei geschlossenem Browser hängen. */
  keepAway?(owner: string): boolean;
}

interface Proposal {
  gameId: string;
  /** Verfasser zuerst. */
  members: string[];
  confirmed: string[];
  deadline: number;
}

interface Note {
  id: string;
  owner: string;
  name: string;
  avatar: string;
  games: string[];
  seats: SeekSeats;
  mood: SeekMood;
  createdAt: number;
  expiresAt: number;
  /** Zustimmungen je Spiel (Kennungen der Zustimmenden, in der Reihenfolge des Eintreffens). */
  votes: Record<string, string[]>;
  proposal: Proposal | null;
  /** Seit wann der Verfasser nicht mehr verbunden ist (null: verbunden). */
  awaySince: number | null;
  /** Zettel „Mitspieler gesucht“ für eine offene Runde: Code des Raums. Hier stimmt niemand ab, man geht direkt hinein. */
  room?: string;
  /** Zettel „Party sucht Mitglieder“: Code der Party. Wie bei `room` stimmt hier niemand ab, man tritt direkt bei. */
  party?: string;
  /** Gehashte Absenderadresse des Verfassers (nie die Adresse selbst) – nur für die Obergrenze je Adresse. */
  source?: string;
}

/** Was nach außen dringt: ein Treffer, aus dem der Adapter einen Raum macht. */
export interface SeekMatch {
  gameId: string;
  /** Die Verfasserin oder der Verfasser wird Raumleitung. */
  host: string;
  /** Alle, die bestätigt haben (Verfasser zuerst). */
  owners: string[];
}

export interface SeekPostInput {
  name: string;
  avatar: string;
  games: string[];
  seats: string;
  mood: string;
}

export type SeekError = 'name' | 'games' | 'seats' | 'mood' | 'busy' | 'rate' | 'unknown' | 'own' | 'gone' | 'room' | 'party';

export interface SeekResult {
  ok: boolean;
  error?: SeekError;
  /** Fertige Treffer (bestätigt) – der Adapter legt jeweils einen Raum an. */
  matches: SeekMatch[];
}

/** Ein Zettel, wie ihn eine bestimmte Person sieht. */
export interface SeekNoteView {
  id: string;
  name: string;
  avatar: string;
  games: string[];
  seats: SeekSeats;
  mood: SeekMood;
  expiresAt: number;
  /** Zustimmungen je Spiel. */
  votes: Record<string, number>;
  mine: boolean;
  /** Zettel für eine offene Runde: Code des Raums (statt „Bin dabei“ gibt es „Mitspielen“). */
  room?: string;
  /** Zettel „Party sucht Mitglieder“: Code der Party (statt „Bin dabei“ gibt es „Party beitreten“). */
  party?: string;
  /** Das Spiel, für das diese Person hier „Bin dabei“ gewählt hat. */
  joined: string | null;
}

export interface SeekProposalView {
  noteId: string;
  gameId: string;
  /** Namen aller Beteiligten (Verfasser zuerst). */
  names: string[];
  confirmed: number;
  total: number;
  deadline: number;
  youConfirmed: boolean;
}

export interface SeekBoardView {
  notes: SeekNoteView[];
  /** Ein Vorschlag, an dem diese Person beteiligt ist und den sie noch bestätigen muss oder bestätigt hat. */
  proposal: SeekProposalView | null;
}

export interface SeekSaved {
  notes: Note[];
  nextId: number;
  /** Namen der Zustimmenden (für den Vorschlag „Mau-Mau mit Anna, Ben …“). */
  names?: Record<string, string>;
}

const need = (game: SeekGame): number => Math.max(2, game.min);

/** Das Schwarze Brett: Zettel, Zustimmungen und Vorschläge. */
export class SeekingBoard {
  private notes: Note[] = [];
  private nextId = 1;
  private names: Record<string, string> = {};
  private readonly voteTimes = new Map<string, number[]>();
  private readonly lastPost = new Map<string, number>();

  /** Merkt den Zeitpunkt des Aushangs; alte Einträge (längst über der Sperrfrist) fliegen raus, damit die Karte nicht wächst (SRV-B-20). */
  private rememberPost(owner: string, now: number): void {
    this.lastPost.set(owner, now);
    if (this.lastPost.size > 500) for (const [key, at] of this.lastPost) if (now - at >= SEEK_POST_GAP_MS) this.lastPost.delete(key);
  }

  constructor(private readonly deps: SeekDeps, saved?: SeekSaved) {
    if (saved) {
      this.notes = saved.notes.filter((note) => this.settleGames(note));
      this.nextId = saved.nextId;
      // Alte Speicherstände tragen Namen ohne Zettel (SRV-C-2): nur behalten, wer noch vorkommt.
      this.names = saved.names ?? {};
      this.pruneNames();
    }
  }

  /**
   * Zettel aus älteren Ständen: Spiele, die es am Brett nicht (mehr) gibt, fallen samt Zustimmungen und Vorschlag weg. false, wenn dem
   * Zettel damit kein Spiel bleibt.
   */
  private settleGames(note: Note): boolean {
    if (note.room !== undefined || note.party !== undefined) return true;
    const known = (id: string) => id === SEEK_ANY || this.deps.game(id) !== undefined;
    if (note.games.every(known) && (!note.proposal || known(note.proposal.gameId))) return true;
    note.games = note.games.filter(known);
    note.votes = Object.fromEntries(Object.entries(note.votes).filter(([id]) => known(id)));
    if (note.proposal && !known(note.proposal.gameId)) note.proposal = null;
    return note.games.length > 0;
  }

  get size(): number {
    return this.notes.length;
  }

  /** Zahl der Zettel, die `tick()` jetzt nicht abräumen würde – ändert nichts (für die Zählabfrage, SRV-C-1). */
  liveCount(): number {
    const now = this.deps.now();
    return this.notes.filter((note) => !this.isStale(note, now)).length;
  }

  /** Hat diese Person einen eigenen Zettel oder eine Stimme auf einem Zettel? (Nur dann nimmt das Brett ein Push-Abo an.) */
  hasPresence(owner: string): boolean {
    return this.notes.some((n) => n.owner === owner || Object.values(n.votes).some((ids) => ids.includes(owner)));
  }

  toJSON(): SeekSaved {
    return { notes: structuredClone(this.notes), nextId: this.nextId, names: { ...this.names } };
  }

  // -------------------------------------------------------------------------
  // Zettel

  post(owner: string, input: SeekPostInput, source?: string): SeekResult {
    const now = this.deps.now();
    const fail = (error: SeekError): SeekResult => ({ ok: false, error, matches: [] });
    if (now - (this.lastPost.get(owner) ?? -Infinity) < SEEK_POST_GAP_MS) return fail('rate');
    this.rememberPost(owner, now);
    const name = cleanPersonName(input.name);
    if (!name) return fail('name');
    const games = [...new Set(input.games)];
    if (games.length > SEEK_MAX_GAMES) return fail('games');
    if (games.some((id) => id !== SEEK_ANY && !this.deps.game(id))) return fail('games');
    if (!(SEEK_SEATS as readonly string[]).includes(input.seats)) return fail('seats');
    if (!(SEEK_MOODS as readonly string[]).includes(input.mood)) return fail('mood');
    // Höchstens ein Zettel je Person: ein neuer ersetzt den alten.
    this.removeNoteOf(owner);
    this.notes.push({
      id: `z${this.nextId++}`,
      owner,
      name,
      avatar: cleanAvatar(input.avatar),
      games: games.length === 0 ? [SEEK_ANY] : games,
      seats: input.seats as SeekSeats,
      mood: input.mood as SeekMood,
      createdAt: now,
      expiresAt: now + SEEK_NOTE_MS,
      votes: {},
      proposal: null,
      awaySince: null,
      ...(source ? { source } : {}),
    });
    this.limitSource(source);
    // Zu viele Zettel: der älteste fällt heraus.
    while (this.notes.length > SEEK_MAX_NOTES) this.removeNote(this.notes[0]!);
    return { ok: true, matches: [] };
  }

  /**
   * „Mitspieler gesucht“ für eine bestehende offene Runde (Konzept Punkt 5): Der Zettel zeigt auf den Raum, das Brett
   * prüft, dass er wirklich in „Offene Runden“ steht, und nimmt den Zettel ab, sobald er dort fehlt.
   */
  postRoom(owner: string, input: { name: string; avatar: string; code: string; seats: string; mood: string }, source?: string): SeekResult {
    const now = this.deps.now();
    const fail = (error: SeekError): SeekResult => ({ ok: false, error, matches: [] });
    if (now - (this.lastPost.get(owner) ?? -Infinity) < SEEK_POST_GAP_MS) return fail('rate');
    this.rememberPost(owner, now);
    const name = cleanPersonName(input.name);
    if (!name) return fail('name');
    const room = this.deps.room(input.code);
    if (!room) return fail('room');
    if (!(SEEK_SEATS as readonly string[]).includes(input.seats)) return fail('seats');
    if (!(SEEK_MOODS as readonly string[]).includes(input.mood)) return fail('mood');
    this.removeNoteOf(owner);
    this.notes.push({
      id: `z${this.nextId++}`,
      owner,
      name,
      avatar: cleanAvatar(input.avatar),
      games: [room.gameId],
      seats: input.seats as SeekSeats,
      mood: input.mood as SeekMood,
      createdAt: now,
      expiresAt: now + SEEK_NOTE_MS,
      votes: {},
      proposal: null,
      awaySince: null,
      room: input.code,
      ...(source ? { source } : {}),
    });
    this.limitSource(source);
    while (this.notes.length > SEEK_MAX_NOTES) this.removeNote(this.notes[0]!);
    return { ok: true, matches: [] };
  }

  /**
   * Würde `postParty` diesen Zettel ablehnen? Ändert nichts. Der Adapter fragt vorher, damit eine Party nicht dauerhaft
   * still wird, ohne dass der Zettel überhaupt hängt.
   */
  partyNoteError(owner: string, input: { name: string; seats: string; mood: string }): SeekError | null {
    if (this.deps.now() - (this.lastPost.get(owner) ?? -Infinity) < SEEK_POST_GAP_MS) return 'rate';
    if (!cleanPersonName(input.name)) return 'name';
    if (!(SEEK_SEATS as readonly string[]).includes(input.seats)) return 'seats';
    if (!(SEEK_MOODS as readonly string[]).includes(input.mood)) return 'mood';
    return null;
  }

  /** Hängt gerade ein Zettel „Party sucht Mitglieder“ für diese Party? */
  hasPartyNote(party: string): boolean {
    return this.notes.some((note) => note.party === party);
  }

  /**
   * „Party sucht Mitglieder“: Der Adapter hat vorher geprüft, dass die Leitung der Party den Zettel aufhängt und Plätze
   * frei sind, und die Party dauerhaft still gestellt (`Party.advertise`). Der Zettel trägt kein Spiel, nur Stimmung und Wunschzahl; wer beitritt, geht in die Party, nicht
   * in einen Raum. Er läuft wie jeder Zettel nach 30 Minuten ab.
   */
  postParty(owner: string, input: { name: string; avatar: string; party: string; seats: string; mood: string }, source?: string): SeekResult {
    const now = this.deps.now();
    const error = this.partyNoteError(owner, input);
    if (error !== 'rate') this.rememberPost(owner, now);
    const name = cleanPersonName(input.name);
    if (error || !name) return { ok: false, error: error ?? 'name', matches: [] };
    this.removeNoteOf(owner);
    this.notes.push({
      id: `z${this.nextId++}`,
      owner,
      name,
      avatar: cleanAvatar(input.avatar),
      games: [],
      seats: input.seats as SeekSeats,
      mood: input.mood as SeekMood,
      createdAt: now,
      expiresAt: now + SEEK_NOTE_MS,
      votes: {},
      proposal: null,
      awaySince: null,
      party: input.party,
      ...(source ? { source } : {}),
    });
    this.limitSource(source);
    while (this.notes.length > SEEK_MAX_NOTES) this.removeNote(this.notes[0]!);
    return { ok: true, matches: [] };
  }

  withdraw(owner: string): SeekResult {
    const had = this.removeNoteOf(owner);
    return { ok: had, ...(had ? {} : { error: 'unknown' as const }), matches: [] };
  }

  /** Der Zettel hängt wieder volle 30 Minuten. */
  extend(owner: string): SeekResult {
    const note = this.notes.find((n) => n.owner === owner);
    if (!note) return { ok: false, error: 'unknown', matches: [] };
    note.expiresAt = this.deps.now() + SEEK_NOTE_MS;
    return { ok: true, matches: [] };
  }

  /** Die Verfasserin oder der Verfasser ist weg oder wieder da. */
  markAway(owner: string, away: boolean): boolean {
    const note = this.notes.find((n) => n.owner === owner);
    // Wer eine offene Runde ausschreibt, sitzt im Raum und ist nicht auf der Brett-Seite – dort zählt das Weggehen nicht.
    if (!note || note.room !== undefined || note.party !== undefined) return false;
    const before = note.awaySince;
    note.awaySince = away ? (note.awaySince ?? this.deps.now()) : null;
    return note.awaySince !== before;
  }

  // -------------------------------------------------------------------------
  // Zustimmen und Bestätigen

  /** „Bin dabei“: für ein Spiel auf einem fremden Zettel. Eine Stimme je Person und Zettel (die neue ersetzt die alte). */
  join(voter: string, noteId: string, gameId: string, voterName = 'Jemand'): SeekResult {
    const note = this.notes.find((n) => n.id === noteId);
    if (!note) return { ok: false, error: 'gone', matches: [] };
    if (note.owner === voter) return { ok: false, error: 'own', matches: [] };
    if (note.room !== undefined || note.party !== undefined) return { ok: false, error: 'room', matches: [] };
    if (!note.games.includes(gameId)) return { ok: false, error: 'games', matches: [] };
    const now = this.deps.now();
    const already = Object.values(note.votes).some((ids) => ids.includes(voter));
    if (!already && (Object.values(note.votes).reduce((sum, ids) => sum + new Set(ids).size, 0) >= SEEK_MAX_VOTERS_PER_NOTE || (!(voter in this.names) && Object.keys(this.names).length >= SEEK_MAX_NAMES))) return { ok: false, error: 'busy', matches: [] };
    const times = (this.voteTimes.get(voter) ?? []).filter((t) => now - t < 60_000);
    if (times.length >= SEEK_VOTES_PER_MINUTE) return { ok: false, error: 'rate', matches: [] };
    this.voteTimes.set(voter, [...times, now]);
    // Die Karte der Stimmzeiten wächst sonst mit jeder Wegwerf-Kennung (SRV-C-2).
    if (this.voteTimes.size > 500) for (const [key, list] of this.voteTimes) if (list.every((t) => now - t >= 60_000)) this.voteTimes.delete(key);
    this.removeVote(note, voter);
    (note.votes[gameId] ??= []).push(voter);
    this.names[voter] = cleanPersonName(voterName) ?? 'Jemand';
    this.maybePropose(note);
    return { ok: true, matches: [] };
  }

  unjoin(voter: string, noteId: string): SeekResult {
    const note = this.notes.find((n) => n.id === noteId);
    if (!note) return { ok: false, error: 'gone', matches: [] };
    this.dropVoter(note, voter);
    this.maybePropose(note);
    return { ok: true, matches: [] };
  }

  /** Ein Vorschlag wird bestätigt oder abgelehnt (Ablehnen nimmt die Stimme zurück). */
  confirm(owner: string, noteId: string, ok: boolean): SeekResult {
    const note = this.notes.find((n) => n.id === noteId);
    const proposal = note?.proposal;
    if (!note || !proposal || !proposal.members.includes(owner) || proposal.confirmed.includes(owner)) return { ok: false, error: 'gone', matches: [] };
    if (!ok) {
      this.dropVoter(note, owner);
      this.maybePropose(note);
      return { ok: true, matches: [] };
    }
    proposal.confirmed.push(owner);
    const matches = proposal.confirmed.length === proposal.members.length ? this.complete(note) : [];
    return { ok: true, matches };
  }

  /** Abgelaufene Zettel und Vorschläge abräumen; liefert Treffer, deren Frist mit genug Bestätigungen endete. */
  tick(): SeekMatch[] {
    const now = this.deps.now();
    const matches: SeekMatch[] = [];
    for (const note of [...this.notes]) {
      if (!this.notes.includes(note)) continue;
      if (this.isStale(note, now)) {
        this.removeNote(note);
        continue;
      }
      const proposal = note.proposal;
      if (!proposal || proposal.deadline > now) continue;
      const game = this.deps.game(proposal.gameId);
      if (game && proposal.confirmed.length >= need(game)) {
        // Genug haben bestätigt: Es geht mit denen los, die da sind.
        matches.push(...this.complete(note, proposal.confirmed));
      } else {
        for (const member of proposal.members) if (!proposal.confirmed.includes(member)) this.dropVoter(note, member);
        note.proposal = null;
        this.maybePropose(note);
      }
    }
    return matches;
  }

  /** Wann `tick()` das nächste Mal etwas ändert; null bei leerem Brett. */
  nextWakeup(): number | null {
    let next: number | null = null;
    const consider = (at: number) => {
      if (next === null || at < next) next = at;
    };
    for (const note of this.notes) {
      consider(note.expiresAt);
      if (note.awaySince !== null && !this.deps.keepAway?.(note.owner)) consider(note.awaySince + SEEK_AWAY_MS);
      if (note.proposal) consider(note.proposal.deadline);
    }
    return next;
  }

  /**
   * Was für Hinweise aufs Gerät zählt: Zustimmungen auf dem eigenen Zettel und ein Vorschlag, der auf die eigene
   * Zusage wartet. Der Adapter vergleicht vorher und nachher.
   */
  pushSignature(owner: string): { votes: number; proposal: string | null } {
    const note = this.notes.find((n) => n.owner === owner);
    const votes = note ? Object.values(note.votes).reduce((sum, ids) => sum + ids.length, 0) : 0;
    let proposal: string | null = null;
    for (const n of this.notes) {
      const p = n.proposal;
      if (p && p.members.includes(owner) && !p.confirmed.includes(owner)) proposal = `${n.id}:${p.gameId}`;
    }
    return { votes, proposal };
  }

  // -------------------------------------------------------------------------
  // Sicht

  view(viewer: string | null): SeekBoardView {
    const notes = [...this.notes]
      .sort((a, b) => b.createdAt - a.createdAt)
      .map<SeekNoteView>((note) => ({
        id: note.id,
        name: note.name,
        avatar: note.avatar,
        games: note.games,
        seats: note.seats,
        mood: note.mood,
        expiresAt: note.expiresAt,
        votes: Object.fromEntries(Object.entries(note.votes).map(([gameId, ids]) => [gameId, ids.length])),
        mine: viewer !== null && note.owner === viewer,
        ...(note.room !== undefined ? { room: note.room } : {}),
        ...(note.party !== undefined ? { party: note.party } : {}),
        joined: viewer === null ? null : (Object.entries(note.votes).find(([, ids]) => ids.includes(viewer))?.[0] ?? null),
      }));
    let proposal: SeekProposalView | null = null;
    if (viewer !== null) {
      for (const note of this.notes) {
        const p = note.proposal;
        if (!p || !p.members.includes(viewer)) continue;
        if (proposal === null || p.deadline < proposal.deadline) {
          proposal = {
            noteId: note.id,
            gameId: p.gameId,
            names: p.members.map((id) => (id === note.owner ? note.name : (this.names[id] ?? 'Jemand'))),
            confirmed: p.confirmed.length,
            total: p.members.length,
            deadline: p.deadline,
            youConfirmed: p.confirmed.includes(viewer),
          };
        }
      }
    }
    return { notes, proposal };
  }

  // -------------------------------------------------------------------------
  // Intern

  private removeVote(note: Note, voter: string): void {
    for (const [gameId, ids] of Object.entries(note.votes)) {
      const kept = ids.filter((id) => id !== voter);
      if (kept.length === 0) delete note.votes[gameId];
      else note.votes[gameId] = kept;
    }
    this.pruneNames();
  }

  /** Abgelaufen, verwaist oder ohne offene Runde: das würde `tick()` abräumen. */
  private isStale(note: Note, now: number): boolean {
    return note.expiresAt <= now || (note.awaySince !== null && now - note.awaySince >= SEEK_AWAY_MS && !this.deps.keepAway?.(note.owner)) || (note.room !== undefined && !this.deps.room(note.room));
  }

  /** Zu viele Zettel von einer Adresse: die ältesten dieser Adresse fallen heraus. */
  private limitSource(source: string | undefined): void {
    if (!source) return;
    for (;;) {
      const mine = this.notes.filter((n) => n.source === source);
      if (mine.length <= SEEK_MAX_NOTES_PER_SOURCE) return;
      this.removeNote(mine[0]!);
    }
  }

  /** `names` behält nur Kennungen, die noch in einer Stimme oder einem Vorschlag vorkommen (Datenschutz, Speicher). */
  private pruneNames(): void {
    const used = new Set<string>();
    for (const note of this.notes) {
      for (const ids of Object.values(note.votes)) for (const id of ids) used.add(id);
      for (const id of note.proposal?.members ?? []) used.add(id);
    }
    for (const id of Object.keys(this.names)) if (!used.has(id)) delete this.names[id];
  }

  /** Stimme zurücknehmen und aus einem laufenden Vorschlag streichen. */
  private dropVoter(note: Note, voter: string): void {
    this.removeVote(note, voter);
    const proposal = note.proposal;
    if (!proposal) return;
    proposal.members = proposal.members.filter((id) => id !== voter);
    proposal.confirmed = proposal.confirmed.filter((id) => id !== voter);
    const game = this.deps.game(proposal.gameId);
    // Zu wenige übrig: der Vorschlag fällt weg (die Zustimmungen der anderen bleiben).
    if (!game || proposal.members.length < need(game)) note.proposal = null;
    this.pruneNames();
  }

  private removeNoteOf(owner: string): boolean {
    const note = this.notes.find((n) => n.owner === owner);
    if (note) this.removeNote(note);
    return Boolean(note);
  }

  /** Zettel abnehmen; Beteiligte an dessen Vorschlag bleiben auf anderen Zetteln unberührt. */
  private removeNote(note: Note): void {
    this.notes = this.notes.filter((n) => n !== note);
    this.pruneNames();
  }

  /** Eine Person ist vermittelt: Zettel und Zustimmungen überall weg, aus anderen Vorschlägen heraus. */
  private removePerson(owner: string): void {
    this.removeNoteOf(owner);
    for (const note of [...this.notes]) {
      const hadVote = Object.values(note.votes).some((ids) => ids.includes(owner));
      if (hadVote || note.proposal?.members.includes(owner)) {
        this.dropVoter(note, owner);
        this.maybePropose(note);
      }
    }
  }

  /** Hat ein Spiel genug Zustimmungen, entsteht ein Vorschlag (nie zwei zugleich auf einem Zettel). */
  private maybePropose(note: Note): void {
    if (note.proposal) return;
    const now = this.deps.now();
    for (const gameId of note.games) {
      const voters = note.votes[gameId] ?? [];
      let resolved = gameId === SEEK_ANY ? undefined : this.deps.game(gameId);
      if (gameId === SEEK_ANY) {
        // „Egal“: ein Spiel ziehen, das zu den bisher Beteiligten passt.
        const count = Math.min(voters.length + 1, 99);
        const pool = this.deps.games().filter((g) => g.min <= count && count <= g.max && g.max >= 2);
        if (voters.length < 1 || pool.length === 0) continue;
        resolved = pool[Math.floor(this.deps.random() * pool.length)]!;
      }
      if (!resolved || voters.length + 1 < need(resolved)) continue;
      const members = [note.owner, ...voters.slice(0, resolved.max - 1)];
      note.proposal = { gameId: resolved.id, members, confirmed: [note.owner], deadline: now + SEEK_PROPOSAL_MS };
      return;
    }
  }

  /** Alle (oder die Bestätigten) sind vermittelt: Treffer melden und alle von der Tafel nehmen. */
  private complete(note: Note, who?: string[]): SeekMatch[] {
    const proposal = note.proposal!;
    const owners = who ?? proposal.confirmed;
    const match: SeekMatch = { gameId: proposal.gameId, host: note.owner, owners: [...owners] };
    for (const owner of owners) this.removePerson(owner);
    this.removeNote(note);
    return [match];
  }
}

// ---------------------------------------------------------------------------
// Nachrichten zwischen Browser und Brett

export type BoardClientMessage =
  /** Erste Nachricht: die geheime Geräte-Kennung (daraus bildet der Server eine Kurzkennung). */
  | { type: 'hello'; token: string }
  | { type: 'post'; name: string; avatar: string; games: string[]; seats: string; mood: string }
  | { type: 'withdraw' }
  | { type: 'extend' }
  /** „Mitspieler gesucht“ für eine offene Runde (Code des Raums). */
  | { type: 'postRoom'; name: string; avatar: string; code: string; seats: string; mood: string }
  /**
   * „Party sucht Mitglieder“ (Code der Party): Die Party bleibt danach dauerhaft ohne Sprache. `key` ist der eigene
   * Schlüssel aus dem `hello` der Party; ohne ihn oder ohne Leitung kommt der Fehler `party`.
   */
  | { type: 'postParty'; name: string; avatar: string; code: string; seats: string; mood: string; key?: string }
  | { type: 'join'; noteId: string; gameId: string; name: string }
  | { type: 'unjoin'; noteId: string }
  | { type: 'confirm'; noteId: string; ok: boolean }
  /** Hinweise aufs Gerät (Web Push): Abo des Browsers melden oder widerrufen. */
  | { type: 'pushSubscribe'; subscription: PushSubscriptionData }
  | { type: 'pushUnsubscribe' };

export type BoardServerMessage =
  | { type: 'pushState'; enabled: boolean }
  | ({ type: 'board'; you: string | null } & SeekBoardView)
  /**
   * Eine Gruppe hat sich gefunden: Der Raum steht, alle gehen hinein. `party` ist der Code einer frisch angelegten
   * Party für dieselbe Gruppe (nur bei 2 bis `PARTY_MAX_MEMBERS` Personen): jede Person darf selbst entscheiden,
   * ob sie beitritt; wer nicht beitritt, bleibt ohne Party.
   */
  | { type: 'matched'; code: string; gameId: string; party?: string }
  | { type: 'boardError'; error: SeekError | 'hello' | 'message' };

const isStr = (v: unknown, max: number): v is string => typeof v === 'string' && v.length > 0 && v.length <= max;

/** Liest eine Nachricht vom Brett-Browser; alles Ungültige ergibt null. */
export function parseBoardMessage(raw: string, push: ParsePushOptions = {}): BoardClientMessage | null {
  if (raw.length > 2000) return null;
  let m: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;
    m = parsed as Record<string, unknown>;
  } catch {
    return null;
  }
  switch (m.type) {
    case 'hello':
      return isStr(m.token, 200) && m.token.length >= 32 ? { type: 'hello', token: m.token } : null;
    case 'post':
      return typeof m.name === 'string' && m.name.length <= 100 && isStr(m.avatar, 20) && Array.isArray(m.games) && m.games.length <= 10 && m.games.every((g) => isStr(g, 60)) && isStr(m.seats, 10) && isStr(m.mood, 20)
        ? { type: 'post', name: m.name, avatar: m.avatar, games: m.games as string[], seats: m.seats, mood: m.mood }
        : null;
    case 'postRoom':
      return typeof m.name === 'string' && m.name.length <= 100 && isStr(m.avatar, 20) && isStr(m.code, 40) && isStr(m.seats, 10) && isStr(m.mood, 20)
        ? { type: 'postRoom', name: m.name, avatar: m.avatar, code: m.code, seats: m.seats, mood: m.mood }
        : null;
    case 'postParty':
      return typeof m.name === 'string' && m.name.length <= 100 && isStr(m.avatar, 20) && isStr(m.code, 40) && isStr(m.seats, 10) && isStr(m.mood, 20)
        ? { type: 'postParty', name: m.name, avatar: m.avatar, code: m.code, seats: m.seats, mood: m.mood, ...(typeof m.key === 'string' && PARTY_KEY_PATTERN.test(m.key) ? { key: m.key } : {}) }
        : null;
    case 'join':
      return isStr(m.noteId, 20) && isStr(m.gameId, 60) && typeof m.name === 'string' && m.name.length <= 100 ? { type: 'join', noteId: m.noteId, gameId: m.gameId, name: m.name } : null;
    case 'unjoin':
      return isStr(m.noteId, 20) ? { type: 'unjoin', noteId: m.noteId } : null;
    case 'confirm':
      return isStr(m.noteId, 20) && typeof m.ok === 'boolean' ? { type: 'confirm', noteId: m.noteId, ok: m.ok } : null;
    case 'pushSubscribe': {
      const subscription = parsePushSubscription(m.subscription, push);
      return subscription ? { type: 'pushSubscribe', subscription } : null;
    }
    case 'withdraw':
    case 'extend':
    case 'pushUnsubscribe':
      return { type: m.type };
    default:
      return null;
  }
}
