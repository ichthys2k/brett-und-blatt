import type { ClassTask, ClassView } from '@brett-und-blatt/online';
import { KnsActionRow, KnsBanner, KnsButton, KnsChoiceRow, KnsDialog, KnsField, KnsInfoRow, KnsList, KnsListItem, KnsSection, KnsStepperRow, KnsTextRow } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { classPackLinks } from '../../lib/classLearning';
import { dayInput, readWindowInput } from '../../lib/classPackWindow';
import { isTaskDone, setTaskDone } from '../../lib/classTaskDone';
import { taskProgress } from '../../lib/classTaskProgress';
import { packTaskNames } from '../../lib/classTaskTopics';
import { classTaskLocked, classTaskProgressText, classTaskText, startClassTask } from '../../lib/classTasks';
import { gameInfos } from '../../lib/modules';
import type { ClassApply } from '../../lib/useClass';

/*
 * Aufgaben der Klasse (#798, H8): Die Leitung stellt „bis Freitag: Schatzleiter mit Stapel Römer“ (Paket der Klasse, Spiel, Frist);
 * Mitglieder sehen die Liste und öffnen das Spiel. Reine Ansage – der Server prüft nichts am Spielergebnis.
 */

const learnGames = gameInfos.filter((g) => g.learn && !g.learn.derived && !g.draft).map((g) => ({ value: g.id, label: g.name }));

