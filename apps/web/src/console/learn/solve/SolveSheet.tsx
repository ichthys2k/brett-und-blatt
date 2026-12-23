import {
  answerKeys,
  checkGap,
  checkMatchRow,
  checkSolution,
  isNumberAnswer,
  matchLetter,
  mathToPlain,
  renderWorksheet,
  solveTasks,
  type RenderedExercise,
  type RenderedVersion,
  type SolveMatchRow,
  type SolveQuestion,
  type SolveVerdict,
  type Worksheet,
} from '@brett-und-blatt/engine';
import { AnswerPad, askConfirm, KnsBanner, KnsButton, KnsChoiceRow, KnsPage, KnsSection, LearnFigure, math } from '@brett-und-blatt/ui';
import { useMemo, useState, type ReactNode } from 'react';
import { ANSWER_MAX_LENGTH, answersRef, clearSheetAnswers, emptyAnswers, loadSheetAnswers, saveSheetAnswers, type SheetAnswers } from '../../../lib/worksheetAnswers';
import './solve.css';

/*
 * Das Arbeitsblatt am Gerät (#2247, Etappe 6), allein aus Blatt und Fassung gerendert (dieselbe Rechnung wie der Druck). „Prüfen“ zeigt je
 * Aufgabe richtig oder noch nicht richtig, Lösungen erst danach; korrigieren und erneut prüfen geht immer. Keine Noten, keine Uhr.
 * Die Antworten bleiben auf diesem Gerät (`lib/worksheetAnswers.ts`): hier nichts an Server, Lernstand, Statistik oder Quests melden.
 * Einzige Ausnahme ist `submit` bei einem Blatt der Klasse (Weg C): ein eigener Abschnitt, der nur auf Knopfdruck abgibt.
 */

