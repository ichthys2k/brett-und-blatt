import { EMPTY_PICTURES } from './pictures';
import { parsePairingCode } from '@brett-und-blatt/online';
import { askConfirm, KnsBanner, KnsButton, KnsDialog, KnsEmpty, KnsInfoRow, KnsLinkRow, KnsList, KnsListItem, KnsSection, KnsTextRow, KnsToggleRow } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { t } from '../i18n';
import { knownCodes, useFeature } from '../lib/features';
import { disableFriendPush, enableFriendPush, useFriendPush } from '../lib/friendsPush';
import { pushAvailability } from '../lib/push';
import { followMode, inviteOf, presenceText } from '../lib/friendsCore';
import { inviteText } from './FriendInvites';
import { acceptFriendEnvelope, confirmFriendCode, enterFriendCode, friendCodeCheck, loadFriends, removeFriend, setPresenceOn, startFriendCode, useFriendNotes, useFriends, usePresenceOn, type PairingSession } from '../lib/friends';
import { formatPairingCode } from '../lib/pairing';
import { sendVrPass, startVrPass } from '../lib/vrPass';
import { currentVrLink } from '../lib/vrLink';
import { passBook } from '../lib/passes';
import { VrGamesDialog } from './ConsoleVrGames';
import { rememberInvite } from '../lib/roomInvite';
import { navigate, paths } from '../lib/router';
import { CheckEmojis, useCountdown, usePairingPoll } from './pass/ConsolePairing';
import { Avatar } from '../components/Avatar';

/**
 * Abschnitt „Freunde“ auf „Meine Leute“, Freunde und Anwesenheit (#1120): Sichtbarkeit (Standard aus), Freundesliste mit Anwesenheit und
 * „Nachkommen“, Freundescode zeigen bzw. eingeben (über den Kopplungsweg mit Prüfbild). Logik in `lib/friends.ts`.
 */
