import { KnsBanner, KnsButton, KnsDialog, KnsList, KnsListItem } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { t } from '../i18n';
import { formatPairingCode, sessionCheck, type PairingSession } from '../lib/pairing';
import { findGame } from '../lib/registry';
import { bookVrGames, openVrGames, startVrGames, type VrGameOffer } from '../lib/vrGames';
import { currentVrLink } from '../lib/vrLink';
import { outcomeFor } from '../lib/partiebuch';
import { CheckEmojis, useCountdown, usePairingPoll } from './pass/ConsolePairing';

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));
const dateFormat = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });

/**
 * „Partien aus der Brille holen“: Code zeigen, Prüfbild vergleichen (die Brille schickt), Liste ansehen und erst mit
 * „Übernehmen“ buchen. Logik in `lib/vrGames.ts`.
 */
export function VrGamesDialog({ onClose, onDone }: { onClose: () => void; onDone: (count: number) => void }) {
  const [session, setSession] = useState<PairingSession | null>(null);
  const [check, setCheck] = useState<string[] | null>(null);
  const [offers, setOffers] = useState<VrGameOffer[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Beim Öffnen gemerkt: Wechselt inzwischen der Pass, wird nicht gebucht.
  const [link] = useState(currentVrLink);
  const left = useCountdown(session?.expires ?? null);
  useEffect(() => {
    void startVrGames().then(setSession, (e) => setError(message(e)));
  }, []);
  usePairingPoll(
    session,
    !offers && !error,
    (next) => {
      setSession(next);
      void sessionCheck(next).then(setCheck);
    },
    (envelope, s) => void openVrGames(s, envelope).then(setOffers, (e) => setError(message(e))),
    () => setError(t('friends.expired')),
  );
  const open = offers?.filter((offer) => !offer.booked) ?? [];
  return (
    <KnsDialog
      title={t('vrGames.show')}
      onClose={onClose}
      actions={
        <>
          {open.length > 0 && (
            <KnsButton variant="primary" onClick={() => onDone(bookVrGames(open, link))}>
              {t('vrGames.take')}
            </KnsButton>
          )}
          <KnsButton onClick={onClose}>{t('friends.cancel')}</KnsButton>
        </>
      }
    >
      {error && <KnsBanner tone="danger">{error}</KnsBanner>}
      {!error && !offers && session && !check && (
        <>
          <p className="kns-pairing-short" aria-label={t('pairing.codeLabel', { code: session.code.split('').join(' ') })}>
            {formatPairingCode(session.code)}
          </p>
          <p className="kns-page-sub">{t('vrGames.showHint')}</p>
          <p className="kns-page-sub" role="status">
            {t('vrGames.waiting')} {left}
          </p>
        </>
      )}
      {!error && !offers && check && (
        <>
          <p>{t('vrGames.compare')}</p>
          <CheckEmojis check={check} />
        </>
      )}
      {!error && offers && offers.length === 0 && <p>{t('vrGames.none')}</p>}
      {!error && offers && offers.length > 0 && (
        <KnsList aria-label={t('vrGames.show')}>
          {offers.map(({ game, booked }) => (
            <KnsListItem
              key={game.sessionId}
              leading={<span aria-hidden="true">{findGame(game.gameId)?.emoji}</span>}
              title={findGame(game.gameId)?.name ?? game.gameId}
              meta={[dateFormat.format(game.endedAt), t(`vrGames.${outcomeFor(game.result, game.seat)}`), ...(booked ? [t('vrGames.booked')] : [])].join(' · ')}
            />
          ))}
        </KnsList>
      )}
    </KnsDialog>
  );
}
