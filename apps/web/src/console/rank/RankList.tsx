import type { RankStats } from '@brett-und-blatt/online';
import { KnsList, KnsListItem } from '@brett-und-blatt/ui';
import { t } from '../../i18n';
import { Avatar } from '../../components/Avatar';

export interface RankRow {
  id: string;
  name: string;
  avatar: string;
  stats: RankStats;
  mine: boolean;
}

/** Schon sortierte Zeilen mit Platz, Bild, Name, Punkten, Siegen und Partien. */
export function RankList({ rows, label }: { rows: readonly RankRow[]; label: string }) {
  if (rows.length === 0) return <p className="kns-online-text kns-rank-text">{t('rank.listEmpty')}</p>;
  return (
    <KnsList aria-label={label}>
      {rows.map((row, i) => (
        <KnsListItem
          key={row.id}
          leading={
            <span>
              {i + 1}. <span aria-hidden="true"><Avatar value={row.avatar} own={row.mine} {...(row.mine ? {} : { pass: { id: row.id } })} /></span>
            </span>
          }
          title={row.mine ? `${row.name} (${t('rank.you')})` : row.name}
          meta={t('rank.meta', { points: row.stats.points, wins: row.stats.wins, games: row.stats.games })}
        />
      ))}
    </KnsList>
  );
}
