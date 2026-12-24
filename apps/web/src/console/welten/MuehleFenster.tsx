import { MILL_CHAPTER } from '@brett-und-blatt/quests';
import { KnsDialog } from '@brett-und-blatt/ui';
import type { MuehleStation } from '@brett-und-blatt/world-mutschelbach';
import { useState } from 'react';
import { t } from '../../i18n';
import { passBook } from '../../lib/passes';
import { stepAt } from '../../lib/muehleWelt';
import { loadStory, useStory } from '../../lib/questStory';
import { StepStage } from '../quests/StoryPage';

/*
 * Fenster der Geschichte über der Welt (#2452): derselbe Dialog mit denselben Aufgaben wie auf der Seite „Geschichten“
 * (`StepStage`). Nach „Weiter“ kommt der nächste Schritt an derselben Stelle, sonst schließt das Fenster.
 */
export default function MuehleFenster({ station, step: first, onClose }: { station: MuehleStation; step: string; onClose: () => void }) {
  const state = useStory();
  const [stepId, setStepId] = useState(first);
  const step = MILL_CHAPTER.steps.find((s) => s.id === stepId);
  if (!step) return null;
  const next = () => {
    const following = stepAt(loadStory(), station, Date.now());
    if (following && following.id !== stepId) setStepId(following.id);
    else onClose();
  };
  return (
    <KnsDialog title={`📖 ${MILL_CHAPTER.title}`} onClose={onClose}>
      <div className="kns-story">
        {passBook.activeIsGuest() && <p>{t('story.guest')}</p>}
        <StepStage key={step.id} chapter={MILL_CHAPTER} step={step} state={state} onHold={() => {}} onNext={next} />
      </div>
    </KnsDialog>
  );
}
