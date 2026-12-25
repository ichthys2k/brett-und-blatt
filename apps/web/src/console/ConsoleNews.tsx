import { KnsButton, KnsPage, KnsSection } from '@brett-und-blatt/ui';
import { useEffect, useMemo, type ReactNode } from 'react';
import { t } from '../i18n';
import { localDate, planNews, type NewsDay, type NewsEntry, type NewsPlan, DAY_TASKS } from '../lib/news';
import { NEWS, NEWS_STAMP } from '../lib/newsData';
import { navigate } from '../lib/router';
import { markNewsSeen } from '../lib/useNewsUnseen';
import { ConsoleFrame } from './ConsoleFrame';
import './news.css';

const DATE = new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const SHORT = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const at = (date: string) => new Date(`${date}T00:00:00Z`);

/** `**fett**` als einzige Auszeichnung. */
function rich(text: string): ReactNode[] {
  return text.split('**').map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part));
}

/** „Probier das“ mit dem Knopf, der direkt an die Stelle springt. */
function Task({ task, link, id }: { task?: string | undefined; link?: string | undefined; id: string }) {
  if (!task && !link) return null;
  return (
    <div className="kns-news-task">
      {task && (
        <p>
          <strong>{t('news.try')}</strong> {task}
        </p>
      )}
      {link && (
        <KnsButton variant="primary" data-kns-id={`news:${id}`} aria-label={`${t('news.go')}: ${task ?? id}`} onClick={() => navigate(link)}>
          {t('news.go')}
        </KnsButton>
      )}
    </div>
  );
}

function Card({ entry }: { entry: NewsEntry }) {
  return (
    <article className="kns-news-card">
      <h3>{entry.title}</h3>
      <p>{rich(entry.text)}</p>
      {entry.tech && (
        <p className="kns-news-note">
          <strong>{t('news.tech')}</strong> {entry.tech}
        </p>
      )}
      {entry.needs && (
        <p className="kns-news-note">
          <strong>{t('news.needs')}</strong> {entry.needs}
        </p>
      )}
      <Task task={entry.task} link={entry.link} id={entry.id} />
    </article>
  );
}

function More({ count }: { count: number }) {
  return count > 0 ? <p className="kns-news-note">{t('news.more', { n: count })}</p> : null;
}

/** Gebündelt: je Punkt ein Satz, darunter höchstens zwei Aufträge. */
function Digest({ entries, more }: { entries: NewsEntry[]; more: number }) {
  return (
    <div className="kns-news-card">
      <ul>
        {entries.map((entry) => (
          <li key={entry.id}>
            {entry.link ? (
              <a href={entry.link} data-kns-id={`news:titel:${entry.id}`}>
                <strong>{entry.title}</strong>
              </a>
            ) : (
              <strong>{entry.title}</strong>
            )}
          </li>
        ))}
      </ul>
      <More count={more} />
      {entries
        .filter((entry) => entry.task && entry.link)
        .slice(0, DAY_TASKS)
        .map((entry) => (
          <Task key={entry.id} task={entry.task} link={entry.link} id={entry.id} />
        ))}
    </div>
  );
}

function DaySection({ day }: { day: NewsDay }) {
  return (
    <KnsSection title={DATE.format(at(day.date))}>
      <Digest entries={day.entries} more={day.more} />
    </KnsSection>
  );
}

function WeekSection({ week }: { week: NewsPlan['weeks'][number] }) {
  const range = `${SHORT.format(at(week.from))} – ${SHORT.format(at(week.to))}`;
  const summary = week.summary;
  return (
    <KnsSection title={summary ? summary.title : t('news.week')} hint={range}>
      {summary ? (
        <div className="kns-news-card">
          <ul>
            {summary.points.map((point) => (
              <li key={point}>{rich(point)}</li>
            ))}
          </ul>
          <Task task={summary.task} link={summary.link} id={summary.week} />
        </div>
      ) : (
        <Digest entries={week.entries} more={week.more} />
      )}
    </KnsSection>
  );
}

/** „Was ist neu?“: heute einzeln, gestern und diese Woche je Tag, alles Ältere je Woche. */
export function ConsoleNews() {
  const plan = useMemo(() => planNews(NEWS, localDate(new Date())), []);
  useEffect(() => markNewsSeen(NEWS_STAMP), []);
  return (
    <ConsoleFrame tab="me">
      <KnsPage title={t('news.title')} subtitle={t('news.subtitle')}>
        {plan.today && (
          <KnsSection title={t('news.today')}>
            {plan.today.entries.map((entry) => (
              <Card key={entry.id} entry={entry} />
            ))}
            <More count={plan.today.more} />
          </KnsSection>
        )}
        {plan.days.map((day) => (
          <DaySection key={day.date} day={day} />
        ))}
        {plan.weeks.map((week) => (
          <WeekSection key={week.week} week={week} />
        ))}
        <p className="kns-news-note">{t('news.bug')}</p>
      </KnsPage>
    </ConsoleFrame>
  );
}
