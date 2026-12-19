import {
  decodePractice,
  encodePractice,
  generatePractice,
  newPracticeSeed,
  normalizePractice,
  PRACTICE_MAX_COUNT,
  PRACTICE_MAX_DECIMALS,
  PRACTICE_MODE_LABELS,
  PRACTICE_OP_LABELS,
  SUBTRACTION_METHOD_LABELS,
  SUBTRACTION_METHODS,
  type PracticeCarry,
  type PracticeMode,
  type PracticeRange,
  type PracticeRemainder,
  type PracticeSpec,
  type SubtractionMethod,
  type WrittenOp,
  writtenTaskText,
} from '@brett-und-blatt/engine';
import { KnsActionRow, KnsBanner, KnsChoiceRow, KnsEmpty, KnsLinkRow, KnsList, KnsListItem, KnsSection, KnsStepperRow, KnsTextRow, KnsToggleRow, saveSubtractionMethod, useAnswerToolSettings, useClassToolDefault } from '@brett-und-blatt/ui';
import { useEffect, useMemo, useState } from 'react';
import { paths } from '../../lib/router';
import { refreshClassFlags } from '../../lib/classes';
import { loadDonePractices, loadPracticeDraft, methodFor, practiceLink, savePracticeDraft } from '../../lib/practice';
import { LinkDialog } from '../LinkDialog';
import { PracticePages } from './PracticePrint';
import { PrintLayer } from './PrintSheets';

/*
 * Reiter „Rechnen“ im Lernen-Hub (#1777): eine Übung zum schriftlichen Rechnen anlegen (wie bei Digit Drills: Rechenart, Zahlenbereiche,
 * Bedingungen, Anzahl, Modus), die Aufgaben ansehen, per Link und QR-Code teilen oder als Arbeitsblatt mit Lösungsblatt drucken. Die
 * Übung steht ganz im Link; kein Server, keine Konten. Spielen: `PracticePlay`.
 */

const OPS: { value: WrittenOp; label: string }[] = (['add', 'sub', 'mul', 'div'] as const).map((value) => ({ value, label: PRACTICE_OP_LABELS[value] }));
const MODES = (['watch', 'guided', 'free'] as const).map((value) => ({ value, label: PRACTICE_MODE_LABELS[value] }));

/** Stellenzahl-Voreinstellungen für Zahlenbereiche; „eigen“ zeigt Von und Bis. */
const digitsRange = (n: number): PracticeRange => ({ min: n === 1 ? 1 : 10 ** (n - 1), max: 10 ** n - 1 });
const PRESETS = [1, 2, 3, 4, 5, 6] as const;
const presetOf = (r: PracticeRange): string => PRESETS.find((n) => digitsRange(n).min === r.min && digitsRange(n).max === r.max)?.toString() ?? 'eigen';
const RANGE_CHOICES = [...PRESETS.map((n) => ({ value: String(n), label: `${n}-stellig`, hint: `${digitsRange(n).min} bis ${digitsRange(n).max}` })), { value: 'eigen', label: 'Eigener Bereich' }];

const LABELS: Record<WrittenOp, [string, string]> = {
  add: ['Erster Summand', 'Weitere Summanden'],
  sub: ['Minuend (die größere Zahl)', 'Subtrahend'],
  mul: ['Erster Faktor', 'Zweiter Faktor'],
  div: ['Dividend', 'Divisor'],
};

function RangeRows({ label, value, onChange }: { label: string; value: PracticeRange; onChange: (r: PracticeRange) => void }) {
  const [own, setOwn] = useState(() => presetOf(value) === 'eigen');
  const choice = own ? 'eigen' : presetOf(value);
  const number = (text: string) => Math.max(0, Math.min(999_999, Math.floor(Number(text) || 0)));
  return (
    <>
      <KnsChoiceRow
        label={label}
        value={choice}
        choices={RANGE_CHOICES}
        onChange={(v) => {
          setOwn(v === 'eigen');
          if (v !== 'eigen') onChange(digitsRange(Number(v)));
        }}
      />
      {own && (
        <>
          <KnsTextRow label="Von" type="number" value={String(value.min)} onChange={(t) => onChange({ ...value, min: number(t) })} />
          <KnsTextRow label="Bis" type="number" value={String(value.max)} onChange={(t) => onChange({ ...value, max: number(t) })} />
        </>
      )}
    </>
  );
}

