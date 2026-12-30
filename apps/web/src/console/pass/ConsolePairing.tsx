import { parsePairingCode } from '@brett-und-blatt/online';
import { KnsActionRow, KnsBanner, KnsButton, KnsEmpty, KnsInfoRow, KnsLinkRow, KnsPage, KnsSection, KnsTextRow, KnsToggleRow } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState } from 'react';
import { QrCode } from '../../components/OnlineParts';
import { t } from '../../i18n';
import {
  PairingError,
  cancelPairing,
  formatPairingCode,
  iGive,
  joinPairing,
  pairingLink,
  pollPairing,
  receivePasses,
  sendPasses,
  sendTransfers,
  sessionCheck,
  startPairing,
  type PairingRole,
  type PairingSession,
  type Received,
} from '../../lib/pairing';
import { checkPin } from '../../lib/passLock';
import { passBook, type PassEntry, type TransferPass } from '../../lib/passes';
import { switchPass, syncPassEntry } from '../../lib/playerPass';
import { navigate, paths } from '../../lib/router';
import { ConsoleQrScanner } from '../ConsoleCodeEntry';
import { RescueEntry } from '../classes/ConsoleClassLogin';
import { AccountLoginSection } from './PassAccount';
import { ConsoleFrame } from '../ConsoleFrame';
import { isPlayOnly } from '../../lib/playName';
import { PlayNameLogin, PlayOnlyNotice } from './PlayName';
import { childTransfer, loadChildPasses } from '../../lib/classPasses';
import { classAct } from '../../lib/classes';

/*
 * Pässe per QR-Code oder Kurzcode übertragen (#732): „Pass holen“ (`#/pass/holen`, dieses Gerät zeigt den Code),
 * „Pässe schicken“ (`#/pass/schicken`) und der eingelöste Code (`#/koppeln/<Code>`). Abläufe in `lib/pairing.ts`.
 */

const POLL_MS = 2000;

const messageOf = (failure: unknown) => (failure instanceof PairingError ? failure.message : t('pairing.failed'));

/** Liest einen Kopplungscode aus einem gescannten QR-Code (Link `#/koppeln/<Code>`) oder einem eingegebenen Text. */
export function pairingCodeFrom(raw: string): string | null {
  const text = raw.trim();
  const fromLink = /#\/koppeln\/([A-Za-z0-9-]{6,8})/.exec(text)?.[1];
  return parsePairingCode(fromLink ?? text);
}

/** Restzeit als „m:ss“. */
export function useCountdown(until: number | null): string | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!until) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [until]);
  if (!until) return null;
  const left = Math.max(0, Math.round((until - now) / 1000));
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
}

