import { KnsDialog } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { t } from '../../i18n';
import { offenerSchritt } from '../../lib/geschichteWelt';
import { passBook } from '../../lib/passes';
import { loadStory, useStory } from '../../lib/questStory';
import { StepStage } from '../quests/StoryPage';
import type { GeschichtsFenster } from './useGeschichten';

/*
 * Fenster einer Geschichte über der Welt (#2452): derselbe Dialog mit denselben Aufgaben wie auf der Seite „Geschichten“
 * (`StepStage`). Nach „Weiter“ kommt der nächste Schritt an derselben Stelle, sonst schließt das Fenster.
 */
export default function GeschichteFenster({ plan, station, step: first, onClose }: GeschichtsFenster & { onClose: () => void }) {
  const state = useStory();
  const [stepId, setStepId] = useState(first);
  const step = plan.chapter.steps.find((s) => s.id === stepId);
  if (!step) return null;
  const next = () => {
    const following = offenerSchritt(plan, loadStory(), station, Date.now());
    if (following && following.id !== stepId) setStepId(following.id);
    else onClose();
  };
  return (
    <KnsDialog title={`📖 ${plan.chapter.title}`} onClose={onClose}>
      <div className="kns-story">
        {passBook.activeIsGuest() && <p>{t('story.guest')}</p>}
        <StepStage key={step.id} chapter={plan.chapter} step={step} state={state} onHold={() => {}} onNext={next} />
      </div>
    </KnsDialog>
  );
}
