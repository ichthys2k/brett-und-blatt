import { randomSeed, Rng } from '@brett-und-blatt/engine';
import { KnsBanner, KnsButton, KnsSection } from '@brett-und-blatt/ui';
import { useState } from 'react';
import type { Level } from '../../lib/faltAufgaben';
import {
  bodyDrawing,
  COLUMNS,
  countHint,
  countOf,
  countOptions,
  PAINT_KINDS,
  PAINT_RULE_OPTIONS,
  PAINT_RULES,
  paintedCount,
  paintedFaces,
  paintHint,
  paintOptions,
  ROWS,
  RULE_OPTIONS,
  ruleOf,
  type BodyShape,
  type PaintKind,
} from '../../lib/wuerfelEcke';
import './koerper.css';
import type { LearnModule } from './types';

/* Zum Kapitel „Körper“: angemalter Würfel und n-Eck-Tabelle. */

interface Props {
  level: Level;
  onSolved: () => void;
}

const newRng = () => Rng.fromSeed(randomSeed());

// Die Schlüssel sind die Plätze, damit der Fokus beim nächsten Schritt stehen bleibt.
function Choices<T extends string | number>({ label, options, onChoose }: { label: string; options: readonly T[]; onChoose: (option: T) => void }) {
  return (
    <div className="kns-wuerfel-choices" role="group" aria-label={label}>
      {options.map((o, i) => (
        <KnsButton key={i} onClick={() => onChoose(o)}>
          {o}
        </KnsButton>
      ))}
    </div>
  );
}

/* ---------- Angemalter Würfel ---------- */

const C = Math.cos(Math.PI / 6);
const iso = (x: number, y: number, z: number) => `${((x - z) * C).toFixed(2)},${((x + z) / 2 - y).toFixed(2)}`;

// Sichtbar sind die Seiten nach +y (oben), +z (links) und +x (rechts).
const SIDES = [
  { axis: 1, corners: [[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]] },
  { axis: 2, corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { axis: 0, corners: [[1, 0, 0], [1, 0, 1], [1, 1, 1], [1, 1, 0]] },
] as const;

function PaintedCube({ n, apart, kind }: { n: number; apart: boolean; kind: PaintKind | null }) {
  // Auseinandergezogen werden die äußeren Schichten von der Mitte abgerückt.
  const gap = apart ? 0.4 + n * 0.22 : 0;
  const place = (v: number) => v + (v === 0 ? 0 : v === n - 1 ? 2 * gap : gap);
  const cubes: [number, number, number][] = [];
  for (let x = 0; x < n; x++)
    for (let y = 0; y < n; y++)
      for (let z = 0; z < n; z++) if (apart || x === n - 1 || y === n - 1 || z === n - 1) cubes.push([x, y, z]);
  cubes.sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]));
  const size = n + 2 * gap;
  const pad = 0.1;
  return (
    <svg className="kns-wuerfel-cube" viewBox={`${-size * C - pad} ${-size - pad} ${2 * size * C + 2 * pad} ${2 * size + 2 * pad}`} role="img" aria-label={`Rot angemalter Würfel aus ${n} mal ${n} mal ${n} kleinen Würfeln${apart ? ', die äußeren Schichten auseinandergezogen' : ''}`}>
      {cubes.map((c) => {
        const faded = apart && kind !== null && paintedFaces(n, ...c) !== kind;
        return (
          <g key={c.join()} className={faded ? 'kns-wuerfel-faded' : undefined}>
            {SIDES.map(({ axis, corners }, shade) =>
              apart || c[axis] === n - 1 ? (
                <polygon key={shade} className={`kns-wuerfel-${c[axis] === n - 1 ? 'paint' : 'wood'}${shade}`} points={corners.map(([a, b, d]) => iso(place(c[0]) + a, place(c[1]) + b, place(c[2]) + d)).join(' ')} />
              ) : null,
            )}
          </g>
        );
      })}
    </svg>
  );
}

const KIND_TEXT: Record<PaintKind, string> = { 3: '3 bemalte Flächen', 2: '2 bemalte Flächen', 1: '1 bemalte Fläche', 0: 'keine bemalte Fläche' };

function paintTask(level: Level, round: number) {
  const rng = newRng();
  const n = level === 'leicht' ? 3 + (round % 2) : 5 + rng.int(6);
  // Im schweren Weg folgt eine Regelfrage; die Acht wäre dort zu leicht.
  const rule = level === 'schwer' ? rng.pick([2, 1, 0] as const) : null;
  return { round, n, rule, options: PAINT_KINDS.map((k) => paintOptions(rng, n, k)) };
}

