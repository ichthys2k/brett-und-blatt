import { randomSeed, Rng, type NetRect } from '@brett-und-blatt/engine';
import { KnsBanner, KnsButton, KnsSection } from '@brett-und-blatt/ui';
import { useState, type CSSProperties } from 'react';
import { boardFor } from '../../lib/faltAufgaben';
import {
  CORNERS,
  letterTask,
  LETTERS,
  matchTask,
  netPoints,
  pipTask,
  PLACE_NAMES,
  placeTask,
  tipTask,
  type CubeView,
  type FaceCorner,
  type Letter,
  type Pattern,
  type Place,
} from '../../lib/wuerfelAufgaben';
import { FaltBoard, type BoardPiece } from './FaltBoard';
import { Fold3D } from './Fold3D';
import type { TaskProps } from './FaltAufgaben';

/*
 * Aufgaben rund um den Würfel: Was liegt nach dem Falten wo? Jede Lösung wird gerechnet (`lib/wuerfelAufgaben`).
 */

const newRng = () => Rng.fromSeed(randomSeed());

function useTask<T>(make: () => T) {
  const [state, setState] = useState(() => ({ task: make(), round: 0 }));
  return [state.task, state.round, () => setState((s) => ({ task: make(), round: s.round + 1 }))] as const;
}

/* ---------- Würfel zuordnen ---------- */

const PAINT: Record<Pattern, { fill: string; sign?: 'dot' | 'cross'; name: string }> = {
  orange: { fill: '#f4a94a', name: 'orange' },
  gruen: { fill: '#8fcf8a', name: 'grün' },
  blau: { fill: '#8fc3e9', name: 'blau' },
  punkt: { fill: '#f6e2b8', sign: 'dot', name: 'Punkt' },
  kreuz: { fill: '#f6e2b8', sign: 'cross', name: 'Kreuz' },
  weiss: { fill: '#ffffff', name: 'weiß' },
};

/** Muster in einem Quadrat 0..10; alle sehen auch gedreht gleich aus. */
function Tile({ pattern }: { pattern: Pattern }) {
  const p = PAINT[pattern];
  return (
    <>
      <rect width={10} height={10} fill={p.fill} stroke="#4b3a22" strokeWidth={0.35} />
      {p.sign === 'dot' && <circle cx={5} cy={5} r={2.4} fill="#2b2117" />}
      {p.sign === 'cross' && <path d="M1.5 1.5 8.5 8.5M8.5 1.5 1.5 8.5" stroke="#2b2117" strokeWidth={1.1} />}
    </>
  );
}

function CubePicture({ view }: { view: CubeView }) {
  return (
    <svg className="kns-falt-cube" viewBox="-0.5 -0.5 16 16" role="img" aria-label={`Würfel: oben ${PAINT[view.top].name}, vorne ${PAINT[view.front].name}, rechts ${PAINT[view.right].name}`}>
      <g transform="matrix(1 0 -0.5 0.5 5 0)">
        <Tile pattern={view.top} />
      </g>
      <g transform="translate(0 5)">
        <Tile pattern={view.front} />
      </g>
      <g transform="matrix(0.5 -0.5 0 1 10 5)">
        <Tile pattern={view.right} />
      </g>
    </svg>
  );
}

function PaintedNet({ faces, paint }: { faces: readonly NetRect[]; paint: readonly Pattern[] }) {
  const view = boardFor(faces);
  return (
    <svg className="kns-falt-net" viewBox={`-0.5 -0.5 ${view.cols * 10 + 1} ${view.rows * 10 + 1}`} role="img" aria-label="Würfelnetz mit Mustern">
      {view.faces.map((f, i) => (
        <g key={i} transform={`translate(${f.x * 10} ${f.y * 10})`}>
          <Tile pattern={paint[i]!} />
        </g>
      ))}
    </svg>
  );
}

