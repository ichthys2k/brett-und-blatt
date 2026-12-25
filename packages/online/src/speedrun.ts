import type { ClassState } from './classroom';
import { ownEntry } from './own';

/*
 * Klassen-Bestenliste für Speedruns (#1765, M6) – Logik ohne Anbieterbindung.
 *
 * Entscheidung Cornelius (18.12.2026): Bestzeiten gibt es nur innerhalb einer Klasse, sichtbar nur für ihre Mitglieder, mit dem
 * Namen der Klassenkarte (keine Klarnamen, kein Konto, nichts außerhalb der Klasse). Die Funktion liegt hinter dem Schalter
 * `speedrun-liste` (`features.ts`, in Produktion aus) und hinter der Klassen-Vorgabe `leaderboard` der Leitung.
 *
 * Der Server prüft nur Plausibilität, keinen Beweis: Zeit nicht unter der Mindestzeit des Levels, Aufzeichnung (Format siehe
 * `packages/physik3d/src/runLight.ts`) passt in Länge und Aufbau zur Zeit, alle Checkpoints der Strecke in Reihenfolge, und die Serverzeit
 * seit dem gemeldeten Start reicht für die behauptete Zeit. Zeiten unter `fastMs` sind verdächtig und für andere Kinder
 * unsichtbar, bis die Leitung sie sieht; Nachrechnen mit Rapier wäre nur ein Indiz und ist eine Folgeaufgabe.
 */

export interface SpeedrunLevel {
  /** Körperprofil der Aufzeichnung (`precise` oder `soft`). */
  profile: 'precise' | 'soft';
  /** Darunter ist ein Lauf unmöglich (Strecke durch Höchsttempo); wird abgelehnt. */
  minMs: number;
  /** Darunter ist ein Lauf verdächtig: angenommen, aber nur der Leitung (und dem Kind selbst) gezeigt. */
  fastMs: number;
  /** Darüber nimmt der Server keinen Lauf an. */
  maxMs: number;
  /** Checkpoints der Strecke in Reihenfolge (ohne Start), wie die Sensoren im Level heißen. */
  checkpoints: readonly string[];
  /**
   * Abkürzungen: so viele Checkpoints darf ein Lauf je Schritt auslassen (wie `RunConfig.maxSkip` der Zeitnahme; Standard 0).
   * Der letzte Checkpoint muss immer gemeldet werden.
   */
  maxSkip?: number;
}

const LABOR_CHECKPOINTS = ['cp-treppe', 'cp-schraegen', 'cp-luecken', 'cp-oberflaechen', 'cp-waende', 'cp-bewegung'] as const;

const gipfel = (checkpoints: readonly string[], minMs: number, fastMs: number, maxMs: number, maxSkip = 0): SpeedrunLevel => ({
  profile: 'precise',
  minMs,
  fastMs,
  maxMs,
  checkpoints,
  ...(maxSkip > 0 ? { maxSkip } : {}),
});

/**
 * Bekannte Strecken. `apps/web/test/lauf.test.ts` stellt sicher, dass die Checkpoints zum Parcours passen und `minMs` nicht über der
 * Strecke bei Höchsttempo liegt (296 m Parcours, 12 m/s ergeben 24,5 s).
 */