function PaintTask({ level, onSolved }: Props) {
  const [task, setTask] = useState(() => paintTask(level, 0));
  const [step, setStep] = useState(0);
  const [hint, setHint] = useState<string | null>(null);
  const [apart, setApart] = useState(false);
  const steps = task.rule === null ? 4 : 5;
  const done = step >= steps;
  const kind = step < 4 ? PAINT_KINDS[step]! : task.rule!;
  const right = () => {
    setHint(null);
    setStep(step + 1);
    if (step + 1 === steps) onSolved();
  };
  return (
    <KnsSection title={`Würfel mit Kantenlänge ${task.n}`} hint={`Ein großer Würfel aus ${task.n} · ${task.n} · ${task.n} kleinen Würfeln wird außen rot angemalt und dann zerlegt.`}>
      <PaintedCube n={task.n} apart={apart} kind={done ? null : kind} />
      <div className="kns-wuerfel-choices">
        <KnsButton aria-pressed={apart} onClick={() => setApart(!apart)}>
          {apart ? 'Zusammensetzen' : 'Schichten auseinanderziehen'}
        </KnsButton>
      </div>
      {step > 0 && (
        <ul>
          {PAINT_KINDS.slice(0, step).map((k) => (
            <li key={k}>
              {KIND_TEXT[k]}: {paintedCount(task.n, k)}
            </li>
          ))}
        </ul>
      )}
      {!done && step < 4 && (
        <>
          <p className="kns-wuerfel-question">Wie viele kleine Würfel haben {kind === 0 ? 'keine bemalte Fläche' : `genau ${KIND_TEXT[kind]}`}?</p>
          <Choices label="Antwort" options={task.options[step]!} onChoose={(o) => (o === paintedCount(task.n, kind) ? right() : setHint(paintHint(task.n, kind, o)))} />
        </>
      )}
      {!done && step === 4 && (
        <>
          <p className="kns-wuerfel-question">Regel: Der große Würfel hat die Kantenlänge n. Wie viele kleine Würfel haben {kind === 0 ? KIND_TEXT[kind] : `genau ${KIND_TEXT[kind]}`}?</p>
          <Choices label="Regel" options={PAINT_RULE_OPTIONS} onChoose={(o) => (o === PAINT_RULES[kind] ? right() : setHint(`Prüfe die Regel an deinem Würfel: Setze n = ${task.n} ein. Kommt ${paintedCount(task.n, kind)} heraus?`))} />
        </>
      )}
      <div aria-live="polite">
        {hint && <KnsBanner tone="warning">Noch nicht. {hint}</KnsBanner>}
        {done && <KnsBanner tone="success">Richtig. Zusammen sind es {task.n ** 3} kleine Würfel.</KnsBanner>}
      </div>
      {done && (
        <KnsButton
          variant="primary"
          autoFocus
          onClick={() => {
            setTask(paintTask(level, task.round + 1));
            setStep(0);
            setApart(false);
          }}
        >
          Nächste
        </KnsButton>
      )}
    </KnsSection>
  );
}

/* ---------- n-Eck-Tabelle ---------- */

function BodyDrawing({ shape, n }: { shape: BodyShape; n: number }) {
  const { lines, corners } = bodyDrawing(shape, n);
  return (
    <svg className="kns-wuerfel-body" viewBox="-1.15 -2.15 2.3 2.65" role="img" aria-label={`${shape} mit einem ${n}-Eck als Grundfläche`}>
      {lines.map((l, i) => (
        <line key={i} x1={l.from[0]} y1={l.from[1]} x2={l.to[0]} y2={l.to[1]} className={l.hidden ? 'kns-wuerfel-hidden' : undefined} />
      ))}
      {corners.map((c, i) => (
        <circle key={i} cx={c.at[0]} cy={c.at[1]} r={n > 10 ? 0.025 : 0.04} className={c.hidden ? 'kns-wuerfel-hidden' : undefined} />
      ))}
    </svg>
  );
}

const CELLS = ROWS.length * COLUMNS.length;

function eulerTasks() {
  const rng = newRng();
  const shape = rng.pick(['Prisma', 'Pyramide'] as const);
  const n = rng.pick([7, 8, 9, 12]);
  const [e, k, f] = COLUMNS.map((c) => countOf(shape, c, n)) as [number, number, number];
  return [
    { question: 'Eulers Entdeckung: Rechne bei mehreren Zeilen Ecken − Kanten + Flächen, kurz E − K + F. Was kommt immer heraus?', options: [0, 1, 2, 3], right: 2, hint: 'Nimm die erste Zeile: erst Ecken minus Kanten, dann plus Flächen.' },
    { question: `Ein Körper hat ${e} Ecken und ${f} Flächen. Wie viele Kanten hat er?`, options: [k - 2, k, k + 2, k + 4], right: k, hint: 'Nutze E − K + F = 2. Rechne Ecken plus Flächen und dann minus 2.' },
  ];
}

