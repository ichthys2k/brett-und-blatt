import { KnsDialog } from '@brett-und-blatt/ui';
import { chapterAtLevel } from '@brett-und-blatt/quests';
import { useMemo, useState } from 'react';
import { t } from '../../i18n';
import { offenerSchritt } from '../../lib/geschichteWelt';
import { passBook } from '../../lib/passes';
import { loadStory, useStory } from '../../lib/questStory';
import { useStoryLevel } from '../../lib/storyLevel';
import { StoryLevelChoice } from '../quests/StoryLevelChoice';
import { StepStage } from '../quests/StoryPage';
import type { GeschichtsFenster } from './useGeschichten';

/*
 * Fenster einer Geschichte über der Welt (#2452): derselbe Dialog mit denselben Aufgaben wie auf der Seite „Geschichten“
 * (`StepStage`). Nach „Weiter“ kommt der nächste Schritt an derselben Stelle, sonst schließt das Fenster.
 */
export default function GeschichteFenster({ plan, station, step: first, onClose }: GeschichtsFenster & { onClose: () => void }) {
  const state = useStory();
  const [stepId, setStepId] = useState(first);
  const level = useStoryLevel();
  const chapter = useMemo(() => chapterAtLevel(plan.chapter, level), [plan.chapter, level]);
  const step = chapter.steps.find((s) => s.id === stepId);
  if (!step) return null;
  const next = () => {
    const following = offenerSchritt(plan, loadStory(), station, Date.now());
    if (following && following.id !== stepId) setStepId(following.id);
    else onClose();
  };
  return (
    <KnsDialog title={`📖 ${plan.chapter.title}`} size="l" className="kns-story-window" layerClassName="kns-story-layer" onClose={onClose}>
      <div className="kns-story">
        {passBook.activeIsGuest() && <p>{t('story.guest')}</p>}
        <StepStage key={step.id} chapter={chapter} step={step} state={state} onHold={() => {}} onNext={next} inWorld />
        {/* Unter der Aufgabe, damit das Fenster nicht zuerst hier den Fokus hat. */}
        <StoryLevelChoice chapter={plan.chapter} />
      </div>
    </KnsDialog>
  );
}