export function CubeMatchTask({ level, onSolved }: TaskProps) {
  const [task, round, next] = useTask(() => matchTask(newRng(), level));
  const [chosen, setChosen] = useState<number[]>([]);
  const [checked, setChecked] = useState(false);
  const ok = task.fits.every((fit, i) => fit === chosen.includes(i));
  return (
    <KnsSection title="Welcher Würfel passt?" hint="Die bedruckte Seite zeigt nach außen. Tippe jeden Würfel an, der aus diesem Netz entstehen kann.">
      <PaintedNet faces={task.faces} paint={task.paint} />
      <div className="kns-falt-options">
        {task.options.map((view, i) => (
          <div key={i} className="kns-falt-option">
            <CubePicture view={view} />
            <KnsButton
              variant={chosen.includes(i) ? 'primary' : 'secondary'}
              aria-pressed={chosen.includes(i)}
              disabled={checked}
              onClick={() => setChosen((now) => (now.includes(i) ? now.filter((k) => k !== i) : [...now, i]))}
            >
              {checked ? `${'ABCD'[i]} ${task.fits[i] ? 'passt' : 'passt nicht'}` : `Würfel ${'ABCD'[i]}`}
            </KnsButton>
          </div>
        ))}
      </div>
      {!checked ? (
        <KnsButton
          variant="primary"
          disabled={!chosen.length}
          onClick={() => {
            setChecked(true);
            if (ok) onSolved('match', []);
          }}
        >
          Prüfen
        </KnsButton>
      ) : (
        <>
          <KnsBanner tone={ok ? 'success' : 'warning'}>{ok ? 'Richtig.' : 'Noch nicht. Falte das Netz und vergleiche, was nebeneinander liegt.'}</KnsBanner>
          <Fold3D
            key={round}
            faces={task.faces}
            outward
            mark={(i) => (
              <svg viewBox="0 0 10 10" width="100%" height="100%">
                <Tile pattern={task.paint[i]!} />
              </svg>
            )}
          />
          <KnsButton
            onClick={() => {
              next();
              setChosen([]);
              setChecked(false);
            }}
          >
            Neue Aufgabe
          </KnsButton>
        </>
      )}
    </KnsSection>
  );
}

/* ---------- Augenzahlen ---------- */

const PIP_SPOTS: Record<number, [number, number][]> = {
  1: [[5, 5]],
  2: [[2.5, 2.5], [7.5, 7.5]],
  3: [[2.5, 2.5], [5, 5], [7.5, 7.5]],
  4: [[2.5, 2.5], [7.5, 2.5], [2.5, 7.5], [7.5, 7.5]],
  5: [[2.5, 2.5], [7.5, 2.5], [5, 5], [2.5, 7.5], [7.5, 7.5]],
  6: [[2.5, 2.2], [7.5, 2.2], [2.5, 5], [7.5, 5], [2.5, 7.8], [7.5, 7.8]],
};

const Pips = ({ value }: { value: number }) => (
  <svg viewBox="0 0 10 10" width="80%" height="80%" aria-hidden="true">
    {PIP_SPOTS[value]?.map(([x, y]) => <circle key={`${x},${y}`} cx={x} cy={y} r={0.95} fill="#2b2117" />)}
  </svg>
);

export function PipTask({ level, onSolved }: TaskProps) {
  const [task, , next] = useTask(() => pipTask(newRng(), level));
  const [filled, setFilled] = useState<Record<number, number>>({});
  const [picked, setPicked] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const view = boardFor(task.faces);
  const complete = task.hidden.every((i) => filled[i]);
  const ok = task.hidden.every((i) => filled[i] === task.pips[i]);
  const active = picked ?? task.hidden.find((i) => !filled[i]) ?? null;
  const pieces: BoardPiece[] = view.faces.map((rect, i) => {
    const open = task.hidden.includes(i);
    const value = open ? filled[i] : task.pips[i];
    return {
      rect,
      tone: open ? (checked ? (filled[i] === task.pips[i] ? 'picked' : 'marked') : i === active ? 'marked' : 'picked') : 'face',
      label: value ? `Fläche mit ${value} Augen` : 'Leere Fläche',
      text: value ? <Pips value={value} /> : '?',
      ...(open && !checked ? { onClick: () => setPicked(i) } : {}),
    };
  });
  return (
    <KnsSection title="Augenzahlen" hint="Beim Spielwürfel haben gegenüberliegende Seiten zusammen immer 7 Augen. Fülle die leeren Flächen.">
      <FaltBoard cols={view.cols} rows={view.rows} pieces={pieces} label="Würfelnetz" />
      {!checked ? (
        <>
          <div className="kns-falt-actions" role="group" aria-label="Augenzahl">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <KnsButton
                key={n}
                disabled={active === null}
                onClick={() => {
                  if (active === null) return;
                  setFilled((now) => ({ ...now, [active]: n }));
                  setPicked(null);
                }}
              >
                {n}
              </KnsButton>
            ))}
          </div>
          <KnsButton
            variant="primary"
            disabled={!complete}
            onClick={() => {
              setChecked(true);
              if (ok) onSolved('pips', []);
            }}
          >
            Prüfen
          </KnsButton>
        </>
      ) : (
        <>
          <KnsBanner tone={ok ? 'success' : 'warning'}>{ok ? 'Richtig. Jedes Paar ergibt 7.' : 'Noch nicht. Gegenüber liegen Flächen, die im Netz nie an einer Kante zusammenstoßen.'}</KnsBanner>
          <Fold3D
            faces={task.faces}
            outward
            mark={(i) => (
              <div className="kns-falt-die">
                <Pips value={task.pips[i]!} />
              </div>
            )}
          />
          <KnsButton
            onClick={() => {
              next();
              setFilled({});
              setPicked(null);
              setChecked(false);
            }}
          >
            Neue Aufgabe
          </KnsButton>
        </>
      )}
    </KnsSection>
  );
}

