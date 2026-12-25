import type { RosterEntry } from './teams';

/*
 * Vertrag zwischen einem Strategie-Spiel und der gemeinsamen Runde (`../ui/useMatch.ts`). Das Spiel ist reine Logik:
 * Der Host hält den Stand, wendet Befehle an und schickt jedem Mitglied einen Rahmen, der nur enthält, was sein Team sieht.
 */
export interface StratGame<State, Command, Frame, Options> {
  id: string;
  /** Rechenschritte je Sekunde (Host) und Rahmen je Sekunde (Netz, höchstens 12). */
  tickHz: number;
  frameHz: number;
  perTeam: number;
  defaultOptions: Options;
  validOptions(value: unknown): value is Options;
  /** Neuer Stand; `seed` bestimmt Karte und Zufall. Plätze ohne Mensch spielen Bots. */
  create(options: Options, roster: readonly RosterEntry[], seed: string): State;
  /** Rechnet einen Schritt an Ort und Stelle. */
  tick(state: State, dt: number): void;
  validCommand(value: unknown): value is Command;
  /** Wendet den Befehl eines Mitglieds an; unerlaubte Befehle (fremde Figuren, kein Vorrat …) bleiben wirkungslos. */
  command(state: State, memberId: string, command: Command): void;
  /** Ändert die Menschen während der Runde (Beitritt, Weggang); frei werdende Plätze übernimmt der Bot. */
  setRoster(state: State, roster: readonly RosterEntry[]): void;
  /** Rahmen Nummer `n` für ein Mitglied: nur die Sicht seines Teams. */
  frame(state: State, memberId: string, n: number): Frame;
  validFrame(value: unknown): value is Frame;
  /** Kompakter Stand für die Übergabe an die nächste Raumleitung (höchstens etwa 7 KB als JSON). */
  save(state: State): unknown;
  load(save: unknown, roster: readonly RosterEntry[]): State | null;
  isOver(state: State): boolean;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyStratGame = StratGame<any, any, any, any>;

export interface LobbyState<Options = unknown> {
  phase: 'lobby' | 'run';
  /** Zählt gestartete Runden; ein neuer Wert heißt: alles von vorn. */
  round: number;
  options: Options;
  seed: string;
  roster: RosterEntry[];
}

/** Alles, was die Runde über das Welt-Netz schickt (`sync` = Stand für die nächste Raumleitung). */
export type MatchWire<Command = unknown, Frame = unknown, Options = unknown> =
  | { t: 'lobby'; lobby: LobbyState<Options> }
  | { t: 'wunsch'; team?: 1 | 2; pick?: string }
  | { t: 'befehl'; round: number; c: Command }
  | { t: 'rahmen'; round: number; n: number; f: Frame }
  | { t: 'sync'; round: number; save: unknown };

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const shortText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;

export function validLobby(v: unknown, game: AnyStratGame): v is LobbyState {
  if (!isObj(v)) return false;
  return (
    (v.phase === 'lobby' || v.phase === 'run') &&
    Number.isInteger(v.round) &&
    (v.round as number) >= 0 &&
    shortText(v.seed, 64) &&
    game.validOptions(v.options) &&
    Array.isArray(v.roster) &&
    v.roster.length <= game.perTeam * 2 &&
    v.roster.every((r: unknown) => isObj(r) && shortText(r.id, 64) && shortText(r.name, 64) && (r.team === 1 || r.team === 2) && shortText(r.pick, 24))
  );
}

/** Angezeigte Namen stammen aus dem Raum, nicht aus der Nachricht der Leitung. */
export function namesFromRoom<R extends { id: string; name: string }>(roster: readonly R[], members: readonly { id: string; name: string }[]): R[] {
  const names = new Map(members.map((m) => [m.id, m.name.slice(0, 64)]));
  return roster.map((r) => ({ ...r, name: names.get(r.id) ?? 'Gast' }));
}

/** Wer darf was schicken? Aufstellung, Rahmen und Übergabe nur die Raumleitung; Wünsche und Befehle jedes Mitglied für sich. */
export function acceptMatchWire(game: AnyStratGame, from: string, value: unknown, hostId: string | null): value is MatchWire {
  if (!isObj(value)) return false;
  const fromHost = hostId !== null && from === hostId;
  switch (value.t) {
    case 'lobby':
      return fromHost && validLobby(value.lobby, game);
    case 'wunsch':
      return (value.team === undefined || value.team === 1 || value.team === 2) && (value.pick === undefined || shortText(value.pick, 24));
    case 'befehl':
      return Number.isInteger(value.round) && game.validCommand(value.c);
    case 'rahmen':
      return fromHost && Number.isInteger(value.round) && Number.isInteger(value.n) && game.validFrame(value.f);
    case 'sync':
      return fromHost && Number.isInteger(value.round);
    default:
      return false;
  }
}
