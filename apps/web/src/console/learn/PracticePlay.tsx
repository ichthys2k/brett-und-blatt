import { answerToolResult, decodePractice, effectiveSubtractionMethod, generatePractice, parseAnswerTool, practiceToolSpec, PRACTICE_MODE_LABELS, PRACTICE_OP_LABELS, SUBTRACTION_METHOD_LABELS, type PracticeSpec } from '@brett-und-blatt/engine';
import { KnsBanner, KnsButton, KnsInfoRow, KnsLinkRow, KnsPage, KnsSection, mergeToolSettings, useAnswerToolSettings, useClassToolDefault, WrittenCalcLazy } from '@brett-und-blatt/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { refreshClassFlags } from '../../lib/classes';
import { countPracticeAnswer, deviceNonce, recordPracticeDone, summarizePractice, topErrorSentence, type TaskResult } from '../../lib/practice';
import { paths } from '../../lib/router';
import { ConsoleFrame } from '../ConsoleFrame';

/*
 * Eine geteilte Rechenübung spielen (#1777): Aufgabe 1 von n im Antwort-Werkzeug „Schriftlich rechnen“, oben der Fortschritt, am Ende die
 * Übersicht (gleich richtig / mit Hilfe) und die häufigste Fehlerart in Worten. Nichts wird an einen Server geschickt.
 */

const sameAnswer = (a: string, b: string): boolean => a.replace(/\s+/g, '').toLowerCase() === b.replace(/\s+/g, '').toLowerCase();

export function PracticePlay({ code }: { code: string }) {
  const spec = useMemo(() => decodePractice(code), [code]);
  if (!spec) {
    return (
      <ConsoleFrame tab="library">
        <KnsPage title="Rechenübung">
          <KnsBanner tone="danger" title="Dieser Link geht nicht">Die Übung lässt sich nicht lesen. Bitte frag nach einem neuen Link oder QR-Code.</KnsBanner>
          <KnsSection>
            <KnsLinkRow label="Eigene Übung anlegen" href={paths.learnHub('rechnen')} />
          </KnsSection>
        </KnsPage>
      </ConsoleFrame>
    );
  }
  return <Run key={code} code={code} spec={spec} />;
}