/** Fragt den Vorgang ab, bis der Umschlag da ist oder er verschwindet. */
export function usePairingPoll(session: PairingSession | null, active: boolean, onUpdate: (session: PairingSession) => void, onEnvelope: (envelope: string, session: PairingSession) => void, onGone: () => void) {
  const handlers = useRef({ onUpdate, onEnvelope, onGone });
  handlers.current = { onUpdate, onEnvelope, onGone };
  useEffect(() => {
    if (!session || !active) return;
    let stopped = false;
    let current = session;
    const tick = async () => {
      if (stopped) return;
      try {
        const result = await pollPairing(current);
        if (stopped) return;
        if (result.gone) return handlers.current.onGone();
        if (result.session.peerKey !== current.peerKey) handlers.current.onUpdate(result.session);
        current = result.session;
        if (result.envelope) return handlers.current.onEnvelope(result.envelope, result.session);
      } catch {
        // Netz weg: einfach weiter versuchen.
      }
      window.setTimeout(() => void tick(), POLL_MS);
    };
    const id = window.setTimeout(() => void tick(), POLL_MS);
    return () => {
      stopped = true;
      window.clearTimeout(id);
    };
    // Neu starten nur bei neuem Vorgang.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.code, session?.token, active]);
}

/** Prüfbild groß. */
export function CheckEmojis({ check }: { check: string[] }) {
  return (
    <p className="kns-pairing-check" role="img" aria-label={t('pairing.checkLabel', { emojis: check.join(' ') })}>
      {check.join(' ')}
    </p>
  );
}

/** QR-Code und Kurzcode des Vorgangs. */
function CodeCard({ session, onRenew }: { session: PairingSession; onRenew: () => void }) {
  const left = useCountdown(session.expires);
  const expired = left === '0:00';
  return (
    <div className="kns-pairing-code">
      {expired ? (
        <KnsEmpty icon="⌛" title={t('pairing.expired')} action={<KnsButton variant="primary" onClick={onRenew}>{t('pairing.renew')}</KnsButton>} />
      ) : (
        <>
          <QrCode text={pairingLink(session.code)} label={t('pairing.qrLabel')} />
          <p className="kns-pairing-short" aria-label={t('pairing.codeLabel', { code: session.code.split('').join(' ') })}>
            {formatPairingCode(session.code)}
          </p>
          <p className="kns-page-sub">{t('pairing.validFor', { time: left ?? '' })}</p>
        </>
      )}
    </div>
  );
}

/** Ergebnis beim empfangenden Gerät. */
function ReceivedBanner({ received }: { received: Received }) {
  return (
    <KnsBanner
      tone="success"
      title={t('pairing.received', { names: received.names.join(', ') })}
      action={
        received.activated ? (
          <KnsButton
            variant="primary"
            onClick={() => {
              window.location.hash = paths.pass;
              window.location.reload();
            }}
          >
            {t('pairing.start')}
          </KnsButton>
        ) : received.firstNew ? (
          <KnsButton variant="primary" onClick={() => switchPass(received.firstNew!)}>
            {t('pairing.switch')}
          </KnsButton>
        ) : undefined
      }
    />
  );
}

/** Auswahl der Pässe dieses Geräts; gesperrte verlangen ihre Geräte-PIN. */
function PassChoice({ chosen, setChosen, pins, setPins }: { chosen: string[]; setChosen: (ids: string[]) => void; pins: Record<string, string>; setPins: (pins: Record<string, string>) => void }) {
  const entries = passBook.list().filter((entry) => !entry.guest);
  if (entries.length === 0) return <KnsEmpty icon="🪪" title={t('pairing.noPasses')} />;
  return (
    <>
      {entries.map((entry: PassEntry) => {
        const on = chosen.includes(entry.id);
        return (
          <div key={entry.id}>
            <KnsToggleRow label={entry.name || t('passes.noName')} hint={entry.lock ? `🔒 ${t('pairing.lockedHint')}` : undefined} checked={on} onChange={(next) => setChosen(next ? [...chosen, entry.id] : chosen.filter((id) => id !== entry.id))} />
            {on && entry.lock && <KnsTextRow label={t('pairing.pinFor', { name: entry.name })} type="password" autoComplete="off" value={pins[entry.id] ?? ''} onChange={(value) => setPins({ ...pins, [entry.id]: value })} />}
          </div>
        );
      })}
    </>
  );
}

/** Prüft die Geräte-PINs der gewählten gesperrten Pässe; gibt den Namen des ersten falschen zurück. */
async function wrongPin(chosen: readonly string[], pins: Record<string, string>): Promise<string | null> {
  for (const entry of passBook.list()) {
    if (!chosen.includes(entry.id) || !entry.lock) continue;
    if (!(await checkPin(entry.lock, pins[entry.id] ?? ''))) return entry.name || t('passes.noName');
  }
  return null;
}

const activeChoice = () => {
  syncPassEntry();
  const id = passBook.activeId();
  return id && !passBook.list().find((entry) => entry.id === id)?.guest ? [id] : [];
};

/** Gemeinsamer Ablauf für Anleger und Beitretenden, sobald es einen Vorgang gibt. */
/**
 * `transfer`: Statt der Pässe dieses Geräts geht genau dieser Pass hinüber (Lehrkraft schickt den Pass eines Kindes, #735).
 * `waiting`: Text, solange niemand verbunden ist, statt des QR-Codes (Kind wartet auf die Lehrkraft).
 */
export function PairingFlow({ session: initial, onRenew, transfer, waiting }: { session: PairingSession; onRenew?: () => void; transfer?: { label: string; passes: TransferPass[]; onSent?: () => void }; waiting?: string }) {
  const [session, setSession] = useState(initial);
  const [check, setCheck] = useState<string[] | null>(null);
  const [received, setReceived] = useState<Received | null>(null);
  const [sent, setSent] = useState<number | null>(null);
  const [gone, setGone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string[]>(activeChoice);
  const [pins, setPins] = useState<Record<string, string>>({});
  const giving = iGive(session);
  const finished = received !== null || sent !== null;

  useEffect(() => {
    void sessionCheck(session).then(setCheck);
  }, [session]);

  // Den Vorgang beim Verlassen abbrechen, solange er nicht fertig ist.
  const done = useRef(false);
  done.current = finished || gone;
  const current = useRef(session);
  current.current = session;
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      // Erst nachsehen, ob die Seite wirklich weg ist: Im Entwicklungsmodus hängt React sie zur Probe aus und gleich wieder ein.
      queueMicrotask(() => void (mounted.current || done.current ? undefined : cancelPairing(current.current)));
    };
  }, []);

  usePairingPoll(
    session,
    !finished && !gone,
    setSession,
    (envelope, latest) => {
      setBusy(true);
      void receivePasses(latest, envelope)
        .then(setReceived)
        .catch((failure) => setError(messageOf(failure)))
        .finally(() => setBusy(false));
    },
    () => setGone(true),
  );

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      if (transfer) {
        await sendTransfers(session, transfer.passes);
        transfer.onSent?.();
        setSent(transfer.passes.length);
        return;
      }
      const wrong = await wrongPin(chosen, pins);
      if (wrong) throw new PairingError(t('pairing.pinWrong', { name: wrong }));
      setSent(await sendPasses(session, chosen));
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setBusy(false);
    }
  };

  if (received) return <ReceivedBanner received={received} />;
  if (sent !== null) return <KnsBanner tone="success" title={t(sent === 1 ? 'pairing.sentOne' : 'pairing.sent', { count: sent, device: session.peerDevice ?? '' })} action={<KnsButton onClick={() => navigate(paths.pass)}>{t('pairing.back')}</KnsButton>} />;
  if (gone) return <KnsEmpty icon="⌛" title={t('pairing.gone')} action={onRenew ? <KnsButton variant="primary" onClick={onRenew}>{t('pairing.renew')}</KnsButton> : undefined} />;

  return (
    <>
      {session.creator && !session.peerKey && waiting && <KnsEmpty icon="⏳" title={waiting} />}
      {session.creator && !session.peerKey && !waiting && (
        <KnsSection title={giving ? t('pairing.sendShowTitle') : t('pairing.fetchShowTitle')} hint={giving ? t('pairing.sendShowHint') : t('pairing.fetchShowHint')}>
          <CodeCard session={session} onRenew={onRenew ?? (() => undefined)} />
        </KnsSection>
      )}
      {session.peerKey && check && (
        <KnsSection title={t('pairing.connected', { device: session.peerDevice ?? '' })} hint={t('pairing.compare')}>
          <CheckEmojis check={check} />
          {giving ? (
            <>
              <KnsBanner tone="warning">{transfer ? t('teacherConfirm.phishing', { device: session.peerDevice ?? '' }) : t('pairing.phishing', { device: session.peerDevice ?? '' })}</KnsBanner>
              {transfer ? (
                <KnsActionRow label={transfer.label} action="📤" variant="primary" disabled={busy} onAction={() => void send()} />
              ) : (
                <>
                  <PassChoice chosen={chosen} setChosen={setChosen} pins={pins} setPins={setPins} />
                  <KnsActionRow label={t(chosen.length === 1 ? 'pairing.sendNowOne' : 'pairing.sendNow', { count: chosen.length })} action="📤" variant="primary" disabled={busy || chosen.length === 0} onAction={() => void send()} />
                </>
              )}
            </>
          ) : (
            <KnsInfoRow label={t('pairing.waitGiver')} value={busy ? '…' : '⏳'} />
          )}
        </KnsSection>
      )}
      {error && <KnsBanner tone="danger">{error}</KnsBanner>}
    </>
  );
}

