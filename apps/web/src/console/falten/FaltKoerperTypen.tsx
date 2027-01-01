import { randomSeed, Rng } from '@brett-und-blatt/engine';
import { KnsBanner, KnsButton, KnsSection } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { BODIES, bodyById, judgeNet, NET_BODIES, netOf, normal, type Body, type Fault, type Solid, type V3 } from '../../lib/koerper';
import type { Level } from '../../lib/faltAufgaben';
import { PolyFold } from './PolyFold';

/*
 * Prisma, Pyramide, Zylinder, Kegel und Kugel: entdecken, benennen, zählen, Netze falten und Drehkörper.
 */

export type BodyKind = 'body' | 'count' | 'net' | 'netcheck' | 'spin';

interface Props {
  level: Level;
  onSolved: (kind: BodyKind) => void;
}

const newRng = () => Rng.fromSeed(randomSeed());

function useTask<T>(make: () => T) {
  const [state, setState] = useState(() => ({ task: make(), round: 0 }));
  return [state.task, state.round, () => setState((s) => ({ task: make(), round: s.round + 1 }))] as const;
}

/* ---------- Schrägbild eines Körpers ---------- */

const VIEW: V3 = [0.35, 0.35, 1];
const project = ([x, y, z]: V3): [number, number] => [x - 0.35 * z, -y + 0.35 * z];

function Picture({ solid, smooth, label }: { solid: Solid; smooth: boolean; label: string }) {
  const visible = solid.faces.map((_, i) => normal(solid, i).reduce((s, v, k) => s + v * VIEW[k]!, 0) > 0);
  const edges = new Map<string, { a: number; b: number; faces: number[] }>();
  solid.faces.forEach((face, i) =>
    face.forEach((a, k) => {
      const b = face[(k + 1) % face.length]!;
      const key = `${Math.min(a, b)}-${Math.max(a, b)}`;
      const edge = edges.get(key) ?? { a, b, faces: [] };
      edge.faces.push(i);
      edges.set(key, edge);
    }),
  );
  const points = solid.points.map(project);
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const pad = 0.2;
  const box = [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) - Math.min(...xs) + 2 * pad, Math.max(...ys) - Math.min(...ys) + 2 * pad];
  return (
    <svg className="kns-falt-solid" viewBox={box.join(' ')} role="img" aria-label={label}>
      {[...edges.values()].map(({ a, b, faces }) => {
        const shown = faces.filter((f) => visible[f]).length;
        // Beim Zylinder und Kegel zählen im Mantel nur die Umrisslinien.
        if (smooth && faces.every((f) => !solid.bases.includes(f)) && shown !== 1) return null;
        return <line key={`${a}-${b}`} x1={points[a]![0]} y1={points[a]![1]} x2={points[b]![0]} y2={points[b]![1]} className={shown ? undefined : 'kns-falt-solid-hidden'} />;
      })}
    </svg>
  );
}

const isSmooth = (body: Body) => body.family === 'Zylinder' || body.family === 'Kegel';
const BodyPicture = ({ body }: { body: Body }) => <Picture solid={body.solid()} smooth={isSmooth(body)} label="Schrägbild eines Körpers" />;

/* ---------- Entdecken ---------- */

const EXPLORE = ['prisma3', 'prisma5', 'prisma6', 'pyramide3', 'pyramide4', 'pyramide6', 'zylinder', 'kegel'];

export function ExploreBodies() {
  const [id, setId] = useState(EXPLORE[0]!);
  const body = bodyById(id);
  return (
    <KnsSection title="Vom Netz zum Körper" hint="Überlege zuerst, welcher Körper entsteht. Dann schiebe den Regler.">
      <div className="kns-falt-actions kns-falt-tasks" role="group" aria-label="Körper">
        {EXPLORE.map((other) => (
          <KnsButton key={other} variant={other === id ? 'primary' : 'secondary'} onClick={() => setId(other)}>
            {bodyById(other).name}
          </KnsButton>
        ))}
      </div>
      <BodyPicture body={body} />
      <PolyFold key={id} solid={body.solid()} net={netOf(body)} />
    </KnsSection>
  );
}

/* ---------- Wahlaufgabe ---------- */

function Choices({ options, right, chosen, onChoose }: { options: readonly string[]; right: string; chosen: string | null; onChoose: (option: string) => void }) {
  return (
    <div className="kns-falt-actions" role="group" aria-label="Antwort">
      {options.map((o) => (
        <KnsButton key={o} variant={chosen !== null && o === right ? 'primary' : 'secondary'} disabled={chosen !== null && o !== chosen && o !== right} aria-pressed={o === chosen} onClick={() => chosen === null && onChoose(o)}>
          {o}
        </KnsButton>
      ))}
    </div>
  );
}

const Again = ({ onClick }: { onClick: () => void }) => (
  <KnsButton variant="primary" onClick={onClick}>
    Neue Aufgabe
  </KnsButton>
);

