import { cellsToRects, type NetRect } from '@brett-und-blatt/engine';
import { KnsBanner, KnsButton, KnsPage, KnsSection } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { collect, CUBE_NET_LIST, EMPTY_PROGRESS, loadProgress, saveProgress, type FaltProgress, type Level } from '../../lib/faltAufgaben';
import { ConsoleFrame } from '../ConsoleFrame';
import { BuildTask, CompleteTask, JudgeTask, LayTask, RepairTask, type TaskKind, type TaskProps } from './FaltAufgaben';
import { FaltBoard } from './FaltBoard';
import { Fold3D } from './Fold3D';
import './falten.css';

/*
 * Faltwerkstatt (`#/faltwerkstatt`): der Lernweg „Netze“ für Würfel und Quader in vier Schritten – entdecken, merken,
 * üben, sammeln. Alles rechnet auf dem Gerät, der Stand bleibt im Browser. Werkzeugseite, Texte deshalb nicht in i18n.ts.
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

export function ConsoleFalten() {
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
  return (
    <ConsoleFrame tab="learn">
      <KnsPage title="Faltwerkstatt" subtitle="Netze von Würfel und Quader. Dein Stand bleibt auf diesem Gerät.">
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
      </KnsPage>
    </ConsoleFrame>
  );
}