export const SPEEDRUN_LEVELS: Readonly<Record<string, SpeedrunLevel>> = {
  'bewegungslabor-precise': { profile: 'precise', minMs: 24_000, fastMs: 30_000, maxMs: 10 * 60_000, checkpoints: LABOR_CHECKPOINTS },
  'bewegungslabor-soft': { profile: 'soft', minMs: 24_000, fastMs: 30_000, maxMs: 10 * 60_000, checkpoints: LABOR_CHECKPOINTS },
  // Gipfelhüpfer-Kurse (#1824): Kennung `gipfel-<kurs>-precise`, Fahnen wie in `courseCheckpointOrder`. `minMs` ist die Luftlinie
  // Start bis Ziel (abzüglich 3 m Zielfläche) bei 12 m/s, abgerundet; der Meisterpfad hat Rückenwind und Aufwind, dort gilt 20 m/s.
  'gipfel-wiesenpfad-precise': gipfel(['wp-cp-1'], 2_000, 5_000, 10 * 60_000),
  'gipfel-brueckenschlucht-precise': gipfel(['bs-cp-1-flag', 'bs-cp-2-flag'], 2_200, 6_000, 10 * 60_000),
  'gipfel-wolkenstiege-precise': gipfel(['ws-cp-1', 'ws-cp-2'], 1_700, 5_000, 10 * 60_000),
  // Die Rätseltor-Abkürzung überspringt eine Fahne (`checkpointMaxSkip: 1`).
  'gipfel-brezelgipfel-precise': gipfel(['bg-cp-1', 'bg-cp-2'], 800, 3_000, 10 * 60_000, 1),
  'gipfel-meisterpfad-precise': gipfel(
    ['mp-cp-1', 'mp-cp-2', 'mp-cp-3', 'mp-cp-4', 'mp-cp-5', 'mp-cp-6', 'mp-cp-7', 'mp-cp-8', 'mp-cp-9', 'mp-cp-10', 'mp-cp-11'],
    10_000,
    25_000,
    15 * 60_000,
  ),
  // Hüpfhain (Gegner zum Draufspringen): 147,5 m Luftlinie, abzüglich Zielfläche 144,5 m bei 12 m/s = 12,0 s.
  'gipfel-huepfhain-precise': gipfel(['hh-cp-1', 'hh-cp-2', 'hh-cp-3', 'hh-cp-4'], 11_000, 30_000, 10 * 60_000),
  // Bunter Pfad (Kenney-Teile, #1851): 96,4 m Luftlinie, abzüglich Zielfläche 93,4 m bei 12 m/s = 7,8 s.
  'gipfel-kenneypfad-precise': gipfel(['kp-cp-1', 'kp-cp-2', 'kp-cp-3'], 7_000, 20_000, 10 * 60_000),
  // Dorfplatz (Kenney-Teile, #1851): Brunnen, drei Marktstände, Burgtor; 34,4 m Luftlinie, abzüglich Zielfläche 31,4 m bei 12 m/s = 2,6 s.
  'gipfel-dorfplatz-precise': gipfel(['dp-cp-brunnen', 'dp-cp-kasse', 'dp-cp-korb', 'dp-cp-obst'], 2_500, 12_000, 10 * 60_000),
  // Schalterpfad (#2109): 78 m Luftlinie, abzüglich Zielfläche 75 m bei 12 m/s = 6,3 s; Aufzug (3 s) und Fallgitter kosten mehr.
  'gipfel-schalterpfad-precise': gipfel(['sp-cp-1', 'sp-cp-2'], 6_000, 25_000, 10 * 60_000),
  // Fluchtraum (#2113): 130 m Luftlinie bei 12 m/s = 10,8 s; Rätsel, Türen und Aufzug kosten deutlich mehr.
  'gipfel-fluchtraum-precise': gipfel(['fr-cp-1', 'fr-cp-2', 'fr-cp-3', 'fr-cp-4'], 10_000, 60_000, 15 * 60_000),
  // Mühlental, Kullerturm und Gipfelsturm: `minMs` wie oben aus der (waagerechten) Luftlinie; Räder, Decks und der
  // Spiralweg kosten deutlich mehr.
  'gipfel-muehlental-precise': gipfel(['mt-cp-1', 'mt-cp-2', 'mt-cp-3', 'mt-cp-4'], 7_000, 25_000, 10 * 60_000),
  'gipfel-kullerturm-precise': gipfel(['kt-cp-1', 'kt-cp-2', 'kt-cp-3', 'kt-cp-4'], 1_000, 25_000, 10 * 60_000),
  'gipfel-gipfelsturm-precise': gipfel(['gs-cp-1', 'gs-cp-2', 'gs-cp-3', 'gs-cp-4', 'gs-cp-5', 'gs-cp-6', 'gs-cp-7'], 2_000, 35_000, 10 * 60_000),
  // Brezel-Lieferlauf in Brezelbach 3D (#1824): drei Haltepunkte, das Ziel stoppt die Uhr; 47 m Weg über die Haltepunkte.
  'brezelbach-3d-lieferlauf': { profile: 'precise', minMs: 3_000, fastMs: 9_000, maxMs: 10 * 60_000, checkpoints: ['cp-liefer-teich', 'cp-liefer-backstube', 'cp-liefer-muehle'] },
};

/**
 * Passt die gemeldete Fahnenliste zur Strecke? Ohne Abkürzungen genau die Liste der Strecke; mit `maxSkip` darf ein Lauf
 * Fahnen auslassen (je Schritt höchstens `maxSkip`), muss aber die letzte melden, in Reihenfolge und ohne Doppelte.
 */
export function checkpointsMatch(level: Pick<SpeedrunLevel, 'checkpoints' | 'maxSkip'>, reported: unknown): boolean {
  if (!Array.isArray(reported)) return false;
  const skip = level.maxSkip ?? 0;
  let at = -1;
  for (const id of reported) {
    const idx = level.checkpoints.indexOf(id as string);
    if (idx <= at || idx - at - 1 > skip) return false;
    at = idx;
  }
  return at === level.checkpoints.length - 1;
}

