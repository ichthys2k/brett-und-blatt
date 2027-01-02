import { randomSeed, Rng } from '@brett-und-blatt/engine';
import { KnsBanner, KnsButton, KnsSection } from '@brett-und-blatt/ui';
import { useState, type ReactNode } from 'react';
import type { Level } from '../../lib/faltAufgaben';
import {
  checkAnswer,
  choices,
  compareTask,
  COMPARE_KINDS,
  convertTask,
  decimalText,
  divide,
  FIGURE_COLUMNS,
  figureTask,
  FORM_LABELS,
  FORMS,
  formText,
  frac,
  fracText,
  gridTask,
  isQuartet,
  memoryDeck,
  percentText,
  quartetDeck,
  same,
  type Card,
  type Form,
  type Frac,
  type Slice,
} from '../../lib/prozent';
import type { LearnModule } from './types';
import './prozent.css';

/* Dezimalzahlen und Prozente: Hunderterfeld, Anteile, Umwandeln, Vergleichen, Paare, Quartett. */

interface Props {
  level: Level;
  onSolved: () => void;
}

const newRng = () => Rng.fromSeed(randomSeed());

function Fraction({ value }: { value: Frac }) {
  if (value.d === 1) return <>{value.n}</>;
  return (
    <span className="kns-proz-frac" role="img" aria-label={`${value.n} durch ${value.d}`}>
      <span>{value.n}</span>
      <span>{value.d}</span>
    </span>
  );
}
const Value = ({ value, form }: { value: Frac; form: Form }) => (form === 'bruch' ? <Fraction value={value} /> : <>{formText(value, form)}</>);

const Next = ({ onClick, label = 'Nächste' }: { onClick: () => void; label?: string }) => (
  <KnsButton variant="primary" onClick={onClick}>
    {label}
  </KnsButton>
);

/* ---------- Eingabe ---------- */

const KEYS: Record<Form, string[]> = {
  bruch: ['/'],
  dezimal: [',', '(', ')'],
  prozent: [',', '(', ')'],
};

/** Eigene Tasten statt Bildschirmtastatur: mit Finger und Controller gleich, und die Klammern für die Periode sind da. */
function Keypad({ form, value, onChange, disabled }: { form: Form; value: string; onChange: (v: string) => void; disabled: boolean }) {
  return (
    <div className="kns-proz-keys" role="group" aria-label={`Tasten für ${FORM_LABELS[form]}`}>
      {[...'1234567890', ...KEYS[form]].map((key) => (
        <KnsButton key={key} disabled={disabled} onClick={() => value.length < 12 && onChange(value + key)}>
          {key}
        </KnsButton>
      ))}
      <KnsButton disabled={disabled || !value} aria-label="Letztes Zeichen löschen" onClick={() => onChange(value.slice(0, -1))}>
        ⌫
      </KnsButton>
    </div>
  );
}

/**
 * Mehrere gesuchte Darstellungen eines Anteils. Leicht: auswählen. Schwer: selbst tippen (Brüche gekürzt).
 * `onDone` kommt genau einmal, wenn alles stimmt.
 */
