import { answerToolError, answerToolResult, checkTypedAnswer, compileTemplate, errorRuleLabel, FIGURE_HELP, figureSvg, instantiate, isNumberAnswer, parseAnswerTool, Rng, trapAnswers, randomSeed } from '@brett-und-blatt/engine';
import { AnswerInput, KnsBanner, KnsButton, KnsInfoRow, KnsPage, KnsSection, KnsSplit, LearnFigure, MathText, TypedAnswer } from '@brett-und-blatt/ui';
import { useMemo, useState } from 'react';
import { DEMO_TEMPLATES, FIGURE_EXAMPLES, TOOL_GROUPS, type DemoTemplate, type ToolGroup } from '../../lib/lernwerkzeugeDemo';
import { ConsoleFrame } from '../ConsoleFrame';
import { WordFormDemo } from './WordFormDemo';

/*
 * Demoseite „Lernwerkzeuge“ (`#/werkzeuge`): ein Arbeitsblatt zum Ausprobieren aller Eingabeformen, Antwort-Werkzeuge, Bilder
 * und Aufgabenvorlagen der Lernpakete. Nichts wird gespeichert oder gezählt. Werkzeugseite wie `#/kulissen`: die Texte stehen
 * deshalb nicht in i18n.ts. Die Daten liegen in `lib/lernwerkzeugeDemo.ts`.
 */

type Section = 'eingabe' | 'werkzeuge' | 'bilder' | 'vorlagen' | 'blatt';

const NAV: { id: Section; label: string; icon: string }[] = [
  { id: 'eingabe', label: 'Eingabe', icon: '⌨️' },
  { id: 'werkzeuge', label: 'Werkzeuge', icon: '🔧' },
  { id: 'bilder', label: 'Bilder', icon: '🖼️' },
  { id: 'vorlagen', label: 'Aufgaben', icon: '🎲' },
  { id: 'blatt', label: 'Arbeitsblatt', icon: '📄' },
];

/** Prüft die Antwort eines Werkzeugs gegen sein berechnetes Ergebnis; Bildzonen haben keines. */
export function toolFeedback(spec: string, text: string): { ok: boolean | null; expected: string } {
  const tool = parseAnswerTool(spec);
  const expected = tool ? answerToolResult(tool) : '';
  if (!expected) return { ok: null, expected };
  return { ok: checkTypedAnswer(text, expected), expected };
}

function Verdict({ ok, text }: { ok: boolean | null; text: string }) {
  if (ok === null) return <KnsBanner tone="info">{text}</KnsBanner>;
  return <KnsBanner tone={ok ? 'success' : 'warning'}>{text}</KnsBanner>;
}

function ToolDemo({ group }: { group: ToolGroup }) {
  const [presetId, setPresetId] = useState(group.presets[0]!.id);
  const [round, setRound] = useState(0);
  const [answer, setAnswer] = useState<string | null>(null);
  const preset = group.presets.find((p) => p.id === presetId) ?? group.presets[0]!;
  const problem = answerToolError(preset.spec);
  const fb = answer === null ? null : toolFeedback(preset.spec, answer);
  return (
    <KnsSection title={`${group.icon} ${group.title}`} hint={group.about}>
      <div className="kns-demo-presets" role="group" aria-label={`Beispiele für ${group.title}`}>
        {group.presets.map((p) => (
          <KnsButton key={p.id} variant={p.id === preset.id ? 'primary' : 'secondary'} onClick={() => { setPresetId(p.id); setAnswer(null); setRound((r) => r + 1); }}>
            {p.label}
          </KnsButton>
        ))}
      </div>
      <KnsInfoRow label="Aufruf in der Vorlage" value={<code>{preset.spec}</code>} />
      {problem ? (
        <KnsBanner tone="warning">{problem}</KnsBanner>
      ) : (
        <>
          <AnswerInput key={`${preset.spec}:${round}`} tool={preset.spec} onSubmit={setAnswer} />
          {fb && answer !== null && (
            <Verdict
              ok={fb.ok}
              text={fb.ok === null ? `Gewählt: ${answer}. Bildzonen haben kein festes Ergebnis.` : fb.ok ? `Richtig: ${fb.expected}` : `Noch nicht: du hast „${answer}“, erwartet war „${fb.expected}“.`}
            />
          )}
        </>
      )}
    </KnsSection>
  );
}

