import type { StoryChapter } from '../story';
import { ERRAND_CHAPTERS } from './auftraege';
import { MEADOW_CHAPTER } from './auen';
import { FEST_CHAPTER } from './fest';
import { BELL_CHAPTER } from './glocke';
import { SOLIDS_CHAPTER } from './koerper';
import { MARKET_CHAPTER } from './markt';
import { MILL_CHAPTER } from './muehle';
import { RIDING_CHAPTER } from './reitstunde';

/** Alle mitgelieferten Geschichten. */
export const STORY_CHAPTERS: readonly StoryChapter[] = [MILL_CHAPTER, MARKET_CHAPTER, BELL_CHAPTER, MEADOW_CHAPTER, FEST_CHAPTER, RIDING_CHAPTER, SOLIDS_CHAPTER, ...ERRAND_CHAPTERS];