/* ---------- Lage der Flächen ---------- */

const PLACE_CHOICES: readonly Place[] = ['o', 'v', 'h', 'l', 'r'];

export function PlaceTask({ onSolved }: TaskProps) {
  const [task, , next] = useTask(() => placeTask(newRng()));
  const [filled, setFilled] = useState<Record<number, Place>>({});
  const [picked, setPicked] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const view = boardFor(task.faces);
  const open = task.faces.map((_, i) => i).slice(1);
  const complete = open.every((i) => filled[i]);
  const ok = open.every((i) => filled[i] === task.places[i]);
  const active = picked ?? open.find((i) => !filled[i]) ?? null;
  const pieces: BoardPiece[] = view.faces.map((rect, i) => {
    const value = i === 0 ? 'u' : filled[i];
    return {
      rect,
      tone: i === 0 ? 'face' : checked ? (filled[i] === task.places[i] ? 'picked' : 'marked') : i === active ? 'marked' : 'picked',
      label: value ? `Fläche ${PLACE_NAMES[value]}` : 'Fläche ohne Angabe',
      text: value ?? '?',
      ...(i > 0 && !checked ? { onClick: () => setPicked(i) } : {}),
    };
  });
  return (
    <KnsSection title="Wo liegt die Fläche?" hint="Die Fläche „u“ klebt unten auf dem Tisch, die anderen klappst du hoch. Im Netz unten ist vorne.">
      <FaltBoard cols={view.cols} rows={view.rows} pieces={pieces} label="Würfelnetz" />
      {!checked ? (
        <>
          <div className="kns-falt-actions" role="group" aria-label="Lage">
            {PLACE_CHOICES.map((p) => (
              <KnsButton
                key={p}
                disabled={active === null}
                onClick={() => {
                  if (active === null) return;
                  setFilled((now) => ({ ...now, [active]: p }));
                  setPicked(null);
                }}
              >
                {PLACE_NAMES[p]}
              </KnsButton>
            ))}
          </div>
          <KnsButton
            variant="primary"
            disabled={!complete}
            onClick={() => {
              setChecked(true);
              if (ok) onSolved('place', []);
            }}
          >
            Prüfen
          </KnsButton>
        </>
      ) : (
        <>
          <KnsBanner tone={ok ? 'success' : 'warning'}>{ok ? 'Richtig.' : 'Noch nicht. Falte das Netz und sieh nach, wohin die roten Flächen klappen.'}</KnsBanner>
          <Fold3D faces={task.faces} mark={(i) => <div className="kns-falt-die">{task.places[i]}</div>} />
          <KnsButton
            onClick={() => {
              next();
              setFilled({});
              setPicked(null);
              setChecked(false);
            }}
          >
            Neue Aufgabe
          </KnsButton>
        </>
      )}
    </KnsSection>
  );
}

/* ---------- Ecken beschriften ---------- */

const LABEL_AT: Record<Letter, [number, number]> = { A: [-12, 11], B: [3, 11], C: [6, 6], D: [4, -5], E: [-13, 3], F: [3, 13], G: [6, 2], H: [-13, 1] };