export function ConsoleClassTasks({ code, view, apply }: { code: string; view: ClassView; apply: ClassApply }) {
  const [adding, setAdding] = useState(false);
  const [pack, setPack] = useState('');
  const [game, setGame] = useState('');
  const [day, setDay] = useState('');
  const [time, setTime] = useState('');
  const [note, setNote] = useState('');
  const [fromDay, setFromDay] = useState('');
  const [count, setCount] = useState(0);
  const [level, setLevel] = useState<'' | 'g' | 'm' | 'e'>('');
  const [hints, setHints] = useState<'ja' | 'nein'>('ja');
  const [, refresh] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const now = Date.now();
  const packName = (id: string) => view.packs.find((p) => p.id === id)?.name ?? 'Paket';
  const [taskNames, setTaskNames] = useState<Record<string, string[]>>({});
  useEffect(() => {
    let cancelled = false;
    void packTaskNames(classPackLinks(code), view.packs).then((names) => !cancelled && setTaskNames(names));
    return () => {
      cancelled = true;
    };
  }, [code, view.packs]);
  const names = (id: string) => taskNames[id] ?? packName(id);
  const gameName = (id: string) => gameInfos.find((g) => g.id === id)?.name ?? id;
  if (view.tasks.length === 0 && !view.lead) return null;

  const save = async () => {
    const read = readWindowInput({ fromDay, fromTime: '', untilDay: day, untilTime: time }, Date.now());
    if ('error' in read) return setError(read.error);
    if (read.until === null) return setError('Bitte eine Frist wählen.');
    if (!(pack || view.packs[0]) || !(game || learnGames[0])) return setError('Paket und Spiel fehlen.');
    setBusy(true);
    setError(null);
    const result = await apply('addTask', { pack: pack || view.packs[0]!.id, game: game || learnGames[0]!.value, due: read.until, note: note.trim() || undefined, from: read.from ?? undefined, count: count || undefined, level: level || undefined, hints: hints === 'nein' ? false : undefined });
    setBusy(false);
    if (result) setAdding(false);
    else setError('Das hat nicht geklappt. Bitte Frist und Paket prüfen.');
  };

  return (
    <KnsSection title="📌 Aufgaben" hint="Was die Klasse bis wann spielen soll.">
      {view.tasks.length === 0 ? (
        <KnsInfoRow label="Noch keine Aufgabe." value="" />
      ) : (
        <div className="kns-tournament-list">
          <KnsList>
            {view.tasks.map((task: ClassTask) => (
              <KnsListItem
                key={task.id}
                leading={task.due <= now ? '⌛' : '📌'}
                title={`${gameName(task.game)} mit „${packName(task.pack)}“`}
                meta={[classTaskText(task, now), view.lead ? '' : classTaskProgressText(taskProgress(task, names(task.pack)))].filter(Boolean).join(' · ')}
                trailing={view.lead ? undefined : classTaskLocked(task, now) ? '🔒' : task.due > now ? 'Spielen ›' : undefined}
                onActivate={view.lead || task.due <= now || classTaskLocked(task, now) ? undefined : () => void startClassTask(code, view.packs.find((p) => p.id === task.pack), task.game, task.hints).then(setProblem)}
                actions={
                  view.lead ? (
                    <button type="button" className="kns-button kns-button-quiet" aria-label="Aufgabe löschen" onClick={() => void apply('removeTask', { id: task.id })}>
                      🗑️
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="kns-button kns-button-quiet"
                      aria-pressed={isTaskDone(code, task.id) || taskProgress(task, names(task.pack)).reached}
                      aria-label={isTaskDone(code, task.id) ? 'Als offen markieren' : 'Als erledigt markieren'}
                      onClick={() => {
                        setTaskDone(code, task.id, !isTaskDone(code, task.id));
                        refresh((n) => n + 1);
                      }}
                    >
                      {isTaskDone(code, task.id) || taskProgress(task, names(task.pack)).reached ? '✅' : '⬜'}
                    </button>
                  )
                }
              />
            ))}
          </KnsList>
        </div>
      )}
      {problem && <KnsBanner title={problem} onClose={() => setProblem(null)} />}
      {view.lead &&
        (view.packs.length === 0 ? (
          <KnsInfoRow label="Lege zuerst ein Paket in die Klasse." hint="Aufgaben beziehen sich auf ein Paket der Klasse." value="" />
        ) : (
          <KnsActionRow label="Aufgabe stellen" action="➕" onAction={() => setAdding(true)} />
        ))}
      {adding && (
        <KnsDialog
          title="Aufgabe stellen"
          size="m"
          onClose={() => setAdding(false)}
          actions={
            <KnsButton variant="primary" disabled={busy} onClick={() => void save()}>
              Speichern
            </KnsButton>
          }
        >
          <KnsSection hint="Die Kinder sehen die Aufgabe in der Klasse. Tippen sie darauf, öffnet das Spiel mit dem Paket als Lernstoff.">
            <KnsChoiceRow label="Paket" value={pack || view.packs[0]!.id} choices={view.packs.map((p) => ({ value: p.id, label: p.name }))} onChange={setPack} />
            <KnsChoiceRow label="Spiel" value={game || learnGames[0]?.value || ''} choices={learnGames} onChange={setGame} search="Spiel suchen" />
            <div className="kns-row kns-row-wide kns-pack-window">
              <KnsField label="Frist" hint="ohne Uhrzeit zählt der ganze Tag">
                <input type="date" value={day} min={dayInput(now)} onChange={(event) => setDay(event.target.value)} />
              </KnsField>
              <KnsField label="Uhrzeit" hint="optional">
                <input type="time" value={time} disabled={!day} onChange={(event) => setTime(event.target.value)} />
              </KnsField>
            </div>
            <div className="kns-row kns-row-wide kns-pack-window">
              <KnsField label="Freischalten am" hint="optional, sonst sofort">
                <input type="date" value={fromDay} min={dayInput(now)} max={day || undefined} onChange={(event) => setFromDay(event.target.value)} />
              </KnsField>
            </div>
            <KnsStepperRow label="Anzahl Aufgaben" hint="0 = frei" value={count} min={0} max={200} onChange={setCount} format={(n) => (n === 0 ? 'frei' : String(n))} />
            <KnsChoiceRow label="Niveau" value={level} choices={[{ value: '', label: 'alle' }, { value: 'g', label: 'grundlegend' }, { value: 'm', label: 'mittel' }, { value: 'e', label: 'erweitert' }]} onChange={setLevel} />
            <KnsChoiceRow label="Hinweise" value={hints} choices={[{ value: 'ja', label: 'erlaubt' }, { value: 'nein', label: 'gesperrt' }]} onChange={setHints} />
            <KnsTextRow label="Hinweis" hint="optional, z. B. „Stufe 10“" value={note} onChange={setNote} maxLength={80} />
            {error && <KnsBanner>{error}</KnsBanner>}
          </KnsSection>
        </KnsDialog>
      )}
    </KnsSection>
  );
}
