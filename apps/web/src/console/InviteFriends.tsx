import { KnsButton, KnsList, KnsListItem } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { t } from '../i18n';
import { knownCodes, useFeature } from '../lib/features';
import { inviteFriend, isInvited, useFriendNotes, useFriends } from '../lib/friends';
import { navigate, paths } from '../lib/router';
import { Avatar } from '../components/Avatar';

/** Freunde an diesen Tisch einladen (Lobby, Fenster „Einladen“). Nur gegenseitige Freunde, ohne Freitext. */
export function InviteFriends({ code, gameId }: { code: string; gameId?: string }) {
  const friends = useFriends();
  const push = useFeature('freunde-mitteilung', ...knownCodes());
  useFriendNotes(); // Zettel lesen, damit frisch gewonnene Freunde hier ihren Namen tragen
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  if (friends.length === 0) {
    return (
      <>
        <p className="kns-online-text">{t('invite.noFriends')}</p>
        <KnsButton onClick={() => navigate(paths.friends)}>🤝 {t('friends.add')}</KnsButton>
      </>
    );
  }
  return (
    <>
      <h3 className="kns-section-title">🤝 {t('invite.friends')}</h3>
      <p className="kns-online-text">{t(push ? 'invite.hintPush' : 'invite.hint')}</p>
      <div className="kns-tournament-list">
        <KnsList aria-label={t('invite.friends')}>
          {friends.map((f) => (
            <KnsListItem
              key={f.id}
              leading={<span aria-hidden="true"><Avatar value={f.avatar} /></span>}
              title={f.name}
              meta={failed === f.id ? t('invite.failed') : undefined}
              actions={
                <KnsButton
                  disabled={busy !== null || (failed !== f.id && isInvited(f.id, code))}
                  onClick={() => {
                    setBusy(f.id);
                    setFailed(null);
                    void inviteFriend(f.id, code, gameId).then((ok) => {
                      setBusy(null);
                      if (!ok) setFailed(f.id);
                    });
                  }}
                >
                  {failed !== f.id && isInvited(f.id, code) ? `✓ ${t('invite.sent')}` : t('invite.send')}
                </KnsButton>
              }
            />
          ))}
        </KnsList>
      </div>
    </>
  );
}