/** Würfel mit den Buchstaben an den Ecken, zum Nachsehen. */
function LetterCube() {
  const at: Record<Letter, [number, number]> = { A: [20, 110], B: [100, 110], C: [130, 80], D: [50, 80], E: [20, 40], F: [100, 40], G: [130, 10], H: [50, 10] };
  const line = (a: Letter, b: Letter) => <line key={a + b} x1={at[a][0]} y1={at[a][1]} x2={at[b][0]} y2={at[b][1]} strokeDasharray={a === 'D' || b === 'D' ? '5 4' : undefined} />;
  const edges: [Letter, Letter][] = [['A', 'B'], ['B', 'C'], ['C', 'D'], ['D', 'A'], ['E', 'F'], ['F', 'G'], ['G', 'H'], ['H', 'E'], ['A', 'E'], ['B', 'F'], ['C', 'G'], ['D', 'H']];
  return (
    <svg className="kns-falt-letter-cube" viewBox="0 -2 150 126" role="img" aria-label="Würfel: unten vorne links A, dann B, C, D gegen den Uhrzeigersinn; E, F, G, H darüber">
      <g stroke="currentColor" strokeWidth={1.6}>
        {edges.map(([a, b]) => line(a, b))}
      </g>
      <g fill="currentColor" fontSize={13} fontWeight={700}>
        {LETTERS.map((l) => (
          <text key={l} x={at[l][0] + LABEL_AT[l][0]} y={at[l][1] + LABEL_AT[l][1]}>
            {l}
          </text>
        ))}
      </g>
    </svg>
  );
}

export function LetterTask({ level, onSolved }: TaskProps) {
  const [task, , next] = useTask(() => letterTask(newRng(), level));
  const [filled, setFilled] = useState<Record<number, Letter>>({});
  const [picked, setPicked] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const view = boardFor(task.faces);
  const shift = { x: view.faces[0]!.x - task.faces[0]!.x, y: view.faces[0]!.y - task.faces[0]!.y };
  const complete = task.asked.every((i) => filled[i]);
  const ok = task.asked.every((i) => filled[i] === task.points[i]!.letter);
  const active = picked ?? task.asked.find((i) => !filled[i]) ?? null;
  const points = netPoints(task.faces);
  return (
    <KnsSection title="Ecken beschriften" hint="Die Fläche mit A, B und E ist vorne, die anderen klappen nach hinten. Welche Ecke des Würfels liegt an den Punkten mit „?“">
      <LetterCube />
      <div className="kns-falt-points" style={{ '--falt-cols': view.cols + 1, '--falt-rows': view.rows + 1 } as CSSProperties}>
        <div style={{ position: 'absolute', left: `${50 / (view.cols + 1)}%`, top: `${50 / (view.rows + 1)}%`, width: `${(view.cols / (view.cols + 1)) * 100}%`, height: `${(view.rows / (view.rows + 1)) * 100}%` }}>
          {view.faces.map((f, i) => (
            <div key={i} className="kns-falt-piece" style={{ left: `${(f.x / view.cols) * 100}%`, top: `${(f.y / view.rows) * 100}%`, width: `${100 / view.cols}%`, height: `${100 / view.rows}%` }} />
          ))}
          {[...task.given, ...task.asked].map((i) => {
            const p = points[i]!;
            const asked = task.asked.includes(i);
            const text = asked ? (filled[i] ?? '?') : p.letter;
            const tone = !asked ? 'given' : checked ? (filled[i] === p.letter ? 'right' : 'wrong') : i === active ? 'active' : 'open';
            return (
              <button
                key={i}
                type="button"
                className={`kns-falt-point kns-falt-point-${tone}`}
                style={{ left: `${((p.x + shift.x) / view.cols) * 100}%`, top: `${((p.y + shift.y) / view.rows) * 100}%` }}
                disabled={!asked || checked}
                aria-label={`Punkt Spalte ${p.x + shift.x + 1}, Zeile ${p.y + shift.y + 1}: ${text}`}
                onClick={() => setPicked(i)}
              >
                {text}
              </button>
            );
          })}
        </div>
      </div>
      {!checked ? (
        <>
          <div className="kns-falt-actions" role="group" aria-label="Buchstabe">
            {LETTERS.map((l) => (
              <KnsButton
                key={l}
                disabled={active === null}
                onClick={() => {
                  if (active === null) return;
                  setFilled((now) => ({ ...now, [active]: l }));
                  setPicked(null);
                }}
              >
                {l}
              </KnsButton>
            ))}
          </div>
          <KnsButton
            variant="primary"
            disabled={!complete}
            onClick={() => {
              setChecked(true);
              if (ok) onSolved('letters', []);
            }}
          >
            Prüfen
          </KnsButton>
        </>
      ) : (
        <>
          <KnsBanner tone={ok ? 'success' : 'warning'}>{ok ? 'Richtig.' : 'Noch nicht. Die roten Punkte stimmen nicht: Überlege, welche Kanten beim Falten zusammenstoßen.'}</KnsBanner>
          <KnsButton
            onClick={() => {
              next();
              setFilled({});
              setPicked(null);
              setChecked(false);
            }}
          >
            Neue Aufgabe
          </KnsButton>
        </>
      )}
    </KnsSection>
  );
}

