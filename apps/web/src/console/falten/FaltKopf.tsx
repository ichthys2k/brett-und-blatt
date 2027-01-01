import { randomSeed, Rng } from '@brett-und-blatt/engine';
import { KnsBanner, KnsButton, KnsSection } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { randomBuilding, viewOf } from '../../lib/ansichten';
import type { Level } from '../../lib/faltAufgaben';
import { CORNER_NAMES, CORNERS, cubeCount, missingForCuboid, pickTask, randomWalk, sameViews, VIEW_LABELS } from '../../lib/kopfgeometrie';
import { Building } from './FaltAnsichten';

/* Kopfgeometrie: erst im Kopf überlegen, dann antworten. */

export type HeadKind = 'walk' | 'cubes' | 'pick';
interface Props {
  level: Level;
  onSolved: (kind: HeadKind) => void;
}

const newRng = () => Rng.fromSeed(randomSeed());

function useTask<T>(make: () => T) {
  const [task, setTask] = useState(make);
  const [answer, setAnswer] = useState<number | null>(null);
  const next = () => {
    setTask(make());
    setAnswer(null);
  };
  return { task, answer, setAnswer, next };
}

const Again = ({ onClick }: { onClick: () => void }) => (
  <KnsButton variant="primary" onClick={onClick}>
    Neue Aufgabe
  </KnsButton>
);

const spot = ([x, y, z]: readonly [number, number, number]): [number, number] => [20 + 120 * x + 55 * z, 150 - 90 * y - 40 * z];