export function SolveSheet({ sheet, version, submit, children }: { sheet: Worksheet; version: 'A' | 'B'; submit?: (rendered: RenderedVersion, value: SheetAnswers) => ReactNode; children?: ReactNode }) {
  const rendered = useMemo(() => {
    const all = renderWorksheet(sheet).versions;
    return all.find((v) => v.label === version) ?? all[0]!;
  }, [sheet, version]);
  const tasks = useMemo(() => new Map(rendered.blocks.map((b) => [b.id, solveTasks(b)])), [rendered]);
  const ref = answersRef(sheet.id, rendered.label);
  const [stored, setStored] = useState(() => ({ ref, value: loadSheetAnswers(ref) }));
  const [problem, setProblem] = useState(false);
  const value = stored.ref === ref ? stored.value : loadSheetAnswers(ref);
  const [revealed, setRevealed] = useState<ReadonlySet<string>>(new Set());

  const write = (next: SheetAnswers) => {
    setStored({ ref, value: next });
    setProblem(!saveSheetAnswers(ref, next));
  };
  /** Eine geänderte Antwort ist wieder ungeprüft. */
  const answer = (task: string, key: string, text: string) => {
    const { [task]: _self, ...self } = value.self;
    write({ answers: { ...value.answers, [key]: text.slice(0, ANSWER_MAX_LENGTH) }, checked: value.checked.filter((k) => k !== task), self });
    setRevealed((old) => new Set([...old].filter((k) => k !== task)));
  };
  const all = [...tasks.values()];
  const checkable = all.flatMap((t) => [...t.questions.map((q) => q.key), ...t.match.map((m) => m.key)]);
  const check = () => write({ ...value, checked: checkable });
  const clear = async () => {
    if (!(await askConfirm({ title: 'Antworten löschen?', text: 'Alle deine Eingaben zu diesem Blatt verschwinden von diesem Gerät.', action: 'Löschen', danger: true }))) return;
    clearSheetAnswers(ref);
    setStored({ ref, value: emptyAnswers() });
    setRevealed(new Set());
  };

  const checked = new Set(value.checked);
  const graded = all
    .flatMap((t) => [...t.questions.map((q) => ({ key: q.key, verdict: checkSolution(q, value.answers) })), ...t.match.map((m) => ({ key: m.key, verdict: checkMatchRow(m, value.answers) }))])
    .filter((r) => checked.has(r.key) && r.verdict !== 'self');
  const right = graded.filter((r) => r.verdict === 'right').length;
  const about = [sheet.subject, sheet.grade ? `Klasse ${sheet.grade}` : ''].filter(Boolean).join(' · ');
  const reveal = (key: string) => setRevealed((old) => new Set([...old, key]));
  const shared = { value, checked, revealed, answer, reveal };

  return (
    <KnsPage title={sheet.title || 'Arbeitsblatt'} subtitle={[about, (sheet.versions === 2 && `Fassung ${rendered.label}`) || ''].filter(Boolean).join(' · ') || undefined}>
      {children}
      <p className="kns-loesen-privat">{submit ? 'Deine Antworten bleiben auf diesem Gerät, bis du sie abgibst.' : 'Deine Antworten bleiben auf diesem Gerät.'}</p>
      {problem && <KnsBanner tone="warning" title="Der Speicher dieses Geräts ist voll: Deine letzte Eingabe geht beim Neuladen verloren." />}
      <div className="kns-loesen">
        {sheet.intro && <p className="kns-loesen-text">{math(sheet.intro)}</p>}
        {rendered.blocks.map((block) => {
          switch (block.type) {
            case 'heading':
              return (
                <h2 key={block.id} className="kns-section-title">
                  {math(block.text)}
                </h2>
              );
            case 'text':
              return (
                <p key={block.id} className="kns-loesen-text">
                  {math(block.text)}
                </p>
              );
            case 'note':
              return (
                <div key={block.id} className="kns-loesen-note">
                  {block.title && <strong>{math(block.title)}</strong>}
                  <p className="kns-loesen-text">{math(block.text)}</p>
                </div>
              );
            case 'space':
              return (
                <textarea
                  key={block.id}
                  className="kns-input kns-loesen-area"
                  aria-label="Schreibfläche"
                  placeholder="Platz für deine Notizen"
                  rows={Math.min(12, Math.max(3, Math.round(block.height / 10)))}
                  maxLength={ANSWER_MAX_LENGTH}
                  value={value.answers[block.id] ?? ''}
                  onChange={(event) => answer(block.id, block.id, event.target.value)}
                />
              );
            case 'break':
              return <hr key={block.id} className="kns-loesen-trenner" />;
            case 'exercise':
              return <Exercise key={block.id} exercise={block} questions={tasks.get(block.id)!.questions} rows={tasks.get(block.id)!.match} onSelf={(task, mark) => write({ ...value, self: { ...value.self, [task]: mark } })} {...shared} />;
          }
        })}
        {checkable.length === 0 && all.every((t) => !t.questions.length && !t.match.length) && <p className="kns-loesen-text">Auf diesem Blatt gibt es nichts zu prüfen.</p>}
        <div className="kns-loesen-ende">
          {checkable.length > 0 && (
            <KnsButton variant="primary" onClick={check}>
              Prüfen
            </KnsButton>
          )}
          <KnsButton variant="quiet" onClick={() => void clear()}>
            Antworten löschen
          </KnsButton>
          <p role="status" className="kns-loesen-stand">
            {graded.length > 0 && (right === graded.length ? 'Alles Geprüfte stimmt.' : `${right} von ${graded.length} stimmen schon. Du kannst verbessern und noch einmal prüfen.`)}
          </p>
        </div>
        {submit?.(rendered, value)}
      </div>
    </KnsPage>
  );
}

interface Shared {
  value: SheetAnswers;
  checked: ReadonlySet<string>;
  revealed: ReadonlySet<string>;
  answer: (task: string, key: string, text: string) => void;
  reveal: (task: string) => void;
}

