import type { Job } from '../types';
import { CHAPTER_1 } from './kapitel-1';
import { CHAPTER_2 } from './kapitel-2';
import { CHAPTER_3 } from './kapitel-3';
import { CHAPTER_4 } from './kapitel-4';
import { CHAPTER_5 } from './kapitel-5';
import { CHAPTER_6 } from './kapitel-6';
import { CHAPTER_7 } from './kapitel-7';
import { CHAPTER_8 } from './kapitel-8';

/** Alle Anliegen, nach Kapiteln. Kennungen nie umbenennen, sobald die Welt sie speichert. */
export const JOBS: readonly Job[] = [...CHAPTER_1, ...CHAPTER_2, ...CHAPTER_3, ...CHAPTER_4, ...CHAPTER_5, ...CHAPTER_6, ...CHAPTER_7, ...CHAPTER_8];

export const jobOf = (id: string): Job | undefined => JOBS.find((job) => job.id === id);
