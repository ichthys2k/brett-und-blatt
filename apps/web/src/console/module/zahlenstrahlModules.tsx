import { randomSeed, Rng } from '@brett-und-blatt/engine';
import { KnsBanner, KnsButton } from '@brett-und-blatt/ui';
import { useRef, useState, type FormEvent, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import type { Level } from '../../lib/faltAufgaben';
import {
  betweenHint,
  betweenTask,
  compareHint,
  format,
  INPUT_HINT,
  isLastStage,
  lineHint,
  lineTask,
  lupeAnswer,
  lupeHint,
  lupeStart,
  lupeTask,
  matches,
  middleOf,
  orderTask,
  parseDecimal,
  placesOf,
  preimageHint,
  preimageTask,
  roundHint,
  roundTask,
  roundTo,
  tickValue,
  UNIT_NAMES,
  type Milli,
  type Sign,
} from '../../lib/zahlenstrahl';
import './zahlenstrahl.css';
import type { LearnModule } from './types';

/* Zahlenstrahl-Lupe mit Komma: die Module zum Kapitel „Dezimalzahlen“. Falsche Antworten darf man verbessern. */

interface Props {
  level: Level;
  onSolved: () => void;
}

const newRng = () => Rng.fromSeed(randomSeed());

/** Eine Aufgabe nach der anderen; `onSolved` wird je Aufgabe genau einmal gerufen. */
function useRound<T>(make: () => T, onSolved: () => void) {
  const [round, setRound] = useState(() => ({ nr: 0, task: make() }));
  const [hint, setHint] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const solved = useRef(false);
  return {
    ...round,
    hint,
    done,
    setHint,
    /** `null` heißt richtig, sonst der Hinweis. */
    answer(wrong: string | null) {
      if (solved.current) return;
      setHint(wrong);
      if (wrong !== null) return;
      solved.current = true;
      setDone(true);
      onSolved();
    },
    next() {
      solved.current = false;
      setDone(false);
      setHint(null);
      setRound(({ nr }) => ({ nr: nr + 1, task: make() }));
    },
  };
}

function Feedback({ round, success = 'Richtig.' }: { round: { hint: string | null; done: boolean; next: () => void }; success?: string }) {
  if (round.done)
    return (
      <>
        <KnsBanner tone="success">{success}</KnsBanner>
        <div className="kns-strahl-row">
          <KnsButton variant="primary" onClick={round.next}>
            Nächste
          </KnsButton>
        </div>
      </>
    );
  return round.hint === null ? null : <KnsBanner tone="warning">{round.hint}</KnsBanner>;
}

/** Zahl eintippen. Für jede Aufgabe mit `key` neu aufbauen, damit das Feld leer ist. */
function DecimalInput({ label, done, onAnswer, onInvalid }: { label: string; done: boolean; onAnswer: (value: Milli) => void; onInvalid: (hint: string) => void }) {
  const [text, setText] = useState('');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const value = parseDecimal(text);
    if (value === null) onInvalid(INPUT_HINT);
    else onAnswer(value);
  };
  return (
    <form className="kns-strahl-form" onSubmit={submit}>
      <input className="kns-strahl-input" aria-label={label} inputMode="decimal" autoComplete="off" maxLength={12} value={text} readOnly={done} onChange={(event) => setText(event.target.value)} />
      <KnsButton type="submit" variant="primary" disabled={done || text.trim() === ''}>
        Prüfen
      </KnsButton>
    </form>
  );
}

const LEFT = 32;
const WIDTH = 300;
const tickX = (index: number) => LEFT + (WIDTH * index) / 10;

interface LineProps {
  start: Milli;
  step: Milli;
  /** Striche, die beschriftet werden. */
  labels?: readonly number[];
  point?: number | null;
  /** Punkt zwischen den Strichen, in Tausendsteln. */
  value?: Milli;
  middle?: boolean;
  onPick?: (index: number) => void;
}

