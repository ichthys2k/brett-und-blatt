import { askConfirm } from '@brett-und-blatt/ui';
import { Button } from '../components/controls';
import { TavernPage } from '../components/TavernPage';
import { accountLabel } from '../lib/accountLogin';
import { useAccountReturn } from '../lib/useAccountReturn';
import { navigate, paths } from '../lib/router';

const FIELD = 'min-h-11 w-full rounded-xl border border-line bg-surface px-3';

/**
 * Rückkehr vom Anbieter (`#/konto?ticket=…`, #154): je nach Absicht den Pass verknüpfen, über das Konto öffnen oder die Verknüpfung lösen.
 * Das Ticket gilt wenige Minuten; danach muss man sich neu anmelden.
 */
export function AccountScreen({ ticket, error, reason }: { ticket?: string; error?: string; reason?: string }) {
  const { state, message, busy, withPin, setWithPin, pin, setPin, done, link, open, unlink } = useAccountReturn(ticket, error, reason, askConfirm);

  return (
    <TavernPage title="Konto" subtitle="Anmeldung" back={paths.pass}>
      <div className="space-y-4 text-left">
        {busy && <p role="status">Einen Moment …</p>}
        {message && (
          <p className="rounded-xl border border-line bg-surface p-3 text-sm" role="alert">
            {message}
          </p>
        )}
        {done && (
          <>
            <p className="rounded-xl border border-line bg-surface p-3" role="status">
              {done}
            </p>
            <Button variant="primary" onClick={() => navigate(paths.pass)}>
              Zum Pass
            </Button>
          </>
        )}

        {state?.intent === 'link' && (
          <div className="space-y-3">
            <p>
              Verknüpfen mit deinem <strong>{accountLabel(state.session.provider)}</strong>-Konto.
            </p>
            {state.exists && <p className="rounded-xl border border-line bg-surface p-3 text-sm">Dieses Konto ist schon mit einem Pass verknüpft. Wenn du fortfährst, gilt es künftig für <em>diesen</em> Pass.</p>}
            <label className="flex min-h-11 items-start gap-2">
              <input type="checkbox" className="mt-1 size-5 accent-accent" checked={withPin} onChange={(event) => setWithPin(event.target.checked)} />
              <span>
                Zusätzlich mit PIN schützen (empfohlen)
                <span className="block text-sm text-muted">Das Konto allein reicht dann nicht, um den Pass zu öffnen.</span>
              </span>
            </label>
            {withPin && <input className={FIELD} inputMode="numeric" autoComplete="off" placeholder="PIN (6 Ziffern) oder Passwort" aria-label="PIN oder Passwort" value={pin} onChange={(event) => setPin(event.target.value)} />}
            <Button variant="primary" disabled={busy} onClick={() => void link()}>
              {state.exists ? 'Ersetzen und verknüpfen' : 'Verknüpfen'}
            </Button>
          </div>
        )}

        {state?.intent === 'login' && (
          <div className="space-y-3">
            {!state.exists ? (
              <p>Zu diesem {accountLabel(state.session.provider)}-Konto gehört noch kein Pass. Öffne deinen Pass zuerst auf einem Gerät, auf dem du ihn hast, und verknüpfe das Konto im Pass unter „Mit Konto anmelden“.</p>
            ) : (
              <>
                <p>Anmelden mit deinem <strong>{accountLabel(state.session.provider)}</strong>-Konto.</p>
                {state.pin && <input className={FIELD} inputMode="numeric" autoComplete="off" placeholder="PIN oder Passwort" aria-label="PIN oder Passwort" value={pin} onChange={(event) => setPin(event.target.value)} />}
                <Button variant="primary" disabled={busy} onClick={() => void open()}>
                  Pass öffnen
                </Button>
              </>
            )}
          </div>
        )}

        {state?.intent === 'unlink' && (
          <div className="space-y-3">
            {!state.exists ? (
              <p>Dieses {accountLabel(state.session.provider)}-Konto ist mit keinem Pass verknüpft.</p>
            ) : (
              <>
                <p>Die Verknüpfung mit deinem <strong>{accountLabel(state.session.provider)}</strong>-Konto lösen? Dein Pass bleibt erhalten; nur der Weg über das Konto fällt weg.</p>
                <Button variant="primary" disabled={busy} onClick={() => void unlink()}>
                  Verknüpfung lösen
                </Button>
              </>
            )}
          </div>
        )}

        {!busy && !state && !done && (
          <Button onClick={() => navigate(paths.pass)}>Zurück zum Pass</Button>
        )}
      </div>
    </TavernPage>
  );
}
