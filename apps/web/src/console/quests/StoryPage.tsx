import { AnswerInput, KnsBanner, KnsButton, KnsDialog, KnsPraise, KnsSection, MathText } from '@brett-und-blatt/ui';
import {
  STORY_CHAPTERS,
  STORY_WORDS,
  TASK_PICTURES,
  chapterAtLevel,
  chapterDone,
  chapterProgress,
  chapterStarted,
  chosenOption,
  completeStep,
  deedDone,
  doStoryDeed,
  nextTask,
  openSteps,
  solveStoryTask,
  stepFact,
  stepStatus,
  visibleLines,
  type StoryChapter,
  type StoryFacts,
  type StoryLine,
  type StoryStep,
  type StoryTable,
  errandMissing,
} from '@brett-und-blatt/quests';
import { useEffect, useMemo, useRef, useState } from 'react';
import { t } from '../../i18n';
import { ohneOrt } from '../../lib/auftragOrt';
import { standortVergessen } from '@brett-und-blatt/world-mutschelbach/standort';
import { ankunftMerken } from '../../lib/mutschelbachPortale';
import { QUEST_FIGURES } from '../../lib/questFigures';
import { richtigTon } from '../../lib/questSound';
import { PLAYER, questVoiceFile, useQuestVoice } from '../../lib/questVoice';
import { navigate, paths } from '../../lib/router';
import { LOBBY_WORLD_ID } from '../../lib/worlds';
import { passBook } from '../../lib/passes';
import { loadStory, saveStory, storyMatch, useStory } from '../../lib/questStory';
import { useStoryLevel } from '../../lib/storyLevel';
import { useGeberBild } from '../../lib/useGeberBild';
import { Gespraech } from './Gespraech';
import { KartenFigur } from './KartenFigur';
import { LockProgress } from './LockProgress';
import { StoryLevelChoice } from './StoryLevelChoice';
import { Loesung, staerkererTipp, weggenommen } from './Loesung';
import { WordCards, WordPicture } from './WordCards';

/**
 * Seite „Geschichten“ im Quest-Buch (#2452): Kapitel als Text spielen, mit Antworten, Entscheidungen und Antwort-Werkzeugen. Der Stand
 * kommt aus dem Faktenspeicher des Passes, deshalb geht es beim nächsten Besuch dort weiter. Falsche Antworten bekommen einen
 * freundlichen Hinweis; nichts verfällt.
 */
export function StoryPage() {
  const state = useStory();
  const [openId, setOpenId] = useState<string | null>(null);
  const chapter = STORY_CHAPTERS.find((c) => c.id === openId);
  const sichtbar = STORY_CHAPTERS.filter((c) => !c.testOnly || chapterStarted(c, state));
  return (
    <div className="kns-story">
      {passBook.activeIsGuest() && <KnsBanner tone="info" title={t('story.guest')} />}
      {/* Gespielt wird in einem Fenster über den ganzen Bildschirm: Reiter und Karten kosten sonst den Platz zum Rechnen. */}
      {chapter && (
        <KnsDialog title={`📖 ${chapter.title}`} size="l" className="kns-story-window" layerClassName="kns-story-layer" onClose={() => setOpenId(null)}>
          <StoryPlayer chapter={chapter} state={state} />
        </KnsDialog>
      )}
      {sichtbar.filter((c) => c.kind !== 'errand').map((c) => (
        <StoryCard key={c.id} chapter={c} state={state} ruht={!!chapter} onOpen={() => setOpenId(c.id)} />
      ))}
      <h2 className="kns-title">🧺 {t('story.errands')}</h2>
      <p>{t('story.errandsHint')}</p>
      {STORY_CHAPTERS.filter((c) => c.kind === 'errand' && errandMissing(c, state) === 0).map((c) => (
        <StoryCard key={c.id} chapter={c} state={state} ruht={!!chapter} onOpen={() => setOpenId(c.id)} />
      ))}
      <ErrandsLater state={state} />
    </div>
  );
}