function Fields({ value, forms, given = null, level, onDone }: { value: Frac; forms: readonly Form[]; given?: Form | null; level: Level; onDone: () => void }) {
  const [options] = useState(() => {
    const rng = newRng();
    return forms.map((form) => choices(rng, value, 4, form));
  });
  const [entries, setEntries] = useState<string[]>(() => forms.map(() => ''));
  const [hints, setHints] = useState<(string | null)[]>(() => forms.map(() => null));
  const [right, setRight] = useState<boolean[]>(() => forms.map(() => false));
  const [active, setActive] = useState(0);
  const finished = right.every(Boolean);

  const check = (answers: string[], which: readonly number[]) => {
    if (finished) return;
    const nextRight = [...right];
    const nextHints = [...hints];
    for (const i of which) {
      const hint = checkAnswer(value, forms[i]!, answers[i]!, level === 'schwer', given);
      nextRight[i] = hint === null;
      nextHints[i] = hint;
    }
    setRight(nextRight);
    setHints(nextHints);
    const open = nextRight.findIndex((r) => !r);
    if (open < 0) onDone();
    // Ein falsches Feld bleibt ausgewählt, damit man es gleich verbessern kann.
    else if (nextRight[active]) setActive(open);
  };
  const enter = (i: number, text: string) => {
    const next = entries.map((e, k) => (k === i ? text : e));
    setEntries(next);
    setHints(hints.map((h, k) => (k === i ? null : h)));
    return next;
  };

  return (
    <div className="kns-proz-fields">
      {forms.map((form, i) => (
        <div key={form} className="kns-proz-field">
          <span className="kns-proz-label">
            {FORM_LABELS[form]}
            {right[i] ? ' ✓' : ''}
          </span>
          {level === 'leicht' ? (
            <div className="kns-proz-actions" role="group" aria-label={FORM_LABELS[form]}>
              {options[i]!.map((o, k) => {
                const text = formText(o, form);
                return (
                  <KnsButton key={k} variant={entries[i] === text ? 'primary' : 'secondary'} aria-pressed={entries[i] === text} disabled={right[i]} onClick={() => check(enter(i, text), [i])}>
                    <Value value={o} form={form} />
                  </KnsButton>
                );
              })}
            </div>
          ) : (
            <>
              <button type="button" className={`kns-proz-entry${i === active && !finished ? ' kns-proz-entry-active' : ''}`} aria-label={`${FORM_LABELS[form]}: ${entries[i] || 'leer'}`} disabled={right[i]} onClick={() => setActive(i)}>
                {entries[i] || '…'}
                {form === 'prozent' ? ' %' : ''}
              </button>
              {i === active && !right[i] && <Keypad form={form} value={entries[i]!} disabled={false} onChange={(text) => enter(i, text)} />}
            </>
          )}
          {hints[i] && <KnsBanner tone="warning">{hints[i]}</KnsBanner>}
        </div>
      ))}
      {level === 'schwer' && !finished && (
        <KnsButton variant="primary" disabled={entries.every((e) => !e)} onClick={() => check(entries, forms.map((_, i) => i).filter((i) => !right[i] && entries[i]))}>
          Prüfen
        </KnsButton>
      )}
    </div>
  );
}

/* ---------- 1. Hunderterfeld ---------- */

function GridTaskView({ level, onSolved }: Props) {
  const [task, setTask] = useState(() => gridTask(newRng(), level));
  const [count, setCount] = useState(0);
  const [state, setState] = useState<'open' | 'wrong' | 'done'>('open');
  const now = frac(count, 100);
  const done = state === 'done';
  const set = (n: number) => {
    if (done) return;
    setCount(Math.max(0, Math.min(100, n)));
    setState('open');
  };
  const diff = task.cells - count;
  return (
    <KnsSection title="Färbe den Anteil" hint="Tippe ein Kästchen an (alles bis dorthin wird gefärbt) oder nimm die Knöpfe. Eine Reihe sind 10 Kästchen.">
      <p className="kns-proz-target">
        Färbe <Value value={task.value} form={task.form} />
      </p>
      <div className="kns-proz-hundred" role="img" aria-label={`Hunderterfeld, ${count} von 100 Kästchen gefärbt`}>
        {Array.from({ length: 100 }, (_, i) => (
          <span key={i} className={i < count ? 'kns-proz-cell kns-proz-cell-on' : 'kns-proz-cell'} onClick={() => set(count === i + 1 ? i : i + 1)} />
        ))}
      </div>
      <div className="kns-proz-actions" role="group" aria-label="Färben">
        {[
          ['− Reihe', -10],
          ['+ Reihe', 10],
          ['− 1', -1],
          ['+ 1', 1],
        ].map(([label, step]) => (
          <KnsButton key={label} disabled={done} onClick={() => set(count + (step as number))}>
            {label}
          </KnsButton>
        ))}
        <KnsButton disabled={done || count === 0} onClick={() => set(0)}>
          Leeren
        </KnsButton>
      </div>
      <dl className="kns-proz-live" aria-live="polite">
        <div>
          <dt>Bruch</dt>
          <dd>
            <Fraction value={{ n: count, d: 100 }} />
            {now.d !== 100 && count > 0 && count < 100 && (
              <>
                {' = '}
                <Fraction value={now} />
              </>
            )}
          </dd>
        </div>
        <div>
          <dt>Dezimalzahl</dt>
          <dd>{decimalText(now)}</dd>
        </div>
        <div>
          <dt>Prozent</dt>
          <dd>{percentText(now)}</dd>
        </div>
      </dl>
      {state === 'wrong' && (
        <KnsBanner tone="warning">
          {diff > 0 ? 'Es fehlt noch etwas.' : 'Das ist zu viel.'} {task.form === 'bruch' ? `Erweitere auf Hundertstel: ${task.value.d} mal wie viel ist 100?` : 'Denk daran: ein Kästchen ist 1 % oder 0,01.'}
        </KnsBanner>
      )}
      {done ? (
        <>
          <KnsBanner tone="success">Richtig.</KnsBanner>
          <Next
            onClick={() => {
              setTask(gridTask(newRng(), level));
              setCount(0);
              setState('open');
            }}
          />
        </>
      ) : (
        <KnsButton
          variant="primary"
          onClick={() => {
            if (count !== task.cells) return setState('wrong');
            setState('done');
            onSolved();
          }}
        >
          Prüfen
        </KnsButton>
      )}
    </KnsSection>
  );
}

