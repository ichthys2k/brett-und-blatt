/* Die Texte unter `content/neuigkeiten/` im Bündel. Nur nachgeladen (`import()`), damit sie nicht im Startpaket liegen. */
import { localDate, newsStamp, readNews, released } from './news';

const FILES = import.meta.glob<string>('../../../../content/neuigkeiten/**/*.md', { eager: true, query: '?raw', import: 'default' });

const all = readNews(FILES);
export const NEWS = { ...all, entries: released(all.entries, localDate(new Date())) };
export const NEWS_STAMP = newsStamp(NEWS.entries);
