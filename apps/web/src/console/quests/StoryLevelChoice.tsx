import { KnsChoiceRow } from '@brett-und-blatt/ui';
import { chapterLevels, type StoryChapter } from '@brett-und-blatt/quests';
import { t } from '../../i18n';
import { saveStoryLevel, useStoryLevel } from '../../lib/storyLevel';

/** Auswahl „leichter / normal / kniffliger“; nur bei Kapiteln mit mehreren Stufen. */
export function StoryLevelChoice({ chapter }: { chapter: StoryChapter }) {
  const level = useStoryLevel();
  const levels = chapterLevels(chapter);
  if (levels.length < 2) return null;
  return (
    <KnsChoiceRow
      className="kns-story-level"
      label={t('story.level')}
      hint={t('story.levelHint')}
      value={level}
      choices={levels.map((value) => ({ value, label: t(`story.level.${value}`) }))}
      onChange={saveStoryLevel}
    />
  );
}
