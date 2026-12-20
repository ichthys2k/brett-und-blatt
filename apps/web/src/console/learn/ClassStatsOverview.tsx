import { errorRuleLabel } from '@brett-und-blatt/engine';
import type { ClassView } from '@brett-und-blatt/online';
import { KnsActionRow, KnsInfoRow, KnsList, KnsListItem, KnsSection } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { classKidStats, classStats, classTaskStats, classTrapStats, WEAK_MIN_KIDS, type ClassStats, type ClassTaskStats, type ClassTrapStats } from '../../lib/classStats';
import { classProgressCsv, classTaskCsv, classTrapCsv, type CsvMember } from '../../lib/classStatsCsv';
import { classTaskText } from '../../lib/classTaskText';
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
  tasks: ClassTaskStats[];
  traps: ClassTrapStats[];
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
        out.push({ code: known.code, view: reply.view, stats: classStats(rows.map((r) => r.data)), fronts, members, tasks: classTaskStats(rows.map((r) => r.data), reply.view.tasks), traps: classTrapStats(rows.map((r) => r.data)) });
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
      {reports.map(({ code, view, stats, fronts, members, tasks, traps }) => (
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
          {tasks.some((t) => t.members > 0) &&
            view.tasks.map((task) => {
              const t = tasks.find((x) => x.id === task.id);
              if (!t || t.members === 0) return null;
              const pack = view.packs.find((p) => p.id === task.pack)?.name ?? 'Paket';
              const goal = task.count ? `${t.reached} von ${t.members} haben das Ziel (${task.count}) erreicht` : `${t.started} von ${t.members} haben begonnen`;
              return <KnsInfoRow key={task.id} label={`📌 ${pack}`} hint={`${classTaskText(task, Date.now())} · im Mittel ${t.average} richtig`} value={goal} />;
            })}
          {tasks.some((t) => t.members > 0) && <KnsActionRow label="Aufgaben als Tabelle (CSV)" hint="Je Kind und Aufgabe eine Zeile mit richtigen Antworten und Ziel." action="⬇️ CSV" onAction={() => downloadCsv(`${view.name}-aufgaben`, classTaskCsv(view.name, members, view.tasks.map((x) => ({ id: x.id, title: view.packs.find((p) => p.id === x.pack)?.name ?? 'Paket', count: x.count }))))} />}
          {traps.length > 0 && (
            <KnsList>
              {traps.map((t) => (
                <KnsListItem key={t.rule} leading="🔎" title={errorRuleLabel(t.rule)} meta={`${t.kids} ${t.kids === 1 ? 'Kind' : 'Kinder'} · ${t.total}× falsch`} />
              ))}
            </KnsList>
          )}
          {traps.length > 0 && <KnsActionRow label="Fehlerarten als Tabelle (CSV)" hint="Je Kind und Fehlerart eine Zeile." action="⬇️ CSV" onAction={() => downloadCsv(`${view.name}-fehlerarten`, classTrapCsv(view.name, members, errorRuleLabel))} />}
          {members.some((m) => m.data) && (
            <KnsList>
              {classKidStats(members, view.tasks).map((k) => (
                <KnsListItem
                  key={k.name}
                  leading="🧒"
                  title={k.name}
                  meta={[`${k.answers7} Antworten in 7 Tagen`, k.goalsTotal > 0 ? `${k.goalsReached} von ${k.goalsTotal} Zielen erreicht` : null, k.traps.length > 0 ? `Fehler: ${k.traps.map(([rule, n]) => `${errorRuleLabel(rule)} (${n}×)`).join(', ')}` : null].filter(Boolean).join(' · ')}
                />
              ))}
            </KnsList>
          )}
          {stats.members >= WEAK_MIN_KIDS && stats.weak.length === 0 && <KnsInfoRow label="Keine Karte fällt mehreren Kindern schwer." value="" />}
        </KnsSection>
      ))}
    </>
  );
}
