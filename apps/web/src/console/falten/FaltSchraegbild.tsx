import { randomSeed, Rng } from '@brett-und-blatt/engine';
import { KnsBanner, KnsButton, KnsSection } from '@brett-und-blatt/ui';
import { useRef, useState } from 'react';
import type { Level } from '../../lib/faltAufgaben';
import { checkDrawing, cuboidLines, givenLines, ruleDrawing, RULES, SHEET, sketchDims, type Line, type Point, type Rule } from '../../lib/schraegbild';

/*
 * Schrägbild auf Karopapier: Kanten ergänzen, nach Maßen zeichnen, Maße ablesen, Regelfehler finden. Gezeichnet wird mit
 * zwei Tipps (Anfang, Ende) auf Gitterpunkte, das geht mit Finger, Stift, Maus und Controller.
 */

export type SketchKind = 'finish' | 'draw' | 'read' | 'rules';
export interface SketchProps {
  level: Level;
  onSolved: (kind: SketchKind) => void;
}

const newRng = () => Rng.fromSeed(randomSeed());
const CELL = 30;

export function Sheet({ lines, given = [], cols = SHEET.cols, rows = SHEET.rows, start, onPoint }: { lines: readonly Line[]; given?: readonly Line[]; cols?: number; rows?: number; start?: Point | null; onPoint?: (p: Point) => void }) {
  const w = (cols + 1) * CELL;
  const h = (rows + 1) * CELL;
  const at = (v: number) => (v + 0.5) * CELL;
  const line = (l: Line, cls: string, key: string) => (
    <line key={key} className={cls} x1={at(l.from[0])} y1={at(l.from[1])} x2={at(l.to[0])} y2={at(l.to[1])} strokeDasharray={l.dashed ? '8 7' : undefined} />
  );
  return (
    <div className="kns-falt-sheet-paper" style={{ aspectRatio: `${w} / ${h}`, width: `min(100%, ${w * 1.4}px, ${(46 * w) / h}vh)` }}>
      <svg viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
        {Array.from({ length: cols + 1 }, (_, x) => (
          <line key={`x${x}`} className="kns-falt-karo" x1={at(x)} y1={at(0)} x2={at(x)} y2={at(rows)} />
        ))}
        {Array.from({ length: rows + 1 }, (_, y) => (
          <line key={`y${y}`} className="kns-falt-karo" x1={at(0)} y1={at(y)} x2={at(cols)} y2={at(y)} />
        ))}
        {given.map((l, i) => line(l, 'kns-falt-given', `g${i}`))}
        {lines.map((l, i) => line(l, 'kns-falt-drawn', `d${i}`))}
      </svg>
      {onPoint &&
        Array.from({ length: (cols + 1) * (rows + 1) }, (_, i) => {
          const x = i % (cols + 1);
          const y = Math.floor(i / (cols + 1));
          const on = start?.[0] === x && start[1] === y;
          return (
            <button
              key={i}
              type="button"
              className={on ? 'kns-falt-dot kns-falt-dot-on' : 'kns-falt-dot'}
              style={{ left: `${(x / (cols + 1)) * 100}%`, top: `${(y / (rows + 1)) * 100}%`, width: `${100 / (cols + 1)}%`, height: `${100 / (rows + 1)}%` }}
              aria-label={`Punkt ${x + 1} von links, ${y + 1} von oben${on ? ', Anfang' : ''}`}
              onClick={() => onPoint([x, y])}
            />
          );
        })}
    </div>
  );
}

function feedback(r: ReturnType<typeof checkDrawing>): string {
  if (r.missing) return 'Es fehlt noch etwas. Ein Quader hat 12 Kanten: vorne, hinten und vier nach hinten.';
  if (r.extra) return 'Mindestens eine Linie gehört nicht dazu oder ist zu lang. Zähle die Kästchen nach.';
  return 'Die Linien stimmen. Prüfe noch, welche Kanten man nicht sieht: Sie werden gestrichelt.';
}