/** Zahlenstrahl mit zehn Abschnitten. Mit `onPick` wählt man einen Strich durch Tippen oder mit den Pfeiltasten. */
function NumberLine({ start, step, labels = [0, 10], point = null, value, middle, onPick }: LineProps) {
  const places = placesOf(step);
  const text = (index: number) => format(tickValue({ start, step }, index), places);
  const click = (event: MouseEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width === 0) return;
    const x = ((event.clientX - box.left) / box.width) * (2 * LEFT + WIDTH);
    onPick?.(Math.max(0, Math.min(10, Math.round(((x - LEFT) / WIDTH) * 10))));
  };
  const key = (event: KeyboardEvent) => {
    const by = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
    if (by === 0) return;
    event.preventDefault();
    onPick?.(Math.max(0, Math.min(10, (point ?? (by > 0 ? -1 : 11)) + by)));
  };
  const picking = onPick
    ? {
        role: 'slider',
        tabIndex: 0,
        'aria-valuemin': 0,
        'aria-valuemax': 10,
        'aria-valuenow': point ?? 0,
        'aria-valuetext': point === null ? 'noch kein Strich gewählt' : `Strich ${point} von 10`,
        onClick: click,
        onKeyDown: key,
      }
    : { role: 'img' };
  const valueX = value === undefined ? null : LEFT + (WIDTH * (value - start)) / (10 * step);
  return (
    <svg className={onPick ? 'kns-strahl-line kns-strahl-line-pick' : 'kns-strahl-line'} viewBox={`0 0 ${2 * LEFT + WIDTH} 72`} aria-label={`Zahlenstrahl von ${text(0)} bis ${text(10)} mit zehn gleichen Schritten`} {...picking}>
      <rect x={0} y={0} width={2 * LEFT + WIDTH} height={72} fill="transparent" />
      <line x1={LEFT - 12} y1={34} x2={LEFT + WIDTH + 12} y2={34} />
      {Array.from({ length: 11 }, (_, i) => (
        <line key={i} x1={tickX(i)} x2={tickX(i)} y1={i % 5 === 0 ? 22 : 26} y2={i % 5 === 0 ? 46 : 42} className={middle && i === 5 ? 'kns-strahl-mid' : undefined} />
      ))}
      {labels.map((i) => (
        <text key={i} x={tickX(i)} y={64}>
          {text(i)}
        </text>
      ))}
      {point !== null && <circle className="kns-strahl-point" cx={tickX(point)} cy={34} r={8} />}
      {valueX !== null && <circle className="kns-strahl-point" cx={valueX} cy={34} r={7} />}
    </svg>
  );
}

function Task({ children }: { children: ReactNode }) {
  return <div className="kns-strahl-task">{children}</div>;
}

function ReadTask({ level, onSolved }: Props) {
  const round = useRound(() => lineTask(newRng(), level), onSolved);
  const { task } = round;
  return (
    <Task>
      <p>Welche Zahl markiert der Punkt?</p>
      <NumberLine start={task.start} step={task.step} point={task.index} />
      <DecimalInput key={round.nr} label="Deine Zahl" done={round.done} onInvalid={round.setHint} onAnswer={(v) => round.answer(lineHint(task, v))} />
      <Feedback round={round} success={`Richtig: ${format(task.target)}.`} />
    </Task>
  );
}

function PlaceTask({ level, onSolved }: Props) {
  const round = useRound(() => lineTask(newRng(), level), onSolved);
  const [picked, setPicked] = useState<number | null>(null);
  const { task } = round;
  const pick = (index: number) => {
    if (round.done) return;
    setPicked(index);
    round.setHint(null);
  };
  const move = (by: number) => pick(Math.max(0, Math.min(10, (picked ?? (by > 0 ? -1 : 11)) + by)));
  return (
    <Task>
      <p>Setze den Punkt auf diese Zahl. Tippe auf den Strahl oder nutze die Pfeile.</p>
      <p className="kns-strahl-big">{format(task.target)}</p>
      <NumberLine start={task.start} step={task.step} point={picked} onPick={pick} />
      <div className="kns-strahl-row">
        <KnsButton aria-label="Punkt nach links" disabled={round.done} onClick={() => move(-1)}>
          ◀
        </KnsButton>
        <KnsButton aria-label="Punkt nach rechts" disabled={round.done} onClick={() => move(1)}>
          ▶
        </KnsButton>
        <KnsButton
          variant="primary"
          disabled={round.done || picked === null}
          onClick={() => round.answer(lineHint(task, tickValue(task, picked!)))}
        >
          Prüfen
        </KnsButton>
      </div>
      <Feedback
        round={{
          ...round,
          next: () => {
            setPicked(null);
            round.next();
          },
        }}
      />
    </Task>
  );
}