export function FriendsSection({ code }: { code?: string }) {
  const friends = useFriends();
  const visible = usePresenceOn();
  const pushFeature = useFeature('freunde-mitteilung', ...knownCodes());
  const push = useFriendPush();
  const availability = pushAvailability();
  const setPush = (on: boolean) => {
    void (on ? enableFriendPush(loadFriends()).then((r) => (r.ok ? null : r.reason)) : disableFriendPush(loadFriends()).then(() => null)).then((problem) => {
      if (problem) setNotice(t(problem === 'denied' ? 'push.denied' : 'push.error'));
    });
  };
  const { notes, refresh } = useFriendNotes();
  const [now, setNow] = useState(() => Date.now());
  const [flow, setFlow] = useState<'show' | 'enter' | 'vr' | 'vrGames' | null>(code ? 'enter' : null);
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);
  return (
    <div className="kns-people-part">
      <h2 className="kns-section-title">🤝 {t('friends.title')}</h2>
      <p className="kns-page-sub">{t('friends.subtitle')}</p>
        {notice && (
          <KnsBanner tone="info" onClose={() => setNotice(null)}>
            {notice}
          </KnsBanner>
        )}
        <KnsSection title={t('friends.visibility')}>
          <KnsToggleRow label={t('friends.visibleLabel')} hint={t('friends.visibleHint')} checked={visible} onChange={setPresenceOn} />
          {pushFeature && availability === 'ready' && <KnsToggleRow label={t('friends.pushLabel')} hint={t('friends.pushHint')} checked={push} onChange={setPush} />}
          {pushFeature && (availability === 'needsInstall' || availability === 'blocked') && <KnsInfoRow label={t('friends.pushLabel')} hint={t(availability === 'blocked' ? 'push.blocked' : 'push.ios')} value="nicht möglich" />}
        </KnsSection>
        <KnsSection title={t('friends.list')}>
          {friends.length === 0 ? (
            <KnsEmpty image={EMPTY_PICTURES.keineFreunde} title={t('friends.none')} text={t('friends.noneText')} />
          ) : (
            <KnsList aria-label={t('friends.list')}>
              {friends.map((f) => {
                const note = notes.get(f.id);
                const mode = followMode(note, now);
                const roomCode = note?.presence?.code;
                const invite = inviteOf(note, now);
                return (
                  <KnsListItem
                    key={f.id}
                    leading={<span aria-hidden="true"><Avatar value={f.avatar} /></span>}
                    title={f.name}
                    meta={invite ? inviteText(f.name, invite) : presenceText(note, now)}
                    actions={
                      <>
                        {invite && (
                          <KnsButton variant="primary" onClick={() => {
                              rememberInvite(invite.code, invite.key);
                              navigate(paths.room(invite.code));
                            }}>
                            {t('invite.join')}
                          </KnsButton>
                        )}
                        {!invite && mode === 'direct' && roomCode && (
                          <KnsButton variant="primary" onClick={() => navigate(paths.room(roomCode))}>
                            {t('friends.follow')}
                          </KnsButton>
                        )}
                        {!invite && mode === 'knock' && roomCode && (
                          <KnsButton onClick={() => navigate(paths.roomKnock(roomCode))}>
                            {t('friends.knock')}
                          </KnsButton>
                        )}
                        <KnsButton
                          variant="quiet"
                          onClick={() => {
                            void askConfirm(t('friends.removeConfirm', { name: f.name })).then((ok) => ok && void removeFriend(f.id));
                          }}
                        >
                          {t('friends.remove')}
                        </KnsButton>
                      </>
                    }
                  />
                );
              })}
            </KnsList>
          )}
        </KnsSection>
        <KnsSection title={t('rank.title')}>
          <KnsLinkRow label={t('rank.open')} hint={t('rank.openHint')} href={paths.rank} />
        </KnsSection>
        <KnsSection title={t('friends.add')}>
          <div className="kns-friends-actions">
            <KnsButton variant="primary" onClick={() => setFlow('show')}>
              🤝 {t('friends.show')}
            </KnsButton>
            <KnsButton onClick={() => setFlow('enter')}>⌨️ {t('friends.enter')}</KnsButton>
          </div>
        </KnsSection>
        <KnsSection title={t('vrPass.title')} hint={t('vrPass.hint')}>
          <div className="kns-friends-actions">
            <KnsButton onClick={() => setFlow('vr')}>🥽 {t('vrPass.show')}</KnsButton>
            <KnsButton
              onClick={() => {
                const problem = passBook.activeIsGuest() ? 'vrGames.guest' : currentVrLink() ? null : 'vrGames.unlinked';
                if (problem) setNotice(t(problem));
                else setFlow('vrGames');
              }}
            >
              🏅 {t('vrGames.show')}
            </KnsButton>
          </div>
        </KnsSection>
        {flow === 'vr' && (
          <ShowCode
            title={t('vrPass.show')}
            hint={t('vrPass.showHint')}
            start={startVrPass}
            confirm={sendVrPass}
            onClose={() => setFlow(null)}
            onDone={() => {
              setFlow(null);
              setNotice(t('vrPass.done'));
            }}
          />
        )}
        {flow === 'vrGames' && (
          <VrGamesDialog
            onClose={() => setFlow(null)}
            onDone={(count) => {
              setFlow(null);
              setNotice(t('vrGames.done', { count }));
            }}
          />
        )}
        {flow === 'show' && (
          <ShowCode
            onClose={() => setFlow(null)}
            onDone={() => {
              setFlow(null);
              setNotice(t('friends.done'));
              refresh();
            }}
          />
        )}
        {flow === 'enter' && (
          <EnterCode
            initial={code}
            onClose={() => setFlow(null)}
            onDone={() => {
              setFlow(null);
              setNotice(t('friends.done'));
              refresh();
            }}
          />
        )}
    </div>
  );
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * Code zeigen, auf das andere Gerät warten, Prüfbild vergleichen, bestätigen. Für Freundescodes und für die
 * VR-Brille (#1123) – nur Anlegen, Bestätigen und Texte unterscheiden sich.
 */
function ShowCode({ onClose, onDone, title = t('friends.show'), hint = t('friends.showHint'), start = startFriendCode, confirm = (s: PairingSession) => confirmFriendCode(s).then(() => undefined) }: { onClose: () => void; onDone: () => void; title?: string; hint?: string; start?: () => Promise<PairingSession>; confirm?: (session: PairingSession) => Promise<void> }) {
  const [session, setSession] = useState<PairingSession | null>(null);
  const [check, setCheck] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const left = useCountdown(session?.expires ?? null);
  useEffect(() => {
    void start().then(setSession, (e) => setError(message(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  usePairingPoll(
    session,
    !check,
    (next) => {
      setSession(next);
      void friendCodeCheck(next).then(setCheck);
    },
    () => undefined,
    () => setError(t('friends.expired')),
  );
  return (
    <KnsDialog title={title} onClose={onClose} actions={<KnsButton onClick={onClose}>{t('friends.cancel')}</KnsButton>}>
      {error && <KnsBanner tone="danger">{error}</KnsBanner>}
      {!error && session && !check && (
        <>
          <p className="kns-pairing-short" aria-label={t('pairing.codeLabel', { code: session.code.split('').join(' ') })}>
            {formatPairingCode(session.code)}
          </p>
          <p className="kns-page-sub">{hint}</p>
          <p className="kns-page-sub" role="status">
            {t('friends.waiting')} {left}
          </p>
        </>
      )}
      {!error && session && check && (
        <>
          <p>{t('friends.compare')}</p>
          <CheckEmojis check={check} />
          <p className="kns-page-sub">{t('friends.compareHint')}</p>
          <KnsButton
            variant="primary"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void confirm(session).then(onDone, (e) => {
                setBusy(false);
                setError(message(e));
              });
            }}
          >
            {t('friends.confirm')}
          </KnsButton>
        </>
      )}
    </KnsDialog>
  );
}

/** Code eingeben, Prüfbild zeigen, auf die Bestätigung warten. */
function EnterCode({ initial, onClose, onDone }: { initial?: string; onClose: () => void; onDone: () => void }) {
  const [text, setText] = useState(initial ?? '');
  const [session, setSession] = useState<PairingSession | null>(null);
  const [check, setCheck] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const join = () => {
    const code = parsePairingCode(text);
    if (!code) return setError(t('friends.badCode'));
    setError(null);
    void enterFriendCode(code).then(
      (s) => {
        setSession(s);
        void friendCodeCheck(s).then(setCheck);
      },
      (e) => setError(message(e)),
    );
  };
  usePairingPoll(
    session,
    true,
    () => undefined,
    (envelope, s) => void acceptFriendEnvelope(s, envelope).then(onDone, (e) => setError(message(e))),
    () => setError(t('friends.expired')),
  );
  return (
    <KnsDialog title={t('friends.enter')} onClose={onClose} actions={<KnsButton onClick={onClose}>{t('friends.cancel')}</KnsButton>}>
      {error && <KnsBanner tone="danger">{error}</KnsBanner>}
      {!session ? (
        <>
          <KnsTextRow label={t('friends.codeLabel')} value={text} onChange={setText} placeholder={t('friends.codePlaceholder')} maxLength={12} autoComplete="off" />
          <KnsButton variant="primary" onClick={join}>
            {t('friends.join')}
          </KnsButton>
        </>
      ) : (
        <>
          <p>{t('friends.compare')}</p>
          {check && <CheckEmojis check={check} />}
          <p className="kns-page-sub" role="status">
            {t('friends.waitConfirm')}
          </p>
        </>
      )}
    </KnsDialog>
  );
}
