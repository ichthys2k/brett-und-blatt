import type { OptionSpec, TimePresetId } from '@brett-und-blatt/engine';
import type { LobbySeat, MemberInfo } from '@brett-und-blatt/online';

/*
 * Reine Rechnungen der Party-Lobby auf dem Beamer (#1399): Wer sitzt wo, wer wartet, wie sind die Plätze auf Teams
 * verteilt, wo läuft welcher Avatar im Wartebereich herum und wie viel Countdown bleibt. Getestet in
 * `apps/web/test/partyLobby.test.ts`; die Oberfläche liegt in `screens/display/PartyLobby.tsx`.
 */

/** Zeichen und Farben der Teams, in derselben Reihenfolge wie in der Lobby (`console/lobby/LobbyRows.tsx`). */
export const PARTY_TEAM_ICONS = ['☀️', '🌙', '🌿', '🔥'] as const;

/** Eine Spalte der Party-Lobby: alle Plätze ohne Teams oder die Plätze eines Teams. */
export interface PartyColumn {
  /** Team-Nummer oder `null` ohne Teams. */
  team: number | null;
  seats: number[];
}

/** Teilt die Plätze in Spalten: ohne Teams eine, sonst eine je Team (Plätze ohne Team ans erste). */
export function partyColumns(seats: readonly LobbySeat[], teamCount: number): PartyColumn[] {
  if (teamCount < 2) return [{ team: null, seats: seats.map((_, i) => i) }];
  const columns: PartyColumn[] = Array.from({ length: teamCount }, (_, team) => ({ team, seats: [] }));
  seats.forEach((seat, index) => {
    const team = seat.team !== undefined && seat.team < teamCount ? seat.team : 0;
    columns[team]!.seats.push(index);
  });
  return columns;
}

/** Wer verbunden ist und noch keinen Platz hat: Er läuft im Wartebereich herum. */
export function waitingMembers(seats: readonly LobbySeat[], members: readonly MemberInfo[]): MemberInfo[] {
  const seated = new Set(seats.flatMap((seat) => (seat.kind === 'human' && seat.memberId ? [seat.memberId] : [])));
  return members.filter((m) => m.connected && !seated.has(m.id));
}

/** Platz eines Mitglieds in der Lobby oder -1. */
export function seatOfMember(seats: readonly LobbySeat[], memberId: string): number {
  return seats.findIndex((seat) => seat.kind === 'human' && seat.memberId === memberId);
}

/** Sind alle Plätze mit Menschen oder Bots besetzt (und gibt es überhaupt welche)? */
export function allSeated(seats: readonly LobbySeat[]): boolean {
  return seats.length > 0 && seats.every((seat) => seat.kind === 'bot' || seat.memberId !== null);
}

/** Kleiner, fester Hash (FNV-1a), damit derselbe Avatar immer gleich herumläuft. */
function hash(text: string, salt = 0): number {
  let h = 0x811c9dc5 ^ salt;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Wie ein Avatar im Wartebereich herumläuft: Startpunkt, Laufweite, Tempo und Sprung, alles aus seiner Kennung. */
export interface WanderPath {
  /** Linke Kante in Prozent der Breite (0–100), so verteilt, dass sich wenige Avatare nicht stapeln. */
  x: number;
  /** Höhe über dem Boden in Prozent (0–40). */
  y: number;
  /** Laufweite nach links und rechts in Prozent der Breite. */
  range: number;
  /** Dauer eines Hin- und Rückwegs in Sekunden. */
  walk: number;
  /** Dauer eines Hüpfers in Sekunden. */
  hop: number;
  /** Versatz, damit nicht alle gleichzeitig loslaufen (negativ: schon unterwegs). */
  delay: number;
}

/** Laufweg je Avatar; `slot` und `count` verteilen die Startpunkte gleichmäßig über die Breite. */
export function wanderPath(id: string, slot: number, count: number): WanderPath {
  const lanes = Math.max(1, count);
  const width = 84 / lanes;
  const jitter = (hash(id, 1) % 1000) / 1000;
  return {
    x: 4 + width * slot + width * 0.2 + jitter * width * 0.6,
    // Abwechselnd vorn und hinten, damit Nachbarn nicht übereinanderlaufen.
    y: (slot % 2) * 24 + (hash(id, 2) % 140) / 10,
    range: Math.min(12, 2 + width * 0.45),
    walk: 7 + (hash(id, 3) % 60) / 10,
    hop: 0.55 + (hash(id, 4) % 30) / 100,
    delay: -((hash(id, 5) % 70) / 10),
  };
}

/** Sekunden bis zum geplanten Start (aufgerundet), oder `null`, wenn kein Countdown läuft oder er vorbei ist. */
export function countdownLeft(startsAt: number | undefined, serverOffset: number, now: number): number | null {
  if (startsAt === undefined) return null;
  const left = startsAt - (now + serverOffset);
  if (left <= -1500) return null;
  return Math.max(0, Math.ceil(left / 1000));
}

/** Was der Beamer zusätzlich zur Platzverteilung zeigt: Leitung, Regeln, Zeit, Anklopfende, VR und Sprache (#1971). */
export interface LobbyFacts {
  leader: string | null;
  /** Abweichungen vom Standard als „Regel: Wert“; verborgene und eigens gezeichnete Optionen fehlen. */
  rules: string[];
  /** Die gewählte Zeitvorgabe; `null`, wenn das Spiel keine Uhr hat. */
  time: TimePresetId | null;
  knockers: string[];
  vr: number;
  voice: number;
}

export function lobbyFacts(input: {
  hostId: string | null;
  members: readonly MemberInfo[];
  knocks: readonly { name: string }[];
  options: Readonly<Record<string, string>>;
  time: TimePresetId;
  optionSpecs: readonly OptionSpec[];
  hasClock: boolean;
}): LobbyFacts {
  const rules: string[] = [];
  for (const spec of input.optionSpecs) {
    if (spec.hidden || spec.customUi || spec.pattern !== undefined) continue;
    const value = input.options[spec.id] ?? spec.default;
    if (value === spec.default) continue;
    const choice = spec.choices.find((c) => c.value === value);
    if (choice) rules.push(`${spec.label}: ${choice.label}`);
  }
  const connected = input.members.filter((m) => m.connected);
  return {
    leader: input.members.find((m) => m.id === input.hostId)?.name ?? null,
    rules,
    time: input.hasClock ? input.time : null,
    knockers: input.knocks.map((k) => k.name),
    vr: connected.filter((m) => m.xr).length,
    voice: connected.filter((m) => m.voice).length,
  };
}
