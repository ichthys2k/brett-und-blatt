import { cellsToRects, type NetRect } from '@brett-und-blatt/engine';
import { KnsBanner, KnsButton, KnsPage, KnsSection } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { collect, CUBE_NET_LIST, EMPTY_PROGRESS, loadProgress, saveProgress, type FaltProgress, type Level } from '../../lib/faltAufgaben';
import { ConsoleFrame } from '../ConsoleFrame';
import { BuildViewsTask, MatchTask, SketchViewsTask, type ViewKind } from './FaltAnsichten';
import { DrawTask, ReadTask, RuleTask, type SketchKind } from './FaltSchraegbild';
import { paths } from '../../lib/router';
import { BuildTask, CompleteTask, JudgeTask, LayTask, RepairTask, type TaskKind, type TaskProps } from './FaltAufgaben';
import { FaltBoard } from './FaltBoard';
import { CubesTask, PickTask, WalkTask, type HeadKind } from './FaltKopf';
import { CheckNet, CountBody, ExploreBodies, NameBody, NetBody, SpinBody, type BodyKind } from './FaltKoerperTypen';
import { EdgeTask, LineTask } from './FaltKanten';
import { CubeMatchTask, LetterTask, PipTask, PlaceTask, TipTask } from './FaltWuerfel';
import { Fold3D } from './Fold3D';
import './falten.css';

/*
 * Faltwerkstatt (`#/faltwerkstatt`): der Lernweg „Netze“ für Würfel und Quader in vier Schritten – entdecken, merken,
 * üben, sammeln. Dazu die Themen Schrägbild (`/schraegbild`) und Drei Ansichten (`/ansichten`). Alles rechnet auf dem Gerät, der Stand bleibt im Browser. Werkzeugseite, Texte deshalb nicht in i18n.ts.
 */

type Step = 'entdecken' | 'merken' | 'ueben' | 'sammeln';

const STEPS: { id: Step; label: string }[] = [
  { id: 'entdecken', label: '1 Entdecken' },
  { id: 'merken', label: '2 Merken' },
  { id: 'ueben', label: '3 Üben' },
  { id: 'sammeln', label: '4 Sammelblatt' },
];

const TASKS: { id: TaskKind; label: string; render: (props: TaskProps) => React.ReactNode }[] = [
  { id: 'build', label: 'Würfelnetz bauen', render: (p) => <BuildTask {...p} /> },
  { id: 'complete', label: 'Würfelnetz ergänzen', render: (p) => <CompleteTask {...p} cuboid={false} /> },
  { id: 'judge', label: 'Passt das?', render: (p) => <JudgeTask {...p} /> },
  { id: 'cuboid', label: 'Quadernetz ergänzen', render: (p) => <CompleteTask {...p} cuboid /> },
  { id: 'repair', label: 'Netz reparieren', render: (p) => <RepairTask {...p} /> },
  { id: 'lay', label: 'Nach Maßen legen', render: (p) => <LayTask {...p} /> },
  { id: 'box', label: 'Offene Schachtel', render: (p) => <BuildTask {...p} size={5} /> },
  { id: 'match', label: 'Würfel zuordnen', render: (p) => <CubeMatchTask {...p} /> },
  { id: 'pips', label: 'Augenzahlen', render: (p) => <PipTask {...p} /> },
  { id: 'place', label: 'Lage der Flächen', render: (p) => <PlaceTask {...p} /> },
  { id: 'letters', label: 'Ecken beschriften', render: (p) => <LetterTask {...p} /> },
  { id: 'tip', label: 'Ecke färben', render: (p) => <TipTask {...p} /> },
  { id: 'edges', label: 'Kanten beschriften', render: (p) => <EdgeTask {...p} /> },
  { id: 'lines', label: 'Linien übertragen', render: (p) => <LineTask {...p} /> },
];

/** Ein Netz des Würfels als Kreuz und ein Quader 4 × 2 × 1 zum Anfassen. */
const DISCOVER = {
  Würfel: cellsToRects(CUBE_NET_LIST[1]!),
  Quader: [
    { x: 1, y: 0, w: 4, h: 1 },
    { x: 1, y: 1, w: 4, h: 2 },
    { x: 1, y: 3, w: 4, h: 1 },
    { x: 1, y: 4, w: 4, h: 2 },
    { x: 0, y: 1, w: 1, h: 2 },
    { x: 5, y: 1, w: 1, h: 2 },
  ],
} satisfies Record<string, NetRect[]>;

const BOX_NET_COUNT = 8;

