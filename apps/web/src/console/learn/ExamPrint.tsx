import { buildExam, type Exam, type ExamVersion, type LearnMappings } from '@brett-und-blatt/engine';
import { KnsActionRow, KnsBanner, KnsChoiceRow, KnsSection, KnsStepperRow, LearnFigure, math, topicGroup, topicLabel } from '@brett-und-blatt/ui';
import { useMemo, useState, type ReactNode } from 'react';
import type { TopicSummary } from '../../lib/topicList';
import { useFullTopic } from './useLearnSources';
import { PrintLayer } from './PrintSheets';

/*
 * Klassenarbeit aus einem Thema (#1903): Aufgabenblatt mit Punkten in Fassung A und B und ein Lösungsblatt mit Erwartungshorizont.
 * Die Rechnung steckt in `buildExam` (Engine); hier nur Auswahl und Druckansicht. Nichts wird gespeichert oder hochgeladen, Noten kommen nicht vor.
 */

const VERSIONS = [
  { value: 'zwei', label: 'A und B' },
  { value: 'eins', label: 'Nur eine Fassung' },
] as const;

export function ExamSection({ entries, mappings }: { entries: readonly TopicSummary[]; mappings: LearnMappings }) {
  const [deckKey, setDeckKey] = useState('');
  const [count, setCount] = useState(8);
  const [points, setPoints] = useState(3);
  const [versions, setVersions] = useState<'zwei' | 'eins'>('zwei');
  const [open, setOpen] = useState<ReactNode>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // Nur Themen mit Aufgabenvorlagen kommen in Frage.
  const usable = useMemo(() => entries.filter((e) => (e.direct.task ?? 0) > 0), [entries]);
  const entry = usable.find((e) => e.key === deckKey) ?? usable[0];
  const full = useFullTopic(entry, mappings);
  const choices = useMemo(() => usable.map((e) => ({ value: e.key, label: `${topicGroup(e)}: ${topicLabel(e)}`, searchText: `${e.subject} ${e.grade} ${e.topic}` })), [usable]);

  const create = () => {
    if (!entry || !full.entry) return;
    const exam = buildExam(
      full.entry.parts.flatMap((p) => p.items),
      { count, points, versions: versions === 'eins' ? 1 : 2, seed: `${entry.key}:${Date.now()}` },
    );
    if (!exam) return setProblem('Dieses Thema hat keine Aufgabenvorlagen.');
    setProblem(null);
    const label = topicLabel(entry);
    setOpen(
      <PrintLayer title={`Klassenarbeit: ${label}`} onClose={() => setOpen(null)}>
        <ExamPages exam={exam} title={label} />
      </PrintLayer>,
    );
  };

  return (
    <KnsSection title="Klassenarbeit" hint="Aufgaben mit Punkten, Fassung A und B, dazu Lösungsblatt mit Erwartungshorizont. Wird im Browser erzeugt und gedruckt; es werden keine Noten gespeichert.">
      {usable.length === 0 ? (
        <KnsBanner title="Noch kein Mathe-Stoff">Klassenarbeiten entstehen aus Aufgabenvorlagen, z. B. den Mathe-Paketen unter „Stoffe“.</KnsBanner>
      ) : (
        <>
          <KnsChoiceRow label="Thema" value={entry?.key ?? ''} choices={choices} onChange={setDeckKey} search="Thema suchen" />
          <KnsStepperRow label="Aufgaben" value={count} min={1} max={20} onChange={setCount} />
          <KnsStepperRow label="Punkte je Aufgabe" value={points} min={1} max={10} onChange={setPoints} />
          <KnsChoiceRow label="Fassungen" hint="Fassung B hat dieselben Aufgaben mit anderen Zahlen (gegen Abschreiben)." value={versions} choices={VERSIONS} onChange={setVersions} />
          {problem && <KnsBanner title="Nicht möglich">{problem}</KnsBanner>}
          <KnsActionRow label="🖨️ Vorschau und drucken" hint={full.failed ? 'Das Thema ließ sich nicht laden.' : undefined} action={full.failed ? 'Erneut' : full.loading ? '…' : 'Öffnen'} disabled={full.loading} onAction={full.failed ? full.retry : create} />
        </>
      )}
      {open}
    </KnsSection>
  );
}

