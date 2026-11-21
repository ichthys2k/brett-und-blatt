import { ORG_ROLES, canGrantRole, type OrgRole, type OrgView } from '@brett-und-blatt/online';
import { useCallback, useEffect, useState } from 'react';
import { paths } from './router';
import { orgAct, rememberOrg } from './orgServer';

/**
 * Eine Gruppe (Verein oder Schule, #229) laden und steuern (#648): `act` schickt eine Aktion und übernimmt die
 * Antwort. Aus `screens/Org.tsx` herausgelöst; klassische Seite und Konsole nutzen denselben Hook.
 */
export function useOrg(code: string) {
  const [view, setView] = useState<OrgView | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const apply = useCallback(
    (reply: Awaited<ReturnType<typeof orgAct>>) => {
      if (reply.ok) {
        setView(reply.view);
        setError(null);
        rememberOrg({ code, name: reply.view.name });
        return reply;
      }
      if (reply.status === 404) setMissing(true);
      else setError(reply.error);
      if (reply.view) setView(reply.view);
      return reply;
    },
    [code],
  );
  useEffect(() => {
    let alive = true;
    void orgAct(code, 'view').then((reply) => alive && apply(reply));
    return () => {
      alive = false;
    };
  }, [code, apply]);
  const act = async (action: string, extra: Record<string, unknown> = {}) => {
    setBusy(true);
    const reply = apply(await orgAct(code, action, extra));
    setBusy(false);
    return reply;
  };
  return { view, missing, error, setError, busy, act };
}

/** Rollen, die das eigene Mitglied vergeben darf. */
export const grantableRoles = (view: OrgView): OrgRole[] => ORG_ROLES.filter((role) => canGrantRole(view.me?.roles ?? [], role, view.leaderMayGrant));

/** Datum und Uhrzeit kurz (Protokoll, Einladungen). */
export const orgWhen = (at: number) => new Date(at).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Einladungslink einer Gruppe. */
export const orgInviteLink = (code: string, invite: string) => `${window.location.origin}${window.location.pathname}${paths.org(code)}?einladung=${invite}`;

export const ORG_LOG_TEXT: Record<string, string> = { create: 'angelegt', join: 'beigetreten', invite: 'Einladung erstellt', inviteRevoked: 'Einladung zurückgezogen', offer: 'Rolle angeboten', accept: 'Rolle angenommen', decline: 'Rolle abgelehnt', revoke: 'Rolle entzogen', remove: 'entfernt', leave: 'ausgetreten', config: 'Einstellung geändert' };