function Discover() {
  const [body, setBody] = useState<keyof typeof DISCOVER>('Würfel');
  return (
    <KnsSection title="Vom Netz zum Körper" hint="Erst selbst: Lege sechs Zettel zu einer Figur, klebe sie zusammen und probiere, ob ein Würfel entsteht. Danach schiebe hier den Regler.">
      <div className="kns-falt-actions" role="group" aria-label="Körper">
        {(Object.keys(DISCOVER) as (keyof typeof DISCOVER)[]).map((name) => (
          <KnsButton key={name} variant={name === body ? 'primary' : 'secondary'} onClick={() => setBody(name)}>
            {name}
          </KnsButton>
        ))}
      </div>
      <Fold3D key={body} faces={DISCOVER[body]} />
    </KnsSection>
  );
}

function Remember() {
  return (
    <KnsSection title="Das merke ich mir">
      <ul className="kns-falt-facts">
        <li>Ein Quader hat 6 Flächen, 12 Kanten und 8 Ecken. Alle Flächen sind Rechtecke.</li>
        <li>Gegenüberliegende Flächen sind gleich groß und haben die gleiche Form.</li>
        <li>Ein Würfel ist ein besonderer Quader: Alle 6 Flächen sind gleich große Quadrate.</li>
        <li>Klappt man einen Quader an seinen Kanten auf und legt alles flach, entsteht sein Netz. Alle Flächen hängen noch zusammen.</li>
        <li>Es gibt 11 verschiedene Würfelnetze. Gedrehte und gespiegelte zählen als dasselbe Netz.</li>
        <li>Gegenüberliegende Flächen berühren sich im Netz nie an einer Kante.</li>
      </ul>
    </KnsSection>
  );
}

function Practice({ progress, onSolved }: { progress: FaltProgress; onSolved: TaskProps['onSolved'] }) {
  const [task, setTask] = useState<TaskKind>('build');
  const [level, setLevel] = useState<Level>('leicht');
  const current = TASKS.find((t) => t.id === task)!;
  return (
    <>
      <div className="kns-falt-actions kns-falt-tasks" role="group" aria-label="Aufgabe">
        {TASKS.map((t) => (
          <KnsButton key={t.id} variant={t.id === task ? 'primary' : 'secondary'} onClick={() => setTask(t.id)}>
            {t.label}
            {progress.solved[t.id] ? ` ✓ ${progress.solved[t.id]}` : ''}
          </KnsButton>
        ))}
      </div>
      <div className="kns-falt-actions" role="group" aria-label="Weg">
        {(['leicht', 'schwer'] as const).map((l) => (
          <KnsButton key={l} variant={l === level ? 'primary' : 'secondary'} onClick={() => setLevel(l)}>
            {l === 'leicht' ? 'Leichter Weg' : 'Schwerer Weg'}
          </KnsButton>
        ))}
      </div>
      <div key={`${task}:${level}`}>{current.render({ level, progress, onSolved })}</div>
    </>
  );
}

function Collection({ progress, onReset }: { progress: FaltProgress; onReset: () => void }) {
  const sheet = (title: string, ids: string[], total: number) => (
    <KnsSection title={`${title}: ${ids.length} von ${total}`}>
      <ul className="kns-falt-sheet">
        {Array.from({ length: total }, (_, i) => {
          const cells = ids[i]?.split(' ').map((c) => c.split(',').map(Number) as [number, number]);
          if (!cells)
            return (
              <li key={i} className="kns-falt-empty">
                ?
              </li>
            );
          const faces = cellsToRects(cells);
          return (
            <li key={ids[i]}>
              <FaltBoard cols={Math.max(...faces.map((f) => f.x + 1))} rows={Math.max(...faces.map((f) => f.y + 1))} pieces={faces.map((rect) => ({ rect, label: 'Fläche' }))} label={`Gefundenes Netz ${i + 1}`} />
            </li>
          );
        })}
      </ul>
    </KnsSection>
  );
  return (
    <>
      {progress.nets.length === CUBE_NET_LIST.length && <KnsBanner tone="success">Alle elf Würfelnetze gefunden.</KnsBanner>}
      {sheet('Würfelnetze', progress.nets, CUBE_NET_LIST.length)}
      {sheet('Offene Schachteln', progress.boxes, BOX_NET_COUNT)}
      <KnsButton onClick={onReset}>Sammelblatt für die nächste Person leeren</KnsButton>
    </>
  );
}

type Topic = 'netze' | 'schraegbild' | 'ansichten' | 'koerper' | 'kopf';

const TOPICS: { id: Topic; label: string }[] = [
  { id: 'netze', label: '📦 Netze' },
  { id: 'schraegbild', label: '📐 Schrägbild' },
  { id: 'ansichten', label: '🧱 Drei Ansichten' },
  { id: 'koerper', label: '▲ Körper' },
  { id: 'kopf', label: '🧠 Kopfgeometrie' },
];