/* ---------- 2. Anteil ablesen und 3. Umwandeln ---------- */

function Series({ make }: { make: (round: number, next: () => void) => ReactNode }) {
  const [round, setRound] = useState(0);
  return <div key={round}>{make(round, () => setRound(round + 1))}</div>;
}

function ReadTask({ level, onSolved, next }: Props & { next: () => void }) {
  const [task] = useState(() => figureTask(newRng(), level));
  const [done, setDone] = useState(false);
  const count = task.filled.filter(Boolean).length;
  return (
    <KnsSection title="Welcher Anteil ist gefärbt?" hint={level === 'leicht' ? 'Wähle in jeder Zeile die passende Zahl.' : 'Gib alle drei Darstellungen ein. Den Bruch vollständig gekürzt.'}>
      <div className="kns-proz-figure" role="img" aria-label={`Figur aus ${task.parts} gleichen Teilen, ${count} davon gefärbt`} style={{ gridTemplateColumns: `repeat(${FIGURE_COLUMNS[task.parts]}, 1fr)`, width: `min(100%, ${FIGURE_COLUMNS[task.parts]! * 2.5}rem)` }}>
        {task.filled.map((on, i) => (
          <span key={i} className={on ? 'kns-proz-cell kns-proz-cell-on' : 'kns-proz-cell'} />
        ))}
      </div>
      <Fields
        value={task.value}
        forms={FORMS}
        level={level}
        onDone={() => {
          setDone(true);
          onSolved();
        }}
      />
      {done && (
        <>
          <KnsBanner tone="success">
            Richtig: {count} von {task.parts} = {fracText(task.value)} = {decimalText(task.value)} = {percentText(task.value)}
          </KnsBanner>
          <Next onClick={next} />
        </>
      )}
    </KnsSection>
  );
}

/** Schriftliche Division Schritt für Schritt, bis ein Rest wiederkommt. */
function PeriodSteps({ value, onDone }: { value: Frac; onDone: () => void }) {
  const division = divide(value.n, value.d);
  const [shown, setShown] = useState(0);
  const all = shown >= division.digits.length;
  const back = division.rests[division.repeat!]!;
  const period = division.digits.slice(division.repeat!).join('');
  return (
    <div className="kns-proz-period">
      <p>
        <strong>Periode entdecken:</strong> Rechne {value.n} : {value.d} schriftlich. Achte auf die Reste.
      </p>
      <ol className="kns-proz-steps">
        {division.rests.slice(0, shown).map((rest, i) => (
          <li key={i}>
            Rest {rest} → {rest}0 : {value.d} = {division.digits[i]} Rest {(rest * 10) % value.d}
          </li>
        ))}
      </ol>
      <p className="kns-proz-target" aria-live="polite">
        {division.whole},{division.digits.slice(0, shown).join('')}…
      </p>
      {all ? (
        <>
          <KnsBanner>
            Der Rest {back} kommt wieder. Von da an {period.length === 1 ? `wiederholt sich die Ziffer ${period}` : `wiederholen sich die Ziffern ${period}`} für immer: Das ist die Periode. Im Heft bekommt sie einen Strich darüber, hier setzt du sie in Klammern.
          </KnsBanner>
          <KnsButton variant="primary" onClick={onDone}>
            Jetzt selbst aufschreiben
          </KnsButton>
        </>
      ) : (
        <KnsButton variant="primary" onClick={() => setShown(shown + 1)}>
          Nächste Stelle
        </KnsButton>
      )}
    </div>
  );
}

