import { RANK_MAX_PLACE, sortRanking, type RankStats } from '@brett-und-blatt/online';
import { KnsButton, KnsEmpty, KnsInfoRow, KnsList, KnsListItem, KnsPage, KnsSection, KnsToggleRow } from '@brett-und-blatt/ui';
import { useCallback, useEffect, useState } from 'react';
import { t } from '../../i18n';
import { loadClasses } from '../../lib/classes';
import { useFeature } from '../../lib/features';
import { publishNow, useFriendNotes, useFriends } from '../../lib/friends';
import { passBook } from '../../lib/passes';
import { storage } from '../../lib/storage';
import { navigate, paths } from '../../lib/router';
import { inPublicRank, parseRankBook, rankTotal, RANK_KEY, setInPublicRank, setSharesRankWithFriends, sharesRankWithFriends, useRankBook, useRankSwitch } from '../../lib/tafelRank';
import { publicRank, type PublicRankRow } from '../../lib/tafelRankServer';
import { ConsoleFrame } from '../ConsoleFrame';
import { ClassRank } from './ClassRank';
import { RankList, type RankRow } from './RankList';

/**
 * Rangliste der Tafelrunde: eigene Zahlen, Vergleich der Pässe auf diesem Gerät und im Freundeskreis (ohne Freigabe),
 * Klassen und öffentliche Liste nur hinter ihren Schaltern. Punkte: `packages/online/src/rank.ts`.
 */

/** Die Zahlen jedes Passes auf diesem Gerät (der aktive liegt unter dem Schlüssel selbst, die anderen in ihrer Ablage). */
function passRows(bots: boolean, active: RankStats): RankRow[] {
  const activeId = passBook.activeId();
  return passBook
    .list()
    .filter((entry) => !entry.guest)
    .map((entry) => {
      const stats = entry.id === activeId ? active : rankTotal(parseRankBook(passBook.readStored(entry.id, RANK_KEY)), bots);
      return { id: entry.id, name: entry.name || t('rank.noName'), avatar: entry.avatar || '🙂', stats, mine: entry.id === activeId };
    });
}

export function ConsoleRank() {
  const book = useRankBook();
  const [bots, setBots] = useState(true);
  const mine = rankTotal(book, bots);
  const all = rankTotal(book);
  const devicePasses = passRows(bots, mine);
  const passes = sortRanking(devicePasses.filter((row) => row.stats.games > 0));
  return (
    <ConsoleFrame tab="me">
      <KnsPage title={t('rank.title')} subtitle={t('rank.subtitle')}>
        <KnsSection title={t('rank.how')}>
          <p className="kns-online-text kns-rank-text">{t('rank.howText', { max: RANK_MAX_PLACE })}</p>
          <KnsToggleRow label={t('rank.bots')} hint={t('rank.botsHint')} checked={bots} onChange={setBots} />
        </KnsSection>
        <KnsSection title={t('rank.mine')}>
          {mine.games === 0 ? (
            <KnsEmpty icon="🏰" title={t('rank.none')} text={t(all.games > 0 ? 'rank.noneHumans' : 'rank.noneText')} action={<KnsButton variant="primary" onClick={() => navigate(paths.setup('tafelrunde'))}>{t('rank.play')}</KnsButton>} />
          ) : (
            <>
              <KnsInfoRow label={t('rank.points')} value={String(mine.points)} />
              <KnsInfoRow label={t('rank.games')} value={String(mine.games)} />
              <KnsInfoRow label={t('rank.wins')} value={String(mine.wins)} />
              <KnsInfoRow label={t('rank.places')} value={mine.places.map((n, i) => (n > 0 ? `${i + 1}. ${n}×` : null)).filter(Boolean).join(' · ')} />
            </>
          )}
        </KnsSection>
        {devicePasses.length > 1 && (
          <KnsSection title={t('rank.device')} hint={t('rank.deviceHint')}>
            <RankList rows={passes} label={t('rank.device')} />
          </KnsSection>
        )}
        <FriendRank mine={mine} allShared={all} />
        {loadClasses().map((item) => (
          <ClassRank key={item.code} code={item.code} name={item.name} />
        ))}
        <PublicRank />
      </KnsPage>
    </ConsoleFrame>
  );
}

function FriendRank({ mine, allShared }: { mine: RankStats; allShared: RankStats }) {
  const friends = useFriends();
  const { notes } = useFriendNotes();
  const share = useRankSwitch(sharesRankWithFriends);
  const profile = storage.loadProfile();
  const rows = friends.flatMap((f) => {
    const stats = notes.get(f.id)?.rank;
    return stats ? [{ id: f.id, name: f.name, avatar: f.avatar, stats, mine: false }] : [];
  });
  // Verglichen wird, was auch die Freunde sehen: alle gewerteten Partien.
  const list = sortRanking(rows.length > 0 ? [...rows, { id: 'me', name: profile?.name || t('rank.noName'), avatar: profile?.avatar || '🙂', stats: allShared, mine: true }] : []);
  return (
    <KnsSection title={t('rank.friends')} hint={t('rank.friendsHint')}>
      {friends.length === 0 ? (
        <KnsEmpty icon="🤝" title={t('rank.noFriends')} text={t('rank.noFriendsText')} action={<KnsButton onClick={() => navigate(paths.friends)}>{t('rank.toFriends')}</KnsButton>} />
      ) : (
        <>
          <KnsToggleRow
            label={t('rank.share')}
            hint={t('rank.shareHint')}
            checked={share}
            onChange={(on) => {
              setSharesRankWithFriends(on);
              void publishNow(true);
            }}
          />
          {list.length > 0 ? <RankList rows={list} label={t('rank.friends')} /> : <p className="kns-online-text kns-rank-text">{t('rank.friendsEmpty')}</p>}
          {mine.games === 0 && <p className="kns-online-text kns-rank-text">{t('rank.shareNone')}</p>}
        </>
      )}
    </KnsSection>
  );
}

function PublicRank() {
  const on = useFeature('tafelrunde-rangliste-offen');
  const joined = useRankSwitch(inPublicRank);
  const [rows, setRows] = useState<PublicRankRow[] | null>(null);
  const load = useCallback(() => void publicRank('board').then(setRows), []);
  useEffect(() => {
    if (on) load();
  }, [on, load]);
  if (!on) return null;
  return (
    <KnsSection title={t('rank.public')} hint={t('rank.publicHint')}>
      <KnsToggleRow
        label={t('rank.join')}
        hint={t('rank.joinHint')}
        checked={joined}
        onChange={(next) => {
          setInPublicRank(next);
          if (!next) void publicRank('forget').then(load);
        }}
      />
      {rows && rows.length > 0 ? (
        <KnsList aria-label={t('rank.public')}>
          {rows.map((row, i) => (
            <KnsListItem key={`${row.name}-${i}`} leading={<span>{i + 1}.</span>} title={row.mine ? `${row.name} (${t('rank.you')})` : row.name} meta={t('rank.meta', { points: row.stats.points, wins: row.stats.wins, games: row.stats.games })} />
          ))}
        </KnsList>
      ) : (
        <p className="kns-online-text kns-rank-text">{t('rank.publicEmpty')}</p>
      )}
    </KnsSection>
  );
}