type ExerciseKind = SketchKind | ViewKind | BodyKind | HeadKind;

interface Exercise {
  id: string;
  label: string;
  render: (level: Level, solved: (kind: ExerciseKind) => void) => React.ReactNode;
}

const SKETCH: Exercise[] = [
  { id: 'finish', label: 'Kanten ergänzen', render: (level, onSolved) => <DrawTask level={level} onSolved={onSolved} fromGiven /> },
  { id: 'draw', label: 'Nach Maßen zeichnen', render: (level, onSolved) => <DrawTask level={level} onSolved={onSolved} fromGiven={false} /> },
  { id: 'read', label: 'Maße ablesen', render: (level, onSolved) => <ReadTask level={level} onSolved={onSolved} /> },
  { id: 'rules', label: 'Stimmt das?', render: (level, onSolved) => <RuleTask level={level} onSolved={onSolved} /> },
];

const VIEW_EXERCISES: Exercise[] = [
  { id: 'match', label: 'Ansicht erkennen', render: (level, onSolved) => <MatchTask level={level} onSolved={onSolved} /> },
  { id: 'sketch', label: 'Ansichten zeichnen', render: (level, onSolved) => <SketchViewsTask level={level} onSolved={onSolved} /> },
  { id: 'build', label: 'Nach Ansichten bauen', render: (level, onSolved) => <BuildViewsTask level={level} onSolved={onSolved} /> },
];

function Exercises({ list, intro, progress, onSolved }: { list: Exercise[]; intro: React.ReactNode; progress: FaltProgress; onSolved: (kind: ExerciseKind) => void }) {
  const [task, setTask] = useState(list[0]!.id);
  const [level, setLevel] = useState<Level>('leicht');
  const current = list.find((t) => t.id === task) ?? list[0]!;
  return (
    <>
      {intro}
      <div className="kns-falt-actions kns-falt-tasks" role="group" aria-label="Aufgabe">
        {list.map((t) => (
          <KnsButton key={t.id} variant={t.id === current.id ? 'primary' : 'secondary'} onClick={() => setTask(t.id)}>
            {t.label}
            {progress.solved[t.id] ? ` ✓ ${progress.solved[t.id]}` : ''}
          </KnsButton>
        ))}
      </div>
      <div className="kns-falt-actions" role="group" aria-label="Weg">
        {(['leicht', 'schwer'] as const).map((l) => (
          <KnsButton key={l} variant={l === level ? 'primary' : 'secondary'} onClick={() => setLevel(l)}>
            {l === 'leicht' ? 'Leichter Weg' : 'Schwerer Weg'}
          </KnsButton>
        ))}
      </div>
      <div key={`${current.id}:${level}`}>{current.render(level, onSolved)}</div>
    </>
  );
}

const BODY_EXERCISES: Exercise[] = [
  { id: 'explore', label: 'Entdecken', render: () => <ExploreBodies /> },
  { id: 'body', label: 'Körper erkennen', render: (level, onSolved) => <NameBody level={level} onSolved={onSolved} /> },
  { id: 'count', label: 'Ecken und Kanten', render: (level, onSolved) => <CountBody level={level} onSolved={onSolved} /> },
  { id: 'net', label: 'Netz zuordnen', render: (level, onSolved) => <NetBody level={level} onSolved={onSolved} /> },
  { id: 'netcheck', label: 'Passt das Netz?', render: (level, onSolved) => <CheckNet level={level} onSolved={onSolved} /> },
  { id: 'spin', label: 'Drehkörper', render: (level, onSolved) => <SpinBody level={level} onSolved={onSolved} /> },
];

const BODY_RULES = (
  <KnsSection title="Das merke ich mir">
    <ul className="kns-falt-facts">
      <li>Ein Prisma hat Grund- und Deckfläche: zwei gleiche Vielecke, die parallel liegen. Der Mantel besteht aus Rechtecken. Auch der Quader ist ein Prisma.</li>
      <li>Eine Pyramide hat ein Vieleck als Grundfläche. Ihr Mantel besteht aus Dreiecken, die sich in der Spitze treffen.</li>
      <li>Ein Zylinder hat zwei gleiche Kreise, ein Kegel einen Kreis und eine Spitze. Die Kugel hat kein Netz.</li>
    </ul>
  </KnsSection>
);