function ConvertTask({ level, onSolved, next }: Props & { next: () => void }) {
  const [task] = useState(() => convertTask(newRng(), level));
  const [explored, setExplored] = useState(!task.periodic);
  const [done, setDone] = useState(false);
  return (
    <KnsSection title="Wandle um" hint={level === 'leicht' ? 'Erweitere auf Hundertstel, dann siehst du Dezimalzahl und Prozent.' : 'Erweitern, kürzen oder teilen. Den Bruch vollständig gekürzt angeben.'}>
      <p className="kns-proz-target">
        {FORM_LABELS[task.given]}: <Value value={task.value} form={task.given} />
      </p>
      {explored ? (
        <Fields
          value={task.value}
          forms={FORMS.filter((f) => f !== task.given)}
          given={task.given}
          level={level}
          onDone={() => {
            setDone(true);
            onSolved();
          }}
        />
      ) : (
        <PeriodSteps value={task.value} onDone={() => setExplored(true)} />
      )}
      {done && (
        <>
          <KnsBanner tone="success">
            Richtig: {fracText(task.value)} = {decimalText(task.value)} = {percentText(task.value)}
          </KnsBanner>
          <Next onClick={next} />
        </>
      )}
    </KnsSection>
  );
}

/* ---------- 4. Vergleichen ---------- */

function Pie({ slices }: { slices: Slice[] }) {
  let start = 0;
  const point = (percent: number, r: number) => {
    const a = (percent / 100) * 2 * Math.PI - Math.PI / 2;
    return `${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`;
  };
  return (
    <div className="kns-proz-pie">
      <svg viewBox="-52 -52 104 104" role="img" aria-label={`Kreisdiagramm mit ${slices.map((s) => s.name).join(', ')}`}>
        {slices.map((s, i) => {
          const from = start;
          start += s.percent;
          return <path key={s.name} className={`kns-proz-slice${i}`} d={`M0 0L${point(from, 50)}A50 50 0 ${s.percent > 50 ? 1 : 0} 1 ${point(start, 50)}Z`} />;
        })}
        {/* Hilfsstriche alle 5 %, damit man ablesen statt schätzen kann. */}
        {Array.from({ length: 20 }, (_, i) => (
          <path key={i} className="kns-proz-tick" d={`M${point(i * 5, 45)}L${point(i * 5, 50)}`} />
        ))}
      </svg>
      <ul>
        {slices.map((s, i) => (
          <li key={s.name}>
            <span className={`kns-proz-dot kns-proz-slice${i}`} aria-hidden="true" />
            {s.name}
          </li>
        ))}
      </ul>
    </div>
  );
}

function CompareView({ level, onSolved }: Props) {
  const make = (i: number) => compareTask(newRng(), level, COMPARE_KINDS[i % COMPARE_KINDS.length]!);
  const [round, setRound] = useState(0);
  const [task, setTask] = useState(() => make(0));
  const [wrong, setWrong] = useState<number[]>([]);
  const [done, setDone] = useState(false);
  const help = {
    anteile: 'Bringe beide auf Prozent (Nenner 100), dann vergleiche.',
    rabatt: 'Rechne den Prozentrabatt in Euro um: erst 10 % oder 1 % ausrechnen.',
    kreis: 'Ein Strich am Rand sind 5 %. Der ganze Kreis sind 100 %.',
  }[task.kind];
  return (
    <KnsSection title={task.question} hint={task.kind === 'kreis' ? 'Ein Strich am Rand sind 5 %.' : undefined}>
      {task.kind === 'kreis' && <Pie slices={task.slices} />}
      <div className="kns-proz-actions" role="group" aria-label="Antwort">
        {task.options.map((o, i) => (
          <KnsButton
            key={o}
            variant={done && i === task.right ? 'primary' : 'secondary'}
            disabled={done || wrong.includes(i)}
            onClick={() => {
              if (done) return;
              if (i !== task.right) return setWrong([...wrong, i]);
              setDone(true);
              onSolved();
            }}
          >
            {o}
          </KnsButton>
        ))}
      </div>
      {!done && wrong.length > 0 && <KnsBanner tone="warning">Noch nicht. {help}</KnsBanner>}
      {done && (
        <>
          <KnsBanner tone="success">Richtig. {task.explain}</KnsBanner>
          <Next
            onClick={() => {
              setTask(make(round + 1));
              setRound(round + 1);
              setWrong([]);
              setDone(false);
            }}
          />
        </>
      )}
    </KnsSection>
  );
}

