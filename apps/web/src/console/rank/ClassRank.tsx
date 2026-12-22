import { KnsSection } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { t } from '../../i18n';
import { classData } from '../../lib/classes';
import { useFeature } from '../../lib/features';
import type { ClassRankRow } from '../../lib/tafelRankServer';
import { RankList } from './RankList';

/** Rangliste einer Klasse (nur mit Schalter `tafelrunde-rangliste`; ohne ihn erscheint ein kurzer Hinweis). */
export function ClassRank({ code, name }: { code: string; name: string }) {
  const on = useFeature('tafelrunde-rangliste', code);
  const [rows, setRows] = useState<ClassRankRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!on) return;
    let alive = true;
    void classData<{ board: ClassRankRow[] }>(code, 'rankBoard').then((data) => {
      if (!alive) return;
      if (data) setRows(data.board);
      else setFailed(true);
    });
    return () => void (alive = false);
  }, [on, code]);
  return (
    <KnsSection title={t('rank.class', { name })} hint={on ? t('rank.classHint') : undefined}>
      {!on ? <p className="kns-online-text kns-rank-text">{t('rank.classOff')}</p> : failed ? <p className="kns-online-text kns-rank-text">{t('rank.classUnavailable')}</p> : rows && <RankList rows={rows} label={t('rank.class', { name })} />}
    </KnsSection>
  );
}
