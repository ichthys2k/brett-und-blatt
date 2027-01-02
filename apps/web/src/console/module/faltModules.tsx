import { useRef, useState, type ReactNode } from 'react';
import { collect, EMPTY_PROGRESS, loadProgress, saveProgress, type Level } from '../../lib/faltAufgaben';
import { BuildTask, CompleteTask, JudgeTask, type TaskProps } from '../falten/FaltAufgaben';
import { BuildViewsTask, MatchTask, SketchViewsTask } from '../falten/FaltAnsichten';
import { CountBody, NameBody, NetBody } from '../falten/FaltKoerperTypen';
import { CubesTask } from '../falten/FaltKopf';
import { DrawTask } from '../falten/FaltSchraegbild';
import { CubeMatchTask, PipTask } from '../falten/FaltWuerfel';
import '../falten/falten.css';
import type { LearnModule } from './types';

/* Die Aufgaben der Faltwerkstatt als einzelne Module. Netze zählen weiter ins Sammelblatt. */

function Net({ level, onSolved, render }: { level: Level; onSolved: () => void; render: (props: TaskProps) => ReactNode }) {
  const [progress, setProgress] = useState(loadProgress);
  // Beim freien Bauen bleibt das Netz liegen: Erneutes „Falten und prüfen“ und dasselbe Netz gedreht zählen nicht noch einmal.
  const built = useRef(EMPTY_PROGRESS);
  return render({
    level,
    progress,
    onSolved: (kind, faces) => {
      const next = collect(progress, faces).progress;
      setProgress(next);
      saveProgress(next);
      if (kind === 'build') {
        const { progress: seen, fresh } = collect(built.current, faces);
        if (!fresh) return;
        built.current = seen;
      }
      onSolved();
    },
  });
}

const net = (render: (props: TaskProps) => ReactNode) => (level: Level, onSolved: () => void) => <Net level={level} onSolved={onSolved} render={render} />;

export const FALT_MODULES: LearnModule[] = [
  { id: 'koerper-erkennen', chapter: 'Körper', title: 'Körper erkennen', text: 'Würfel, Quader, Prisma, Pyramide, Zylinder, Kegel und Kugel benennen.', goal: 5, render: (level, done) => <NameBody level={level} onSolved={done} /> },
  { id: 'ecken-kanten', chapter: 'Körper', title: 'Ecken, Kanten, Flächen', text: 'An Körpern zählen.', goal: 5, render: (level, done) => <CountBody level={level} onSolved={done} /> },
  { id: 'wuerfelnetz-bauen', chapter: 'Körper', title: 'Würfelnetz bauen', text: 'Sechs Quadrate so legen, dass ein Würfel entsteht. Jedes Netz zählt nur einmal.', goal: 3, render: net((p) => <BuildTask {...p} />) },
  { id: 'wuerfelnetz-pruefen', chapter: 'Körper', title: 'Passt das Netz?', text: 'Entscheiden, ob sich eine Figur zum Würfel falten lässt.', goal: 5, render: net((p) => <JudgeTask {...p} />) },
  { id: 'quadernetz', chapter: 'Körper', title: 'Quadernetz ergänzen', text: 'Die fehlende Fläche an die richtige Stelle setzen.', goal: 3, render: net((p) => <CompleteTask {...p} cuboid />) },
  { id: 'netze-zuordnen', chapter: 'Körper', title: 'Netz und Körper', text: 'Netze von Prisma, Pyramide und Zylinder erkennen.', goal: 5, render: (level, done) => <NetBody level={level} onSolved={done} /> },
  { id: 'wuerfel-zuordnen', chapter: 'Körper', title: 'Bemalte Würfel zuordnen', text: 'Welcher Würfel gehört zum Netz?', goal: 4, render: net((p) => <CubeMatchTask {...p} />) },
  { id: 'augenzahlen', chapter: 'Körper', title: 'Augenzahlen', text: 'Gegenüberliegende Seiten ergeben beim Spielwürfel 7.', goal: 4, render: net((p) => <PipTask {...p} />) },
  { id: 'schraegbild', chapter: 'Körper', title: 'Schrägbild zeichnen', text: 'Nach Maßen auf Karopapier zeichnen.', goal: 2, render: (level, done) => <DrawTask level={level} onSolved={done} fromGiven={false} /> },
  { id: 'ansicht-erkennen', chapter: 'Körper', title: 'Ansicht erkennen', text: 'Ein Würfelgebäude von vorne, oben und von der Seite.', goal: 5, render: (level, done) => <MatchTask level={level} onSolved={done} /> },
  { id: 'ansichten-zeichnen', chapter: 'Körper', title: 'Ansichten zeichnen', text: 'Die drei Ansichten selbst ausfüllen.', goal: 3, render: (level, done) => <SketchViewsTask level={level} onSolved={done} /> },
  { id: 'nach-ansichten-bauen', chapter: 'Körper', title: 'Nach Ansichten bauen', text: 'Aus drei Ansichten das Gebäude bauen.', goal: 3, render: (level, done) => <BuildViewsTask level={level} onSolved={done} /> },
  { id: 'wuerfel-zaehlen', chapter: 'Körper', title: 'Würfel zählen', text: 'Auch die verdeckten Würfel mitzählen.', goal: 5, render: (level, done) => <CubesTask level={level} onSolved={done} /> },
];
