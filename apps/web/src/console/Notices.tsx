import { KnsBanner, KnsButton, useInputContext } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState, type ReactElement } from 'react';
import { ShellNotice } from '../components/ShellNotice';
import { t } from '../i18n';
import { applyUpdateNow, useUpdateReady } from '../lib/appUpdate';
import { checkNotice, type RewardNotice } from '../lib/rewards';
import { navigate, paths, useRoute } from '../lib/router';

/** Höchstens so viele Meldungen gleichzeitig; weitere warten, bis eine geschlossen ist. */
export const NOTICES_MAX = 3;

/** Routen, auf denen der gesammelte Stufen-Hinweis erscheinen darf (nie mitten in einer Partie). */
const REWARD_ROUTES = new Set(['menu', 'home', 'pass']);

/** Sagt eine neu erschienene Meldung einmal an (Screenreader), ohne den Fokus zu nehmen. */
function useAnnounceOnce(text: string | null) {
  const ctx = useInputContext();
  const said = useRef<string | null>(null);
  useEffect(() => {
    if (!text || said.current === text) return;
    said.current = text;
    ctx?.announce(text);
  }, [text, ctx]);
}

function UpdateNotice() {
  useAnnounceOnce(t('update.available'));
  return (
    <KnsBanner
      tone="info"
      action={
        <KnsButton variant="primary" onClick={applyUpdateNow}>
          {t('update.apply')}
        </KnsButton>
      }
    >
      <p>{t('update.available')}</p>
    </KnsBanner>
  );
}

function RewardNoticeBanner({ notice, onClose }: { notice: RewardNotice; onClose: () => void }) {
  useAnnounceOnce(notice.text);
  return (
    <KnsBanner
      tone="success"
      title={`🏅 ${notice.title}`}
      onClose={onClose}
      action={
        <KnsButton
          variant="primary"
          onClick={() => {
            onClose();
            navigate(paths.pass);
          }}
        >
          {t('console.notice.toPass')}
        </KnsButton>
      }
    >
      <p>{notice.text}</p>
    </KnsBanner>
  );
}

/**
 * Gemeinsamer Meldungsstapel der Konsole (#653, U15): oben rechts (Hochformat: oben über die Breite), höchstens
 * drei Meldungen, weitere warten. Meldungen nehmen nie den Fokus; ihre Knöpfe erreicht man mit dem Steuerkreuz.
 * Wann eine Meldung erscheint, entscheiden weiter `lib/appUpdate.ts`, `lib/rewards.ts` und `lib/shellNotice.ts`.
 */
export function ConsoleNotices() {
  const route = useRoute();
  const updateReady = useUpdateReady();
  const [reward, setReward] = useState<RewardNotice | null>(null);
  // Nur einmal beim Start prüfen (wie `RewardBanner`); im StrictMode findet der zweite Aufruf nichts mehr.
  useEffect(() => {
    const found = checkNotice('start');
    if (found) setReward(found);
  }, []);

  const notices: ReactElement[] = [];
  if (updateReady) notices.push(<UpdateNotice key="update" />);
  notices.push(<ShellNotice key="shell" />);
  if (reward && REWARD_ROUTES.has(route.name)) notices.push(<RewardNoticeBanner key="reward" notice={reward} onClose={() => setReward(null)} />);

  return (
    <div className="kns-notices" role="region" aria-label={t('console.notice.region')}>
      {notices.slice(0, NOTICES_MAX)}
    </div>
  );
}
