import type { ClassView } from '@brett-und-blatt/online';
import { KnsActionRow, KnsInfoRow, KnsList, KnsListItem, KnsSection } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { classStats, WEAK_MIN_KIDS, type ClassStats } from '../../lib/classStats';
import { classProgressCsv, type CsvMember } from '../../lib/classStatsCsv';
import { frontTexts, loadMemberProgress } from '../../lib/classLearning';
import { classAct, loadClasses } from '../../lib/classes';
import { featureOn, useFeature } from '../../lib/features';

/*
 * Auswertung der Klassen im Lernen-Hub (#1176, H8b): für jede eigene Klasse, in der der Lernstand eingeschaltet ist, die Zusammenfassung
 * über alle Mitglieder mit Zustimmung: Fortschritt je Paket, Aktivität und die Karten, die mehreren Kindern schwerfallen. Die Stände
 * öffnet der Browser der Leitung selbst (Ende-zu-Ende verschlüsselt); es entstehen keine neuen Daten. Ohne Klasse bleibt der Abschnitt weg.
 */

interface ClassReport {
  code: string;
  view: ClassView;
  stats: ClassStats;
  fronts: Map<string, string>;
  members: CsvMember[];
}

/** Die CSV-Datei als Download; die Daten bleiben im Browser der Leitung. */
function downloadCsv(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name.replace(/[^\p{L}\p{N}-]+/gu, '-')}-auswertung.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ClassStatsOverview() {
  const [reports, setReports] = useState<ClassReport[] | null>(null);
  // Freigabepflichtig (#1359): ausgeschaltet bleibt der Abschnitt weg.
  const on = useFeature('auswertung', ...loadClasses().map((k) => k.code));
  useEffect(() => {
    if (!on) return void setReports(null);
    let cancelled = false;
    const run = async () => {
      const out: ClassReport[] = [];
      for (const known of loadClasses().filter((k) => featureOn('auswertung', k.code))) {
        const reply = await classAct(known.code, 'view');
        if (!reply.ok || !reply.view.lead || !reply.view.learning || !reply.view.me) continue;
        const rows = await loadMemberProgress(known.code, reply.view.me);
        if (!rows) continue;
        const fronts = new Map<string, string>();
        for (const pack of reply.view.packs) for (const [guid, text] of await frontTexts(known.code, pack.id)) fronts.set(`${pack.id}:${guid}`, text);
        const members = rows.map((r) => ({ name: reply.view.members.find((m) => m.id === r.id)?.name ?? 'Kind', data: r.data }));
        out.push({ code: known.code, view: reply.view, stats: classStats(rows.map((r) => r.data)), fronts, members });
      }
      if (!cancelled) setReports(out);
    };
    void run().catch(() => !cancelled && setReports([]));
    return () => {
      cancelled = true;
    };
  }, [on]);
  if (!reports || reports.length === 0) return null;
  return (
    <>
      {reports.map(({ code, view, stats, fronts, members }) => (
        <KnsSection key={code} title={`🏫 Klasse ${view.name}`} hint={`Zusammenfassung über ${stats.members} ${stats.members === 1 ? 'Mitglied' : 'Mitglieder'} mit Zustimmung; Einzelstände stehen in der Klasse unter „Lernen“. Karten, die nur ein Kind vergessen hat, erscheinen hier nicht.`}>
          {stats.members === 0 && <KnsInfoRow label="Noch hat niemand zugestimmt und gelernt." value="" />}
          {stats.packs.map((p) => (
            <KnsInfoRow key={p.id} label={view.packs.find((x) => x.id === p.id)?.name ?? 'Paket'} hint={`${p.members} Mitglieder · ${p.active} aktiv in 7 Tagen · ${p.answers7} Antworten · im Mittel ${p.dueAverage} fällig`} value={`${p.learnedPercent} % gelernt`} />
          ))}
          {stats.weak.length > 0 && (
            <KnsList>
              {stats.weak.map((c) => (
                <KnsListItem key={`${c.packId}:${c.guid}`} leading="⚠️" title={fronts.get(`${c.packId}:${c.guid}`) || c.guid.slice(0, 6)} meta={`${c.kids} Kinder haben sie vergessen (${c.lapses}×) · ${view.packs.find((x) => x.id === c.packId)?.name ?? 'Paket'}`} />
              ))}
            </KnsList>
          )}
          {stats.members > 0 && <KnsActionRow label="Als Tabelle (CSV)" hint="Je Kind und Paket eine Zeile, für Excel und Tabellenprogramme." action="⬇️ CSV" onAction={() => downloadCsv(view.name, classProgressCsv(view.name, members, (id) => view.packs.find((x) => x.id === id)?.name ?? 'Paket'))} />}
          {stats.members >= WEAK_MIN_KIDS && stats.weak.length === 0 && <KnsInfoRow label="Keine Karte fällt mehreren Kindern schwer." value="" />}
        </KnsSection>
      ))}
    </>
  );
}