function Cuboid({ start, end }: { start: number; end: number | null }) {
  return (
    <svg className="kns-falt-walk" viewBox="0 0 215 170" role="img" aria-label={`Quader mit den Ecken A bis H. Der Käfer sitzt auf ${CORNER_NAMES[start]}.`}>
      {CORNERS.flatMap((a, i) =>
        CORNERS.map((b, k) => {
          if (k <= i || a.filter((v, j) => v !== b[j]).length !== 1) return null;
          const [p, q] = [spot(a), spot(b)];
          // Die drei Kanten an der Ecke hinten unten links sind verdeckt.
          const hidden = i === 3 || k === 3;
          return <line key={`${i}${k}`} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} className={hidden ? 'kns-falt-solid-hidden' : undefined} />;
        }),
      )}
      {CORNERS.map((c, i) => {
        const [x, y] = spot(c);
        return (
          <g key={i}>
            {(i === start || i === end) && <circle cx={x} cy={y} r={11} className={i === start ? 'kns-falt-walk-start' : 'kns-falt-walk-end'} />}
            <text x={x} y={y}>
              {CORNER_NAMES[i]}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function WalkTask({ level, onSolved }: Props) {
  const { task, answer, setAnswer, next } = useTask(() => randomWalk(newRng(), level === 'leicht' ? 3 : 6));
  const ok = answer === task.end;
  return (
    <KnsSection title="Wo landet der Käfer?" hint={`Der Käfer startet bei ${CORNER_NAMES[task.start]} und läuft immer eine ganze Kante weit. Verfolge ihn nur mit den Augen.`}>
      <Cuboid start={task.start} end={answer === null ? null : task.end} />
      <ol className="kns-falt-facts">
        {task.steps.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ol>
      <div className="kns-falt-actions" role="group" aria-label="Antwort">
        {[...CORNER_NAMES].map((name, i) => (
          <KnsButton
            key={name}
            variant={answer !== null && i === task.end ? 'primary' : 'secondary'}
            disabled={answer !== null && i !== answer && i !== task.end}
            aria-pressed={i === answer}
            onClick={() => {
              if (answer !== null) return;
              setAnswer(i);
              if (i === task.end) onSolved('walk');
            }}
          >
            {name}
          </KnsButton>
        ))}
      </div>
      {answer !== null && (
        <>
          <KnsBanner tone={ok ? 'success' : 'warning'}>{ok ? 'Richtig.' : `Noch nicht. Er landet bei ${CORNER_NAMES[task.end]}.`}</KnsBanner>
          <Again onClick={next} />
        </>
      )}
    </KnsSection>
  );
}

export function CubesTask({ level, onSolved }: Props) {
  const { task, answer, setAnswer, next } = useTask(() => {
    const rng = newRng();
    const building = randomBuilding(rng, 3, level === 'leicht' ? 2 : 3);
    const right = level === 'leicht' ? cubeCount(building) : missingForCuboid(building);
    const low = Math.max(0, right - rng.int(4));
    return { building, right, options: [0, 1, 2, 3, 4].map((i) => low + i) };
  });
  const ok = answer === task.right;
  return (
    <KnsSection
      title={level === 'leicht' ? 'Wie viele Würfel sind es?' : 'Wie viele Würfel fehlen?'}
      hint={level === 'leicht' ? 'Denk auch an die Würfel, die man nicht sieht. Kein Würfel schwebt.' : 'Ergänze das Gebäude im Kopf zum kleinsten Quader, in den es passt. Wie viele Würfel brauchst du noch?'}
    >
      <Building heights={task.building} />
      <div className="kns-falt-actions" role="group" aria-label="Antwort">
        {task.options.map((o) => (
          <KnsButton
            key={o}
            variant={answer !== null && o === task.right ? 'primary' : 'secondary'}
            disabled={answer !== null && o !== answer && o !== task.right}
            aria-pressed={o === answer}
            onClick={() => {
              if (answer !== null) return;
              setAnswer(o);
              if (o === task.right) onSolved('cubes');
            }}
          >
            {o}
          </KnsButton>
        ))}
      </div>
      {answer !== null && (
        <>
          <KnsBanner tone={ok ? 'success' : 'warning'}>
            {ok ? 'Richtig.' : `Noch nicht. Es sind ${task.right}.`} Höhen von vorne nach hinten: {task.building.map((row) => row.join(' ')).join(' | ')}.
          </KnsBanner>
          <Again onClick={next} />
        </>
      )}
    </KnsSection>
  );
}

export function PickTask({ level, onSolved }: Props) {
  const { task, answer, setAnswer, next } = useTask(() => pickTask(newRng(), 3, level === 'leicht' ? 2 : 3));
  const right = task.options.findIndex((o) => sameViews(o, task.target));
  return (
    <KnsSection title="Welches Gebäude ist es?" hint="Nur ein Gebäude passt zu allen drei Ansichten. Beim Grundriss ist vorne unten.">
      <div className="kns-falt-options">
        {VIEW_LABELS.map((v) => {
          const cells = viewOf(task.target, v.id);
          return (
            <div key={v.id} className="kns-falt-option">
              <span className="kns-falt-label">{v.label}</span>
              <div className="kns-falt-view" role="img" aria-label={v.label} style={{ gridTemplateColumns: `repeat(${cells[0]!.length}, 1fr)`, width: `${cells[0]!.length * 2}rem` }}>
                {cells.flatMap((row, r) => row.map((on, c) => <span key={`${r},${c}`} className={on ? 'kns-falt-square kns-falt-square-on' : 'kns-falt-square kns-falt-square-empty'} />))}
              </div>
            </div>
          );
        })}
      </div>
      <div className="kns-falt-options">
        {task.options.map((o, i) => (
          <div key={i} className="kns-falt-option">
            <Building heights={o} />
            <KnsButton
              variant={answer !== null && i === right ? 'primary' : 'secondary'}
              disabled={answer !== null && i !== answer && i !== right}
              aria-pressed={i === answer}
              onClick={() => {
                if (answer !== null) return;
                setAnswer(i);
                if (i === right) onSolved('pick');
              }}
            >
              Gebäude {'ABCD'[i]}
            </KnsButton>
          </div>
        ))}
      </div>
      {answer !== null && (
        <>
          <KnsBanner tone={answer === right ? 'success' : 'warning'}>{answer === right ? 'Richtig.' : `Noch nicht. Richtig ist Gebäude ${'ABCD'[right]}.`}</KnsBanner>
          <Again onClick={next} />
        </>
      )}
    </KnsSection>
  );
}
