import { csvSafe } from '@brett-und-blatt/engine';
import type { TournamentView } from '@brett-und-blatt/online';
import { t } from '../i18n';
import { buildIcs, calendarEvents } from './calendar';
import { paths } from './router';
import { fieldName, matchTitle, printableMatches, resultText } from './tournamentText';

/*
 * Herunterladen aus der Turnierseite (#646): Partien und Tabelle als CSV, der Stand als JSON, Kalenderdateien.
 * Aus `screens/Tournament.tsx` herausgelöst, damit die klassische Seite und die Konsole dieselben Dateien liefern.
 */

/** Eine Datei im Browser speichern. */
export function downloadFile(name: string, type: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/** Dateiname aus dem Turniernamen: nur Buchstaben und Ziffern, sonst „turnier“. */
export function fileBase(view: TournamentView): string {
  return view.settings.name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'turnier';
}

const csvCell = (v: string | number) => `"${(typeof v === 'string' ? csvSafe(v) : String(v)).replace(/"/g, '""')}"`;
const csv = (rows: (string | number)[][]) => '﻿' + rows.map((row) => row.map(csvCell).join(';')).join('\r\n');
const namesOf = (view: TournamentView) => new Map(view.players.map((p) => [p.id, p.name]));

export function exportMatchesCsv(view: TournamentView): void {
  const names = namesOf(view);
  downloadFile(
    `${fileBase(view)}-partien.csv`,
    'text/csv;charset=utf-8',
    csv([
      [t('tournament.csv.round'), t('tournament.csv.match'), t('tournament.csv.a'), t('tournament.csv.b'), t('tournament.csv.result'), t('tournament.csv.field')],
      ...printableMatches(view).map((m) => [matchTitle(view, m), m.id, names.get(m.slots[0].player ?? '') ?? '', names.get(m.slots[1].player ?? '') ?? '', resultText(m), m.field !== undefined ? m.field + 1 : '']),
    ]),
  );
}

/** Ob es eine Tabelle zum Herunterladen gibt. */
export const hasTableExport = (view: TournamentView) => view.table.length > 0 || view.groups.length > 0;

export function exportTableCsv(view: TournamentView): void {
  const names = namesOf(view);
  const rows = view.table.length > 0 ? view.table : view.groups.flatMap((g) => g.table);
  downloadFile(
    `${fileBase(view)}-tabelle.csv`,
    'text/csv;charset=utf-8',
    csv([
      [t('tournament.table.place'), t('tournament.table.player'), t('tournament.table.played'), t('tournament.table.wins'), t('tournament.table.draws'), t('tournament.table.losses'), t('tournament.csv.scored'), t('tournament.csv.conceded'), t('tournament.table.points')],
      ...rows.map((r, i) => [i + 1, names.get(r.player) ?? '', r.played, r.wins, r.draws, r.losses, r.scored, r.conceded, r.points]),
    ]),
  );
}

/** Der ganze Stand als JSON, ohne Helferlinks. */
export function exportJson(view: TournamentView): void {
  downloadFile(`${fileBase(view)}.json`, 'application/json', JSON.stringify({ ...view, helpers: [] }, null, 2));
}

/** Kalenderdatei mit dem Zeitplan bzw. nur den eigenen Partien (#243, #552). */
export function exportCalendar(view: TournamentView, mine: boolean, label: (id: string | null) => string): void {
  const names = namesOf(view);
  const url = `${location.origin}${location.pathname}${paths.tournament(view.code)}`;
  const events = calendarEvents(
    view,
    {
      player: (id) => (id ? (names.get(id) ?? label(id)) : t('tournament.nobody')),
      title: (id) => {
        const m = view.matches.find((x) => x.id === id);
        return m ? matchTitle(view, m) : id;
      },
      field: (n) => fieldName(view, n),
      deadline: t('tournament.cal.deadline'),
    },
    { mine, url },
  );
  downloadFile(`${fileBase(view)}-${mine ? 'meine-partien' : 'zeitplan'}.ics`, 'text/calendar;charset=utf-8', buildIcs(events, { name: view.settings.name, now: Date.now() }));
}
