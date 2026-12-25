import type { StoryChapter } from '../story';
import { MARKET_CHAPTER } from './markt';
import { MILL_CHAPTER } from './muehle';

/** Alle mitgelieferten Geschichten. */
export const STORY_CHAPTERS: readonly StoryChapter[] = [MILL_CHAPTER, MARKET_CHAPTER];