export const RUN_REPLAY_MAX_CHARS = 32_000;
/** Der gemeldete Start gilt höchstens so lange (Serverzeit). */
export const RUN_START_MAX_AGE_MS = 20 * 60_000;
/** Spielraum zwischen behaupteter Zeit und Serverzeit seit dem Start (Netzlaufzeit, Start der Uhr nach dem Ruf). */
export const RUN_SERVER_SLACK_MS = 2_000;
export const RUN_BOARD_SIZE = 10;
export const RUN_MAX_RESPAWNS = 500;
const LEVEL_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;

export interface ReplaySummary {
  profile: 'precise' | 'soft';
  level: string;
  steps: number;
  lead: number;
  runs: number;
}

/** Liest nur den Aufbau der Aufzeichnung (Kopf und Lauflängen), ohne Eingaben herauszugeben. `null` bei jedem Formatfehler. */
export function summarizeReplay(text: unknown): ReplaySummary | null {
  if (typeof text !== 'string' || text.length === 0 || text.length > RUN_REPLAY_MAX_CHARS || !/^[A-Za-z0-9_-]+$/.test(text) || text.length % 4 === 1) return null;
  let bytes: Uint8Array;
  try {
    const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
    bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
  if (bytes.length < 7 || bytes[0] !== 0x42 || bytes[1] !== 0x52 || bytes[2] !== 1) return null;
  const profile = bytes[3] === 0 ? 'precise' : bytes[3] === 1 ? 'soft' : null;
  const levelLen = bytes[4]!;
  if (!profile || levelLen < 1 || levelLen > 40 || bytes.length < 5 + levelLen) return null;
  let level = '';
  for (let i = 0; i < levelLen; i += 1) level += String.fromCharCode(bytes[5 + i]!);
  let at = 5 + levelLen;
  const varint = (): number | null => {
    let value = 0;
    let mul = 1;
    for (let k = 0; k < 5; k += 1) {
      const b = bytes[at++];
      if (b === undefined) return null;
      value += (b & 0x7f) * mul;
      if ((b & 0x80) === 0) return value;
      mul *= 128;
    }
    return null;
  };
  const steps = varint();
  const lead = varint();
  if (steps === null || lead === null || steps > 60 * 60 * 10 || lead > steps) return null;
  let sum = 0;
  let runs = 0;
  while (at < bytes.length) {
    const n = varint();
    if (n === null || n < 1 || at + 3 > bytes.length) return null;
    const packed = bytes[at]! | (bytes[at + 1]! << 8) | (bytes[at + 2]! << 16);
    if ((packed & 63) > 32 || ((packed >> 6) & 63) > 32 || ((packed >> 12) & 63) > 32 || packed >> 22 !== 0) return null;
    at += 3;
    sum += n;
    runs += 1;
    if (sum > steps) return null;
  }
  return sum === steps ? { profile, level, steps, lead, runs } : null;
}

export interface CleanRun {
  level: string;
  ms: number;
  respawns: number;
  replay: string;
  steps: number;
  suspicious: boolean;
}

/** Prüft eine gemeldete Zeit. `startedAt`: Serverzeit des gemeldeten Starts (`runStart`), `null` ohne Start. */
export function checkRunSubmission(body: Record<string, unknown>, startedAt: number | null, now: number): { error: string } | { ok: true; run: CleanRun } {
  const level = typeof body.level === 'string' && LEVEL_ID.test(body.level) ? SPEEDRUN_LEVELS[body.level] : undefined;
  if (!level || typeof body.level !== 'string') return { error: 'Diese Strecke gibt es nicht.' };
  const ms = body.ms;
  if (typeof ms !== 'number' || !Number.isInteger(ms) || ms < level.minMs) return { error: 'Diese Zeit ist nicht möglich.' };
  if (ms > level.maxMs) return { error: 'Dieser Lauf dauerte zu lange.' };
  if (!checkpointsMatch(level, body.checkpoints)) return { error: 'Es fehlen Checkpoints.' };
  const respawns = body.respawns === undefined ? 0 : body.respawns;
  if (typeof respawns !== 'number' || !Number.isInteger(respawns) || respawns < 0 || respawns > RUN_MAX_RESPAWNS) return { error: 'Ungültiger Lauf.' };
  const summary = summarizeReplay(body.replay);
  if (!summary || summary.level !== body.level || summary.profile !== level.profile) return { error: 'Ungültige Aufzeichnung.' };
  // Länge der Aufzeichnung (ohne Vorlauf) und Zeit müssen zusammenpassen: 60 Schritte je Sekunde, drei Schritte Spielraum.
  const expectedSteps = Math.round((ms * 3) / 50);
  if (Math.abs(summary.steps - summary.lead - expectedSteps) > 3) return { error: 'Aufzeichnung und Zeit passen nicht zusammen.' };
  // Ein Lauf ohne Eingaben (zwei Läufe oder weniger) ist keiner.
  if (summary.runs < 3) return { error: 'Ungültige Aufzeichnung.' };
  if (startedAt === null || now - startedAt > RUN_START_MAX_AGE_MS) return { error: 'Der Start wurde nicht gemeldet.' };
  if (now - startedAt + RUN_SERVER_SLACK_MS < ms) return { error: 'Diese Zeit ist nicht möglich.' };
  return { ok: true, run: { level: body.level, ms, respawns, replay: body.replay as string, steps: summary.steps, suspicious: ms < level.fastMs } };
}

export interface RunEntry {
  ms: number;
  at: number;
  respawns: number;
  suspicious: boolean;
  /** Die Aufzeichnung der Bestzeit (nur Eingaben, kein Name); bleibt für ein späteres Nachrechnen und fällt mit dem Mitglied weg. */
  replay: string;
}
/** Bestzeiten eines Levels je Geräte-Kennung der Mitglieder. */
export type RunStore = Record<string, RunEntry>;

/** Darf dieses Gerät Läufe melden und die Liste sehen? Nur Mitglieder, und nur wenn die Leitung Ranglisten eingeschaltet hat. */
export function mayUseRuns(state: ClassState, token: unknown): { error: string } | { ok: true } {
  const member = ownEntry(state.members, token);
  if (!member) return { error: 'Du bist nicht in dieser Klasse.' };
  if (state.leaderboard !== true) return { error: 'Die Leitung hat die Bestenliste nicht eingeschaltet.' };
  return { ok: true };
}

/** Nimmt die Zeit auf, wenn sie besser ist als die bisherige. Gibt zurück, ob sie die neue Bestzeit ist. */
export function recordRun(store: RunStore, token: string, run: CleanRun, now: number): boolean {
  const old = store[token];
  if (old && old.ms <= run.ms) return false;
  store[token] = { ms: run.ms, at: now, respawns: run.respawns, suspicious: run.suspicious, replay: run.replay };
  return true;
}

export interface RunBoardEntry {
  rank: number;
  /** Öffentliche Kennung des Mitglieds, nie die Geräte-Kennung. */
  id: string;
  /** Name der Klassenkarte. */
  name: string;
  avatar: string;
  ms: number;
  me: boolean;
  /** Nur für die Leitung (und das Kind selbst): Zeit ist verdächtig und für andere ausgeblendet. */
  suspicious?: true;
}
export interface RunBoard {
  level: string;
  entries: RunBoardEntry[];
  /** Eigene Bestzeit und Platz, auch wenn sie nicht unter den ersten zehn steht. */
  mine: { ms: number; rank: number } | null;
}

/**
 * Die Bestenliste einer Strecke für ein Mitglied: die besten zehn der Klasse, nur Mitglieder (wer gegangen ist, ist weg), ohne Geräte-Kennungen.
 * Verdächtige Zeiten sehen nur ihr Kind und die Leitung.
 */
export function runBoard(state: ClassState, store: RunStore, level: string, token: string): RunBoard {
  const viewer = ownEntry(state.members, token);
  const rows = Object.entries(store)
    .flatMap(([key, entry]) => {
      const member = ownEntry(state.members, key);
      if (!member) return [];
      if (entry.suspicious && key !== token && viewer?.lead !== true) return [];
      return [{ key, member, entry }];
    })
    .sort((a, b) => a.entry.ms - b.entry.ms || a.entry.at - b.entry.at);
  const entries: RunBoardEntry[] = rows.slice(0, RUN_BOARD_SIZE).map(({ key, member, entry }, i) => ({
    rank: i + 1,
    id: member.id,
    name: member.name,
    avatar: member.avatar,
    ms: entry.ms,
    me: key === token,
    ...(entry.suspicious ? { suspicious: true as const } : {}),
  }));
  const own = rows.findIndex((r) => r.key === token);
  return { level, entries, mine: own >= 0 ? { ms: rows[own]!.entry.ms, rank: own + 1 } : null };
}
