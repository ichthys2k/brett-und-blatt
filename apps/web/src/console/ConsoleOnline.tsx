import { KnsBanner, KnsButton, KnsDialog, KnsEmpty, KnsField, KnsLinkRow, KnsList, KnsListItem, KnsPage, KnsSection, KnsTile } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { EmojiKeypad, ProfileForm } from '../components/OnlineParts';
import { formatTimeAgo, openRoomSeatsText } from '../components/OpenRooms';
import { OrgRequestNotice } from '../components/OrgRequestNotice';
import { QrScanner } from '../components/QrScanner';
import { t } from '../i18n';
import { GAME_SERVER } from '../lib/online';
import { paths } from '../lib/router';
import { useOnlineHome } from '../lib/useOnlineHome';
import { ConsoleFrame } from './ConsoleFrame';

type Panel = null | 'new' | 'code';

/**
 * Online spielen in der Konsole (#641, U6): zwei große Aktionen „Raum eröffnen“ und „Mit Code beitreten“, darunter
 * die offenen Runden. Logik in `lib/useOnlineHome.ts`, gemeinsam mit der klassischen Seite.
 */
export function ConsoleOnline() {
  const { profile, saveProfile, busy, error, setError, create, join, rooms } = useOnlineHome();
  const [panel, setPanel] = useState<Panel>(null);
  const [pasted, setPasted] = useState('');
  // „vor 3 Min.“ soll mitlaufen, auch wenn keine neue Liste kommt.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const close = () => {
    setPanel(null);
    setError(null);
  };

  // Im Fenster „Raum beitreten“ beginnt der Controller beim ersten Bild, nicht beim Schließen-Knopf.
  useEffect(() => {
    if (panel !== 'code') return undefined;
    const frame = requestAnimationFrame(() => {
      const active = document.activeElement;
      if (active?.classList.contains('kns-dialog-close')) document.querySelector<HTMLElement>('.kns-online-embed button:not([disabled])')?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [panel]);

  if (!GAME_SERVER) {
    return (
      <ConsoleFrame tab="online">
        <KnsPage title={t('online.title')}>
          <KnsEmpty icon="🌐" title={t('online.unavailable')} />
        </KnsPage>
      </ConsoleFrame>
    );
  }

  if (!profile) {
    return (
      <ConsoleFrame tab="online">
        <KnsPage title={t('console.online.who')} subtitle={t('console.online.whoHint')}>
          <KnsSection>
            <div className="kns-online-embed">
              <ProfileForm initial={null} submitLabel={t('console.online.go')} onSave={saveProfile} />
            </div>
          </KnsSection>
        </KnsPage>
      </ConsoleFrame>
    );
  }

  return (
    <ConsoleFrame tab="online">
      <KnsPage title={t('online.title')} subtitle={t('console.online.subtitle')}>
        <OrgRequestNotice />
        <KnsSection>
          <KnsLinkRow
            href={paths.pass}
            label={profile.name}
            hint={t('console.online.profile')}
            value={
              <span className="kns-online-avatar" aria-hidden="true">
                <Avatar value={profile.avatar} />
              </span>
            }
          />
        </KnsSection>

        <ul className="kns-online-actions">
          <li>
            <KnsTile onActivate={() => setPanel('new')} art="✨" title={t('console.online.create')} meta={t('console.online.createHint')} variant="link" data-kns-id="online:new" data-kns-autofocus="" aria-haspopup="dialog" />
          </li>
          <li>
            <KnsTile onActivate={() => setPanel('code')} art="🔑" title={t('online.join')} meta={t('console.online.joinHint')} variant="link" data-kns-id="online:code" aria-haspopup="dialog" />
          </li>
        </ul>

        {error && !panel && <KnsBanner tone="danger">{error}</KnsBanner>}

        <KnsSection title={t('home.openGames')}>
          <div className="kns-online-rooms" aria-live="polite">
            {!rooms || rooms.length === 0 ? (
              <KnsEmpty icon={rooms ? '🌙' : '⏳'} title={rooms ? t('home.openGames.none') : t('online.connecting')} text={rooms ? t('console.online.emptyHint') : undefined} />
            ) : (
              <KnsList>
                {rooms.map((room) => (
                  <KnsListItem
                    key={room.code}
                    focusId={`room:${room.code}`}
                    leading={room.gameEmoji}
                    title={room.gameName}
                    meta={`${room.hostAvatar} ${room.hostName} · ${openRoomSeatsText(room)} · ${formatTimeAgo(room.updatedAt, now)}`}
                    trailing={room.running ? t('join.watch') : t('home.openGames.join')}
                    label={`${room.gameName}, ${room.hostName}, ${openRoomSeatsText(room)}: ${room.running ? t('join.watch') : t('home.openGames.join')}`}
                    href={paths.room(room.code)}
                  />
                ))}
              </KnsList>
            )}
          </div>
        </KnsSection>
      </KnsPage>

      {panel === 'new' && (
        <KnsDialog
          title={t('console.online.create')}
          size="s"
          onClose={close}
          actions={<KnsButton onClick={close}>{t('console.options.cancel')}</KnsButton>}
        >
          <p className="kns-online-text">{t('console.online.who.play')}</p>
          <div className="kns-online-choices">
            <KnsButton variant="primary" size="l" disabled={busy} data-bub-autofocus="" onClick={() => void create(true)}>
              {t('console.online.public')}
            </KnsButton>
            <KnsButton size="l" disabled={busy} onClick={() => void create(false)}>
              {t('console.online.private')}
            </KnsButton>
          </div>
          {error && <KnsBanner tone="danger">{error}</KnsBanner>}
        </KnsDialog>
      )}

      {panel === 'code' && (
        <KnsDialog title={t('online.join')} size="m" onClose={close}>
          <p className="kns-online-text">{t('online.codeHint')}</p>
          <div className="kns-online-embed">
            <EmojiKeypad onComplete={(code) => void join(code)} />
            <QrScanner onFound={(text) => void join(text)} />
          </div>
          <form
            className="kns-online-paste"
            onSubmit={(event) => {
              event.preventDefault();
              void join(pasted);
            }}
          >
            <KnsField label={t('console.online.paste')}>
              <input type="text" placeholder="🦊🍎🚀🎈" value={pasted} onChange={(event) => setPasted(event.target.value)} />
            </KnsField>
            <KnsButton type="submit" variant="primary">
              {t('online.enter')}
            </KnsButton>
          </form>
          {error && <KnsBanner tone="danger">{error}</KnsBanner>}
        </KnsDialog>
      )}
    </ConsoleFrame>
  );
}

