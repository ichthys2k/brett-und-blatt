import { randomSeed, Rng } from '@brett-und-blatt/engine';
import { KnsBanner, KnsButton, KnsSection } from '@brett-und-blatt/ui';
import { useState, type CSSProperties } from 'react';
import { boardFor } from '../../lib/faltAufgaben';
import { diagonalEnds, EDGE_NAMES, edgeTask, EDGES, frames, LETTERS, lineTask, letterAt, type Edge, type Letter, type Slant } from '../../lib/wuerfelAufgaben';
import type { TaskProps } from './FaltAufgaben';
import { Fold3D } from './Fold3D';

/*
 * Aufgaben des grünen Wegs: Kanten des Quaders im Netz wiederfinden und Linien vom Würfel ins Netz übertragen.
 */

const newRng = () => Rng.fromSeed(randomSeed());

/** Ecken des Körpers im Schrägbild; `w`, `h`, `d` sind die Kanten nach rechts, oben und hinten. */
function corners(w: number, h: number, d: number): Record<Letter, [number, number]> {
  const u = 26;
  const back = d * u * 0.42;
  const front: [number, number][] = [
    [0, h * u],
    [w * u, h * u],
    [w * u, 0],
    [0, 0],
  ];
  const [a, b, f, e] = front as [[number, number], [number, number], [number, number], [number, number]];
  const behind = ([x, y]: [number, number]): [number, number] => [x + back, y - back];
  return { A: a, B: b, C: behind(b), D: behind(a), E: e, F: f, G: behind(f), H: behind(e) };
}

const BODY_EDGES: [Letter, Letter][] = EDGE_NAMES.map((e) => [EDGES[e][0] as Letter, EDGES[e][1] as Letter]);

function Body({ size, label, children }: { size: [number, number, number]; label: string; children?: (at: Record<Letter, [number, number]>) => React.ReactNode }) {
  const at = corners(...size);
  const xs = LETTERS.map((l) => at[l][0]);
  const ys = LETTERS.map((l) => at[l][1]);
  const pad = 22;
  const box = [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) - Math.min(...xs) + 2 * pad, Math.max(...ys) - Math.min(...ys) + 2 * pad];
  return (
    <svg className="kns-falt-body" viewBox={box.join(' ')} role="img" aria-label={label}>
      <g stroke="currentColor" strokeWidth={1.6}>
        {BODY_EDGES.map(([p, q]) => (
          <line key={p + q} x1={at[p][0]} y1={at[p][1]} x2={at[q][0]} y2={at[q][1]} strokeDasharray={p === 'D' || q === 'D' ? '5 4' : undefined} />
        ))}
      </g>
      {children?.(at)}
    </svg>
  );
}

/* ---------- Kanten beschriften ---------- */

type Point = [number, number];

function distance([x, y]: Point, [ax, ay]: Point, [bx, by]: Point): number {
  const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
  return Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay));
}

/** Platz für den Buchstaben neben seiner Kante, möglichst weit weg von den anderen Kanten. */
function edgeLabel(at: Record<Letter, Point>, edge: Edge): Point {
  const [p, q] = [at[EDGES[edge][0] as Letter], at[EDGES[edge][1] as Letter]];
  const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const normal: Point = [((q[1] - p[1]) / length) * 9, (-(q[0] - p[0]) / length) * 9];
  const spots = [0.5, 0.3, 0.7].flatMap((t) => [1, -1].map((side): Point => [p[0] + t * (q[0] - p[0]) + side * normal[0], p[1] + t * (q[1] - p[1]) + side * normal[1]]));
  const room = (spot: Point) => Math.min(...EDGE_NAMES.filter((e) => e !== edge).map((e) => distance(spot, at[EDGES[e][0] as Letter], at[EDGES[e][1] as Letter])));
  return spots.reduce((best, spot) => (room(spot) > room(best) + 0.5 ? spot : best));
}

