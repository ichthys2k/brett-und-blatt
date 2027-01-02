import { randomSeed, Rng } from '@brett-und-blatt/engine';
import { KnsBanner, KnsButton, KnsSection } from '@brett-und-blatt/ui';
import { useRef, useState } from 'react';
import type { Level } from '../../lib/faltAufgaben';
import {
  bundle,
  bundleDone,
  bundleTask,
  compareSign,
  COUNT_MAX,
  formatSize,
  formatValue,
  isEqual,
  layHint,
  layTask,
  PLACES,
  sizeHint,
  sizeTask,
  stripHint,
  unbundle,
  unitRule,
  valueOfCounts,
  zeroTask,
  type BundleTask,
  type Counts,
  type SizeTask,
  type ZeroTask,
} from '../../lib/stellenwert';
import type { LearnModule } from './types';
import './stellenwert.css';

/* Stellenwert-Werkstatt: vier Module zu den Dezimalzahlen. */

interface Props {
  level: Level;
  onSolved: () => void;
}

const newRng = () => Rng.fromSeed(randomSeed());

/** Eine Aufgabe nach der anderen; `solve` meldet jede genau einmal. */
function useRound<T>(make: () => T, onSolved: () => void) {
  const [round, setRound] = useState(() => ({ task: make(), nr: 0 }));
  const [solved, setSolved] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const reported = useRef(false);
  const solve = () => {
    if (reported.current) return;
    reported.current = true;
    setSolved(true);
    setHint(null);
    onSolved();
  };
  const next = () => {
    reported.current = false;
    setRound((r) => ({ task: make(), nr: r.nr + 1 }));
    setSolved(false);
    setHint(null);
  };
  /** `null` heißt richtig. */
  const check = (problem: string | null) => (problem === null ? solve() : setHint(problem));
  return { ...round, solved, hint, setHint, solve, check, next };
}

function Feedback({ solved, hint, praise = 'Richtig!', next }: { solved: boolean; hint: string | null; praise?: string; next: () => void }) {
  if (solved)
    return (
      <>
        <KnsBanner tone="success">{praise}</KnsBanner>
        <KnsButton variant="primary" onClick={next}>
          Nächste
        </KnsButton>
      </>
    );
  return hint ? <KnsBanner tone="warning">{hint}</KnsBanner> : null;
}

function Table({ counts, columns, cell }: { counts: Counts; columns: number; cell: (column: number) => React.ReactNode }) {
  return (
    <div className="kns-stelle-table" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
      {PLACES.slice(0, columns).map((place, i) => (
        <div key={place.short} className={`kns-stelle-column${i === 2 ? ' kns-stelle-comma' : ''}`} role="group" aria-label={`${place.name}: ${counts[i]} Plättchen`}>
          <span className="kns-stelle-head" title={place.name}>
            {place.short}
          </span>
          <span className="kns-stelle-dots" aria-hidden="true">
            {Array.from({ length: counts[i]! }, (_, k) => (
              <span key={k} className="kns-stelle-dot" />
            ))}
          </span>
          <span className="kns-stelle-count">{counts[i]}</span>
          {cell(i)}
        </div>
      ))}
    </div>
  );
}

const empty = (): Counts => PLACES.map(() => 0);

function LayBody({ level, onSolved }: Props) {
  const round = useRound(() => layTask(newRng(), level), onSolved);
  const { task } = round;
  const [counts, setCounts] = useState(empty);
  const change = (column: number, by: number) => {
    if (round.solved) return;
    setCounts((c) => c.map((n, i) => (i === column ? Math.min(COUNT_MAX, Math.max(0, n + by)) : n)));
    round.setHint(null);
  };
  return (
    <KnsSection title={`Lege: ${task.text}`} hint="In jede Spalte gehören am Ende höchstens 9 Plättchen.">
      <Table
        counts={counts}
        columns={task.columns}
        cell={(i) => (
          <>
            <button type="button" className="kns-stelle-step" aria-label={`Ein Plättchen zu ${PLACES[i]!.name} legen`} disabled={round.solved || counts[i]! >= COUNT_MAX} onClick={() => change(i, 1)}>
              +
            </button>
            <button type="button" className="kns-stelle-step" aria-label={`Ein Plättchen von ${PLACES[i]!.name} wegnehmen`} disabled={round.solved || counts[i] === 0} onClick={() => change(i, -1)}>
              −
            </button>
          </>
        )}
      />
      {!round.solved && <KnsButton variant="primary" onClick={() => round.check(layHint(counts, task.target))}>Prüfen</KnsButton>}
      <Feedback
        solved={round.solved}
        hint={round.hint}
        praise={`Richtig: ${formatValue(task.target)}`}
        next={() => {
          setCounts(empty());
          round.next();
        }}
      />
    </KnsSection>
  );
}

