/* Die Texte unter `content/neuigkeiten/` im Bündel. Nur nachgeladen (`import()`), damit sie nicht im Startpaket liegen. */
import { newsStamp, readNews } from './news';

const FILES = import.meta.glob<string>('../../../../content/neuigkeiten/**/*.md', { eager: true, query: '?raw', import: 'default' });

export const NEWS = readNews(FILES);
export const NEWS_STAMP = newsStamp(NEWS.entries);