export function EdgeTask({ level, onSolved }: TaskProps) {
  const make = () => edgeTask(newRng(), level);
  const [task, setTask] = useState(make);
  const [filled, setFilled] = useState<Record<number, Edge>>({});
  const [picked, setPicked] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const view = boardFor(task.faces);
  const complete = task.asked.every((i) => filled[i]);
  const ok = task.asked.every((i) => filled[i] === task.sides[i]!.edge);
  const active = picked ?? task.asked.find((i) => !filled[i]) ?? null;
  return (
    <KnsSection title="Kanten beschriften" hint="Die Fläche mit a und e ist vorne (a unten, e links), die anderen klappen nach hinten. Welche Kante des Quaders wird aus den Seiten mit „?“">
      <Body size={task.size} label="Quader mit den Kanten a bis l: unten a, b, c, d; senkrecht e, f, g, h; oben i, j, k, l">
        {(at) => (
          <g fill="currentColor" fontSize={14} fontWeight={700} textAnchor="middle">
            {EDGE_NAMES.map((e) => {
              const [x, y] = edgeLabel(at, e);
              return (
                <text key={e} x={x} y={y + 5}>
                  {e}
                </text>
              );
            })}
          </g>
        )}
      </Body>
      <div className="kns-falt-points" style={{ '--falt-cols': view.cols + 1, '--falt-rows': view.rows + 1 } as CSSProperties}>
        <div style={{ position: 'absolute', left: `${50 / (view.cols + 1)}%`, top: `${50 / (view.rows + 1)}%`, width: `${(view.cols / (view.cols + 1)) * 100}%`, height: `${(view.rows / (view.rows + 1)) * 100}%` }}>
          {view.faces.map((f, i) => (
            <div key={i} className="kns-falt-piece" style={{ left: `${(f.x / view.cols) * 100}%`, top: `${(f.y / view.rows) * 100}%`, width: `${(f.w / view.cols) * 100}%`, height: `${(f.h / view.rows) * 100}%` }} />
          ))}
          {[...task.given, ...task.asked].map((i) => {
            const s = task.sides[i]!;
            const x = s.x + view.faces[0]!.x - task.faces[0]!.x;
            const y = s.y + view.faces[0]!.y - task.faces[0]!.y;
            const asked = task.asked.includes(i);
            const text = asked ? (filled[i] ?? '?') : s.edge;
            const tone = !asked ? 'given' : checked ? (filled[i] === s.edge ? 'right' : 'wrong') : i === active ? 'active' : 'open';
            return (
              <button
                key={i}
                type="button"
                className={`kns-falt-point kns-falt-point-small kns-falt-point-${tone}`}
                style={{ left: `${(x / view.cols) * 100}%`, top: `${(y / view.rows) * 100}%` }}
                disabled={!asked || checked}
                aria-label={`Seite bei Spalte ${x}, Zeile ${y}: ${text}`}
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
          <div className="kns-falt-actions" role="group" aria-label="Kante">
            {EDGE_NAMES.map((e) => (
              <KnsButton
                key={e}
                disabled={active === null}
                onClick={() => {
                  if (active === null) return;
                  setFilled((now) => ({ ...now, [active]: e }));
                  setPicked(null);
                }}
              >
                {e}
              </KnsButton>
            ))}
          </div>
          <KnsButton
            variant="primary"
            disabled={!complete}
            onClick={() => {
              setChecked(true);
              if (ok) onSolved('edges', []);
            }}
          >
            Prüfen
          </KnsButton>
        </>
      ) : (
        <>
          <KnsBanner tone={ok ? 'success' : 'warning'}>{ok ? 'Richtig. Zwei Seiten, die beim Falten zusammenstoßen, haben denselben Buchstaben.' : 'Noch nicht. Die roten Seiten stimmen nicht: Gleich lange Seiten allein genügen nicht.'}</KnsBanner>
          <KnsButton
            onClick={() => {
              setTask(make());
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

/* ---------- Linien übertragen ---------- */

const SLANT_NAMES: Record<Slant, string> = { '/': 'Strich nach rechts oben', '\\': 'Strich nach rechts unten' };

const Diagonal = ({ slant, tone = 'line' }: { slant: Slant; tone?: 'line' | 'wrong' | 'missed' }) => (
  <svg className={`kns-falt-diagonal kns-falt-diagonal-${tone}`} viewBox="0 0 10 10" preserveAspectRatio="none" aria-hidden="true">
    {slant === '/' ? <line x1={0} y1={10} x2={10} y2={0} /> : <line x1={0} y1={0} x2={10} y2={10} />}
  </svg>
);

export function LineTask({ level, onSolved }: TaskProps) {
  const make = () => lineTask(newRng(), level);
  const [task, setTask] = useState(make);
  const [drawn, setDrawn] = useState<Record<number, Slant>>({});
  const [checked, setChecked] = useState(false);
  const [through, setThrough] = useState<boolean | null>(null);
  const view = boardFor(task.faces);
  const frame = frames(task.faces);
  const all = [0, 1, 2, 3, 4, 5];
  const ok = all.every((i) => drawn[i] === task.lines[i]);
  const cycle = (i: number) =>
    setDrawn((now) => {
      const next = { ...now };
      if (!next[i]) next[i] = '/';
      else if (next[i] === '/') next[i] = '\\';
      else delete next[i];
      return next;
    });
  const bottom = (at: Record<Letter, [number, number]>) => <polygon points={(['A', 'B', 'C', 'D'] as const).map((l) => at[l].join()).join(' ')} fill="#8fcf8a" opacity={0.55} />;
  return (
    <KnsSection
      title="Linien übertragen"
      hint="Übertrage die blauen Linien vom Würfel ins Netz. Die grüne Fläche ist unten, „vorne“ steht auf der Vorderfläche. Tippe eine Fläche an, bis der Strich passt."
    >
      <Body size={[4, 4, 4]} label={`Würfel mit Linien: ${Object.entries(task.lines).map(([i, s]) => diagonalEnds(frame[Number(i)]!, s).map(letterAt).join(' nach ')).join(', ')}`}>
        {(at) => (
          <>
            {bottom(at)}
            <g stroke="#1f5fb8" strokeWidth={3} strokeLinecap="round">
              {Object.entries(task.lines).map(([i, s]) => {
                const [p, q] = diagonalEnds(frame[Number(i)]!, s).map((v) => at[letterAt(v)]) as [[number, number], [number, number]];
                return <line key={i} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} />;
              })}
            </g>
            {through !== null && <line x1={at.A[0]} y1={at.A[1]} x2={at.G[0]} y2={at.G[1]} stroke="#c0392b" strokeWidth={3} strokeDasharray="7 5" />}
          </>
        )}
      </Body>
      <div className="kns-falt-board" role="group" aria-label="Würfelnetz" style={{ '--falt-cols': view.cols, '--falt-rows': view.rows } as CSSProperties}>
        {view.faces.map((f, i) => {
          const mine = drawn[i];
          const wanted = task.lines[i];
          return (
            <button
              key={i}
              type="button"
              className={`kns-falt-piece${i === task.bottom ? ' kns-falt-piece-bottom' : ''}`}
              style={{ left: `${(f.x / view.cols) * 100}%`, top: `${(f.y / view.rows) * 100}%`, width: `${100 / view.cols}%`, height: `${100 / view.rows}%` }}
              disabled={checked}
              aria-label={`${i === 0 ? 'Vorderfläche' : i === task.bottom ? 'Untere Fläche' : `Fläche ${i + 1}`}: ${mine ? SLANT_NAMES[mine] : 'kein Strich'}`}
              onClick={() => cycle(i)}
            >
              {i === 0 ? 'vorne' : null}
              {mine && <Diagonal slant={mine} tone={checked && mine !== wanted ? 'wrong' : 'line'} />}
              {checked && wanted && mine !== wanted && <Diagonal slant={wanted} tone="missed" />}
            </button>
          );
        })}
      </div>
      {!checked ? (
        <KnsButton
          variant="primary"
          disabled={!Object.keys(drawn).length}
          onClick={() => {
            setChecked(true);
            if (ok) onSolved('lines', []);
          }}
        >
          Prüfen
        </KnsButton>
      ) : (
        <>
          <KnsBanner tone={ok ? 'success' : 'warning'}>{ok ? 'Richtig, jede Linie liegt auf ihrer Fläche.' : 'Noch nicht. Rot ist falsch, gestrichelt fehlt. Falte das Netz und vergleiche.'}</KnsBanner>
          <Fold3D
            faces={task.faces}
            outward
            mark={(i) => (
              <div className={`kns-falt-die${i === task.bottom ? ' kns-falt-piece-bottom' : ''}`}>{task.lines[i] && <Diagonal slant={task.lines[i]!} />}</div>
            )}
          />
          <p className="kns-falt-count">Kannst du auch eine Linie von einer Ecke quer durch den Würfel zur gegenüberliegenden Ecke ins Netz zeichnen?</p>
          {through === null ? (
            <div className="kns-falt-actions">
              <KnsButton onClick={() => setThrough(true)}>Ja</KnsButton>
              <KnsButton onClick={() => setThrough(false)}>Nein</KnsButton>
            </div>
          ) : (
            <KnsBanner tone={through ? 'warning' : 'success'}>{through ? 'Nein, das geht nicht.' : 'Richtig.'} Das Netz besteht nur aus den Außenflächen. Die rote Linie läuft durch das Innere.</KnsBanner>
          )}
          <KnsButton
            onClick={() => {
              setTask(make());
              setDrawn({});
              setChecked(false);
              setThrough(null);
            }}
          >
            Neue Aufgabe
          </KnsButton>
        </>
      )}
    </KnsSection>
  );
}