/* ---------- 5. Paare und 6. Quartett ---------- */

function CardFace({ card }: { card: Card }) {
  if (card.form !== 'bild') return <Value value={card.value} form={card.form} />;
  const cells = (card.value.n * 100) / card.value.d;
  return (
    <svg className="kns-proz-mini" viewBox="0 0 100 100" role="img" aria-label={`Bild: ${cells} von 100 Kästchen gefärbt`}>
      {Array.from({ length: 100 }, (_, i) => (
        // Spaltenweise gefärbt: Halbe und Viertel sieht man so auf einen Blick.
        <rect key={i} x={Math.floor(i / 10) * 10} y={(i % 10) * 10} width={10} height={10} className={i < cells ? 'kns-proz-mini-on' : undefined} />
      ))}
    </svg>
  );
}

function MemoryView({ level, onSolved }: Props) {
  const [cards, setCards] = useState(() => memoryDeck(newRng(), level));
  const [open, setOpen] = useState<number[]>([]);
  const [found, setFound] = useState<number[]>([]);
  const miss = open.length === 2;
  const done = found.length === cards.length;
  const flip = (id: number) => {
    if (found.includes(id) || (!miss && open.includes(id))) return;
    if (miss || open.length === 0) return setOpen([id]);
    const [a, b] = [cards.find((c) => c.id === open[0])!, cards.find((c) => c.id === id)!];
    if (!same(a.value, b.value)) return setOpen([a.id, id]);
    const next = [...found, a.id, id];
    setFound(next);
    setOpen([]);
    if (next.length === cards.length) onSolved();
  };
  return (
    <KnsSection title="Finde die Paare" hint="Zwei Karten gehören zusammen, wenn sie denselben Anteil zeigen.">
      <div className="kns-proz-cards">
        {cards.map((card, i) => {
          const visible = open.includes(card.id) || found.includes(card.id);
          return (
            <button key={card.id} type="button" className={`kns-proz-card${visible ? '' : ' kns-proz-card-back'}${found.includes(card.id) ? ' kns-proz-card-found' : ''}`} aria-label={visible ? undefined : `Verdeckte Karte ${i + 1}`} onClick={() => flip(card.id)}>
              {visible ? <CardFace card={card} /> : '?'}
            </button>
          );
        })}
      </div>
      {miss && <KnsBanner tone="warning">Kein Paar. Rechne beide in Prozent um und vergleiche. Dann tippe die nächste Karte an.</KnsBanner>}
      {done && (
        <>
          <KnsBanner tone="success">Alle Paare gefunden!</KnsBanner>
          <Next
            label="Nächste Runde"
            onClick={() => {
              setCards(memoryDeck(newRng(), level));
              setFound([]);
              setOpen([]);
            }}
          />
        </>
      )}
    </KnsSection>
  );
}

const HAND_START = 6;

