import { PARTY_INVITE_TTL_MS } from '@brett-und-blatt/online';
import { readCalmMode } from '@brett-und-blatt/welt3d/sozial/phrasen';
import { KnsButton, KnsDialog } from '@brett-und-blatt/ui';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { t } from '../../i18n';
import type { RoomConnection, RoomState } from '../../lib/online';
import { party, usePartyState } from '../../lib/party';
import { incomingInvitation, sendPartyInvite, type PartyInvitation } from '../../lib/partyInvite';
import { openPartyDialog } from '../PartyBar';

/** So lange steht die kurze Rückmeldung an die einladende Person. */
const NOTE_MS = 4000;

export interface FigureInvite {
  /** Person antippen (Figur) oder in „Leute hier“ wählen; `undefined`, wo es keine Einladungen gibt. */
  invite: ((memberId: string) => void) | undefined;
  /** Ein Fenster liegt über der Welt: die Steuerung ruht. */
  open: boolean;
  window: ReactNode;
}

/**
 * Einladung in die Party über die Figur, nur in privaten Räumen der Stadt (`RoomMessage.partyInvites`). Beim Empfänger „Mitkommen“
 * oder „Nein“ mit festem Wortlaut; Nein und Liegenlassen bleiben still. „Mitkommen“ tritt nur der Party bei, das Mikrofon
 * geht dabei nie von selbst an.
 */
export function useFigureInvite(roomState: RoomState | null | undefined, connection: RoomConnection | null | undefined, hidden: ReadonlySet<string>): FigureInvite {
  const partyState = usePartyState();
  const room = roomState?.status === 'open' ? roomState.room : null;
  const you = roomState?.you ?? null;
  const allowed = Boolean(connection) && room?.partyInvites === true;
  const [target, setTarget] = useState<{ id: string; name: string } | null>(null);
  const [incoming, setIncoming] = useState<PartyInvitation | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const invited = useRef(new Map<string, number>());
  const context = useRef({ room, hidden });
  context.current = { room, hidden };

  useEffect(() => {
    if (!connection) return;
    return connection.onPartyInvite((message) => {
      const next = incomingInvitation(message, {
        ...context.current,
        calm: readCalmMode(typeof localStorage === 'undefined' ? null : localStorage),
        currentParty: party.getState().code,
        now: Date.now(),
      });
      // Eine offene Einladung wird nicht von der nächsten verdrängt.
      if (next) setIncoming((current) => current ?? next);
    });
  }, [connection]);

  useEffect(() => {
    if (!incoming) return;
    const timer = window.setTimeout(() => setIncoming(null), Math.max(0, incoming.until - Date.now()));
    return () => window.clearTimeout(timer);
  }, [incoming]);
  // Wird die Person ausgeblendet oder gemeldet, verschwindet ihre Einladung; in anderen Räumen gilt keine.
  useEffect(() => {
    if (incoming && (hidden.has(incoming.from) || !allowed)) setIncoming(null);
  }, [incoming, hidden, allowed]);
  useEffect(() => {
    if (!note) return;
    const timer = window.setTimeout(() => setNote(null), NOTE_MS);
    return () => window.clearTimeout(timer);
  }, [note]);

  const choose = useCallback(
    (memberId: string) => {
      const member = context.current.room?.members.find((m) => m.id === memberId);
      if (!member || member.id === you || !member.connected || context.current.hidden.has(member.id)) return;
      setTarget({ id: member.id, name: member.name });
    },
    [you],
  );

  const send = async () => {
    const to = target;
    setTarget(null);
    if (!to) return;
    if (Date.now() - (invited.current.get(to.id) ?? 0) < PARTY_INVITE_TTL_MS) return setNote(t('party.figure.wait', { name: to.name }));
    const result = await sendPartyInvite(party, (code) => {
      invited.current.set(to.id, Date.now());
      connection?.send({ type: 'partyInvite', member: to.id, party: code });
    });
    setNote(result === 'sent' ? t('party.figure.sent', { name: to.name }) : result === 'full' ? t('party.full') : t('party.createFailed'));
  };

  const accept = () => {
    if (!incoming) return;
    // Die bisherige Party richtig verlassen, sonst bliebe man dort als Karteileiche.
    if (party.getState().code) party.leave();
    party.join(incoming.party);
    setIncoming(null);
    openPartyDialog();
  };

  return {
    invite: allowed ? choose : undefined,
    open: target !== null || incoming !== null,
    window: (
      <>
        {target && !incoming && (
          <KnsDialog
            title={target.name}
            size="s"
            onClose={() => setTarget(null)}
            actions={
              <>
                <KnsButton variant="primary" data-kns-autofocus="" data-testid="party-einladen" onClick={() => void send()}>
                  {t('party.figure.invite')}
                </KnsButton>
                <KnsButton onClick={() => setTarget(null)}>{t('party.figure.cancel')}</KnsButton>
              </>
            }
          >
            <p>{t('party.figure.ask', { name: target.name })}</p>
          </KnsDialog>
        )}
        {incoming && (
          <KnsDialog
            title={t('party.figure.title')}
            size="s"
            onClose={() => setIncoming(null)}
            actions={
              <>
                <KnsButton variant="primary" data-testid="party-mitkommen" onClick={accept}>
                  {t('party.figure.yes')}
                </KnsButton>
                {/* Vorausgewählt ist „Nein“: Eine gedrückt gehaltene Sprungtaste sagt nicht versehentlich zu. */}
                <KnsButton data-kns-autofocus="" data-testid="party-nein" onClick={() => setIncoming(null)}>
                  {t('party.figure.no')}
                </KnsButton>
              </>
            }
          >
            <p data-testid="party-einladung">{t('party.figure.incoming', { name: incoming.name })}</p>
            {partyState.code !== null && <p className="kns-row-hint">{t('party.figure.leaves')}</p>}
          </KnsDialog>
        )}
        <div role="status" aria-live="polite" style={{ position: 'fixed', left: '50%', bottom: '18%', transform: 'translateX(-50%)', zIndex: 40, pointerEvents: 'none' }}>
          {note && <p style={{ margin: 0, padding: '0.5rem 0.9rem', borderRadius: '0.8rem', background: '#1b2631', color: '#fff', font: '600 15px/1.3 system-ui' }}>{note}</p>}
        </div>
      </>
    ),
  };
}