function InputSection() {
  const [typed, setTyped] = useState<string | null>(null);
  const [formula, setFormula] = useState<string | null>(null);
  const [sign, setSign] = useState<string | null>(null);
  const [hintAnswer, setHintAnswer] = useState<string | null>(null);
  const [format, setFormat] = useState('3/4');
  const [probe, setProbe] = useState('0,75');
  const forms = ['3/4', '0,75', '75 %', '1 1/2', '1,5'];
  return (
    <>
      <KnsSection title="Tippen mit Ziffernblock" hint="Brüche, gemischte Zahlen, Dezimalzahlen, negative Zahlen und Prozent; Tastatur, Finger und Controller.">
        <TypedAnswer numeric onSubmit={setTyped} />
        {typed !== null && <KnsInfoRow label="Eingegeben" value={<MathText text={typed} />} />}
      </KnsSection>
      <KnsSection title="Gleichwertige Schreibweisen" hint="Wähle die richtige Lösung und tippe sie anders geschrieben: die Prüfung rechnet exakt.">
        <div className="kns-demo-presets">
          {forms.map((f) => (
            <KnsButton key={f} variant={f === format ? 'primary' : 'secondary'} onClick={() => setFormat(f)}>
              Lösung {f}
            </KnsButton>
          ))}
        </div>
        <label className="kns-demo-label">
          Deine Schreibweise
          <input className="kns-demo-input" value={probe} onChange={(e) => setProbe(e.target.value)} inputMode="text" />
        </label>
        <Verdict ok={checkTypedAnswer(probe, format)} text={checkTypedAnswer(probe, format) ? `„${probe}“ gilt als „${format}“.` : `„${probe}“ ist nicht dasselbe wie „${format}“.`} />
        <Verdict ok={checkTypedAnswer(probe, format, true)} text={checkTypedAnswer(probe, format, true) ? 'Streng (nur genau diese Schreibweise): passt.' : 'Streng (nur genau diese Schreibweise): passt nicht.'} />
      </KnsSection>
      <KnsSection title="Formeleditor" hint="Eigene Tastatur für Brüche, Wurzeln, Potenzen; die Eingabe wird in eine Antwort umgewandelt.">
        <AnswerInput formula onSubmit={setFormula} label="Term oder Formel" />
        {formula !== null && <KnsInfoRow label="Umgewandelt" value={<code>{formula}</code>} />}
      </KnsSection>
      <KnsSection title="Vergleichszeichen" hint="Ziffernblock nur mit <, = und >.">
        <AnswerInput signs onSubmit={setSign} label="Vergleich" />
        {sign !== null && <Verdict ok={sign === '<'} text={`3/8 ${sign} 1/2 – ${sign === '<' ? 'richtig' : 'falsch'}`} />}
      </KnsSection>
      <KnsSection title="Hinweisleiste" hint="Tipp zur Antwortform, dann Hinweis zum Ansatz, zuletzt „Aufgeben“ mit Lösung. Aufgaben ohne Hilfe lassen die Leiste weg.">
        <p><MathText text="\(\frac{2}{5} + \frac{1}{5}\) = ?" /></p>
        <AnswerInput numeric giveUp form="als Bruch" hint="Gleichnamige Brüche: Zähler addieren, Nenner behalten." onSubmit={setHintAnswer} />
        {hintAnswer !== null && <Verdict ok={hintAnswer !== '?' && checkTypedAnswer(hintAnswer, '3/5')} text={hintAnswer === '?' ? 'Aufgegeben. Lösung: 3/5' : checkTypedAnswer(hintAnswer, '3/5') ? 'Richtig: 3/5' : 'Noch nicht. Probiere es mit dem Tipp.'} />}
      </KnsSection>
    </>
  );
}

function ImagesSection() {
  const [call, setCall] = useState('uhr(7; 20)');
  const svg = figureSvg(`figur:${call}`);
  return (
    <>
      <KnsSection title="Eigenes Bild" hint="Alle Bilder entstehen aus einem Aufruf; die Hilfe darunter nennt jede Form.">
        <label className="kns-demo-label">
          Aufruf
          <input className="kns-demo-input" value={call} onChange={(e) => setCall(e.target.value)} spellCheck={false} />
        </label>
        {svg ? <LearnFigure code={`figur:${call}`} /> : <KnsBanner tone="warning">Dieser Aufruf ergibt kein Bild.</KnsBanner>}
      </KnsSection>
      <KnsSection title="Beispiele" hint="Antippen übernimmt den Aufruf oben.">
        <div className="kns-demo-presets">
          {FIGURE_EXAMPLES.map((f) => (
            <KnsButton key={f.call} variant={f.call === call ? 'primary' : 'secondary'} onClick={() => setCall(f.call)}>
              {f.label}
            </KnsButton>
          ))}
        </div>
      </KnsSection>
      <KnsSection title="Alle Bildarten" hint={`${FIGURE_HELP.length} Zeichnungen`}>
        {FIGURE_HELP.map((h) => (
          <KnsInfoRow key={h.name} label={h.label} value={<code>{h.usage}</code>} />
        ))}
      </KnsSection>
    </>
  );
}