export function NameBody({ level, onSolved }: Props) {
  const [task, , next] = useTask(() => {
    const rng = newRng();
    const body = rng.pick(BODIES);
    const names = rng.shuffle(BODIES.filter((b) => b.id !== body.id)).slice(0, 3);
    return { body, options: level === 'leicht' ? ['Prisma', 'Pyramide', 'Zylinder', 'Kegel', 'keins davon'] : rng.shuffle([body, ...names]).map((b) => b.name) };
  });
  const [chosen, setChosen] = useState<string | null>(null);
  const right = level === 'leicht' ? task.body.family : task.body.name;
  return (
    <KnsSection title="Welcher Körper ist das?" hint="Achte auf die Grundfläche: Ein Prisma hat oben und unten die gleiche Fläche, eine Pyramide läuft spitz zu.">
      <BodyPicture body={task.body} />
      <Choices
        options={task.options}
        right={right}
        chosen={chosen}
        onChoose={(o) => {
          setChosen(o);
          if (o === right) onSolved('body');
        }}
      />
      {chosen !== null && (
        <>
          <KnsBanner tone={chosen === right ? 'success' : 'warning'}>
            {chosen === right ? 'Richtig.' : 'Noch nicht.'} Dieser Körper heißt {task.body.name}.
          </KnsBanner>
          <Again
            onClick={() => {
              next();
              setChosen(null);
            }}
          />
        </>
      )}
    </KnsSection>
  );
}

/* ---------- Zählen ---------- */

const WHAT = ['Flächen', 'Ecken', 'Kanten'] as const;

export function CountBody({ level, onSolved }: Props) {
  const [task, , next] = useTask(() => {
    const rng = newRng();
    const prisma = rng.chance(0.5);
    const n = rng.pick(level === 'leicht' ? [3, 4, 5, 6] : [7, 8, 10, 12, 20]);
    const values = prisma ? [n + 2, 2 * n, 3 * n] : [n + 1, n + 1, 2 * n];
    const options = [...new Set([n, n + 1, n + 2, 2 * n, 3 * n])].sort((a, b) => a - b);
    return { prisma, n, values, options };
  });
  const [chosen, setChosen] = useState<(number | null)[]>([null, null, null]);
  const done = chosen.every((c) => c !== null);
  const ok = chosen.every((c, i) => c === task.values[i]);
  const body = level === 'leicht' ? bodyById(`${task.prisma ? 'prisma' : 'pyramide'}${task.n}`) : null;
  const name = `${task.prisma ? 'Prisma' : 'Pyramide'} mit einem ${task.n}-Eck als Grundfläche`;
  return (
    <KnsSection title="Ecken, Kanten, Flächen" hint={`Wie viele hat ${task.prisma ? 'ein' : 'eine'} ${name}?`}>
      {body && <BodyPicture body={body} />}
      {WHAT.map((what, row) => (
        <div key={what} className="kns-falt-actions" role="group" aria-label={what}>
          <span className="kns-falt-label">{what}</span>
          {task.options.map((o) => (
            <KnsButton key={o} variant={chosen[row] === o ? 'primary' : 'secondary'} aria-pressed={chosen[row] === o} disabled={done}
              onClick={() => {
                const now = chosen.map((c, i) => (i === row ? o : c));
                setChosen(now);
                if (now.every((c, i) => c === task.values[i])) onSolved('count');
              }}
            >
              {o}
            </KnsButton>
          ))}
        </div>
      ))}
      {done && (
        <>
          <KnsBanner tone={ok ? 'success' : 'warning'}>
            {ok ? 'Richtig.' : 'Noch nicht.'} Es sind {task.values[0]} Flächen, {task.values[1]} Ecken und {task.values[2]} Kanten.
          </KnsBanner>
          <Again
            onClick={() => {
              next();
              setChosen([null, null, null]);
            }}
          />
        </>
      )}
    </KnsSection>
  );
}

/* ---------- Netze ---------- */

export function NetBody({ level, onSolved }: Props) {
  const [task, round, next] = useTask(() => {
    const rng = newRng();
    const pool = level === 'leicht' ? NET_BODIES.filter((b) => b.id !== 'trapez') : NET_BODIES;
    const body = rng.pick(pool);
    const others = rng.shuffle(pool.filter((b) => b.id !== body.id)).slice(0, 3);
    return { body, options: rng.shuffle([body, ...others]).map((b) => b.name) };
  });
  const [chosen, setChosen] = useState<string | null>(null);
  const net = netOf(task.body);
  return (
    <KnsSection title="Welcher Körper entsteht?" hint="Schau dir das Netz an und entscheide, bevor du faltest.">
      <FlatNet solid={task.body.solid()} net={net} />
      <Choices
        options={task.options}
        right={task.body.name}
        chosen={chosen}
        onChoose={(o) => {
          setChosen(o);
          if (o === task.body.name) onSolved('net');
        }}
      />
      {chosen !== null && (
        <>
          <KnsBanner tone={chosen === task.body.name ? 'success' : 'warning'}>{chosen === task.body.name ? 'Richtig. Falte es zur Kontrolle.' : 'Noch nicht. Falte das Netz und sieh nach.'}</KnsBanner>
          <PolyFold key={round} solid={task.body.solid()} net={net} />
          <Again
            onClick={() => {
              next();
              setChosen(null);
            }}
          />
        </>
      )}
    </KnsSection>
  );
}