/** Legt beim Öffnen einen Vorgang an; „Neuer Code“ legt einen neuen an. */
function useCreatedSession(role: PairingRole, enabled = true) {
  const [session, setSession] = useState<PairingSession | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    setSession(null);
    setError(null);
    startPairing(role)
      .then((next) => alive && setSession(next))
      .catch((failure) => alive && setError(messageOf(failure)));
    return () => {
      alive = false;
    };
  }, [role, round, enabled]);
  return { session, error, renew: () => setRound((r) => r + 1) };
}

/** Kurzcode eingeben oder QR-Code eines anderen Geräts scannen. */
function EnterCode({ title, hint }: { title: string; hint: string }) {
  const [text, setText] = useState('');
  const code = pairingCodeFrom(text);
  return (
    <KnsSection title={title} hint={hint}>
      <KnsTextRow label={t('pairing.codeField')} hint="ABC-DEF" autoComplete="off" value={text} onChange={setText} />
      <KnsActionRow label={t('pairing.connect')} action="➡️" variant="primary" disabled={!code} onAction={() => code && navigate(paths.pairing(code))} />
      <ConsoleQrScanner accept={(raw) => pairingCodeFrom(raw)} onFound={(found) => navigate(paths.pairing(found))} />
    </KnsSection>
  );
}

