import type { AccountProvider } from '@brett-und-blatt/ui/sync';
import { clearSyncError, connectWithPasskey, createPasskey, createSync, formatCode, passkeySupport, PLAYER_EMOJIS, syncNow, useSyncState } from '@brett-und-blatt/ui/sync';
import { KnsActionRow, KnsBanner, KnsButton, KnsCode, KnsConfirm, KnsDialog, KnsInfoRow, KnsLinkRow, KnsSection, KnsTextRow } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState } from 'react';
import { QrCode } from '../../components/OnlineParts';
import { t } from '../../i18n';
import { accountLabel, accountProviders, linkedAccounts, startAccount, type AccountIntent } from '../../lib/accountLogin';
import { later, never, offerDue, parseOffer, type AccountOffer } from '../../lib/accountOffer';
import { printEmergencyCard } from '../../lib/emergencyCard';
import { adoptCode, adoptLocked, changeSecret, createPlayerCode, emergencyCard, emergencyLink, hasLock, isPartialPass, isPassError, leavePass, passBlock, passServer, playerLink, renewPlayerCode, resetSecret, setSecret, takeLinkedCode } from '../../lib/playerPass';
import { paths } from '../../lib/router';
import { storage } from '../../lib/storage';
import { ConsolePartialPass, ConsoleRescue } from './PassShare';

/*
 * Unterreiter „Konto“ des Passes in der Konsole (#644, Nachbau von `PlayerPassPanel` und `AccountPanel`): Spielercode
 * mit QR, Code eingeben (Emoji-Tasten im Fenster), Schloss mit PIN, Rettungskarte, Sicherung und Passkey, Pass auf
 * diesem Gerät verlassen; dazu Google- und Microsoft-Konto. Abläufe aus `lib/playerPass.ts` und `lib/accountLogin.ts`.
 */

type Confirm = null | 'renew' | 'leave';