function BundleRound({ task, round }: { task: BundleTask; round: ReturnType<typeof useRound<BundleTask>> }) {
  const [counts, setCounts] = useState(task.counts);
  const apply = (next: Counts | null, problem: string) => {
    if (round.solved) return;
    if (!next) return round.setHint(problem);
    setCounts(next);
    round.setHint(null);
    if (bundleDone(task, next)) round.solve();
  };
  const goal =
    task.kind === 'bundle'
      ? 'Bündle, bis in keiner Spalte mehr als 9 Plättchen liegen.'
      : `Entbündle, bis in der Spalte ${PLACES[task.column]!.name} (${PLACES[task.column]!.short}) mindestens ${task.need} Plättchen liegen.`;
  return (
    <KnsSection title={goal} hint="10 → 1: zehn Plättchen werden eins links daneben. 1 → 10: eins wird zu zehn rechts daneben.">
      <Table
        counts={counts}
        columns={PLACES.length}
        cell={(i) => (
          <>
            <button type="button" className="kns-stelle-step kns-stelle-trade" aria-label={`10 ${PLACES[i]!.name} bündeln`} disabled={round.solved || i === 0} onClick={() => apply(bundle(counts, i), `Zum Bündeln brauchst du 10 Plättchen in der Spalte ${PLACES[i]!.name}.`)}>
              10→1
            </button>
            <button type="button" className="kns-stelle-step kns-stelle-trade" aria-label={`1 ${PLACES[i]!.name} entbündeln`} disabled={round.solved || i === PLACES.length - 1} onClick={() => apply(unbundle(counts, i), `In der Spalte ${PLACES[i]!.name} liegt nichts zum Entbündeln.`)}>
              1→10
            </button>
          </>
        )}
      />
      {!round.solved && <KnsButton onClick={() => (setCounts(task.counts), round.setHint(null))}>Noch einmal von vorne</KnsButton>}
      <Feedback solved={round.solved} hint={round.hint} praise={`Richtig! Der Wert ist die ganze Zeit ${formatValue(valueOfCounts(counts))} geblieben.`} next={round.next} />
    </KnsSection>
  );
}

function BundleBody({ level, onSolved }: Props) {
  const round = useRound(() => bundleTask(newRng(), level), onSolved);
  return <BundleRound key={round.nr} task={round.task} round={round} />;
}

function AnswerForm({ label, unit, disabled, onCheck }: { label: string; unit?: string; disabled: boolean; onCheck: (answer: string) => void }) {
  const [answer, setAnswer] = useState('');
  return (
    <form
      className="kns-stelle-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (!disabled) onCheck(answer);
      }}
    >
      <label className="kns-stelle-field">
        <span>{label}</span>
        <input className="kns-stelle-input" type="text" inputMode="decimal" autoComplete="off" value={answer} readOnly={disabled} onChange={(e) => setAnswer(e.target.value)} />
        {unit && <span>{unit}</span>}
      </label>
      {!disabled && (
        <KnsButton variant="primary" type="submit">
          Prüfen
        </KnsButton>
      )}
    </form>
  );
}

function ZeroRound({ task, round }: { task: ZeroTask; round: ReturnType<typeof useRound<ZeroTask>> }) {
  const [chosen, setChosen] = useState<string[]>([]);
  const feedback = <Feedback solved={round.solved} hint={round.hint} next={round.next} />;
  if (task.kind === 'strip')
    return (
      <KnsSection title={`Streiche alle überflüssigen Nullen: ${task.shown}`} hint="Schreibe die Zahl so kurz wie möglich. Der Wert muss gleich bleiben.">
        <AnswerForm label="Kurz:" disabled={round.solved} onCheck={(answer) => round.check(stripHint(answer, task.value))} />
        {feedback}
      </KnsSection>
    );
  if (task.kind === 'compare')
    return (
      <KnsSection title={`Welches Zeichen passt? ${task.left} ☐ ${task.right}`}>
        <div className="kns-stelle-row" role="group" aria-label="Zeichen">
          {(
            [
              ['<', 'kleiner als'],
              ['=', 'gleich'],
              ['>', 'größer als'],
            ] as const
          ).map(([sign, name]) => (
            <KnsButton
              key={sign}
              aria-label={name}
              disabled={round.solved}
              onClick={() => round.check(sign === compareSign(task.left, task.right) ? null : 'Fülle mit Endnullen auf, bis beide gleich viele Stellen nach dem Komma haben. Vergleiche dann Stelle für Stelle von links.')}
            >
              {sign}
            </KnsButton>
          ))}
        </div>
        {feedback}
      </KnsSection>
    );
  const check = () => {
    const wrong = chosen.find((o) => !isEqual(o, task.base));
    if (wrong) return round.check(`${wrong} ist nicht gleich ${task.base}: Dort steht die Ziffer an einer anderen Stelle.`);
    const missing = task.options.some((o) => isEqual(o, task.base) && !chosen.includes(o));
    round.check(missing ? 'Da fehlt noch etwas. Endnullen hinter dem Komma und Nullen ganz vorne ändern den Wert nicht.' : null);
  };
  return (
    <KnsSection title={`Welche Zahlen sind gleich ${task.base}?`} hint="Tippe alle passenden an.">
      <div className="kns-stelle-row" role="group" aria-label="Zahlen">
        {task.options.map((o) => (
          <KnsButton
            key={o}
            variant={chosen.includes(o) ? 'primary' : 'secondary'}
            aria-pressed={chosen.includes(o)}
            disabled={round.solved}
            onClick={() => {
              setChosen((c) => (c.includes(o) ? c.filter((x) => x !== o) : [...c, o]));
              round.setHint(null);
            }}
          >
            {chosen.includes(o) ? '✓ ' : ''}
            {o}
          </KnsButton>
        ))}
      </div>
      {!round.solved && (
        <KnsButton variant="primary" onClick={check}>
          Prüfen
        </KnsButton>
      )}
      {feedback}
    </KnsSection>
  );
}