function FlatNet({ solid, net }: { solid: Solid; net: ReturnType<typeof netOf> }) {
  const all = net.flatMap((f) => f.points);
  const xs = all.map((p) => p[0]);
  const ys = all.map((p) => p[1]);
  const box = [Math.min(...xs) - 0.1, Math.min(...ys) - 0.1, Math.max(...xs) - Math.min(...xs) + 0.2, Math.max(...ys) - Math.min(...ys) + 0.2];
  return (
    <svg className="kns-falt-flat" viewBox={box.join(' ')} role="img" aria-label={`Netz aus ${net.length} Flächen`}>
      {net.map((f, i) => (
        <polygon key={i} className={solid.bases.includes(f.face) ? 'kns-falt-poly-base' : 'kns-falt-poly-side'} points={f.points.map((p) => p.join()).join(' ')} />
      ))}
    </svg>
  );
}

const REASON: Record<Fault, string> = {
  gut: 'Das Netz ist richtig.',
  fehlt: 'Es fehlt eine Fläche.',
  oben: 'Beide Deckflächen hängen auf derselben Seite. Beim Falten liegen sie übereinander.',
};

export function CheckNet({ onSolved }: Props) {
  const [task, round, next] = useTask(() => judgeNet(newRng()));
  const [answer, setAnswer] = useState<string | null>(null);
  const right = task.fault === 'gut' ? 'Ja' : 'Nein';
  return (
    <KnsSection title="Passt das Netz?" hint={`Kann man aus diesem Netz den ganzen Körper falten: ${task.body.name}?`}>
      <FlatNet solid={task.body.solid()} net={task.net} />
      <Choices
        options={['Ja', 'Nein']}
        right={right}
        chosen={answer}
        onChoose={(o) => {
          setAnswer(o);
          if (o === right) onSolved('netcheck');
        }}
      />
      {answer !== null && (
        <>
          <KnsBanner tone={answer === right ? 'success' : 'warning'}>
            {answer === right ? 'Richtig.' : 'Noch nicht.'} {REASON[task.fault]}
          </KnsBanner>
          <PolyFold key={round} solid={task.body.solid()} net={task.net} />
          <Again
            onClick={() => {
              next();
              setAnswer(null);
            }}
          />
        </>
      )}
    </KnsSection>
  );
}

/* ---------- Drehkörper ---------- */

const SPINS = [
  { shape: 'M5 2h4v8H5Z', body: 'Zylinder', text: 'ein Rechteck um eine seiner Seiten' },
  { shape: 'M5 2 10 10H5Z', body: 'Kegel', text: 'ein rechtwinkliges Dreieck um eine kurze Seite' },
  { shape: 'M5 2a4 4 0 0 1 0 8Z', body: 'Kugel', text: 'ein Halbkreis um seine gerade Seite' },
  { shape: 'M5 2 9 5 5 10Z', body: 'Doppelkegel', text: 'ein Dreieck um seine längste Seite' },
  { shape: 'M5 3h2v7H5Z', body: 'Zylinder', text: 'ein schmales Rechteck um eine seiner Seiten' },
  { shape: 'M5 4 9 10H5Z', body: 'Kegel', text: 'ein Dreieck um eine kurze Seite' },
];

export function SpinBody({ onSolved }: Props) {
  const [task, , next] = useTask(() => newRng().pick(SPINS));
  const [chosen, setChosen] = useState<string | null>(null);
  return (
    <KnsSection title="Was entsteht beim Drehen?" hint="Die Fläche hängt an einem Stab (gestrichelt). Drehe ihn schnell: Welchen Körper siehst du?">
      <svg className="kns-falt-spin" viewBox="0 0 10 12" role="img" aria-label={`Gedreht wird ${task.text}`}>
        <path d={task.shape} className="kns-falt-poly-side" />
        <line x1={5} y1={0.5} x2={5} y2={11.5} className="kns-falt-solid-hidden" />
      </svg>
      <Choices
        options={['Zylinder', 'Kegel', 'Kugel', 'Doppelkegel']}
        right={task.body}
        chosen={chosen}
        onChoose={(o) => {
          setChosen(o);
          if (o === task.body) onSolved('spin');
        }}
      />
      {chosen !== null && (
        <>
          <KnsBanner tone={chosen === task.body ? 'success' : 'warning'}>
            {chosen === task.body ? 'Richtig.' : 'Noch nicht.'} Dreht man {task.text}, entsteht ein {task.body}.
          </KnsBanner>
          <Again
            onClick={() => {
              next();
              setChosen(null);
            }}
          />
        </>
      )}
    </KnsSection>
  );
}