const CARRY_CHOICES = (word: string): { value: PracticeCarry; label: string }[] => [
  { value: 'any', label: 'Egal' },
  { value: 'none', label: `Ohne ${word}` },
  { value: 'one', label: `${word} in einer Spalte` },
  { value: 'many', label: `${word} in mehreren Spalten` },
];
const DECIMAL_CHOICES = [{ value: '0', label: 'Ganze Zahlen' }, ...Array.from({ length: PRACTICE_MAX_DECIMALS }, (_, i) => ({ value: String(i + 1), label: i === 0 ? 'Bis 1 Nachkommastelle' : `Bis ${i + 1} Nachkommastellen` }))];
const REMAINDER_CHOICES: { value: PracticeRemainder; label: string }[] = [
  { value: 'any', label: 'Egal' },
  { value: 'none', label: 'Ohne Rest' },
  { value: 'yes', label: 'Mit Rest' },
];

/** Die Übung „Rechnen“: Anlegen, Vorschau, Teilen, Drucken und die persönliche Einstellung des Subtraktionsverfahrens. */
export function PracticePart() {
  const [spec, setSpec] = useState<PracticeSpec>(loadPracticeDraft);
  const [dialog, setDialog] = useState(false);
  const [print, setPrint] = useState<'sheet' | 'solution' | null>(null);
  const done = useMemo(loadDonePractices, []);
  const personal = useAnswerToolSettings();
  const fromClass = useClassToolDefault();
  useEffect(() => {
    void refreshClassFlags();
  }, []);
  const norm = useMemo(() => normalizePractice(spec), [spec]);
  useEffect(() => savePracticeDraft(norm), [norm]);
  const { tasks, shortfall } = useMemo(() => generatePractice(norm), [norm]);
  const link = useMemo(() => practiceLink(norm), [norm]);
  const set = (change: Partial<PracticeSpec>) => setSpec((s) => ({ ...s, ...change }));
  const [firstLabel, secondLabel] = LABELS[spec.op];
  const method = methodFor(norm);

  const setOp = (op: WrittenOp) =>
    set({
      op,
      ...(op === 'div' ? { a: digitsRange(3), b: { min: 2, max: 9 } } : spec.op === 'div' ? { a: digitsRange(3), b: digitsRange(2) } : {}),
      ...(op !== 'sub' ? { method: undefined } : {}),
    });

  return (
    <>
      <KnsSection title="Übung anlegen" hint="Eine Lehrkraft oder ein Elternteil legt die Übung an und teilt sie; Kinder rechnen Aufgabe für Aufgabe auf Karopapier. Alles bleibt auf dem Gerät.">
        <KnsChoiceRow label="Rechenart" value={spec.op} choices={OPS} onChange={setOp} />
        {spec.op === 'add' && <KnsStepperRow label="Summanden" value={spec.terms} min={2} max={4} onChange={(terms) => set({ terms })} />}
        <RangeRows key={`a${spec.op}`} label={firstLabel} value={spec.a} onChange={(a) => set({ a })} />
        {spec.op === 'div' ? (
          <KnsChoiceRow
            label="Divisor"
            value={spec.b.min >= 10 ? '2' : '1'}
            choices={[
              { value: '1', label: '1-stellig', hint: '2 bis 9' },
              { value: '2', label: '2-stellig', hint: '10 bis 99' },
            ]}
            onChange={(v) => set({ b: v === '2' ? { min: 10, max: 99 } : { min: 2, max: 9 } })}
          />
        ) : (
          <RangeRows key={`b${spec.op}`} label={secondLabel} value={spec.b} onChange={(b) => set({ b })} />
        )}
        <KnsChoiceRow
          label="Dezimalzahlen"
          hint="Komma unter Komma, Komma setzen nach dem Zählen der Nachkommastellen. Die Zahlenbereiche zählen die Ziffern ohne Komma (3-stellig mit 2 Stellen: 1,00 bis 9,99)."
          value={String(norm.decimals)}
          choices={DECIMAL_CHOICES}
          onChange={(v) => set({ decimals: Number(v) })}
        />
        {norm.decimals > 0 && (
          <KnsToggleRow
            label="Verschieden viele Nachkommastellen"
            hint={spec.op === 'div' ? 'Auch der Teiler darf eine Dezimalzahl sein (Komma erst verschieben).' : 'Wie 3,75 + 12,4: fehlende Endnullen ergänzen, Komma unter Komma.'}
            checked={norm.mixedDecimals}
            onChange={(mixedDecimals) => set({ mixedDecimals })}
          />
        )}
        {(spec.op === 'add' || spec.op === 'sub') && <KnsChoiceRow label={spec.op === 'add' ? 'Übertrag' : 'Entbündeln'} value={spec.carry} choices={CARRY_CHOICES(spec.op === 'add' ? 'Übertrag' : 'Entbündeln')} onChange={(carry) => set({ carry })} />}
        {spec.op === 'div' && norm.decimals === 0 && <KnsChoiceRow label="Rest" value={spec.remainder} choices={REMAINDER_CHOICES} onChange={(remainder) => set({ remainder })} />}
        <KnsStepperRow label="Anzahl Aufgaben" value={spec.count} min={1} max={PRACTICE_MAX_COUNT} onChange={(count) => set({ count })} />
        <KnsChoiceRow label="Modus" hint="Zuschauen: Schritt für Schritt vorgerechnet. Geführt: Frage für Frage. Allein: das Kind füllt das Raster selbst aus." value={spec.mode} choices={MODES} onChange={(mode: PracticeMode) => set({ mode })} />
        {spec.op === 'sub' && (
          <KnsChoiceRow
            label="Subtraktionsverfahren"
            hint="Wird es hier festgelegt, gilt es für alle, die den Link öffnen – vor der persönlichen Einstellung."
            value={spec.method ?? 'persoenlich'}
            choices={[{ value: 'persoenlich', label: 'Wie im Gerät des Kindes' }, ...SUBTRACTION_METHODS.map((m) => ({ value: m, label: SUBTRACTION_METHOD_LABELS[m] }))]}
            onChange={(v) => set({ method: v === 'persoenlich' ? undefined : (v as SubtractionMethod) })}
          />
        )}
        <KnsToggleRow label="Je Kind andere Zahlen" hint="Jedes Gerät würfelt seine eigenen Aufgaben aus derselben Übung; sonst rechnen alle dasselbe." checked={spec.perChild} onChange={(perChild) => set({ perChild })} />
      </KnsSection>

      <KnsSection title="Vorschau" hint={spec.perChild ? 'So sieht die Übung auf diesem Gerät aus; andere Geräte bekommen andere Zahlen.' : 'Diese Aufgaben bekommt jedes Kind.'}>
        {shortfall > 0 && <KnsBanner tone="warning" title={tasks.length === 0 ? 'Keine Aufgaben möglich' : `Nur ${tasks.length} Aufgaben möglich`}>Mit diesen Zahlenbereichen und Bedingungen lassen sich nicht genug verschiedene Aufgaben finden. Mach die Bereiche größer oder nimm eine Bedingung heraus.</KnsBanner>}
        {tasks.length > 0 ? (
          <KnsList>
            {tasks.map((t, i) => (
              <KnsListItem key={`${t.operands.join()}|${(t.decimals ?? []).join()}`} title={`${i + 1})  ${writtenTaskText(t)}`} />
            ))}
          </KnsList>
        ) : (
          <KnsEmpty icon="🧮" title="Noch keine Aufgaben." />
        )}
        <KnsActionRow label="Neue Aufgaben" hint="Würfelt dieselbe Art Aufgaben neu aus." action="🎲 Neu würfeln" onAction={() => set({ seed: newPracticeSeed() })} />
      </KnsSection>

      <KnsSection title="Teilen und drucken" hint="Der Link enthält die ganze Übung, nicht die Lösungen. Es wird nichts hochgeladen.">
        <KnsActionRow label="Link und QR-Code" action="🔗 Teilen" onAction={() => setDialog(true)} disabled={tasks.length === 0} />
        <KnsLinkRow label="Selbst ausprobieren" hint="Öffnet die Übung so, wie das Kind sie sieht." href={paths.practice(encodePractice(norm))} />
        <KnsActionRow label="Arbeitsblatt" hint="Aufgaben auf Karopapier mit Platz zum Rechnen." action="🖨️ Vorschau" onAction={() => setPrint('sheet')} disabled={tasks.length === 0} />
        <KnsActionRow label="Lösungsblatt" hint={spec.op === 'sub' ? `Fertige Raster im Verfahren „${SUBTRACTION_METHOD_LABELS[method]}“.` : 'Fertige Raster mit allen Überträgen.'} action="🖨️ Vorschau" onAction={() => setPrint('solution')} disabled={tasks.length === 0} />
      </KnsSection>

      <KnsSection title="Mein Subtraktionsverfahren" hint="Gilt auf diesem Gerät, auch in den Lernspielen mit Rechenaufgaben. Vor deiner Wahl gehen das Verfahren deiner Klasse und das Verfahren im Link einer Übung.">
        {fromClass && (
          <KnsBanner tone="info" title={`Deine Klasse rechnet mit ${SUBTRACTION_METHOD_LABELS[fromClass.subtractionMethod]}`}>
            {fromClass.from ? `„${fromClass.from}“ legt das Verfahren fest.` : 'Die Leitung legt das Verfahren fest.'} Deine eigene Wahl unten gilt erst wieder, wenn die Klasse keine Vorgabe mehr macht.
          </KnsBanner>
        )}
        <KnsChoiceRow label="Verfahren" disabled={!!fromClass} value={fromClass?.subtractionMethod ?? personal.subtractionMethod ?? 'abziehen-entbuendeln'} choices={SUBTRACTION_METHODS.map((m) => ({ value: m, label: SUBTRACTION_METHOD_LABELS[m] }))} onChange={(m: SubtractionMethod) => saveSubtractionMethod(m === 'abziehen-entbuendeln' ? undefined : m)} />
      </KnsSection>

      {done.length > 0 && (
        <KnsSection title="Zuletzt geübt" hint="Nur auf diesem Gerät gemerkt.">
          <KnsList>
            {done.slice(0, 5).map((d) => {
              const s = decodePractice(d.code);
              return <KnsListItem key={d.code} title={s ? `${PRACTICE_OP_LABELS[s.op]}, ${s.count} Aufgaben` : 'Übung'} meta={`${d.firstTry} von ${d.total} gleich richtig · ${new Date(d.at).toLocaleDateString('de-DE')}`} href={paths.practice(d.code)} />;
            })}
          </KnsList>
        </KnsSection>
      )}

      {dialog && (
        <LinkDialog title="Übung teilen" link={link} onClose={() => setDialog(false)}>
          <p className="kns-link-text">Wer den Link öffnet oder den QR-Code scannt, rechnet die Übung auf dem eigenen Gerät.</p>
        </LinkDialog>
      )}
      {print && (
        <PrintLayer title={print === 'sheet' ? 'Arbeitsblatt: Schriftlich rechnen' : 'Lösungsblatt: Schriftlich rechnen'} onClose={() => setPrint(null)}>
          <PracticePages spec={norm} tasks={tasks} method={method} solution={print === 'solution'} />
        </PrintLayer>
      )}
    </>
  );
}