const HEAD_EXERCISES: Exercise[] = [
  { id: 'walk', label: 'Käfer auf Kanten', render: (level, onSolved) => <WalkTask level={level} onSolved={onSolved} /> },
  { id: 'cubes', label: 'Würfel zählen', render: (level, onSolved) => <CubesTask level={level} onSolved={onSolved} /> },
  { id: 'pick', label: 'Gebäude finden', render: (level, onSolved) => <PickTask level={level} onSolved={onSolved} /> },
];

const HEAD_RULES = (
  <KnsSection title="So gehst du vor">
    <p>Stell dir alles erst im Kopf vor und antworte dann. Wenn es nicht klappt, nimm Würfel oder eine Schachtel in die Hand und probier es nach.</p>
  </KnsSection>
);

const SKETCH_RULES = (
  <KnsSection title="So zeichnest du ein Schrägbild">
    <ul className="kns-falt-facts">
      <li>Die Vorderfläche zeichnest du in wahrer Größe: 1 cm sind 2 Kästchen.</li>
      <li>Kanten nach hinten laufen schräg nach rechts oben (45°) und werden auf die Hälfte verkürzt. Auf Karopapier: 1 cm nach hinten ist 1 Kästchendiagonale.</li>
      <li>Kanten, die man nicht sieht, zeichnest du gestrichelt.</li>
    </ul>
  </KnsSection>
);

const VIEW_RULES = (
  <KnsSection title="Ansichten">
    <ul className="kns-falt-facts">
      <li>Die Ansicht von oben heißt Grundriss, die Ansicht von vorne heißt Aufriss.</li>
      <li>Dazu kommen die Ansichten von rechts und von links. Sie sind Spiegelbilder voneinander.</li>
      <li>In einer Ansicht sieht man nicht, wie weit etwas hinten steht.</li>
    </ul>
    <p>
      <a href="#/welt/kloetzchenland?ansichten=1">Auch in 3D: nach drei Ansichten im Klötzchenland bauen ›</a>
    </p>
  </KnsSection>
);

export function ConsoleFalten({ topic: initial }: { topic?: string }) {
  const topic: Topic = TOPICS.find((t) => t.id === initial)?.id ?? 'netze';
  const [step, setStep] = useState<Step>('entdecken');
  const [progress, setProgress] = useState(loadProgress);
  const update = (next: FaltProgress) => {
    setProgress(next);
    saveProgress(next);
  };
  const solved: TaskProps['onSolved'] = (kind, faces) => {
    const counted = collect(progress, faces).progress;
    update({ ...counted, solved: { ...counted.solved, [kind]: (counted.solved[kind] ?? 0) + 1 } });
  };
  const count = (kind: ExerciseKind) => update({ ...progress, solved: { ...progress.solved, [kind]: (progress.solved[kind] ?? 0) + 1 } });
  return (
    <ConsoleFrame tab="learn">
      <KnsPage title="Faltwerkstatt" subtitle="Netze, Schrägbild, Ansichten, Körper und Kopfgeometrie. Dein Stand bleibt auf diesem Gerät.">
        <div className="kns-falt-actions" role="group" aria-label="Thema">
          {TOPICS.map((t) => (
            <KnsButton key={t.id} variant={t.id === topic ? 'primary' : 'secondary'} aria-pressed={t.id === topic} onClick={() => (window.location.hash = t.id === 'netze' ? paths.faltwerkstatt : `${paths.faltwerkstatt}/${t.id}`)}>
              {t.label}
            </KnsButton>
          ))}
        </div>
        {topic === 'koerper' && <Exercises list={BODY_EXERCISES} intro={BODY_RULES} progress={progress} onSolved={count} />}
        {topic === 'kopf' && <Exercises list={HEAD_EXERCISES} intro={HEAD_RULES} progress={progress} onSolved={count} />}
        {topic === 'schraegbild' && <Exercises list={SKETCH} intro={SKETCH_RULES} progress={progress} onSolved={count} />}
        {topic === 'ansichten' && <Exercises list={VIEW_EXERCISES} intro={VIEW_RULES} progress={progress} onSolved={count} />}
        {topic === 'netze' && (
          <>
            <div className="kns-falt-actions" role="group" aria-label="Lernweg">
              {STEPS.map((s) => (
                <KnsButton key={s.id} variant={s.id === step ? 'primary' : 'secondary'} aria-pressed={s.id === step} onClick={() => setStep(s.id)}>
                  {s.label}
                </KnsButton>
              ))}
            </div>
            {step === 'entdecken' && <Discover />}
            {step === 'merken' && <Remember />}
            {step === 'ueben' && <Practice progress={progress} onSolved={solved} />}
            {step === 'sammeln' && <Collection progress={progress} onReset={() => update(EMPTY_PROGRESS)} />}
          </>
        )}
      </KnsPage>
    </ConsoleFrame>
  );
}