function LupeView({ level, onSolved }: Props) {
  const round = useRound(() => lupeTask(newRng(), level), onSolved);
  const [stage, setStage] = useState(0);
  const { task } = round;
  const step = task.steps[stage]!;
  const start = lupeStart(task, stage);
  const last = isLastStage(task, stage);
  const places = placesOf(step);
  const choose = (index: number) => {
    const wrong = lupeHint(task, stage, index);
    if (wrong === null && !last) {
      setStage(stage + 1);
      round.setHint(null);
    } else round.answer(wrong);
  };
  return (
    <Task>
      <p>{last ? 'Tippe auf die gesuchte Zahl.' : 'In welchem Abschnitt liegt die Zahl? Dann schaut die Lupe genauer hin.'}</p>
      <p className="kns-strahl-big">🔍 {format(task.target)}</p>
      <p role="status">
        Stufe {stage + 1} von {task.steps.length}
      </p>
      <NumberLine start={start} step={step} labels={stage === 0 ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] : [0, 10]} point={round.done ? lupeAnswer(task, stage) : null} />
      <div className="kns-strahl-grid" role="group" aria-label={last ? 'Zahl wählen' : 'Abschnitt wählen'}>
        {Array.from({ length: last ? 9 : 10 }, (_, k) => {
          const i = last ? k + 1 : k;
          const from = tickValue({ start, step }, i);
          return (
            <KnsButton key={`${stage}:${i}`} disabled={round.done} variant={round.done && i === lupeAnswer(task, stage) ? 'primary' : 'secondary'} onClick={() => choose(i)}>
              {last ? format(from, places) : `${format(from, places)} bis ${format(from + step, places)}`}
            </KnsButton>
          );
        })}
      </div>
      <Feedback
        success={`Gefunden: ${format(task.target)}.`}
        round={{
          ...round,
          next: () => {
            setStage(0);
            round.next();
          },
        }}
      />
    </Task>
  );
}

function OrderView({ level, onSolved }: Props) {
  const round = useRound(() => orderTask(newRng(), level), onSolved);
  const [order, setOrder] = useState<number[]>([]);
  const { task } = round;
  const next = () => {
    setOrder([]);
    round.next();
  };
  if (task.kind === 'vergleich')
    return (
      <Task>
        <p>Welches Zeichen passt?</p>
        <p className="kns-strahl-big">
          {task.left.text} ▢ {task.right.text}
        </p>
        <div className="kns-strahl-row" role="group" aria-label="Zeichen">
          {(
            [
              ['<', 'kleiner als'],
              ['=', 'gleich'],
              ['>', 'größer als'],
            ] as [Sign, string][]
          ).map(([sign, name]) => (
            <KnsButton key={sign} aria-label={name} disabled={round.done} onClick={() => round.answer(compareHint(task, sign))}>
              {sign}
            </KnsButton>
          ))}
        </div>
        <Feedback round={{ ...round, next }} />
      </Task>
    );
  const sorted = [...task.values].sort((a, b) => a.value - b.value);
  const tap = (index: number) => {
    const value = task.values[index]!;
    if (value.value !== sorted[order.length]!.value) {
      round.setHint('Das ist noch nicht die kleinste übrige Zahl. Vergleiche zuerst die Ganzen, dann die Zehntel, dann die Hundertstel und so weiter.');
      return;
    }
    const chosen = [...order, index];
    setOrder(chosen);
    if (chosen.length === task.values.length) round.answer(null);
    else round.setHint(null);
  };
  return (
    <Task>
      <p>Tippe die Zahlen der Größe nach an, die kleinste zuerst.</p>
      <div className="kns-strahl-row" role="group" aria-label="Zahlen">
        {task.values.map((v, i) => (
          <KnsButton key={`${round.nr}:${i}`} disabled={order.includes(i)} onClick={() => tap(i)}>
            {v.text}
          </KnsButton>
        ))}
      </div>
      <p className="kns-strahl-big" role="status">
        {order.length === 0 ? '…' : order.map((i) => task.values[i]!.text).join(' < ')}
      </p>
      <Feedback round={{ ...round, next }} />
    </Task>
  );
}

function BetweenView({ level, onSolved }: Props) {
  const round = useRound(() => betweenTask(newRng(), level), onSolved);
  const { task } = round;
  return (
    <Task>
      <p>{task.kind === 'mitte' ? 'Welche Zahl liegt genau in der Mitte?' : 'Nenne eine Zahl, die dazwischen liegt.'}</p>
      <p className="kns-strahl-big">
        {format(task.low)} und {format(task.high)}
      </p>
      <NumberLine start={task.low} step={(task.high - task.low) / 10} middle={task.kind === 'mitte'} value={round.done && task.kind === 'mitte' ? middleOf(task) : undefined} />
      <DecimalInput key={round.nr} label="Deine Zahl" done={round.done} onInvalid={round.setHint} onAnswer={(v) => round.answer(betweenHint(task, v))} />
      <Feedback round={round} />
    </Task>
  );
}

