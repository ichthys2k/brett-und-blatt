import { KnsBanner, KnsButton, useInputContext } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { t } from '../i18n';
import { useFriendNotes, useFriends } from '../lib/friends';
import { inviteOf, type Invite } from '../lib/friendsCore';
import { games } from '../lib/registry';
import { rememberInvite } from '../lib/roomInvite';
import { navigate, paths } from '../lib/router';

/** Weggeklickte Einladungen (bis zum Neuladen). */
const closed = new Set<string>();

export function inviteText(name: string, invite: Invite): string {
  const game = games.find((info) => info.id === invite.game)?.name;
  return game ? t('invite.noticeGame', { name, game }) : t('invite.notice', { name });
}

function InviteNotice({ text, code, inviteKey, onClose }: { text: string; code: string; inviteKey?: string; onClose: () => void }) {
  const ctx = useInputContext();
  useEffect(() => ctx?.announce(text), [text]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <KnsBanner
      tone="info"
      title={`📨 ${text}`}
      onClose={onClose}
      action={
        <KnsButton
          variant="primary"
          onClick={() => {
            onClose();
            rememberInvite(code, inviteKey);
            navigate(paths.room(code));
          }}
        >
          {t('invite.join')}
        </KnsButton>
      }
    />
  );
}

/** Einladungen von Freunden als Meldung; nicht während einer Partie (die Liste der Routen steht in `Notices.tsx`). */
export function FriendInvites() {
  const friends = useFriends();
  const { notes } = useFriendNotes();
  const [, setTick] = useState(0);
  // Abgelaufene Einladungen verschwinden auch ohne neuen Zettel.
  useEffect(() => {
    const timer = window.setInterval(() => setTick((n) => n + 1), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const now = Date.now();
  return friends.map((f) => {
    const invite = inviteOf(notes.get(f.id), now);
    const key = invite ? `${f.id}:${invite.at}` : '';
    if (!invite || closed.has(key)) return null;
    return (
      <InviteNotice
        key={key}
        text={inviteText(f.name, invite)}
        code={invite.code}
        inviteKey={invite.key}
        onClose={() => {
          closed.add(key);
          setTick((n) => n + 1);
        }}
      />
    );
  });
}