function tableTask(level: Level, round: number, first: BodyShape) {
  const shape: BodyShape = round % 2 === 0 ? first : first === 'Prisma' ? 'Pyramide' : 'Prisma';
  return { round, shape, euler: level === 'schwer' ? eulerTasks() : [] };
}

function TableTask({ level, onSolved }: Props) {
  const [first] = useState(() => newRng().pick(['Prisma', 'Pyramide'] as const));
  const [task, setTask] = useState(() => tableTask(level, 0, first));
  const [step, setStep] = useState(0);
  const [hint, setHint] = useState<string | null>(null);
  const { shape, euler } = task;
  // Der Artikel gehört dazu: Das 3-Eck selbst hat nur 3 Ecken, gefragt ist der Körper.
  const body = shape === 'Prisma' ? 'ein Prisma' : 'eine Pyramide';
  const steps = CELLS + COLUMNS.length + euler.length;
  const done = step >= steps;
  const row = Math.floor(step / COLUMNS.length);
  const filling = step < CELLS;
  const n = ROWS[Math.min(row, ROWS.length - 1)]!;
  const column = COLUMNS[step % COLUMNS.length]!;
  const ruleStep = step - CELLS;
  const question = euler[ruleStep - COLUMNS.length];
  const answer = (ok: boolean, wrong: string) => {
    if (!ok) return setHint(wrong);
    setHint(null);
    setStep(step + 1);
    if (step + 1 === steps) onSolved();
  };
  return (
    <KnsSection title={`${shape}: die n-Eck-Tabelle`} hint={`Die Grundfläche ist ein n-Eck. Fülle die Tabelle für ${shape === 'Prisma' ? 'das Prisma' : 'die Pyramide'} Zeile für Zeile aus.`}>
      {!done && <BodyDrawing shape={shape} n={n} />}
      <table className="kns-wuerfel-table">
        <thead>
          <tr>
            <th scope="col">n</th>
            {COLUMNS.map((c, i) => (
              <th key={c} scope="col">
                {c}
                {ruleStep > i && <div>{ruleOf(shape, c)}</div>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROWS.slice(0, row + 1).map((m, r) => (
            <tr key={m}>
              <th scope="row">{m}</th>
              {COLUMNS.map((c, i) => {
                const index = r * COLUMNS.length + i;
                return (
                  <td key={c} className={index === step && filling ? 'kns-wuerfel-now' : undefined}>
                    {index < step ? countOf(shape, c, m) : index === step ? '?' : ''}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {filling && (
        <>
          <p className="kns-wuerfel-question">
            {n >= 10 ? 'Sage voraus: ' : ''}Wie viele {column} hat {body} mit einem {n}-Eck als Grundfläche?
          </p>
          <Choices label="Antwort" options={countOptions(n)} onChoose={(o) => answer(o === countOf(shape, column, n), countHint(shape, column))} />
        </>
      )}
      {!done && !filling && ruleStep < COLUMNS.length && (
        <>
          <p className="kns-wuerfel-question">Regel: Wie viele {COLUMNS[ruleStep]} hat {body} mit einem n-Eck als Grundfläche?</p>
          <Choices label="Regel" options={RULE_OPTIONS} onChoose={(o) => answer(o === ruleOf(shape, COLUMNS[ruleStep]!), 'Die Regel muss in jeder Zeile passen. Setze zum Beispiel n = 3 und n = 10 ein.')} />
        </>
      )}
      {question && (
        <>
          <p className="kns-wuerfel-question">{question.question}</p>
          <Choices label="Antwort" options={question.options} onChoose={(o) => answer(o === question.right, question.hint)} />
        </>
      )}
      <div aria-live="polite">
        {hint && <KnsBanner tone="warning">Noch nicht. {hint}</KnsBanner>}
        {done && <KnsBanner tone="success">Richtig. Du kennst jetzt alle Regeln für {shape === 'Prisma' ? 'Prismen' : 'Pyramiden'}.</KnsBanner>}
      </div>
      {done && (
        <KnsButton
          variant="primary"
          autoFocus
          onClick={() => {
            setTask(tableTask(level, task.round + 1, first));
            setStep(0);
          }}
        >
          Nächste
        </KnsButton>
      )}
    </KnsSection>
  );
}

export const KOERPER_MODULES: LearnModule[] = [
  { id: 'angemalter-wuerfel', chapter: 'Körper', title: 'Angemalter Würfel', text: 'Wie viele kleine Würfel haben 3, 2, 1 oder keine bemalte Fläche?', goal: 2, render: (level, done) => <PaintTask level={level} onSolved={done} /> },
  { id: 'n-eck-tabelle', chapter: 'Körper', title: 'n-Eck-Tabelle', text: 'Regeln für Ecken, Kanten und Flächen von Prisma und Pyramide entdecken.', goal: 2, render: (level, done) => <TableTask level={level} onSolved={done} /> },
];