function RoundView({ level, onSolved }: Props) {
  const round = useRound(() => roundTask(newRng(), level), onSolved);
  const { task } = round;
  const down = Math.floor(task.value / task.unit) * task.unit;
  const places = placesOf(task.unit);
  const right = roundTo(task.value, task.unit);
  return (
    <Task>
      <p>Runde auf {UNIT_NAMES[task.unit]}.</p>
      <p className="kns-strahl-big">{format(task.value)}</p>
      <NumberLine start={down} step={task.unit / 10} labels={[0, 5, 10]} value={task.value} middle />
      <DecimalInput key={round.nr} label="Gerundete Zahl" done={round.done} onInvalid={round.setHint} onAnswer={(v) => round.answer(roundHint(task, v))} />
      <Feedback round={round} success={`Richtig: ${format(task.value)} ≈ ${format(right, places)}.`} />
    </Task>
  );
}

function PreimageView({ level, onSolved }: Props) {
  const round = useRound(() => preimageTask(newRng(), level), onSolved);
  const [chosen, setChosen] = useState<Milli[]>([]);
  const { task } = round;
  const target = format(task.rounded, placesOf(task.unit));
  const toggle = (value: Milli) => {
    setChosen(chosen.includes(value) ? chosen.filter((v) => v !== value) : [...chosen, value]);
    round.setHint(null);
  };
  return (
    <Task>
      <p>
        Welche Zahlen ergeben auf {UNIT_NAMES[task.unit]} gerundet <strong>{target}</strong>? Wähle alle aus.
      </p>
      <div className="kns-strahl-grid" role="group" aria-label="Zahlen">
        {task.options.map((o) => (
          <KnsButton key={`${round.nr}:${o}`} variant={chosen.includes(o) ? 'primary' : 'secondary'} aria-pressed={chosen.includes(o)} disabled={round.done} onClick={() => toggle(o)}>
            {chosen.includes(o) ? '✓ ' : ''}
            {format(o)}
          </KnsButton>
        ))}
      </div>
      <div className="kns-strahl-row">
        <KnsButton variant="primary" disabled={round.done || chosen.length === 0} onClick={() => round.answer(preimageHint(task, chosen))}>
          Prüfen
        </KnsButton>
      </div>
      <Feedback
        success={`Richtig. Genau diese ${task.options.filter((o) => matches(task, o)).length} Zahlen ergeben ${target}.`}
        round={{
          ...round,
          next: () => {
            setChosen([]);
            round.next();
          },
        }}
      />
    </Task>
  );
}

const strahlModule = (id: string, title: string, text: string, goal: number, View: (props: Props) => ReactNode): LearnModule => ({
  id: `strahl-${id}`,
  chapter: 'Dezimalzahlen',
  title,
  text,
  goal,
  render: (level, done) => <View level={level} onSolved={done} />,
});

export const ZAHLENSTRAHL_MODULES: LearnModule[] = [
  strahlModule('ablesen', 'Zahlenstrahl ablesen', 'Die markierte Dezimalzahl ablesen.', 5, ReadTask),
  strahlModule('setzen', 'Zahlen einzeichnen', 'Eine Dezimalzahl am Zahlenstrahl finden.', 5, PlaceTask),
  strahlModule('lupe', 'Zahlenstrahl-Lupe', 'Eine Zahl Stufe für Stufe heranzoomen.', 4, LupeView),
  strahlModule('ordnen', 'Vergleichen und ordnen', 'Dezimalzahlen mit <, = und > vergleichen und der Größe nach ordnen.', 6, OrderView),
  strahlModule('mitte', 'Dazwischen und Mitte', 'Zahlen zwischen zwei Dezimalzahlen und die Mitte finden.', 5, BetweenView),
  strahlModule('runden', 'Runden am Zahlenstrahl', 'Auf Ganze, Zehntel und Hundertstel runden.', 5, RoundView),
  strahlModule('gerundet', 'Was ergibt gerundet …?', 'Alle Zahlen finden, die gerundet dasselbe ergeben.', 4, PreimageView),
];
