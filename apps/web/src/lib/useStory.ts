import { storyStage, type StoryState } from '@brett-und-blatt/brezelbach';
import { useEffect, useState } from 'react';
import { onClassFlags } from './classFlags';
import { onSeasonSetting, storyActive } from './seasonEvent';

/** So oft prüft die Oberfläche, ob eine neue Etappe der Geschichte begonnen hat (ms). */
const RECHECK_MS = 60_000;

const now = (): StoryState | null => (storyActive() ? storyStage(new Date()) : null);

/** Die Etappe der Weihnachtsgeschichte von heute (W8, #893), `null` außerhalb der Saison oder wenn sie abgeschaltet ist. */
export function useStory(): StoryState | null {
  const [story, setStory] = useState<StoryState | null>(now);
  useEffect(() => {
    const update = () => setStory(now());
    update();
    const offSetting = onSeasonSetting(update);
    const offFlags = onClassFlags(update);
    const id = window.setInterval(update, RECHECK_MS);
    return () => {
      offSetting();
      offFlags();
      window.clearInterval(id);
    };
  }, []);
  return story;
}
