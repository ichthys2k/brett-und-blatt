import { KnsBanner, KnsButton, KnsDialog, KnsEmpty, KnsField, KnsLinkRow, KnsPage, KnsSection, KnsTile } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { ConsoleProfileForm } from './ConsoleProfileForm';
import { ConsoleOrgNotice } from './ConsoleOrgNotice';
import { ConsoleEmojiKeypad, ConsoleQrScanner } from './ConsoleCodeEntry';
import { t } from '../i18n';
import { GAME_SERVER } from '../lib/online';
import { joinTextFromQr } from '../lib/qrScan';
import { VR_APP } from '../lib/server';
import { paths } from '../lib/router';
import { useOnlineHome } from '../lib/useOnlineHome';
import { ConsoleFrame } from './ConsoleFrame';
import { cityPeople } from './openRooms';
import { ConsoleNowList } from './ConsoleBoard';
import { MyRoomsShelf } from './OpenRoomsShelf';
import { SpielabendCard } from './SpielabendCard';
import { fetchMutschelbachStatus, mutschelbachOeffentlich } from '../lib/mutschelbachInstanz';
import { LOBBY_WORLD_ID } from '../lib/worlds';
import { consoleArt } from './consoleArt';

type Panel = null | 'new' | 'code';

/** Füllstand der öffentlichen Stadt, alle halbe Minute neu; 0 ohne Stadt oder ohne Antwort. */
function useCityPeople(): number {
  const [people, setPeople] = useState(0);
  useEffect(() => {
    if (!mutschelbachOeffentlich()) return undefined;
    let stopped = false;
    const load = () => void fetchMutschelbachStatus().then((status) => !stopped && setPeople(cityPeople(status)));
    load();
    const timer = window.setInterval(load, 30_000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, []);
  return people;
}

/**
 * „Jetzt“ unter Gemeinsam (#641, früher „Runden“ und „Schwarzes Brett“): Tisch eröffnen oder mit Code beitreten,
 * darunter Tische und Gesuche in einer Liste (`ConsoleBoard.tsx`). Logik in `lib/useOnlineHome.ts`.
 * `section="seek"` (`#/brett`) springt zu den Gesuchen.
 */
export function ConsoleOnline({ section }: { section?: 'seek' }) {
  const { profile, saveProfile, busy, error, setError, create, join, rooms } = useOnlineHome();
  const city = useCityPeople();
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

  // Offene Tische stehen in der Liste zuerst (`nowEntries`): dorthin rollen und den ersten Eintrag fokussieren.
  const showTables = () => {
    const list = document.querySelector<HTMLElement>('.kns-board-notes');
    list?.querySelector<HTMLElement>('a[href], button:not([disabled])')?.focus({ preventScroll: true });
    list?.scrollIntoView({ block: 'center' });
  };

  if (!GAME_SERVER) {
    return (
      <ConsoleFrame tab="together">
        <KnsPage title={t('console.now.title')}>
          <KnsEmpty icon="🌐" title={t('online.unavailable')} />
        </KnsPage>
      </ConsoleFrame>
    );
  }

  if (!profile && section !== 'seek') {
    return (
      <ConsoleFrame tab="together">
        <KnsPage title={t('console.online.who')} subtitle={t('console.online.whoHint')}>
          <ConsoleProfileForm initial={null} submitLabel={t('console.online.go')} onSave={saveProfile} />
        </KnsPage>
      </ConsoleFrame>
    );
  }

  return (
    <ConsoleFrame tab="together">
      <KnsPage title={t('console.now.title')} subtitle={t('console.online.subtitle')}>
        <ConsoleOrgNotice />
        {profile && (
          <KnsSection>
            <KnsLinkRow
              href={paths.pass}
              label={profile.name}
              hint={t('console.online.profile')}
              value={
                <span className="kns-online-avatar" aria-hidden="true">
                  <Avatar value={profile.avatar} own />
                </span>
              }
            />
          </KnsSection>
        )}

        <SpielabendCard openTables={rooms && rooms.some((room) => !room.running)} busy={busy} onShowTables={showTables} onCreate={() => void create(true)} />

        <ul className="kns-online-actions">
          <li>
            <KnsTile onActivate={() => setPanel('new')} art={consoleArt('online-neu', '✨')} title={t('console.online.create')} meta={t('console.online.createHint')} variant="link" data-kns-id="online:new" data-kns-autofocus="" aria-haspopup="dialog" />
          </li>
          <li>
            <KnsTile onActivate={() => setPanel('code')} art={consoleArt('online-code', '🔑')} title={t('online.join')} meta={t('console.online.joinHint')} variant="link" data-kns-id="online:code" aria-haspopup="dialog" />
          </li>
          <li>
            <KnsTile href={`${VR_APP}#taverne`} art={consoleArt('online-taverne', '🏰')} title={t('console.online.tavern')} meta={t('console.online.tavernHint')} variant="link" data-kns-id="online:taverne" />
          </li>
        </ul>

        {error && !panel && <KnsBanner tone="danger">{error}</KnsBanner>}

        <MyRoomsShelf />

        <ConsoleNowList
          rooms={rooms}
          now={now}
          focus={section === 'seek'}
          above={
            city > 0 && (
              <KnsSection>
                <KnsLinkRow href={paths.world(LOBBY_WORLD_ID)} label={city === 1 ? t('console.now.cityOne') : t('console.now.city', { n: city })} value={t('console.now.cityGo')} />
              </KnsSection>
            )
          }
        />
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
          <ConsoleEmojiKeypad onComplete={(code) => void join(code)} />
          <ConsoleQrScanner onFound={(text) => void join(text)} accept={joinTextFromQr} />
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

