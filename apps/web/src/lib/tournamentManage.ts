import { FORMATS, type TournamentSettings, type TournamentView } from '@brett-und-blatt/online';
import { seriesStandings, type PointScheme, type SeriesRow } from './series';
import { storage, type KnownTournament, type Profile, type TournamentTemplate } from './storage';
import { offerAccountOnOnlineUse } from './playerPass';
import { applyOfflineMessage, createOfflineTournament, isOfflineCode, loadOfflineRecord, syncOfflineTournament } from './offlineTournament';
import { createTournament, deleteTournament, fetchTournamentView, tournamentExists } from './tournament';

/*
 * Verwalten der eigenen Turniere (#645): Löschen, Aufräumen, Vorlagen und Serien-Auswertung. Aus
 * `components/TournamentsPanel.tsx` herausgelöst, damit die klassische Seite und die Konsole dieselben Abläufe nutzen.
 */

export type DeleteCounts = {
  deleted: number;
  denied: number;
  failed: number;
};

/** Turniere auf dem Server löschen; gibt die Zählung und die Codes zurück, die weg sind (gelöscht oder schon fort). */
export async function deleteTournaments(codes: readonly string[], profile: Profile): Promise<{ counts: DeleteCounts; done: string[] }> {
  const counts: DeleteCounts = { deleted: 0, denied: 0, failed: 0 };
  const done: string[] = [];
  for (const code of codes) {
    const outcome = await deleteTournament(code, profile);
    if (outcome === 'deleted' || outcome === 'gone') {
      counts.deleted++;
      done.push(code);
    } else counts[outcome]++;
  }
  return { counts, done };
}

/** Codes der gemerkten Turniere, die es auf dem Server nicht mehr gibt. */
export async function missingTournaments(known: readonly KnownTournament[]): Promise<string[]> {
  const missing: string[] = [];
  for (const item of known) if ((await tournamentExists(item.code)) === false) missing.push(item.code);
  return missing;
}

/**
 * Turniere, die der Server inzwischen gelöscht hat (verwaist nach einer Woche), ohne Zutun aus der Liste nehmen. Gefragt
 * wird nur nach Einträgen, die älter als eine Woche sind, und höchstens so lange, bis `MAX_GONE` fehlen: Jeder Fehlgriff
 * zählt bei der Bremse gegen Durchprobieren.
 */
export async function pruneGoneTournaments(known: readonly KnownTournament[], now = Date.now()): Promise<string[]> {
  const gone: string[] = [];
  for (const item of known) {
    if (isOfflineCode(item.code) || now - (item.at ?? 0) < 7 * 24 * 60 * 60 * 1000) continue;
    const exists = await tournamentExists(item.code);
    if (exists === null) break;
    if (!exists) gone.push(item.code);
    if (gone.length >= MAX_GONE) break;
  }
  forgetTournaments(gone);
  return gone;
}
const MAX_GONE = 5;

/** Gemerkte Turniere aus der Liste dieses Geräts nehmen. */
export function forgetTournaments(codes: readonly string[]): void {
  for (const code of codes) storage.forgetTournament(code);
}

/** Ein neues Turnier aus einer Vorlage anlegen und merken; gibt den Code zurück. */
export async function createFromTemplate(template: TournamentTemplate, name: string, profile: Profile): Promise<string> {
  const trimmed = name.trim().slice(0, 40);
  const code = await createTournament({ ...(template.settings as unknown as TournamentSettings), name: trimmed }, profile);
  storage.rememberTournament({ code, name: trimmed });
  offerAccountOnOnlineUse();
  return code;
}

/** Serie auswerten: abgeschlossene Turniere in der gewählten Reihenfolge; `skipped` zählt nicht abgeschlossene. */
export async function evaluateSeries(codes: readonly string[], scheme: PointScheme, profile: Profile): Promise<{ rows: SeriesRow[]; skipped: number }> {
  const views = [];
  let skipped = 0;
  for (const code of codes) {
    const view = await fetchTournamentView(code, profile);
    if (view && view.phase === 'finished' && view.ranking.length > 0) views.push(view);
    else skipped++;
  }
  const rows = seriesStandings(
    views.map((view) => ({ name: view.settings.name, players: view.players, matches: view.matches.map((m) => ({ stage: m.stage, id: m.id, slots: m.slots, outcome: m.outcome })), ranking: view.ranking })),
    scheme,
  );
  return { rows, skipped };
}

/** Einstellungen eines Turniers zum Kopieren oder als Vorlage (ohne „öffentlich“, mit der Zahl der Felder vor Ort). */
function copyableSettings(view: TournamentView): Record<string, unknown> {
  const { isPublic: _public, ...rest } = view.settings;
  return { ...rest, ...(view.fields > 0 ? { fields: view.fields } : {}) };
}