/** Spielerausweis: dieselbe Person auf mehreren Geräten. */
export function ConsolePlayerPass({ onChange }: { onChange: () => void }) {
  const sync = useSyncState();
  const [code, setCode] = useState(() => storage.loadPlayerCode());
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showQr, setShowQr] = useState(false);
  const [keys, setKeys] = useState(false);
  const [passkey, setPasskey] = useState(false);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const linkHandled = useRef(false);
  const [locked, setLocked] = useState(() => hasLock());
  const [pendingCode, setPendingCode] = useState<string | null>(null);
  const [secret, setSecretText] = useState('');
  const [oldSecret, setOldSecret] = useState('');
  const [cardInput, setCardInput] = useState('');
  const [forgot, setForgot] = useState(false);

  const run = async (task: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    clearSyncError();
    try {
      const result = await task();
      setCode(storage.loadPlayerCode());
      setLocked(hasLock());
      if (result !== false && done) setNotice(done);
      onChange();
    } catch (failure) {
      setError(isPassError(failure) ? failure.message : t('online.serverError'));
    } finally {
      setBusy(false);
    }
  };
  const adopt = (text: string) =>
    run(async () => {
      const ok = await adoptCode(text);
      if (ok === 'secret') {
        setPendingCode(text);
        return false;
      }
      if (ok) setInput('');
      // Ohne Passschlüssel kamen nur Name und Bild mit (#730); die Meldung sagt es gleich.
      if (ok && isPartialPass()) {
        setNotice(t('pass.adoptedPartial'));
        return false;
      }
      return ok;
    }, t('pass.adopted'));

  useEffect(() => {
    void passkeySupport().then((support) => setPasskey(support !== 'no'));
    if (linkHandled.current) return;
    linkHandled.current = true;
    const linked = takeLinkedCode();
    if (linked) void adopt(linked);
    // Der Link wird nur einmal eingelöst.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shownError = error ?? sync.error;
  return (
    <>
      <ConsolePartialPass />
      <KnsSection title={t('pairing.sectionTitle')} hint={t('pairing.sectionHint')}>
        <KnsLinkRow label={t('passes.fetch')} href={paths.passFetch} />
        <KnsLinkRow label={t('passes.send')} href={paths.passSend} />
      </KnsSection>
      <ConsoleRescue onChange={onChange} />
      <KnsSection title={`🪪 ${t('pass.title')}`} hint={t('pass.intro')}>
        {code ? (
          <>
            <div className="kns-row kns-row-wide">
              <KnsCode className="kns-code-long" value={code} label={t('pass.yourCode')} />
            </div>
            <KnsInfoRow label={t('pass.yourCode')} hint={t('pass.keepSecret')} value="" />
            <KnsActionRow label={t('pass.showQr')} action="▦" onAction={() => setShowQr(true)} />
            {!locked && <KnsActionRow label={t('pass.renew')} action="♻️" disabled={busy} onAction={() => setConfirm('renew')} />}
          </>
        ) : (
          <KnsActionRow label={t('pass.create')} action="🪪" variant="primary" disabled={busy} onAction={() => void run(createPlayerCode)} />
        )}
        <KnsLinkRow label={t('pass.chronik.link')} href={paths.pass} />
      </KnsSection>

      <KnsSection title={t('pass.enterLabel')} hint={t('pass.enterWarning')}>
        <KnsTextRow label={t('pass.enterLabel')} hint={t('pass.enterHint')} value={input} autoComplete="off" onChange={setInput} />
        <KnsActionRow label={t('pass.emojiKeys')} action="😀" onAction={() => setKeys(true)} />
        <KnsActionRow label={t('pass.enter')} action="➡️" variant="primary" disabled={busy || !input.trim()} onAction={() => void adopt(input)} />
      </KnsSection>

      {pendingCode && (
        <KnsSection title={t('pass.lockOpenLabel')} hint={t('pass.lockHow')}>
          <KnsTextRow label={t('pass.lockOpenLabel')} type="password" autoComplete="off" value={secret} onChange={setSecretText} />
          <KnsActionRow
            label={t('pass.lockOpen')}
            action="🔓"
            variant="primary"
            disabled={busy || !secret}
            onAction={() =>
              void run(async () => {
                await adoptLocked(pendingCode, secret);
                setPendingCode(null);
                setSecretText('');
                setInput('');
              }, t('pass.adopted'))
            }
          />
        </KnsSection>
      )}

      {code && (
        <KnsSection title={`🔒 ${t('pass.lockTitle')}`} hint={locked ? `${t('pass.lockOn')} ${t('pass.lockKeepsCode')}` : `${t('pass.lockIntro')} ${t('pass.lockHow')}`}>
          {locked ? (
            <>
              <KnsTextRow label={t('pass.lockOld')} type="password" autoComplete="off" value={oldSecret} onChange={setOldSecret} />
              <KnsTextRow label={t('pass.lockNew')} type="password" autoComplete="off" value={secret} onChange={setSecretText} />
              <KnsActionRow
                label={t('pass.lockChange')}
                action="🔑"
                disabled={busy || !oldSecret || !secret}
                onAction={() =>
                  void run(async () => {
                    await changeSecret(oldSecret, secret);
                    setOldSecret('');
                    setSecretText('');
                  }, t('pass.lockChanged'))
                }
              />
              <KnsActionRow label={t('pass.lockForgot')} action="❓" onAction={() => setForgot(true)} />
            </>
          ) : (
            <>
              <KnsTextRow label={t('pass.lockNew')} type="password" autoComplete="new-password" value={secret} onChange={setSecretText} />
              <KnsActionRow
                label={t('pass.lockSet')}
                action="🔒"
                disabled={busy || sync.busy || !secret}
                onAction={() =>
                  void run(async () => {
                    await setSecret(secret);
                    setSecretText('');
                  }, t('pass.lockSetDone'))
                }
              />
            </>
          )}
          {emergencyCard() && (
            <KnsActionRow
              label={t('pass.cardTitle')}
              hint={t('pass.cardHint')}
              action={`🖨️ ${t('pass.cardPrint')}`}
              onAction={() => {
                const card = emergencyCard();
                if (card) printEmergencyCard(card, emergencyLink(card.syncCode));
              }}
            />
          )}
        </KnsSection>
      )}

      <KnsSection title={`💾 ${t('pass.backup')}`} hint={sync.code ? undefined : t('pass.backupNone')}>
        {sync.code ? (
          <>
            <KnsInfoRow label={t('pass.backupCode')} value={formatCode(sync.code)} />
            <KnsActionRow label={t('pass.backupSync')} action="🔄" disabled={busy || sync.busy} onAction={() => void run(() => syncNow(passBlock))} />
            {passkey && <KnsActionRow label={t('pass.passkeyCreate')} action="🔑" disabled={busy || sync.busy} onAction={() => void run(() => createPasskey(passServer))} />}
          </>
        ) : (
          <>
            <KnsActionRow label={t('pass.backupCreate')} action="💾" disabled={busy || sync.busy} onAction={() => void run(() => createSync(passBlock))} />
            {passkey && <KnsActionRow label={t('pass.passkeyUse')} action="🔑" disabled={busy || sync.busy} onAction={() => void run(() => connectWithPasskey(passBlock), t('pass.adopted'))} />}
          </>
        )}
      </KnsSection>

      <KnsSection>
        <KnsActionRow label={t('pass.leave')} action="🚪" variant="danger" onAction={() => setConfirm('leave')} />
      </KnsSection>

      {notice && <KnsBanner floating>{notice}</KnsBanner>}
      {shownError && (
        <KnsBanner tone="danger" floating>
          {shownError}
        </KnsBanner>
      )}

      {showQr && code && (
        <KnsDialog title={t('pass.qrLabel')} size="m" onClose={() => setShowQr(false)}>
          <div className="kns-link-dialog">
            <QrCode text={playerLink(code)} label={t('pass.qrLabel')} />
          </div>
        </KnsDialog>
      )}
      {keys && (
        <KnsDialog
          title={t('pass.emojiKeys')}
          size="m"
          onClose={() => setKeys(false)}
          actions={
            <KnsButton variant="primary" onClick={() => setKeys(false)}>
              ✓
            </KnsButton>
          }
        >
          <p className="kns-link-text">{input || '…'}</p>
          <div className="kns-keypad-keys kns-keypad-wide" role="group" aria-label={t('pass.emojiKeys')}>
            {PLAYER_EMOJIS.map((emoji, index) => (
              <button key={emoji} type="button" className="kns-keypad-key" data-bub-autofocus={index === 0 ? '' : undefined} onClick={() => setInput((current) => current + emoji)}>
                {emoji}
              </button>
            ))}
          </div>
        </KnsDialog>
      )}
      {forgot && (
        <KnsDialog title={t('pass.lockForgot')} size="m" onClose={() => setForgot(false)}>
          <KnsSection>
            <KnsTextRow label={t('pass.lockCard')} autoComplete="off" value={cardInput} onChange={setCardInput} />
            <KnsTextRow label={t('pass.lockNew')} type="password" autoComplete="off" value={secret} onChange={setSecretText} />
            <KnsActionRow
              label={t('pass.lockReset')}
              action="🔑"
              variant="primary"
              disabled={busy || !cardInput || !secret}
              onAction={() =>
                void run(async () => {
                  await resetSecret(cardInput, secret);
                  setCardInput('');
                  setSecretText('');
                  setForgot(false);
                }, t('pass.lockResetDone'))
              }
            />
          </KnsSection>
        </KnsDialog>
      )}
      {confirm === 'renew' && (
        <KnsConfirm
          title={t('pass.renew')}
          text={t('pass.renewConfirm')}
          action={t('pass.renew')}
          danger
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            setConfirm(null);
            void run(renewPlayerCode);
          }}
        />
      )}
      {confirm === 'leave' && (
        <KnsConfirm
          title={t('pass.leave')}
          text={t('pass.leaveConfirm')}
          action={t('pass.leave')}
          danger
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            setConfirm(null);
            leavePass();
            setCode(null);
            setLocked(false);
            setPendingCode(null);
            setNotice(null);
            onChange();
          }}
        />
      )}
    </>
  );
}

