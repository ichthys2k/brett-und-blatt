import { createPasskey, createSync, passkeySupport, useSyncState } from '@brett-und-blatt/ui/sync';
import { KnsActionRow, KnsBanner, KnsInfoRow, KnsLinkRow, KnsSection } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState } from 'react';
import { t } from '../../i18n';
import { linkedAccounts } from '../../lib/accountLogin';
import { printEmergencyCard } from '../../lib/emergencyCard';
import { emergencyCard, isPartialPass, isPassError, passBlock, passServer, passSyncProblemText, usePassSyncProblems } from '../../lib/playerPass';
import { rescueLink } from '../../lib/classLogin';
import { paths } from '../../lib/router';
import { storage } from '../../lib/storage';
import { ConsoleAccountLinks } from './PassAccount';
import { PassVoice } from './PassVoice';
import { PLAYER_CODE_SUNSET_LABEL, playerCodeAccepted } from '../../lib/playerCodeSunset';

/*
 * „Geräte & Sicherheit“ (#736, Plan `docs/spiele/pass-anmeldung.md`, Abschnitt 10): Zustand statt Knöpfe. Die Sicherung
 * läuft von selbst (der Rettungscode entsteht, sobald der Pass online ist); darunter, was den Pass zusätzlich schützt,
 * als Kästchen: Rettungskarte, Konto, zweites Gerät, Passkey.
 */

const ago = (time: number | null): string => {
  if (!time) return t('security.notYet');
  const minutes = Math.round((Date.now() - time) / 60_000);
  if (minutes < 1) return t('security.justNow');
  if (minutes < 60) return t('security.minutesAgo', { n: minutes });
  return new Date(time).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' });
};

/** Was zum Schutz des Passes noch fehlt; für den Hinweis in der Übersicht des Passes. */
export function securityGaps(): number {
  const rescue = storage.loadRescue() === 'gesichert' ? 1 : 0;
  return 1 - rescue + (linkedAccounts().length > 0 || storage.loadSecondDevice() ? 0 : 1);
}

/** Zustand der Sicherung und die Kästchen. Legt den Rettungscode selbst an, sobald der Pass online ist. */
export function ConsoleSecurity() {
  const sync = useSyncState();
  const unsaved = passSyncProblemText(usePassSyncProblems());
  const [marked, setMarked] = useState(() => storage.loadRescue());
  const [passkey, setPasskey] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const created = useRef(false);
  const hasProfile = storage.loadProfile() !== null;
  const partial = isPartialPass();

  useEffect(() => {
    void passkeySupport().then((support) => setPasskey(support !== 'no'));
  }, []);

  // Rettungscode von selbst (#736): Ein Pass mit Namen bekommt ihn, sobald er online ist. Nicht bei „nur Name und Bild“ (#730).
  useEffect(() => {
    if (created.current || !hasProfile || partial || sync.code || sync.busy || !passServer()) return;
    created.current = true;
    void createSync(passBlock).catch(() => {
      created.current = false;
    });
  }, [hasProfile, partial, sync.code, sync.busy]);

  const card = emergencyCard();
  const linked = linkedAccounts().length > 0;
  const second = storage.loadSecondDevice();
  const keys = sync.passkeys.length > 0;
  const mark = (done: boolean) => (done ? '✅' : '⬜');

  if (!hasProfile)
    return (
      <>
        <KnsBanner>{t('security.noProfile')}</KnsBanner>
        <PassVoice />
      </>
    );

  return (
    <>
      {storage.loadPlayerCode() && playerCodeAccepted() && securityGaps() > 0 && (
        <KnsBanner tone="warning" title={t('sunset.title')}>
          {t('sunset.hint', { date: PLAYER_CODE_SUNSET_LABEL })}
        </KnsBanner>
      )}
      <KnsSection title={t('security.statusTitle')}>
        <KnsInfoRow label={sync.code ? t('security.saved') : t('security.saving')} value={sync.code ? ago(sync.lastSync) : '…'} />
        {sync.error && <KnsBanner tone="warning">{sync.error}</KnsBanner>}
        {unsaved && <KnsBanner tone="warning">{unsaved}</KnsBanner>}
      </KnsSection>

      <KnsSection title={t('security.checkTitle')} hint={t('security.checkHint')}>
        <KnsActionRow
          label={`${mark(marked === 'gesichert')} ${t('security.card')}`}
          hint={marked === 'gesichert' ? t('security.cardDone') : marked === 'gedruckt' ? t('rescue.printed') : t('security.cardHint')}
          action={marked === 'gedruckt' ? `✓ ${t('security.cardStored')}` : `🖨️ ${marked === 'gesichert' ? t('security.cardAgain') : t('rescue.print')}`}
          disabled={!card}
          onAction={() => {
            if (marked === 'gedruckt') {
              storage.saveRescue('gesichert');
              setMarked('gesichert');
              return;
            }
            if (!card) return;
            printEmergencyCard(card, rescueLink(card.syncCode));
            if (marked === null) {
              storage.saveRescue('gedruckt');
              setMarked('gedruckt');
            }
          }}
        />
        <KnsLinkRow label={`${mark(second)} ${t('security.second')}`} hint={t('security.secondHint')} href={paths.passSend} />
        <KnsInfoRow label={`${mark(linked)} ${t('security.account')}`} hint={t('security.accountHint')} value="" />
        {passkey && (
          <KnsActionRow
            label={`${mark(keys)} ${t('security.passkey')}`}
            hint={t('security.passkeyHint')}
            action="🔑"
            disabled={busy || sync.busy || !sync.code}
            onAction={() => {
              setBusy(true);
              setError(null);
              void createPasskey(passServer)
                .catch((failure) => setError(isPassError(failure) ? failure.message : t('online.serverError')))
                .finally(() => setBusy(false));
            }}
          />
        )}
        {error && <KnsBanner tone="danger">{error}</KnsBanner>}
      </KnsSection>

      <PassVoice />

      <ConsoleAccountLinks />

      <KnsSection title={t('pairing.sectionTitle')} hint={t('pairing.sectionHint')}>
        <KnsLinkRow label={t('passes.send')} href={paths.passSend} />
        <KnsLinkRow label={t('passes.fetch')} href={paths.passFetch} />
        <KnsLinkRow label={t('passes.classLogin')} href={paths.classLoginStart} />
      </KnsSection>
    </>
  );
}