function ExamPages({ exam, title }: { exam: Exam; title: string }) {
  return (
    <>
      <style>{CSS}</style>
      {exam.versions.map((v) => (
        <TaskSheet key={`a${v.label}`} version={v} title={title} multi={exam.versions.length > 1} />
      ))}
      {exam.versions.map((v) => (
        <SolutionSheet key={`l${v.label}`} version={v} title={title} multi={exam.versions.length > 1} />
      ))}
    </>
  );
}

const heading = (v: ExamVersion, multi: boolean) => (multi ? ` – Fassung ${v.label}` : '');

function TaskSheet({ version, title, multi }: { version: ExamVersion; title: string; multi: boolean }) {
  return (
    <section className="bub-druck-seite bub-ex">
      <h2>
        {title}
        {heading(version, multi)}
        <span>{version.total} Punkte</span>
      </h2>
      <p className="bub-ex-kopf">Name: ______________________ Datum: ____________ Punkte: ____ / {version.total}</p>
      <ol className="bub-ex-aufgaben">
        {version.tasks.map((t) => (
          <li key={t.no}>
            <div className="bub-ex-text">
              <span>
                <b>{t.no}.</b> {math(t.prompt)}
              </span>
              {t.figure && <LearnFigure code={t.figure} sound={false} />}
            </div>
            <span className="bub-ex-punkte">/ {t.points} P</span>
            <div className="bub-ex-platz" />
          </li>
        ))}
      </ol>
    </section>
  );
}

function SolutionSheet({ version, title, multi }: { version: ExamVersion; title: string; multi: boolean }) {
  return (
    <section className="bub-druck-seite bub-ex">
      <h2>
        Lösungsblatt: {title}
        {heading(version, multi)}
        <span>{version.total} Punkte</span>
      </h2>
      <ol className="bub-ex-aufgaben bub-ex-loesung">
        {version.tasks.map((t) => (
          <li key={t.no}>
            <div className="bub-ex-text">
              <span>
                <b>{t.no}.</b> {math(t.prompt)}
              </span>
              {t.figure && <LearnFigure code={t.figure} sound={false} />}
            </div>
            <strong className="bub-ex-ergebnis">{math(t.answer)}</strong>
            <span className="bub-ex-punkte">{t.points} P</span>
            <ul className="bub-ex-schema">
              {t.scheme.map((s) => (
                <li key={s.text}>
                  {s.text}: {s.points} P
                </li>
              ))}
            </ul>
            {t.note && <small>{math(t.note)}</small>}
          </li>
        ))}
      </ol>
    </section>
  );
}

const CSS = `
.bub-ex-kopf{margin:0 0 .8rem;font-size:10pt}
.bub-ex-aufgaben{list-style:none;padding:0;margin:0}
.bub-ex-aufgaben>li{display:grid;grid-template-columns:1fr auto;column-gap:.6rem;margin-bottom:.6rem;break-inside:avoid;font-size:11pt}
.bub-ex-text{display:flex;gap:.6rem;align-items:center;flex-wrap:wrap}
.bub-ex-punkte{font-size:9pt;color:#444;white-space:nowrap}
.bub-ex-platz{grid-column:1 / -1;min-height:20mm;border-bottom:1px dotted #777}
.bub-ex-loesung>li{border-bottom:1px solid #ccc;padding-bottom:.3rem}
.bub-ex-ergebnis{grid-column:1 / -1}
.bub-ex-schema{grid-column:1 / -1;list-style:none;padding:0;margin:.15rem 0;font-size:9pt;color:#333;display:flex;gap:1rem;flex-wrap:wrap}
.bub-ex small{grid-column:1 / -1;color:#444}
.bub-ex .bub-figure svg{max-height:34mm;width:auto}
`;