function QuartetView({ level, onSolved }: Props) {
  const deal = () => {
    const deck = quartetDeck(newRng(), level);
    return { hand: deck.slice(0, HAND_START), pile: deck.slice(HAND_START) };
  };
  const [{ hand, pile }, setTable] = useState(deal);
  const [picked, setPicked] = useState<number[]>([]);
  const [sets, setSets] = useState<Frac[]>([]);
  const [hint, setHint] = useState<string | null>(null);
  const total = (hand.length + pile.length) / 4 + sets.length;
  const done = hand.length + pile.length === 0;
  const toggle = (id: number) => {
    setHint(null);
    if (picked.includes(id)) return setPicked(picked.filter((p) => p !== id));
    if (picked.length >= 4) return setHint('Du hast schon vier Karten gewählt. Tippe erst eine davon an, um sie wegzulegen.');
    const next = [...picked, id];
    setPicked(next);
    if (next.length < 4) return;
    const chosen = hand.filter((c) => next.includes(c.id));
    if (!isQuartet(chosen)) {
      const most = Math.max(...chosen.map((c) => chosen.filter((o) => same(o.value, c.value)).length));
      return setHint(most === 3 ? 'Drei passen, eine Karte nicht. Rechne alle in Prozent um.' : 'Das ist noch kein Quartett: Alle vier müssen denselben Anteil zeigen.');
    }
    setSets([...sets, chosen[0]!.value]);
    setTable({ hand: hand.filter((c) => !next.includes(c.id)), pile });
    setPicked([]);
    onSolved();
  };
  return (
    <KnsSection title="Quartett" hint="Sammle Bruch, Bild, Dezimalzahl und Prozent zum selben Wert. Tippe vier Karten an. Fehlt eine, ziehe vom Stapel.">
      <p className="kns-proz-label" role="status">
        Quartette: {sets.length} von {total} · Im Stapel: {pile.length}
        {sets.length > 0 && ` · Abgelegt: ${sets.map(percentText).join(', ')}`}
      </p>
      <div className="kns-proz-cards">
        {hand.map((card) => (
          <button key={card.id} type="button" className={`kns-proz-card${picked.includes(card.id) ? ' kns-proz-card-picked' : ''}`} aria-pressed={picked.includes(card.id)} onClick={() => toggle(card.id)}>
            <CardFace card={card} />
          </button>
        ))}
      </div>
      {hint && <KnsBanner tone="warning">{hint}</KnsBanner>}
      {done ? (
        <>
          <KnsBanner tone="success">Alle Quartette gesammelt!</KnsBanner>
          <Next
            label="Nächste Runde"
            onClick={() => {
              setTable(deal());
              setSets([]);
              setPicked([]);
            }}
          />
        </>
      ) : (
        <KnsButton
          disabled={pile.length === 0}
          onClick={() => {
            setTable({ hand: [...hand, pile[0]!], pile: pile.slice(1) });
            setHint(null);
            if (picked.length === 4) setPicked([]);
          }}
        >
          Karte ziehen
        </KnsButton>
      )}
    </KnsSection>
  );
}

export const PROZENT_MODULES: LearnModule[] = [
  {
    id: 'prozent-hunderterfeld',
    chapter: 'Prozente',
    title: 'Hunderterfeld färben',
    text: 'Bruch, Dezimalzahl und Prozent als gefärbte Fläche.',
    goal: 5,
    intro: <p className="kns-proz-intro">1 % ist ein Hundertstel: 1/100 = 0,01.</p>,
    render: (level, done) => <GridTaskView level={level} onSolved={done} />,
  },
  {
    id: 'prozent-ablesen',
    chapter: 'Prozente',
    title: 'Anteil ablesen',
    text: 'Gefärbte Figuren als Bruch, Dezimalzahl und Prozent angeben.',
    goal: 5,
    intro: <p className="kns-proz-intro">Anteil = gefärbte Teile durch alle Teile.</p>,
    render: (level, done) => <Series make={(_, next) => <ReadTask level={level} onSolved={done} next={next} />} />,
  },
  {
    id: 'prozent-umwandeln',
    chapter: 'Prozente',
    title: 'Umwandeln',
    text: 'Bruch, Dezimalzahl und Prozent ineinander umrechnen, auch mit Periode.',
    goal: 6,
    intro: <p className="kns-proz-intro">Auf den Nenner 100 erweitern oder Zähler durch Nenner teilen.</p>,
    render: (level, done) => <Series make={(_, next) => <ConvertTask level={level} onSolved={done} next={next} />} />,
  },
  {
    id: 'prozent-vergleichen',
    chapter: 'Prozente',
    title: 'Anteile vergleichen',
    text: 'Trefferquoten, Rabatte und Kreisdiagramme.',
    goal: 6,
    intro: <p className="kns-proz-intro">Anteile vergleicht man am besten in Prozent.</p>,
    render: (level, done) => <CompareView level={level} onSolved={done} />,
  },
  { id: 'prozent-paare', chapter: 'Prozente', title: 'Paare finden', text: 'Gleiche Anteile in verschiedenen Darstellungen aufdecken.', goal: 2, render: (level, done) => <MemoryView level={level} onSolved={done} /> },
  { id: 'prozent-quartett', chapter: 'Prozente', title: 'Anteile-Quartett', text: 'Vier Darstellungen desselben Werts sammeln.', goal: 3, render: (level, done) => <QuartetView level={level} onSolved={done} /> },
];