function ZeroBody({ level, onSolved }: Props) {
  const round = useRound(() => zeroTask(newRng(), level), onSolved);
  return <ZeroRound key={round.nr} task={round.task} round={round} />;
}

function SizeRound({ task, round }: { task: SizeTask; round: ReturnType<typeof useRound<SizeTask>> }) {
  const [correcting, setCorrecting] = useState(false);
  const source = formatSize(task.value, task.from);
  const claim = task.claim === null ? null : formatSize(task.claim, task.to);
  const judge = (agrees: boolean) => {
    const right = task.claim === task.result;
    if (agrees) return round.check(right ? null : `Schau noch einmal genau hin. Überlege: ${unitRule(task)}.`);
    if (right) return round.check(`Mia hat richtig gerechnet. Prüfe nach: ${unitRule(task)}.`);
    setCorrecting(true);
    round.setHint(null);
  };
  return (
    <KnsSection title={claim ? `Mia rechnet: ${source} = ${claim}` : `Wandle um: ${source} = ? ${task.to}`} hint={claim ? 'Stimmt das?' : undefined}>
      {claim && !correcting && !round.solved && (
        <div className="kns-stelle-row" role="group" aria-label="Urteil">
          <KnsButton onClick={() => judge(true)}>Stimmt</KnsButton>
          <KnsButton onClick={() => judge(false)}>Stimmt nicht</KnsButton>
        </div>
      )}
      {correcting && !round.solved && <p className="kns-stelle-note">Gut erkannt. Wie heißt es richtig?</p>}
      {(!claim || correcting) && <AnswerForm label={`${source} =`} unit={task.to} disabled={round.solved} onCheck={(answer) => round.check(sizeHint(task, answer))} />}
      <Feedback solved={round.solved} hint={round.hint} praise={`Richtig: ${source} = ${formatSize(task.result, task.to)}`} next={round.next} />
    </KnsSection>
  );
}

function SizeBody({ level, onSolved }: Props) {
  const round = useRound(() => sizeTask(newRng(), level), onSolved);
  return <SizeRound key={round.nr} task={round.task} round={round} />;
}

const note = (text: string) => <p className="kns-stelle-note">{text}</p>;

export const STELLENWERT_MODULES: LearnModule[] = [
  {
    id: 'stelle-legen',
    chapter: 'Dezimalzahlen',
    title: 'Plättchen legen',
    text: 'Zahlen in der Stellenwerttafel legen.',
    goal: 5,
    intro: note('Links vom Komma: Hunderter (H), Zehner (Z), Einer (E). Rechts davon: Zehntel (z), Hundertstel (h), Tausendstel (t).'),
    render: (level, done) => <LayBody level={level} onSolved={done} />,
  },
  {
    id: 'stelle-buendeln',
    chapter: 'Dezimalzahlen',
    title: 'Bündeln und Entbündeln',
    text: 'Zehn Plättchen gegen eines in der nächsten Spalte tauschen.',
    goal: 5,
    intro: note('10 Tausendstel = 1 Hundertstel, 10 Hundertstel = 1 Zehntel, 10 Zehntel = 1 Einer. Beim Tauschen bleibt der Wert gleich.'),
    render: (level, done) => <BundleBody level={level} onSolved={done} />,
  },
  {
    id: 'stelle-nullen',
    chapter: 'Dezimalzahlen',
    title: 'Nullen-Fallen',
    text: 'Welche Nullen darf man streichen, welche halten einen Platz frei?',
    goal: 6,
    intro: note('0,5 = 0,50: Eine Endnull ändert nichts. Aber 0,05 ist etwas anderes: Diese Null hält den Platz der Zehntel frei.'),
    render: (level, done) => <ZeroBody level={level} onSolved={done} />,
  },
  {
    id: 'stelle-groessen',
    chapter: 'Dezimalzahlen',
    title: 'Größen mit Komma',
    text: 'Längen, Gewichte, Geld und Zeit umrechnen und Fehler finden.',
    goal: 6,
    intro: note('Beim Umrechnen in die kleinere Einheit wird die Maßzahl größer, in die größere Einheit kleiner. Achtung bei der Zeit: 1 h = 60 min.'),
    render: (level, done) => <SizeBody level={level} onSolved={done} />,
  },
];