/* ---------- Ecke färben ---------- */

const CORNER_NAMES = ['links oben', 'rechts oben', 'rechts unten', 'links unten'];
const TRIANGLE = ['polygon(0 0, 100% 0, 0 100%)', 'polygon(0 0, 100% 0, 100% 100%)', 'polygon(100% 0, 100% 100%, 0 100%)', 'polygon(0 0, 100% 100%, 0 100%)'];

export function TipTask({ level, onSolved }: TaskProps) {
  const [task, , next] = useTask(() => tipTask(newRng()));
  // Leicht ist ein Dreieck schon eingefärbt, schwer keines: Dann zählt jede der acht Ecken.
  const fixed: FaceCorner[] = level === 'leicht' ? [task.given] : [];
  const [marked, setMarked] = useState<FaceCorner[]>([]);
  const [checked, setChecked] = useState(false);
  const view = boardFor(task.faces);
  const all = [...fixed, ...marked];
  const first = Number(task.given.split(':')[0]);
  const ok = all.length === 3 && all.every((c) => task.wanted.includes(c));
  return (
    <KnsSection
      title="Ecke färben"
      hint={
        level === 'leicht'
          ? 'Eine Ecke des Würfels ist angemalt. Ein Dreieck siehst du schon. Färbe die beiden anderen.'
          : `An der Ecke, die zur Fläche mit dem Stern ${CORNER_NAMES[Number(task.given.split(':')[1])]} gehört, ist der Würfel angemalt. Färbe alle drei Dreiecke.`
      }
    >
      <div className="kns-falt-board" role="group" aria-label="Würfelnetz" style={{ '--falt-cols': view.cols, '--falt-rows': view.rows } as CSSProperties}>
        {view.faces.map((f, i) => (
          <div key={i} className="kns-falt-piece" style={{ left: `${(f.x / view.cols) * 100}%`, top: `${(f.y / view.rows) * 100}%`, width: `${100 / view.cols}%`, height: `${100 / view.rows}%` }}>
            {level === 'schwer' && i === first ? '★' : null}
            {CORNERS.map(([x, y], c) => {
              const id: FaceCorner = `${i}:${c}`;
              const on = all.includes(id);
              const tone = !on ? '' : !checked ? ' kns-falt-tip-on' : task.wanted.includes(id) ? ' kns-falt-tip-on' : ' kns-falt-tip-wrong';
              return (
                <button
                  key={c}
                  type="button"
                  className={`kns-falt-tip${tone}${checked && !on && task.wanted.includes(id) ? ' kns-falt-tip-missed' : ''}`}
                  style={{ left: x ? '50%' : 0, top: y ? '50%' : 0, clipPath: TRIANGLE[c] }}
                  disabled={checked || fixed.includes(id)}
                  aria-pressed={on}
                  aria-label={`Fläche ${i + 1}, Ecke ${CORNER_NAMES[c]}`}
                  onClick={() => setMarked((now) => (now.includes(id) ? now.filter((k) => k !== id) : all.length < 3 ? [...now, id] : now))}
                />
              );
            })}
          </div>
        ))}
      </div>
      {!checked ? (
        <KnsButton
          variant="primary"
          disabled={all.length !== 3}
          onClick={() => {
            setChecked(true);
            if (ok) onSolved('tip', []);
          }}
        >
          Prüfen
        </KnsButton>
      ) : (
        <>
          <KnsBanner tone={ok ? 'success' : 'warning'}>{ok ? 'Richtig, diese drei Dreiecke bilden die Ecke.' : 'Noch nicht. Die fehlenden Dreiecke sind jetzt gestrichelt.'}</KnsBanner>
          <Fold3D
            faces={task.faces}
            outward
            mark={(i) => (
              <div className="kns-falt-die">
                {task.wanted
                  .filter((w) => w.startsWith(`${i}:`))
                  .map((w) => {
                    const c = Number(w.split(':')[1]);
                    return <span key={w} className="kns-falt-tip kns-falt-tip-on" style={{ left: CORNERS[c]![0] ? '50%' : 0, top: CORNERS[c]![1] ? '50%' : 0, clipPath: TRIANGLE[c] }} />;
                  })}
              </div>
            )}
          />
          <KnsButton
            onClick={() => {
              next();
              setMarked([]);
              setChecked(false);
            }}
          >
            Neue Aufgabe
          </KnsButton>
        </>
      )}
    </KnsSection>
  );
}