/** Google- oder Microsoft-Konto als weiterer Weg in den Pass; nur, wenn der Server einen Anbieter eingerichtet hat. */
export function ConsoleAccountLinks() {
  const [providers, setProviders] = useState<AccountProvider[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const linked = linkedAccounts();
  useEffect(() => {
    void accountProviders().then(setProviders);
  }, []);
  if (providers.length === 0) return null;
  const go = async (intent: AccountIntent, provider: AccountProvider) => {
    setBusy(true);
    setError(null);
    try {
      await startAccount(intent, provider);
    } catch (failure) {
      setError(isPassError(failure) ? failure.message : 'Die Anmeldung lässt sich gerade nicht starten.');
      setBusy(false);
    }
  };
  return (
    <KnsSection
      title="🔗 Mit Konto anmelden"
      hint="Ein Google- oder Microsoft-Konto (auch Schul- und Arbeitskonto) als weiterer, freiwilliger Weg in deinen Pass. Der Server speichert nur einen Prüfwert. „Konto + PIN“ ist sicherer als „Nur Konto“; Kinder unter 16 brauchen dafür das Einverständnis der Eltern."
    >
      {providers.map((provider) => {
        const isLinked = linked.some((item) => item.provider === provider);
        return (
          <div key={provider} className="kns-row">
            <span className="kns-row-text">
              <span className="kns-row-label">{accountLabel(provider)}</span>
              {isLinked && <span className="kns-row-hint">verknüpft</span>}
            </span>
            <span className="kns-row-control">
              <KnsButton disabled={busy} onClick={() => void go('link', provider)}>
                {isLinked ? 'Neu verknüpfen' : 'Verknüpfen'}
              </KnsButton>
              {isLinked && (
                <KnsButton variant="quiet" disabled={busy} onClick={() => void go('unlink', provider)}>
                  Lösen
                </KnsButton>
              )}
            </span>
          </div>
        );
      })}
      {providers.map((provider) => (
        <KnsActionRow key={`login-${provider}`} label={`Neues Gerät? Mit ${accountLabel(provider)} anmelden`} action="➡️" disabled={busy} onAction={() => void go('login', provider)} />
      ))}
      {error && <KnsBanner tone="danger">{error}</KnsBanner>}
    </KnsSection>
  );
}

/** Anbieter, die der Spieleserver eingerichtet hat; leer, solange die Antwort fehlt oder keiner da ist. */
function useAccountProviders(): AccountProvider[] {
  const [providers, setProviders] = useState<AccountProvider[]>([]);
  useEffect(() => {
    let alive = true;
    void accountProviders()
      .then((list) => alive && setProviders(list))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return providers;
}

/** Microsoft zuerst (Schulkonten), Google daneben (#731). */
const providerOrder = (providers: AccountProvider[]) => [...providers].sort((a, b) => (a === 'microsoft' ? -1 : b === 'microsoft' ? 1 : 0));

/**
 * „Mit deinem Schulkonto verknüpfen?“ (#731): erscheint nach der ersten Anmeldung eines Passes auf einem Gerät, solange
 * kein Konto verknüpft ist. Später fragt nach sieben Tagen wieder, Nie nie mehr. Logik in `lib/accountOffer.ts`.
 */
export function ConsoleAccountOffer() {
  const providers = useAccountProviders();
  const [offer, setOffer] = useState(() => parseOffer(storage.loadAccountOffer()));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!offerDue(offer, linkedAccounts().length, providers.length, Date.now())) return null;
  const save = (next: AccountOffer) => {
    storage.saveAccountOffer(next);
    setOffer(next);
  };
  const go = async (provider: AccountProvider) => {
    setBusy(true);
    setError(null);
    try {
      await startAccount('link', provider);
    } catch (failure) {
      setError(isPassError(failure) ? failure.message : 'Die Anmeldung lässt sich gerade nicht starten.');
      setBusy(false);
    }
  };
  return (
    <KnsSection title={t('account.offer.title')} hint={t('account.offer.text')} className="kns-rescue">
      {providerOrder(providers).map((provider, index) => (
        <KnsActionRow key={provider} label={t('account.offer.link', { provider: accountLabel(provider) })} action="🔗" variant={index === 0 ? 'primary' : undefined} disabled={busy} onAction={() => void go(provider)} />
      ))}
      <KnsActionRow label={t('account.offer.later')} action="⏰" disabled={busy} onAction={() => save(later(Date.now()))} />
      <KnsActionRow label={t('account.offer.never')} action="✕" disabled={busy} onAction={() => save(never())} />
      {error && <KnsBanner tone="danger">{error}</KnsBanner>}
    </KnsSection>
  );
}

/**
 * Startseite eines Geräts ohne Pass (#731): „Schon einen Pass?“ mit „Mit Microsoft anmelden“ und „Mit Google anmelden“,
 * dazu der Weg zu den anderen Möglichkeiten (Rettungscode, Spielercode). Nur, wenn der Spieleserver Anbieter kennt.
 */
export function ConsoleAccountStart() {
  const providers = useAccountProviders();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (storage.loadProfile()) return null;
  const go = async (provider: AccountProvider) => {
    setBusy(true);
    setError(null);
    try {
      await startAccount('login', provider);
    } catch (failure) {
      setError(isPassError(failure) ? failure.message : 'Die Anmeldung lässt sich gerade nicht starten.');
      setBusy(false);
    }
  };
  return (
    <KnsSection title={t('account.start.title')} hint={t('account.start.text')}>
      {providerOrder(providers).map((provider, index) => (
        <KnsActionRow key={provider} label={t('account.start.login', { provider: accountLabel(provider) })} action="➡️" variant={index === 0 ? 'primary' : undefined} disabled={busy} onAction={() => void go(provider)} />
      ))}
      <KnsLinkRow label={t('passes.classLogin')} href={paths.classLoginStart} />
      <KnsLinkRow label={t('passes.fetch')} href={paths.passFetch} />
      <KnsLinkRow label={t('account.start.other')} href={paths.account} />
      {error && <KnsBanner tone="danger">{error}</KnsBanner>}
    </KnsSection>
  );
}
