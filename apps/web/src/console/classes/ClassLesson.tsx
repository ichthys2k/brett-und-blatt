import type { ClassView } from '@brett-und-blatt/online';
import { KnsBanner, KnsInfoRow, KnsList, KnsListItem, KnsSection, KnsToggleRow } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { Avatar } from '../../components/Avatar';
import { ensureLeadKeys, LEARNING_NOTICE, loadMemberProgress, type MemberProgress } from '../../lib/classLearning';
import { lessonRows, lessonSummary, lessonValue } from '../../lib/classLesson';
import { classTaskText } from '../../lib/classTaskText';
import { classAct } from '../../lib/classes';
import { useFeature } from '../../lib/features';
import { gameInfos } from '../../lib/modules';
import type { ClassApply } from '../../lib/useClass';
import { FeatureOffRow } from '../FeatureOff';

/*
 * Unterricht (nur Leitung): je Aufgabe eine Zeile pro Kind, alle paar Sekunden neu geholt. Die Stände öffnet der Browser der Leitung
 * selbst (Ende-zu-Ende verschlüsselt); freigabepflichtig hinter `auswertung`.
 */

export const LESSON_REFRESH_MS = 10_000;

export function ConsoleClassLesson({ code, view, apply }: { code: string; view: ClassView; apply: ClassApply }) {
  const on = useFeature('auswertung', view.code);
  const learning = view.learning && on;
  const me = view.me;
  const [progress, setProgress] = useState<MemberProgress[] | null>(null);
  const [fetchedAt, setFetchedAt] = useState<number | null>(null);
  const [problem, setProblem] = useState(false);
  useEffect(() => {
    if (!learning || !me) return;
    void ensureLeadKeys().then(async (keys) => {
      if (!view.leadKeys.some((k) => k.id === me && k.key === keys.pub)) await classAct(code, 'leadKey', { key: keys.pub });
    });
  }, [code, me, learning, view.leadKeys]);
  useEffect(() => {
    if (!learning || !me) return setProgress(null);
    let cancelled = false;
    let busy = false;
    const load = async () => {
      if (busy || document.visibilityState === 'hidden') return;
      busy = true;
      const list = await loadMemberProgress(code, me).catch(() => null);
      busy = false;
      if (cancelled) return;
      setProblem(!list);
      if (list) {
        setProgress(list);
        setFetchedAt(Date.now());
      }
    };
    void load();
    const timer = window.setInterval(() => void load(), LESSON_REFRESH_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [code, me, learning]);
  const now = Date.now();
  const clock = (at: number) => new Date(at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  // Laufende Aufgaben zuerst, dann die drei zuletzt abgelaufenen.
  const tasks = [...view.tasks.filter((t) => t.due > now).sort((a, b) => a.due - b.due), ...view.tasks.filter((t) => t.due <= now).sort((a, b) => b.due - a.due).slice(0, 3)];
  return (
    <>
      <KnsSection title="📋 Unterricht" hint={learning ? `Aktualisiert sich von selbst.${fetchedAt ? ` Zuletzt ${clock(fetchedAt)}.` : ''} Ein Spiel zählt, sobald die Partie zu Ende ist.` : 'Wie weit jedes Kind bei den Aufgaben ist.'}>
        {!on && <FeatureOffRow feature="auswertung" />}
        {(on || view.learning) && !view.learning && <KnsToggleRow label="Lernstand der Mitglieder sehen" hint={`Jedes Kind muss danach selbst zustimmen. ${LEARNING_NOTICE}`} checked={false} onChange={(value) => void apply('configure', { learning: value })} />}
        {learning && problem && <KnsBanner tone="danger">Die Stände konnten nicht geholt werden.</KnsBanner>}
        {tasks.length === 0 && <KnsInfoRow label="Noch keine Aufgabe." hint="Unten eine stellen." value="" />}
      </KnsSection>
      {learning &&
        progress &&
        tasks.map((task) => {
          const rows = lessonRows(view.members, progress, task);
          const title = `${gameInfos.find((g) => g.id === task.game)?.name ?? task.game} mit „${view.packs.find((p) => p.id === task.pack)?.name ?? 'Paket'}“`;
          return (
            <KnsSection key={task.id} title={title} hint={`${classTaskText(task, now)} · ${lessonSummary(rows, task.count)}`}>
              <div className="kns-tournament-list">
                <KnsList>
                  {rows.map((row) => {
                    const member = view.members.find((m) => m.id === row.id);
                    return <KnsListItem key={row.id} leading={member?.avatar ? <Avatar value={member.avatar} /> : '👤'} title={row.name} meta={row.at ? [`Stand ${clock(row.at)}`, row.right7 !== undefined ? `${row.right7} richtig in 7 Tagen` : ''].filter(Boolean).join(' · ') : 'noch nicht zugestimmt oder nichts gemeldet'} trailing={lessonValue(row, task.count)} />;
                  })}
                </KnsList>
              </div>
            </KnsSection>
          );
        })}
    </>
  );
}
