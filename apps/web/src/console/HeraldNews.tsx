import { KnsButton } from '@brett-und-blatt/ui';
import { useCallback, useEffect, useState } from 'react';
import { loadHeraldNews, pickHeraldNews, saveHeraldNews, type HeraldNewsState } from '../lib/heraldNews';
import { localDate, type NewsEntry } from '../lib/news';
import { navigate } from '../lib/router';

export interface HeraldNews {
  items: { entry: NewsEntry; done: boolean }[];
  announce: boolean;
  visit: (entry: NewsEntry) => void;
}

/** Die Neuigkeiten-Quests von heute; die Texte werden nachgeladen. */
export function useHeraldNews(enabled: boolean): HeraldNews {
  const [loaded, setLoaded] = useState<{ entries: readonly NewsEntry[]; state: HeraldNewsState } | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void import('../lib/newsData').then(({ NEWS }) => {
      if (!alive) return;
      const state = pickHeraldNews(loadHeraldNews(), NEWS.entries, localDate(new Date()));
      saveHeraldNews(state);
      setLoaded({ entries: NEWS.entries, state });
    });
    return () => {
      alive = false;
    };
  }, [enabled]);

  const visit = useCallback((entry: NewsEntry) => {
    const state = loadHeraldNews();
    if (state && !state.done.includes(entry.id)) saveHeraldNews({ ...state, done: [...state.done, entry.id] });
    setLoaded((l) => (l && !l.state.done.includes(entry.id) ? { ...l, state: { ...l.state, done: [...l.state.done, entry.id] } } : l));
    navigate(entry.link!);
  }, []);

  const items = !enabled || !loaded
    ? []
    : loaded.state.picks.flatMap((id) => {
        const entry = loaded.entries.find((e) => e.id === id);
        return entry ? [{ entry, done: loaded.state.done.includes(id) }] : [];
      });
  return { items, announce: items.length > 0 && !!loaded?.state.announce, visit };
}

/** Die Liste beim Ausrufer: was neu ist, was man dort tun kann, und der Knopf dorthin. */
export function HeraldNewsList({ news, id, onVisit }: { news: HeraldNews; id: string; onVisit?: () => void }) {
  if (news.items.length === 0) return null;
  return (
    <div className="kns-herald-news">
      <p className="kns-herald-news-title">Neu in Brett &amp; Blatt – probier es aus:</p>
      <ul>
        {news.items.map(({ entry, done }) => (
          <li key={entry.id}>
            <span>
              <strong>
                {done ? '✅ ' : ''}
                {entry.title}
              </strong>
              {entry.task && <span className="kns-herald-news-task">{entry.task}</span>}
            </span>
            <KnsButton
              data-kns-id={`${id}:${entry.id}`}
              aria-label={`Hin da: ${entry.title}${done ? ' (schon besucht)' : ''}`}
              onClick={() => {
                onVisit?.();
                news.visit(entry);
              }}
            >
              Hin da
            </KnsButton>
          </li>
        ))}
      </ul>
    </div>
  );
}