const Figure = ({ code }: { code: string }) => (code.startsWith('figur:') ? <LearnFigure code={code} sound={false} /> : <span className="kns-loesen-emoji">{code}</span>);
const part = (no: number) => `${no <= 26 ? String.fromCharCode(96 + no) : no})`;
/** Prüfsummen der Satz-Werkzeuge gehören nicht in die Anzeige. */
const shown = (answer: string) => answer.replace(/\s*⟨[0-9a-f]+⟩/g, '');

const VERDICTS: Record<Exclude<SolveVerdict, 'self'>, string> = { right: 'Richtig', wrong: 'Noch nicht richtig', empty: 'Noch nicht beantwortet' };
const Verdict = ({ verdict }: { verdict: SolveVerdict }) =>
  verdict === 'self' ? (
    <p className="kns-loesen-urteil">Vergleiche selbst.</p>
  ) : (
    <p className="kns-loesen-urteil" data-urteil={verdict}>
      <span aria-hidden="true">{verdict === 'right' ? '✓ ' : '○ '}</span>
      {VERDICTS[verdict]}
    </p>
  );

function Exercise({ exercise, questions, rows, onSelf, ...shared }: Shared & { exercise: RenderedExercise; questions: SolveQuestion[]; rows: SolveMatchRow[]; onSelf: (task: string, mark: 'yes' | 'no') => void }) {
  const { match } = exercise;
  return (
    <KnsSection title={`Aufgabe ${exercise.no}`} hint={math(exercise.prompt)}>
      {questions.map((item) => (
        <Question key={item.key} item={item} letter={questions.length > 1 ? part(item.question.no) : ''} name={`Aufgabe ${exercise.no}${questions.length > 1 ? ` ${part(item.question.no)}` : ''}`} onSelf={onSelf} {...shared} />
      ))}
      {match && (
        <div className="kns-loesen-frage">
          <ul className="kns-loesen-liste" aria-label="Zur Auswahl">
            {match.right.map((right, i) => (
              <li key={i}>
                <b>{matchLetter(i)}</b> {math(right)}
              </li>
            ))}
          </ul>
          {rows.map((row, i) => {
            const verdict = shared.checked.has(row.key) ? checkMatchRow(row, shared.value.answers) : null;
            return (
              <div key={row.key}>
                <KnsChoiceRow
                  mode="dialog"
                  label={
                    <>
                      {i + 1}. {math(row.left.text)}
                      {row.left.figure && <Figure code={row.left.figure} />}
                    </>
                  }
                  value={shared.value.answers[row.key] ?? ''}
                  choices={[{ value: '', label: 'Wählen' }, ...match.right.map((right, j) => ({ value: right, label: math(`${matchLetter(j)}: ${right}`) }))]}
                  onChange={(right) => shared.answer(row.key, row.key, right)}
                />
                {verdict && <Verdict verdict={verdict} />}
                {verdict && verdict !== 'right' && (shared.revealed.has(row.key) ? <p className="kns-loesen-loesung">Lösung: {math(`${matchLetter(match.right.indexOf(row.solution))}: ${row.solution}`)}</p> : <Reveal onClick={() => shared.reveal(row.key)} />)}
              </div>
            );
          })}
        </div>
      )}
    </KnsSection>
  );
}

const Reveal = ({ onClick }: { onClick: () => void }) => (
  <KnsButton variant="quiet" onClick={onClick}>
    Lösung zeigen
  </KnsButton>
);