/** Kanten ergänzen (mit Vorgabe) oder nach Maßen zeichnen. */
export function DrawTask({ level, onSolved, fromGiven }: SketchProps & { fromGiven: boolean }) {
  const make = () => sketchDims(newRng(), level);
  const [dims, setDims] = useState(make);
  const [lines, setLines] = useState<Line[]>([]);
  const [start, setStart] = useState<Point | null>(null);
  const [dashed, setDashed] = useState(false);
  const [result, setResult] = useState<ReturnType<typeof checkDrawing> | null>(null);
  const [solution, setSolution] = useState(false);
  // Jede Aufgabe zählt nur einmal, auch wenn man noch einmal auf „Prüfen“ tippt.
  const counted = useRef(false);
  const given = fromGiven ? givenLines(dims, level) : [];
  const [a, b, c] = dims;
  const point = (p: Point) => {
    setResult(null);
    if (!start) return setStart(p);
    if (start[0] !== p[0] || start[1] !== p[1]) setLines((now) => [...now, { from: start, to: p, dashed }]);
    setStart(null);
  };
  const clear = () => {
    setLines([]);
    setStart(null);
    setResult(null);
    setSolution(false);
  };
  const check = () => {
    const r = checkDrawing([...given, ...lines], cuboidLines(dims), !fromGiven);
    setResult(r);
    if (r.ok && !solution && !counted.current) {
      counted.current = true;
      onSolved(fromGiven ? 'finish' : 'draw');
    }
  };
  return (
    <KnsSection
      title={fromGiven ? 'Schrägbild ergänzen' : `Zeichne: ${a} cm breit, ${b} cm hoch, ${c} cm tief`}
      hint={
        fromGiven
          ? `Der Quader ist ${a} cm breit, ${b} cm hoch und ${c} cm tief. Ergänze die fehlenden Kanten: erst auf den Anfang tippen, dann auf das Ende.`
          : 'Zeichne irgendwo auf das Blatt. 1 cm sind 2 Kästchen, nach hinten ist 1 cm eine Kästchendiagonale.'
      }
    >
      <div className="kns-falt-actions" role="group" aria-label="Stift">
        {[false, true].map((d) => (
          <KnsButton key={String(d)} variant={d === dashed ? 'primary' : 'secondary'} aria-pressed={d === dashed} onClick={() => setDashed(d)}>
            {d ? 'Gestrichelt ┄' : 'Durchgezogen ─'}
          </KnsButton>
        ))}
        <KnsButton
          disabled={!lines.length && !start}
          onClick={() => {
            if (start) setStart(null);
            else setLines((now) => now.slice(0, -1));
            setResult(null);
          }}
        >
          Zurück
        </KnsButton>
        <KnsButton disabled={!lines.length} onClick={clear}>
          Alles weg
        </KnsButton>
      </div>
      <Sheet given={given} lines={solution ? cuboidLines(dims) : lines} start={start} onPoint={solution ? undefined : point} />
      <div className="kns-falt-actions">
        <KnsButton variant="primary" disabled={!lines.length || solution} onClick={check}>
          Prüfen
        </KnsButton>
        <KnsButton
          onClick={() => {
            counted.current = false;
            setDims(make());
            clear();
          }}
        >
          Neue Aufgabe
        </KnsButton>
        {result && !result.ok && (
          <KnsButton
            onClick={() => {
              setSolution(!solution);
              setStart(null);
            }}
          >
            {solution ? 'Meine Zeichnung' : 'Lösung ansehen'}
          </KnsButton>
        )}
      </div>
      {result && <KnsBanner tone={result.ok ? 'success' : 'warning'}>{result.ok ? 'Richtig. Zeichne es jetzt mit Lineal in dein Heft.' : feedback(result)}</KnsBanner>}
    </KnsSection>
  );
}

/** Maße aus dem Schrägbild ablesen. */
export function ReadTask({ level, onSolved }: SketchProps) {
  const make = () => sketchDims(newRng(), level);
  const [dims, setDims] = useState(make);
  const [picked, setPicked] = useState<(number | null)[]>([null, null, null]);
  const done = picked.every((v) => v !== null);
  const ok = done && picked.every((v, i) => v === dims[i]);
  return (
    <KnsSection title="Wie groß ist der Quader?" hint="1 cm sind 2 Kästchen. Nach hinten ist eine Kästchendiagonale 1 cm.">
      <Sheet lines={cuboidLines(dims)} />
      {['Breite a', 'Höhe b', 'Tiefe c'].map((name, i) => (
        <div key={name} className="kns-falt-actions" role="group" aria-label={name}>
          <span className="kns-falt-label">{name}</span>
          {[1, 2, 3, 4, 5, 6].map((v) => (
            <KnsButton
              key={v}
              variant={picked[i] === v ? 'primary' : 'secondary'}
              aria-pressed={picked[i] === v}
              onClick={() => {
                const next = picked.map((old, j) => (j === i ? v : old));
                setPicked(next);
                if (!ok && next.every((x, j) => x === dims[j])) onSolved('read');
              }}
            >
              {v} cm
            </KnsButton>
          ))}
        </div>
      ))}
      {done && <KnsBanner tone={ok ? 'success' : 'warning'}>{ok ? 'Richtig abgelesen.' : 'Noch nicht. Zähle die Kästchen an jeder Kante nach.'}</KnsBanner>}
      <KnsButton
        onClick={() => {
          setDims(make());
          setPicked([null, null, null]);
        }}
      >
        Neue Aufgabe
      </KnsButton>
    </KnsSection>
  );
}

const ALL_RULES: Rule[] = ['ok', 'dashed', 'half', 'direction', 'angle'];

/** Welche Regel wurde beim Würfel nicht beachtet? */
export function RuleTask({ onSolved }: SketchProps) {
  const [rule, setRule] = useState<Rule>(() => newRng().pick(ALL_RULES));
  const [answer, setAnswer] = useState<Rule | null>(null);
  const lines = ruleDrawing(rule);
  return (
    <KnsSection title="Stimmt das Schrägbild?" hint="Jemand hat einen Würfel mit 3 cm Kantenlänge gezeichnet. Wurde eine Regel nicht beachtet?">
      <Sheet lines={lines} cols={Math.max(...lines.flatMap((l) => [l.from[0], l.to[0]]))} rows={Math.max(...lines.flatMap((l) => [l.from[1], l.to[1]]))} />
      <div className="kns-falt-actions kns-falt-tasks" role="group" aria-label="Antwort">
        {[{ id: 'ok' as Rule, label: 'Alles richtig' }, ...RULES].map((r) => (
          <KnsButton
            key={r.id}
            variant={answer === r.id ? 'primary' : 'secondary'}
            disabled={answer !== null && answer !== r.id}
            onClick={() => {
              setAnswer(r.id);
              if (answer === null && r.id === rule) onSolved('rules');
            }}
          >
            {r.label}
          </KnsButton>
        ))}
      </div>
      {answer !== null && (
        <KnsBanner tone={answer === rule ? 'success' : 'warning'}>
          {answer === rule ? 'Richtig.' : `Noch nicht. ${rule === 'ok' ? 'Diese Zeichnung stimmt.' : RULES.find((r) => r.id === rule)!.label + '.'}`}
        </KnsBanner>
      )}
      <KnsButton
        onClick={() => {
          setRule(newRng().pick(ALL_RULES.filter((r) => r !== rule)));
          setAnswer(null);
        }}
      >
        Neue Aufgabe
      </KnsButton>
    </KnsSection>
  );
}
