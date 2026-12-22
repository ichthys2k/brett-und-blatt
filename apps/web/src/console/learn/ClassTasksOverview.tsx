import type { ClassPack, ClassTask } from '@brett-und-blatt/online';
import { KnsBanner, KnsList, KnsListItem, KnsSection } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { classPackLinks } from '../../lib/classLearning';
import { classAct, loadClasses } from '../../lib/classes';
import { taskProgress } from '../../lib/classTaskProgress';
import { packTaskNames } from '../../lib/classTaskTopics';
import { classTaskLocked, classTaskProgressText, classTaskText, startClassTask } from '../../lib/classTasks';
import { gameInfos } from '../../lib/modules';

/*
 * Aufgaben aller eigenen Klassen (#798, H8) für „Heute“ und „Klasse“ im Lernen-Hub. Holt die Ansicht jeder bekannten Klasse vom Server;
 * ohne Verbindung oder ohne Klasse bleibt der Abschnitt unsichtbar. Es werden nur noch nicht abgelaufene Aufgaben gezeigt.
 */

interface Entry {
  code: string;
  className: string;
  task: ClassTask;
  pack: ClassPack | undefined;
  names: string[];
}

export function ClassTasksOverview() {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    const classes = loadClasses();
    void Promise.all(
      classes.map(async (c) => {
        const reply = await classAct(c.code, 'view');
        return { reply, names: reply.ok ? await packTaskNames(classPackLinks(c.code), reply.view.packs) : {} };
      }),
    ).then((replies) => {
      if (cancelled) return;
      const now = Date.now();
      setEntries(
        replies
          .flatMap(({ reply, names }, index): Entry[] => (reply.ok ? reply.view.tasks.filter((task) => task.due > now).map((task) => ({ code: classes[index]!.code, className: reply.view.name, task, pack: reply.view.packs.find((p) => p.id === task.pack), names: (names as Record<string, string[]>)[task.pack] ?? [] })) : []))
          .sort((a, b) => a.task.due - b.task.due),
      );
    });
    return () => {
      cancelled = true;
    };
  }, []);
  if (!entries || entries.length === 0) return null;
  const now = Date.now();
  return (
    <KnsSection title="📌 Aufgaben der Klassen" hint="Was deine Klassen bis wann spielen sollen.">
      <KnsList>
        {entries.map(({ code, className, task, pack, names }) => (
          <KnsListItem
            key={`${code}:${task.id}`}
            leading="📌"
            title={`${gameInfos.find((g) => g.id === task.game)?.name ?? task.game} mit „${pack?.name ?? 'Paket'}“`}
            meta={[className, classTaskText(task, now), classTaskProgressText(taskProgress(task, names))].filter(Boolean).join(' · ')}
            trailing={classTaskLocked(task, now) ? '🔒' : 'Spielen ›'}
            onActivate={classTaskLocked(task, now) ? undefined : () => void startClassTask(code, pack, task.game, task.hints).then(setProblem)}
          />
        ))}
      </KnsList>
      {problem && <KnsBanner title={problem} onClose={() => setProblem(null)} />}
    </KnsSection>
  );
}