function Question({ item, letter, name, value, checked, revealed, answer, reveal, onSelf }: Shared & { item: SolveQuestion; letter: string; name: string; onSelf: (task: string, mark: 'yes' | 'no') => void }) {
  const { question, input, key } = item;
  const [pad, setPad] = useState(false);
  const verdict = checked.has(key) ? checkSolution(item, value.answers) : null;
  const current = value.answers[key] ?? '';
  const keys = answerKeys(item);
  const solution = input === 'choice' ? question.options![question.correct!]! : shown(question.answer) || '(keine Musterlösung)';
  const signs = /^[<>=]$/.test(mathToPlain(question.answer).trim());
  const numeric = isNumberAnswer(question.answer);
  const plain = numeric && !/[-/−]/.test(mathToPlain(question.answer));
  const hasPad = (input === 'typed' || input === 'estimate') && (numeric || signs || !!question.tool);
  return (
    <div className="kns-loesen-frage">
      <p className="kns-loesen-text">
        {letter && <b>{letter} </b>}
        {math(question.prompt)}
      </p>
      {question.figure && <Figure code={question.figure} />}
      {question.options ? (
        <div className="kns-loesen-optionen" role="group" aria-label={name}>
          {question.options.map((option, i) => (
            <KnsButton key={i} className="kns-loesen-option" aria-pressed={current === option.trim()} onClick={() => answer(key, key, current === option.trim() ? '' : option.trim())}>
              <span aria-hidden="true">{current === option.trim() ? '☒' : '☐'}</span> {math(option)}
            </KnsButton>
          ))}
        </div>
      ) : input === 'gaps' ? (
        keys.map((gap, i) => (
          <label key={gap} className="kns-loesen-feld">
            <span>
              Lücke {i + 1}
              {verdict && verdict !== 'empty' && <span data-urteil={checkGap(question, i, value.answers[gap] ?? '') ? 'right' : 'wrong'}>{checkGap(question, i, value.answers[gap] ?? '') ? ' ✓ richtig' : ' ○ noch nicht'}</span>}
            </span>
            <input className="kns-input" autoComplete="off" autoCorrect="off" spellCheck={false} maxLength={200} value={value.answers[gap] ?? ''} onChange={(event) => answer(key, gap, event.target.value)} />
          </label>
        ))
      ) : input === 'self' ? (
        <textarea className="kns-input kns-loesen-area" aria-label={`Deine Antwort zu ${name}`} rows={4} maxLength={ANSWER_MAX_LENGTH} value={current} onChange={(event) => answer(key, key, event.target.value)} />
      ) : (
        <div className="kns-loesen-eingabe">
          <input className="kns-input" aria-label={`Deine Antwort zu ${name}`} inputMode={plain ? 'decimal' : 'text'} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} maxLength={200} value={current} onChange={(event) => answer(key, key, event.target.value)} />
          {hasPad && (
            <KnsButton variant="quiet" aria-expanded={pad} onClick={() => setPad(!pad)}>
              {question.tool ? 'Rechenwerkzeug' : 'Tastenfeld'}
            </KnsButton>
          )}
        </div>
      )}
      {pad && (
        <AnswerPad
          questionKey={key}
          question={mathToPlain(question.prompt)}
          tool={question.tool}
          signs={signs}
          numeric={numeric}
          giveUp={false}
          onSubmit={(text) => {
            setPad(false);
            answer(key, key, text);
          }}
        />
      )}
      {verdict && (
        <>
          <Verdict verdict={verdict} />
          {verdict === 'self' || (input === 'self' && verdict === 'empty') ? (
            <>
              <p className="kns-loesen-loesung">
                {input === 'estimate' ? 'Genauer Wert: ' : 'Musterlösung: '}
                {math(solution)}
              </p>
              {verdict === 'self' && (
                <div className="kns-loesen-optionen" role="group" aria-label="Selbstvergleich">
                  {(['yes', 'no'] as const).map((mark) => (
                    <KnsButton key={mark} className="kns-loesen-option" aria-pressed={value.self[key] === mark} onClick={() => onSelf(key, mark)}>
                      {input === 'estimate' ? (mark === 'yes' ? 'Ich war nah dran' : 'Das war noch weit weg') : mark === 'yes' ? 'Passt zu meiner Antwort' : 'Das fehlt mir noch'}
                    </KnsButton>
                  ))}
                </div>
              )}
            </>
          ) : (
            verdict !== 'right' && (revealed.has(key) ? <p className="kns-loesen-loesung">Lösung: {input === 'gaps' ? question.gaps!.map((g, i) => <span key={i}>{i > 0 && '; '}{math(g)}</span>) : math(solution)}</p> : <Reveal onClick={() => reveal(key)} />)
          )}
        </>
      )}
    </div>
  );
}
