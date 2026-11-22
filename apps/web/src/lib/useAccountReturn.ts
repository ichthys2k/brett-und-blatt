import type { AccountSession } from '@brett-und-blatt/ui/sync';
import { useEffect, useRef, useState } from 'react';
import { accountLabel, clearPendingAccount, linkWithAccount, openWithAccount, pinFor, returnedAccount, unlinkWithAccount, type ReturnedAccount } from './accountLogin';
import { adoptAccountPass, isPassError, passForAccount } from './playerPass';
import { storage } from './storage';

export const ACCOUNT_ERRORS: Record<string, string> = {
  abgelaufen: 'Die Anmeldung ist abgelaufen. Bitte noch einmal anmelden.',
  abgebrochen: 'Die Anmeldung wurde abgebrochen.',
  anmeldung: 'Die Anmeldung beim Anbieter ist fehlgeschlagen. Bitte noch einmal versuchen.',
  'nicht-eingerichtet': 'Die Anmeldung mit diesem Anbieter ist auf dem Spieleserver noch nicht eingerichtet.',
};

/**
 * Rückkehr vom Anbieter (`#/konto?ticket=…`, #154): Ticket einlösen, dann verknüpfen, öffnen oder lösen. Aus
 * `screens/Account.tsx` herausgelöst (#652); die Rückfrage beim Ersetzen eines Passes stellt die Oberfläche
 * (`confirmReplace`).
 */
export function useAccountReturn(ticket: string | undefined, error: string | undefined, reason: string | undefined, confirmReplace: (text: string) => Promise<boolean>) {
  const [state, setState] = useState<ReturnedAccount | null>(null);
  const [message, setMessage] = useState<string | null>(error ? `${ACCOUNT_ERRORS[error] ?? 'Die Anmeldung ist fehlgeschlagen.'}${reason ? ` (Grund: ${reason})` : ''}` : null);
  const [busy, setBusy] = useState(!!ticket && !error);
  const [withPin, setWithPin] = useState(false);
  const [pin, setPin] = useState('');
  const [done, setDone] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (!ticket || error || started.current) return;
    started.current = true;
    // Das Ticket aus der Adresse nehmen, damit es nicht in Verlauf oder Lesezeichen bleibt.
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/konto`);
    void returnedAccount(ticket)
      .then((result) => {
        if (!result) setMessage('Die Anmeldung gibt es nicht mehr. Bitte noch einmal anmelden.');
        else setState(result);
      })
      .catch((failure) => setMessage(isPassError(failure) ? failure.message : 'Keine Verbindung zum Spieleserver.'))
      .finally(() => setBusy(false));
  }, [ticket, error]);

  const finish = (text: string) => {
    clearPendingAccount();
    setState(null);
    setDone(text);
  };

  const run = async (task: (session: AccountSession) => Promise<void>) => {
    if (!state) return;
    setBusy(true);
    setMessage(null);
    try {
      await task(state.session);
    } catch (failure) {
      setMessage(isPassError(failure) ? failure.message : 'Das hat nicht geklappt. Bitte noch einmal versuchen.');
    } finally {
      setBusy(false);
    }
  };

  const secretsFor = async (session: AccountSession) => {
    const secret = pin.trim();
    if (!/^[0-9]{6}$/.test(secret) && secret.length < 8) throw new Error('pin');
    return pinFor(session, secret);
  };
  const needPin = (failure: unknown) => !isPassError(failure) && failure instanceof Error && failure.message === 'pin';

  const link = () =>
    run(async (session) => {
      try {
        const pass = await passForAccount();
        await linkWithAccount(session, pass, withPin ? await secretsFor(session) : undefined);
        finish(`Dein Pass ist mit deinem ${accountLabel(session.provider)}-Konto verknüpft. Auf einem neuen Gerät kannst du dich jetzt mit dem Konto anmelden.`);
      } catch (failure) {
        if (needPin(failure)) setMessage('PIN: sechs Ziffern. Passwort: mindestens 8 Zeichen.');
        else throw failure;
      }
    });

  const open = () =>
    run(async (session) => {
      try {
        const pass = await openWithAccount(session, state?.pin ? await secretsFor(session) : undefined);
        const own = storage.loadProfile();
        if (own?.name && storage.loadPlayerCode() && storage.loadPlayerCode() !== pass.code && !(await confirmReplace(`Dieses Gerät hat schon den Pass „${own.name}“. Er wird durch den Pass „${pass.name || 'ohne Namen'}“ ersetzt. Fortfahren?`))) return;
        adoptAccountPass(pass);
        finish(`Angemeldet als ${pass.name || 'dein Pass'}.`);
      } catch (failure) {
        if (needPin(failure)) setMessage('PIN: sechs Ziffern. Passwort: mindestens 8 Zeichen.');
        else throw failure;
      }
    });

  const unlink = () =>
    run(async (session) => {
      await unlinkWithAccount(session);
      finish(`Die Verknüpfung mit dem ${accountLabel(session.provider)}-Konto ist gelöst.`);
    });

  return { state, message, busy, withPin, setWithPin, pin, setPin, done, link, open, unlink };
}