function Run({ code, spec }: { code: string; spec: PracticeSpec }) {
  const { tasks } = useMemo(() => generatePractice(spec, deviceNonce()), [spec]);
  const personal = useAnswerToolSettings();
  const fromClass = useClassToolDefault();
  useEffect(() => {
    void refreshClassFlags();
  }, []);
  // Vorrang (#1839): Link der Übung, dann Vorgabe der Klasse, dann persönliche Wahl, dann Standard.
  const method = effectiveSubtractionMethod(spec.method, personal.subtractionMethod, fromClass?.subtractionMethod);
  const settings = mergeToolSettings(personal, spec.method ? { subtractionMethod: spec.method } : undefined, fromClass);
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<TaskResult[]>([]);
  const [answer, setAnswer] = useState<string | null>(null);
  const current = useRef<{ mistakes: number; errors: string[] }>({ mistakes: 0, errors: [] });
  const finished = index >= tasks.length;
  const summary = useMemo(() => summarizePractice(results), [results]);
  const saved = useRef(false);
  useEffect(() => {
    if (finished && !saved.current && results.length > 0) {
      saved.current = true;
      recordPracticeDone(code, summary);
    }
  }, [finished, results.length, code, summary]);

  if (tasks.length === 0) {
    return (
      <ConsoleFrame tab="library">
        <KnsPage title="Rechenübung">
          <KnsBanner tone="warning" title="Keine Aufgaben">Aus dieser Übung lassen sich keine Aufgaben machen.</KnsBanner>
        </KnsPage>
      </ConsoleFrame>
    );
  }

  const task = tasks[index];
  const toolSpec = task ? practiceToolSpec(task) : '';
  const tool = task ? parseAnswerTool(toolSpec) : null;
  const expected = tool ? answerToolResult(tool) : '';

  const onSubmit = (text: string) => {
    const correct = sameAnswer(text, expected);
    const { mistakes, errors } = current.current;
    setAnswer(text);
    setResults((r) => [...r, { mistakes: mistakes + (correct ? 0 : 1), errors, watched: spec.mode === 'watch', correct }]);
    if (correct) countPracticeAnswer();
  };
  const next = () => {
    current.current = { mistakes: 0, errors: [] };
    setAnswer(null);
    setIndex((i) => i + 1);
  };

  const subtitle = `${PRACTICE_OP_LABELS[spec.op]} · ${PRACTICE_MODE_LABELS[spec.mode]}${spec.op === 'sub' ? ` · ${SUBTRACTION_METHOD_LABELS[method]}` : ''}`;
  return (
    <ConsoleFrame tab="library">
      <KnsPage title="Rechenübung" subtitle={subtitle}>
        {!finished && task && tool ? (
          <section className="bub-rp-play" aria-label={`Aufgabe ${index + 1} von ${tasks.length}`}>
            <div className="bub-rp-progress" role="progressbar" aria-valuemin={0} aria-valuemax={tasks.length} aria-valuenow={index} aria-label="Fortschritt">
              <span style={{ width: `${(index / tasks.length) * 100}%` }} />
            </div>
            <p className="bub-rp-count">Aufgabe {index + 1} von {tasks.length}</p>
            <WrittenCalcLazy
              key={`${index}|${method}`}
              spec={toolSpec}
              tool={tool}
              mode={spec.mode}
              settings={settings}
              disabled={answer !== null}
              onSubmit={onSubmit}
              onMistake={(error) => {
                current.current.mistakes += 1;
                if (error) current.current.errors.push(error);
              }}
            />
            {answer !== null && (
              <KnsBanner tone={sameAnswer(answer, expected) ? 'success' : 'warning'} title={sameAnswer(answer, expected) ? 'Richtig!' : `Richtig wäre: ${expected}`} action={<KnsButton variant="primary" data-bub-autofocus="" onClick={next}>{index + 1 >= tasks.length ? 'Zur Übersicht' : 'Nächste Aufgabe'}</KnsButton>}>
                {sameAnswer(answer, expected) ? 'Gut gerechnet.' : 'Das Ergebnis stimmt nicht ganz. Beim nächsten Mal klappt es.'}
              </KnsBanner>
            )}
          </section>
        ) : (
          <>
            <KnsSection title="Geschafft!" hint="Das ist dein Ergebnis. Es bleibt auf diesem Gerät.">
              <KnsInfoRow label="Aufgaben" value={String(summary.total)} />
              <KnsInfoRow label="Gleich richtig" value={String(summary.firstTry)} />
              <KnsInfoRow label="Mit Hilfe oder Verbessern" value={String(summary.withHelp)} />
              {topErrorSentence(summary) && <KnsInfoRow label="Fehlerart" value={topErrorSentence(summary)!} />}
              {spec.mode === 'watch' && <p className="kns-link-text">Du hast zugeschaut. Probier es als Nächstes selbst: Frag nach einer Übung im Modus „Geführt“.</p>}
            </KnsSection>
            <KnsSection>
              <KnsLinkRow label="Noch einmal" href={paths.practice(code)} />
              <KnsLinkRow label="Eigene Übung anlegen" href={paths.learnHub('rechnen')} />
            </KnsSection>
          </>
        )}
      </KnsPage>
      <style>{CSS}</style>
    </ConsoleFrame>
  );
}

const CSS = `
.bub-rp-play{display:grid;gap:.75rem}
.bub-rp-progress{height:.6rem;border-radius:.3rem;background:color-mix(in srgb,currentColor 15%,transparent);overflow:hidden}
.bub-rp-progress span{display:block;height:100%;background:var(--kns-accent,#2f7d4f);transition:width .3s}
.bub-rp-count{margin:0;font-weight:600}
`;