function TemplateDemo({ template }: { template: DemoTemplate }) {
  const compiled = useMemo(() => compileTemplate(template), [template]);
  const [seed, setSeed] = useState(() => randomSeed());
  const task = useMemo(() => instantiate(compiled, Rng.fromSeed(seed)), [compiled, seed]);
  const [answer, setAnswer] = useState<string | null>(null);
  if (!task) return <KnsBanner tone="warning">Diese Vorlage ergibt keine Aufgabe.</KnsBanner>;
  const traps = trapAnswers(compiled, task);
  const toolSpec = task.tool;
  let verdict: { ok: boolean; text: string } | null = null;
  if (answer !== null) {
    const ok = answer !== '?' && checkTypedAnswer(answer, task.answer, task.strict);
    const trap = !ok ? traps.find((t) => checkTypedAnswer(answer, t.text, task.strict)) : undefined;
    verdict = {
      ok,
      text: ok ? `Richtig: ${task.answer}` : answer === '?' ? `Aufgegeben. Lösung: ${task.answer}` : `Noch nicht. Lösung: ${task.answer}.${trap ? ` Das sieht nach diesem Fehler aus: ${errorRuleLabel(trap.rule)}.` : ''}`,
    };
  }
  return (
    <KnsSection title={template.label} hint={template.errors ? 'Tippe einen typischen Fehler ein: die Rückmeldung nennt die Fehlerart.' : undefined}>
      <p><MathText text={task.prompt} /></p>
      {task.figure && <LearnFigure code={task.figure} />}
      <AnswerInput key={`${seed}`} tool={toolSpec} numeric={isNumberAnswer(task.answer)} giveUp form={template.form} hint={template.hint} onSubmit={setAnswer} />
      {verdict && <Verdict ok={verdict.ok} text={verdict.text} />}
      <div className="kns-demo-presets">
        <KnsButton onClick={() => { setSeed(randomSeed()); setAnswer(null); }}>Neue Zahlen</KnsButton>
      </div>
      {traps.length > 0 && (
        <KnsInfoRow label="Typische Fehler dieser Aufgabe" value={traps.map((t) => `${t.text} (${errorRuleLabel(t.rule)})`).join(' · ')} />
      )}
    </KnsSection>
  );
}

export function ConsoleLearnTools() {
  const [section, setSection] = useState<Section>('eingabe');
  return (
    <ConsoleFrame tab={null}>
      <KnsPage title="Lernwerkzeuge" subtitle="Arbeitsblatt zum Ausprobieren: Eingabe, Werkzeuge, Bilder und Aufgaben der Lernpakete">
        <KnsSplit nav={NAV} current={section} onSelect={(id) => setSection(id as Section)} label="Lernwerkzeuge">
          {section === 'eingabe' && <InputSection />}
          {section === 'werkzeuge' && TOOL_GROUPS.map((g) => <ToolDemo key={g.id} group={g} />)}
          {section === 'werkzeuge' && <WordFormDemo />}
          {section === 'bilder' && <ImagesSection />}
          {section === 'vorlagen' && (
            <>
              <KnsBanner tone="info">Jede Aufgabe entsteht aus einer Vorlage mit Zufallszahlen, wie in den Mathe-Paketen. „Neue Zahlen“ würfelt neu.</KnsBanner>
              {DEMO_TEMPLATES.map((t) => <TemplateDemo key={t.id} template={t} />)}
            </>
          )}
          {section === 'blatt' && (
            <KnsSection title="Arbeitsblatt und Klassenarbeit" hint="Aus Vorlagen entsteht ein druckbares Blatt mit Punkten, Gruppen A/B und Lösungsblatt.">
              <KnsInfoRow label="Wo" value="Lernen → Ausgeben" />
              <KnsButton variant="primary" onClick={() => { window.location.hash = '#/lernstoff/ausgeben'; }}>Zum Ausgeben</KnsButton>
              <KnsButton onClick={() => { window.location.hash = '#/lernstoff/rechnen'; }}>Zur Rechenübung</KnsButton>
            </KnsSection>
          )}
        </KnsSplit>
      </KnsPage>
    </ConsoleFrame>
  );
}