/** Wie viele Aufträge noch kommen und wie viele bis zu den nächsten fehlen; welche es sind, bleibt eine Überraschung. */
function ErrandsLater({ state }: { state: StoryFacts }) {
  const fehlt = STORY_CHAPTERS.filter((c) => c.kind === 'errand')
    .map((c) => errandMissing(c, state))
    .filter((n) => n > 0);
  if (!fehlt.length) return null;
  return <p>{t('story.errandsLater', { n: fehlt.length, next: Math.min(...fehlt) })}</p>;
}

/** Kapitel mit einem Ort in Mutschelbach → Ankunfts-Kennung der Bühne. */
const ANKUNFT: Readonly<Record<string, string>> = { muehle: 'muehle', markttag: 'markt', glocke: 'glocke', auen: 'auen', fest: 'fest', reitstunde: 'reitstunde' };

/** Aufträge heißen dort wie ihr Kapitel. */
const ankunftVon = (chapter: StoryChapter): string | undefined => (chapter.kind === 'errand' ? chapter.id : ANKUNFT[chapter.id]);

/** „Zur Welt ›“: Die Geschichte spielt auch in Mutschelbach; man kommt direkt davor an. */
function WorldLink({ chapter }: { chapter: StoryChapter }) {
  const ankunft = ankunftVon(chapter);
  if (!ankunft) return null;
  const go = () => {
    standortVergessen();
    ankunftMerken(ankunft);
    // Das Pferd gibt es vorerst nur mit dem Testzugang.
    navigate(`${paths.world(LOBBY_WORLD_ID)}${chapter.testOnly ? '?pferd=1' : ''}`);
  };
  return (
    <KnsButton size="l" onClick={go}>
      {t('story.world')} ›
    </KnsButton>
  );
}

function progressLabel(chapter: StoryChapter, state: StoryFacts): string {
  const { done, total } = chapterProgress(chapter, state);
  return t('story.progress', { n: done, total });
}

function StoryCard({ chapter, state, onOpen, ruht }: { chapter: StoryChapter; state: StoryFacts; onOpen: () => void; ruht: boolean }) {
  const open = openSteps(chapter, state, Date.now()).length > 0;
  return (
    <KnsSection className="kns-story-card" title={`${chapter.kind === 'errand' ? '🧺' : '📖'} ${chapter.title}`}>
      <div className="kns-story-intro">
        <KartenFigur name={chapter.giver} ruht={ruht} />
        <div>
          <p>{chapter.text}</p>
          <p>
            {progressLabel(chapter, state)}
            {chapterDone(chapter, state) && ` · 🔖 ${chapter.stamp}`}
          </p>
        </div>
      </div>
      <p className="kns-story-teacher">{t('story.teacher', { learning: chapter.learning })}</p>
      <div className="kns-story-bar">
        <KnsButton variant={open ? 'primary' : 'secondary'} size="l" onClick={onOpen}>
          {!chapterStarted(chapter, state) ? t(chapter.kind === 'errand' ? 'story.startErrand' : 'story.start') : open ? t('story.resume') : t('story.look')}
        </KnsButton>
        <WorldLink chapter={chapter} />
      </div>
    </KnsSection>
  );
}

/** Kleines Gesicht neben einer Zeile. */
function Gesicht({ name }: { name: string }) {
  const bild = useGeberBild(name, true, QUEST_FIGURES[name]?.portrait);
  return bild ? <img className="kns-story-face" src={bild} alt="" /> : null;
}