/** Das Turnier noch einmal anlegen (privat, Name mit Zusatz), vor Ort auf Wunsch mit der Teilnehmerliste; gibt den Code zurück. */
export async function copyTournament(view: TournamentView, withEntrants: boolean, profile: Profile, suffix: string): Promise<string> {
  const name = `${view.settings.name} ${suffix}`.slice(0, 40);
  const entrants = withEntrants ? view.players.filter((p) => !p.pair && !p.pending && !p.withdrawn).map((p) => p.name) : [];
  const code = await createTournament({ ...copyableSettings(view), name, isPublic: false } as unknown as TournamentSettings & { fields?: number }, profile, entrants);
  storage.rememberTournament({ code, name });
  return code;
}

/** Die Einstellungen als Vorlage auf diesem Gerät merken. */
export function saveAsTemplate(view: TournamentView, name: string): void {
  storage.saveTemplate({ name: name.trim().slice(0, 40), settings: copyableSettings(view) });
}

/** Formen für die nächste Phase vor Ort (Stufe 4). */
export const NEXT_PHASE_FORMATS = ['knockout', 'double', 'world', 'swiss', 'league', 'lives', 'dyp'] as const;
export type NextPhaseFormat = (typeof NEXT_PHASE_FORMATS)[number];

/** Gesetzte Teilnehmer der nächsten Phase: die Rangliste ohne Paare und Zurückgezogene. */
export function nextPhaseRanking(view: TournamentView) {
  return view.ranking.map((id) => view.players.find((p) => p.id === id)).filter((p): p is NonNullable<typeof p> => !!p && !p.pair && !p.withdrawn);
}

/** Wahlmöglichkeiten „die besten N“ für die nächste Phase. */
export const nextPhaseChoices = (ranked: number, format?: NextPhaseFormat) => [2, 3, 4, 6, 8, 12, 16, 24, 32].filter((n) => n < ranked && n >= (format ? FORMATS[format].minPlayers : 2));

/** Formen, die mit so vielen Teilnehmenden überhaupt startbar sind. */
export const nextPhaseFormats = (ranked: number): NextPhaseFormat[] => NEXT_PHASE_FORMATS.filter((f) => FORMATS[f].minPlayers <= ranked);

/**
 * Die Besten dieser Phase werden in der Reihenfolge der Rangliste die Teilnehmer eines neuen Turniers vor Ort;
 * ohne Netz bleibt auch die nächste Phase auf diesem Gerät. Gibt den neuen Code zurück.
 */
export async function startNextPhase(view: TournamentView, format: NextPhaseFormat, count: number, profile: Profile, suffix: string): Promise<string> {
  const s = view.settings;
  const name = `${s.name} · ${suffix}`.slice(0, 40);
  const seeded = format === 'knockout' || format === 'double' || format === 'world';
  const next = { name, gameId: s.gameId, format, time: 'normal' as const, days: 1, thirdPlace: false, isPublic: false, mode: 'local' as const, sport: s.sport, result: s.result ?? 'winner', draws: s.draws === true, fieldLabel: s.fieldLabel ?? 'Tisch', spectators: s.spectators === true, ...(seeded ? { seeded: true } : {}) };
  const names = nextPhaseRanking(view).slice(0, count).map((p) => p.name);
  let code: string;
  if (isOfflineCode(view.code)) {
    const created = createOfflineTournament(next, profile, view.fields);
    if (!created || !applyOfflineMessage(created, profile, { type: 'addEntrants', names }).ok) throw new Error('offline');
    code = created;
  } else code = await createTournament({ ...next, fields: view.fields }, profile, names);
  storage.rememberTournament({ code, name });
  return code;
}

/**
 * Ein Turnier ohne Netz auf den Server übertragen (Stufe 6) und die Merkliste umstellen. Gibt den neuen Code zurück
 * und ggf. den Fehler beim Zuordnen zur Serie (das Turnier selbst ist dann trotzdem übertragen).
 */
export async function syncOffline(code: string, profile: Profile): Promise<{ ok: true; code: string; seriesError?: string } | { ok: false; error: string }> {
  const record = loadOfflineRecord(code);
  const outcome = await syncOfflineTournament(code, profile);
  if (!outcome.ok) return { ok: false, error: outcome.error };
  storage.rememberTournament({ code: outcome.code, name: record?.settings.name ?? outcome.code });
  storage.updateTournament(outcome.code, { leader: true });
  storage.forgetTournament(code);
  return { ok: true, code: outcome.code, ...(outcome.seriesError ? { seriesError: outcome.seriesError } : {}) };
}
