import type { TournamentSettings } from '@brett-und-blatt/online';
import { seriesStandings, type PointScheme, type SeriesRow } from './series';
import { storage, type KnownTournament, type Profile, type TournamentTemplate } from './storage';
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

/** Gemerkte Turniere aus der Liste dieses Geräts nehmen. */
export function forgetTournaments(codes: readonly string[]): void {
  for (const code of codes) storage.forgetTournament(code);
}

/** Ein neues Turnier aus einer Vorlage anlegen und merken; gibt den Code zurück. */
export async function createFromTemplate(template: TournamentTemplate, name: string, profile: Profile): Promise<string> {
  const trimmed = name.trim().slice(0, 40);
  const code = await createTournament({ ...(template.settings as unknown as TournamentSettings), name: trimmed }, profile);
  storage.rememberTournament({ code, name: trimmed });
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