/** „📲 Pass holen“: Dieses Gerät zeigt QR-Code und Kurzcode, das Gerät mit dem Pass bestätigt. */
export function ConsolePassFetch() {
  const { session, error, renew } = useCreatedSession('receive');
  return (
    <ConsoleFrame tab="me">
      <KnsPage title={t('pairing.fetchTitle')} subtitle={t('pairing.fetchSub')}>
        <PlayNameLogin />
        {!session && !error && <KnsEmpty icon="⏳" title={t('pairing.creating')} />}
        {error && <KnsBanner tone="danger" action={<KnsButton onClick={renew}>{t('pairing.renew')}</KnsButton>}>{error}</KnsBanner>}
        {session && <PairingFlow key={session.code} session={session} onRenew={renew} />}
        <AccountLoginSection />
        <KnsSection title={t('passes.classLogin')} hint={t('pairing.classHint')}>
          <KnsLinkRow label={t('pairing.classGo')} href={paths.classLoginStart} />
        </KnsSection>
        <RescueEntry />
        <EnterCode title={t('pairing.otherShowsTitle')} hint={t('pairing.otherShowsHint')} />
        <KnsSection>
          <KnsLinkRow label={t('pairing.otherWays')} href={paths.account} />
        </KnsSection>
      </KnsPage>
    </ConsoleFrame>
  );
}

/** „📤 Pässe schicken“: Code des anderen Geräts eingeben oder hier einen Code zeigen. */
export function ConsolePassSend() {
  return isPlayOnly() ? (
    <ConsoleFrame tab="me">
      <KnsPage title={t('playName.lockedTitle')}>
        <PlayOnlyNotice />
      </KnsPage>
    </ConsoleFrame>
  ) : (
    <SendPasses />
  );
}

function SendPasses() {
  const [show, setShow] = useState(false);
  const { session, error, renew } = useCreatedSession('give', show);
  return (
    <ConsoleFrame tab="me">
      <KnsPage title={t('pairing.sendTitle')} subtitle={t('pairing.sendSub')}>
        <EnterCode title={t('pairing.newShowsTitle')} hint={t('pairing.newShowsHint')} />
        {!show ? (
          <KnsSection title={t('pairing.showHereTitle')} hint={t('pairing.showHereHint')}>
            <KnsActionRow label={t('pairing.showHere')} action="▦" onAction={() => setShow(true)} />
          </KnsSection>
        ) : (
          <>
            {!session && !error && <KnsEmpty icon="⏳" title={t('pairing.creating')} />}
            {error && <KnsBanner tone="danger" action={<KnsButton onClick={renew}>{t('pairing.renew')}</KnsButton>}>{error}</KnsBanner>}
            {session && <PairingFlow key={session.code} session={session} onRenew={renew} />}
          </>
        )}
      </KnsPage>
    </ConsoleFrame>
  );
}

/** Eingelöster Code (`#/koppeln/<Code>`): verbinden, Prüfbild zeigen, dann schicken oder empfangen. */
export function ConsolePairingJoin({ code: raw, child: childLogin }: { code: string; child?: string }) {
  const code = parsePairingCode(raw);
  const [session, setSession] = useState<PairingSession | null>(null);
  const [error, setError] = useState<string | null>(code ? null : t('pairing.badCode'));
  const started = useRef(false);
  useEffect(() => {
    if (!code || started.current) return;
    started.current = true;
    joinPairing(code)
      .then(setSession)
      .catch((failure) => setError(messageOf(failure)));
  }, [code]);
  return (
    <ConsoleFrame tab="me">
      <KnsPage title={t('pairing.joinTitle')} subtitle={code ? formatPairingCode(code) : undefined}>
        {!session && !error && <KnsEmpty icon="⏳" title={t('pairing.connecting')} />}
        {error && <KnsBanner tone="danger">{error}</KnsBanner>}
        {session && <PairingFlow session={session} {...(childTransferFor(childLogin) ?? {})} />}
        <KnsSection>
          <KnsLinkRow label={t('pairing.back')} href={paths.pass} />
        </KnsSection>
      </KnsPage>
    </ConsoleFrame>
  );
}

/** Lehrkraft schickt den Pass eines Kindes (#735): der Klassenausweis mit dieser Anmeldekennung, danach Wunsch erledigt. */
function childTransferFor(login: string | undefined): { transfer: { label: string; passes: TransferPass[]; onSent: () => void } } | null {
  if (!login) return null;
  const child = loadChildPasses().find((c) => c.login === login);
  if (!child) return null;
  return {
    transfer: {
      label: t('teacherConfirm.send', { name: child.name }),
      passes: [childTransfer(child)],
      onSent: () => void classAct(child.classCode, 'doneLogin', { login }),
    },
  };
}