function Lines({ lines, voice }: { lines: readonly StoryLine[]; voice: ReturnType<typeof useQuestVoice> }) {
  return (
    <div className="kns-story-lines">
      {lines.map((line, i) => {
        const figure = QUEST_FIGURES[line.speaker];
        return (
          <div key={i} className="kns-story-row">
            {figure?.portrait && (lines[i - 1]?.speaker === line.speaker ? <span className="kns-story-face" /> : <Gesicht name={line.speaker} />)}
            <p className="kns-story-line" data-speaker={line.speaker === 'Du' ? 'self' : 'other'}>
              <strong>{line.speaker}:</strong> <MathText text={line.text} />
            </p>
            {voice.speaks && questVoiceFile(line.speaker, line.text) && (
              <KnsButton className="kns-story-say" aria-label={t('story.say', { name: line.speaker })} onClick={() => voice.say([{ ...line, fallback: true }])}>
                🔊
              </KnsButton>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Datentabelle eines Schritts: eine echte Tabelle; die Balken sind nur Zierde, die Zahl steht immer daneben. */
function DataTable({ table }: { table: StoryTable }) {
  const max = Math.max(1, ...table.rows.flatMap((r) => r.slice(1).map((c) => Number(c) || 0)));
  return (
    <table className="kns-story-table">
      <caption>{table.caption}</caption>
      <thead>
        <tr>
          {table.head.map((h) => (
            <th key={h} scope="col">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {table.rows.map((row) => (
          <tr key={row[0]}>
            <th scope="row">{row[0]}</th>
            {row.slice(1).map((cell, i) => (
              <td key={i}>
                {cell}
                {table.bars && <span className="kns-story-mark" aria-hidden="true" style={{ width: `${(100 * (Number(cell) || 0)) / max}%` }} />}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function StoryPlayer({ chapter: base, state }: { chapter: StoryChapter; state: StoryFacts }) {
  // Die Stufe ändert nur Texte und Aufgaben; Kennungen und Fakten bleiben dieselben.
  const level = useStoryLevel();
  const chapter = useMemo(() => chapterAtLevel(base, level), [base, level]);
  /** Der Schritt, den man gerade vor sich hat; er bleibt stehen (mit Antwort bzw. Schluss), bis „Weiter“ gedrückt wird. */
  const [shown, setShown] = useState<string | null>(null);
  const now = Date.now();
  const open = openSteps(chapter, state, now);
  const step = chapter.steps.find((s) => s.id === shown) ?? (open.length === 1 ? open[0]! : null);
  const waiting = chapter.steps.find((s) => stepStatus(chapter, state, s, now) === 'waiting');
  const finished = chapter.steps.filter((s) => state.facts[stepFact(chapter.id, s.id)] !== undefined && s.id !== step?.id);
  const { done, total } = chapterProgress(chapter, state);

  // Nach jedem Wechsel liegt der Fokus wieder im Geschehen (Steuerkreuz und A), ohne die Handy-Tastatur zu öffnen.
  const stage = useRef<HTMLDivElement>(null);
  const stageKey = `${step?.id ?? 'wahl'}:${done}:${step ? (nextTask(chapter, state, step)?.id ?? 'ende') : ''}:${step && state.facts[stepFact(chapter.id, step.id)] !== undefined}`;
  useEffect(() => {
    const box = stage.current;
    if (box && !box.contains(document.activeElement)) box.querySelector<HTMLElement>('button:not(:disabled, .kns-story-say), [role="slider"]')?.focus({ preventScroll: true });
    box?.scrollIntoView?.({ block: 'nearest' });
  }, [stageKey]);

  return (
    <div className="kns-story">
      <div className="kns-story-head">
        <span>{progressLabel(chapter, state)}</span>
        {chapterDone(chapter, state) && <span className="kns-story-stamp">🔖 {t('story.stamp', { name: chapter.stamp })}</span>}
      </div>
      <div ref={stage} className="kns-story-stage">
        {step ? (
          <StepStage key={step.id} chapter={chapter} step={step} state={state} onHold={() => setShown(step.id)} onNext={() => setShown(null)} />
        ) : open.length > 0 ? (
          <KnsSection className="kns-story-card" title={t('story.where')}>
            <div className="kns-story-choices">
              {open.map((s) => (
                <KnsButton key={s.id} size="l" onClick={() => setShown(s.id)}>
                  {s.title} ›
                </KnsButton>
              ))}
            </div>
          </KnsSection>
        ) : (
          <KnsSection className="kns-story-card" title={waiting ? t('story.later') : t('story.end')}>
            {waiting?.waiting && <p>{waiting.waiting}</p>}
          </KnsSection>
        )}
      </div>
      {/* Unter dem Geschehen: was nicht zum Spielen gebraucht wird. In der Aufgabe blendet die Gestaltung es aus. */}
      <div className="kns-story-extra">
        <LockProgress total={total} opened={done} label={progressLabel(chapter, state)} />
        {!step && finished.length > 0 && (
          <ul className="kns-story-log" aria-label={t('story.sofar')}>
            {finished.map((s) => (
              <li key={s.id}>✓ {s.title}</li>
            ))}
          </ul>
        )}
        <StoryLevelChoice chapter={base} />
        <WorldLink chapter={chapter} />
      </div>
    </div>
  );
}

export function StepStage({ chapter, step, state, onHold, onNext, inWorld = false }: { chapter: StoryChapter; step: StoryStep; state: StoryFacts; onHold: () => void; onNext: () => void; inWorld?: boolean }) {
  const [attempt, setAttempt] = useState(0);
  /** Die Rückmeldung gehört zur Fassung des Kapitels, in der geantwortet wurde: Nach einem Stufenwechsel passt sie nicht mehr. */
  const [note, setNote] = useState<{ right: boolean; text: string; chapter: StoryChapter } | null>(null);
  const done = state.facts[stepFact(chapter.id, step.id)] !== undefined;
  const task = done ? null : nextTask(chapter, state, step);
  const chosen = step.choice ? chosenOption(chapter, state, step.choice.id) : null;
  const reply = step.choice?.options.find((o) => o.value === chosen)?.reply;
  // Eine Tat wird in der Welt getan: hier gibt es dafür kein „Weiter“.
  const tat = !done && step.deed && deedDone(chapter, state, step).length < step.deed.parts.length ? step.deed : null;

  // Alles, was gerade zu sehen ist, in Lesereihenfolge. Aufgabe, Hinweis und Frage spricht, wer die Geschichte vergibt,
  // damit die Stimme nicht mitten darin wechselt; die Antworten zur Auswahl spricht die eigene Figur.
  const vomGeber = (text: string) => ({ speaker: chapter.giver, text, fallback: true });
  const vonMir = (text: string) => ({ speaker: PLAYER, text, fallback: true });
  // Die gewählte Antwort sagt die eigene Figur, bevor die andere darauf eingeht.
  const wahl = done ? step.choice?.options.find((o) => o.value === chosen) : undefined;
  const lines = visibleLines(chapter, state, step.lines);
  const after = done ? [...(reply ? [{ speaker: chapter.giver, text: reply }] : []), ...visibleLines(chapter, state, step.outro)] : [];
  const hint = note?.chapter === chapter && !note.right && note.text ? [{ ...vomGeber(note.text), again: attempt }] : [];
  const asked =
    !done && task
      ? [vomGeber(task.prompt), ...(task.options ?? []).map((o) => vonMir(o.label))]
      : !done && !tat && step.choice
        ? [vomGeber(step.choice.question), ...step.choice.options.map((o) => vonMir(o.label))]
        : [];
  const voice = useQuestVoice([...lines, ...(wahl ? [vonMir(wahl.label)] : []), ...after, ...hint, ...asked]);
  /** Erst das Gespräch, dann die Aufgabe: Satz für Satz; nach dem Schritt folgen die Sätze danach. */
  const talk = done && after.length > 0 ? after : lines;
  const [page, setPage] = useState({ done, at: 0, all: false, read: false });
  const here = page.done === done ? page : { done, at: 0, all: false, read: false };
  const read = here.all || here.read || here.at >= talk.length - 1;
  const [echo, setEcho] = useState<{ geste: 'jubeln' | 'nachdenken'; n: number } | null>(null);
  const goTo = (at: number) => setPage({ done, at, all: here.all, read: here.read || at >= talk.length - 1 });
  // Nach einer Antwort oder einem neuen Zustand wird die Eingabe neu gebaut und der Fokus fiele auf die Seite: zurück auf den
  // ersten Knopf (Steuerkreuz und A), auch im Fenster über der Welt. Der Zahlenstrahl holt ihn sich selbst.
  const box = useRef<HTMLDivElement>(null);
  const taskId = task?.id;
  useEffect(() => {
    const el = box.current;
    if (el && !el.contains(document.activeElement)) {
      const ziele = [...el.querySelectorAll<HTMLElement>('[role="slider"], button:not(:disabled, .kns-story-say)')];
      // Ist das Gespräch zu Ende, geht es zur Aufgabe bzw. zu „Weiter“, nicht zurück ins Gespräch.
      (ziele.find((z) => !z.closest('.kns-talk')) ?? ziele[0])?.focus({ preventScroll: true });
    }
    // Auf kleinen Bildschirmen steht man unten bei den Tasten: Die Rückmeldung zur Antwort soll zu sehen sein.
    el?.querySelector('[role="status"]')?.scrollIntoView?.({ block: 'nearest' });
  }, [attempt, done, taskId, read]);
  // Läuft die Aufnahme, blättert das Gespräch mit.
  const speaking = voice.current?.speaker ?? null;
  /** Ist das Gespräch gelesen und etwas zu entscheiden, rückt die Aufgabe nach vorn und die Figur wird klein. */
  // Englische Wörter gibt es vor der ersten Frage einmal mit Bild und Aussprache.
  const words = STORY_WORDS[`${chapter.id}:${step.id}`];
  const [gelernt, setGelernt] = useState(false);
  const woerter = read && !done && !!words && !gelernt;
  const rechnen = read && !done && !woerter && (!!task || (!tat && !!step.choice));
  const bild = task ? TASK_PICTURES[`${chapter.id}:${task.id}`] : undefined;
  /** Die Antwort ist ein Wort: Buchstaben statt Ziffernblock; die Frage rückt nach links, damit rechts die Tasten Platz haben. */
  const wort = !!task && !task.options && !task.tool && /[a-zäöüß]/i.test(task.answer);
  useEffect(() => {
    const at = talk.findIndex((l) => l.speaker === voice.current?.speaker && l.text === voice.current?.text);
    if (at >= 0) goTo(at);
  }, [voice.current]);
  const sayButton = (items: Parameters<typeof voice.say>[0]) =>
    voice.speaks && (
      <KnsButton className="kns-story-say" aria-label={t('story.sayTask')} onClick={() => voice.say(items)}>
        🔊
      </KnsButton>
    );

  const frage = task && (
            <p className="kns-story-prompt" id={`story-prompt-${task.id}`}>
              {bild && <WordPicture picture={bild} />}
              <MathText text={task.prompt} />
              {sayButton(asked)}
            </p>
  );

  // Deutliches Lob bei jeder richtigen Antwort; es verschwindet von selbst.
  const [lob, setLob] = useState(0);
  useEffect(() => {
    if (!lob) return;
    const timer = window.setTimeout(() => setLob(0), 2000);
    return () => window.clearTimeout(timer);
  }, [lob]);

  // Fehlversuche nur für die gerade gestellte Aufgabe.
  const [fehler, setFehler] = useState({ task: '', n: 0 });
  const falsch = task && fehler.task === task.id ? fehler.n : 0;
  const [zeigen, setZeigen] = useState('');

  const proceed = (option?: string) => {
    if (option) onHold();
    saveStory(completeStep(chapter, loadStory(), step.id, Date.now(), option));
    if (!option) onNext();
  };
  const answer = (input: string, geloest = false) => {
    if (!task) return;
    onHold();
    const result = solveStoryTask(chapter, loadStory(), step.id, task.id, input, Date.now(), storyMatch);
    setAttempt((n) => n + 1);
    setEcho({ geste: result.correct ? 'jubeln' : 'nachdenken', n: attempt + 1 });
    if (result.correct) {
      if (!geloest) {
        richtigTon();
        setLob(attempt + 1);
      }
      setNote({ right: true, text: t('story.right'), chapter });
      saveStory(result.state);
    } else {
      setFehler({ task: task.id, n: falsch + 1 });
      // Ab dem zweiten Fehlversuch kommt zum Hinweis der stärkere Tipp.
      const text = falsch >= 1 ? `${result.hint ?? ''} ${staerkererTipp(task)}` : (result.hint ?? '');
      setNote({ right: false, text: text.trim(), chapter });
    }
  };

  return (
    <KnsSection className="kns-story-card" title={step.title}>
      {lob > 0 && <KnsPraise key={lob} title={t('story.praise')} />}
      <div ref={box} className="kns-story-step" data-phase={woerter ? 'woerter' : rechnen ? 'aufgabe' : 'gespraech'}>
        <div className="kns-story-left">
        {!woerter && <Gespraech
          klein={rechnen}
          lines={talk}
          index={here.at}
          onIndex={goTo}
          giver={chapter.giver}
          spricht={speaking}
          echo={echo}
          onSay={voice.speaks ? (l) => questVoiceFile(l.speaker, l.text) && voice.say([{ ...l, fallback: true }]) : undefined}
          onAll={() => setPage({ ...here, all: !here.all, read: true })}
        />}
        {/* Beim Rechnen steht alles Gesagte neben der Figur: Die Sprechblase zeigt nur einen Satz (Angaben stehen oft weiter vorn). */}
        {rechnen && !here.all && (
          <ul className="kns-story-facts" aria-label={t('story.facts')}>
            {talk.map((l, i) => (
              <li key={i}>
                {talk[i - 1]?.speaker !== l.speaker && <strong>{l.speaker}: </strong>}
                <MathText text={l.text} />
              </li>
            ))}
          </ul>
        )}
        {here.all && <Lines lines={talk} voice={voice} />}
        {read && step.table && <DataTable table={step.table} />}
        {note?.chapter === chapter && (
          <p className="kns-story-note" data-right={note.right} role="status">
            {note.right ? '✓ ' : '💡 '}
            <MathText text={note.text} />
            {hint.length > 0 && sayButton(hint)}
          </p>
        )}
        {wort && rechnen && <div>{frage}</div>}
        </div>
        <div className="kns-story-right">
        {!read ? null : woerter ? (
          <WordCards words={words} onDone={() => setGelernt(true)} />
        ) : done ? (
          <>
            <KnsButton variant="primary" size="l" onClick={onNext}>
              {t('story.next')}
            </KnsButton>
          </>
        ) : task ? (
          // Eine Auswahl bleibt stehen (der Fokus auch), die Eingabe wird nach jeder Antwort neu gebaut.
          // Eine andere Stufe baut die Eingabe neu (Zahlenstrahl mit anderen Grenzen); der Fokus wandert dabei nicht.
          <div className="kns-story-task" key={`${task.prompt}:${task.options ? task.id : attempt}`}>
            {!wort && frage}
            {zeigen === task.id ? (
              <Loesung task={task} onDone={() => answer(task.answer, true)} />
            ) : (<>
            {task.options ? (
              <div className="kns-story-options" role="group" aria-labelledby={`story-prompt-${task.id}`}>
                {task.options.filter((o) => !(falsch >= 2 && o.value === weggenommen(task))).map((o) => (
                  <KnsButton key={o.value} size="l" onClick={() => answer(o.value)}>
                    <MathText text={o.label} />
                  </KnsButton>
                ))}
              </div>
            ) : (
              <AnswerInput tool={task.tool} {...(wort ? { letters: true } : { numeric: true })} autoFocus={false} onSubmit={answer} />
            )}
            {falsch >= 3 && (
              <KnsButton size="l" onClick={() => setZeigen(task.id)}>
                {t('story.solution')}
              </KnsButton>
            )}
            </>)}
          </div>
        ) : tat ? (
          <>
            <p className="kns-story-prompt">{t('story.deed', { n: deedDone(chapter, state, step).length, total: tat.parts.length, unit: tat.unit })}</p>
            <p>{tat.where}</p>
            {inWorld ? (
              <KnsButton variant="primary" size="l" onClick={onNext}>
                {t('story.deedOk')}
              </KnsButton>
            ) : (
              <>
                <WorldLink chapter={chapter} />
                {(ohneOrt(chapter.id) || ohneOrt(`${chapter.id}:${step.id}`)) && (
                  <>
                    <p>{t('story.blocked')}</p>
                    <KnsButton size="l" onClick={() => saveStory(tat.parts.reduce((s, part) => doStoryDeed(chapter, s, step.id, part, Date.now()), loadStory()))}>
                      {t('story.blockedDo')}
                    </KnsButton>
                  </>
                )}
              </>
            )}
          </>
        ) : step.choice ? (
          <>
            <p className="kns-story-prompt">
              {step.choice.question}
              {sayButton(asked)}
            </p>
            <div className="kns-story-choices">
              {step.choice.options.map((o) => (
                <KnsButton key={o.value} size="l" onClick={() => proceed(o.value)}>
                  {o.label}
                </KnsButton>
              ))}
            </div>
          </>
        ) : (
          <KnsButton variant="primary" size="l" onClick={() => proceed()}>
            {t('story.next')}
          </KnsButton>
        )}
        </div>
      </div>
    </KnsSection>
  );
}
