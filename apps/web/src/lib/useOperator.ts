import { parseOrgCode, type OrgRequestListing, type TournamentOperatorEntry } from '@brett-und-blatt/online';
import { useState } from 'react';
import { GAME_SERVER } from './server';

export type OperatorKind = 'turnier' | 'klasse' | 'serie' | 'org';

/** Was der Betreiber löschen würde, als Satzanfang. */
export const operatorWhat = (what: OperatorKind) => (what === 'turnier' ? 'Das Turnier' : what === 'serie' ? 'Die Serie' : what === 'org' ? 'Die Organisation' : 'Die Klasse');

/**
 * Betreiber-Werkzeuge (`#/betreiber`): mit dem Betreiber-Schlüssel alle bekannten Turniere und Anträge laden, löschen,
 * freigeben, sperren. Aus `screens/Operator.tsx` herausgelöst (#652); Rückfragen stellt die jeweilige Oberfläche.
 * Der Schlüssel bleibt nur im Speicher der Seite.
 */
export function useOperator() {
  const [key, setKey] = useState('');
  const [list, setList] = useState<TournamentOperatorEntry[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [kind, setKind] = useState<OperatorKind>('turnier');
  const [requests, setRequests] = useState<OrgRequestListing[] | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  async function call(method: 'GET' | 'DELETE' | 'POST', path: string, payload?: Record<string, unknown>): Promise<{ status: number; body: Record<string, unknown> }> {
    const response = await fetch(`${GAME_SERVER}/betreiber/${path}`, { method, headers: { Authorization: `Bearer ${key.trim()}`, ...(payload ? { 'Content-Type': 'application/json' } : {}) }, ...(payload ? { body: JSON.stringify(payload) } : {}) });
    return { status: response.status, body: (await response.json().catch(() => ({}))) as Record<string, unknown> };
  }
  const explain = (status: number, body: Record<string, unknown>): string =>
    status === 401 ? 'Der Schlüssel ist falsch.' : status === 429 ? 'Zu viele Versuche. Bitte später noch einmal.' : body.error === 'aus' ? 'Die Betreiber-Funktion ist auf dem Server nicht eingerichtet (Secret OPERATOR_KEY fehlt).' : `Fehler ${status}.`;

  const load = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const { status, body } = await call('GET', 'liste');
      if (status === 200) {
        setList((body.alle as TournamentOperatorEntry[]) ?? []);
        const desk = await call('GET', 'antraege');
        setRequests(desk.status === 200 ? ((desk.body.antraege as OrgRequestListing[]) ?? []) : null);
      } else {
        setList(null);
        setMessage(explain(status, body));
      }
    } catch {
      setMessage('Keine Verbindung zum Spieleserver.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (what: OperatorKind, target: string, label: string) => {
    setBusy(true);
    setMessage(null);
    try {
      const { status, body } = await call('DELETE', `${what}/${encodeURIComponent(target)}`);
      setMessage(status === 200 ? `„${label}“ ist gelöscht.` : status === 404 && body.error !== 'aus' ? 'Das gibt es nicht (mehr).' : explain(status, body));
      if (status === 200 && list) await load();
    } catch {
      setMessage('Keine Verbindung zum Spieleserver.');
    } finally {
      setBusy(false);
    }
  };

  const decide = async (request: OrgRequestListing, approve: boolean, note = '') => {
    setBusy(true);
    setMessage(null);
    try {
      const { status, body } = await call('POST', `antrag/${request.id}`, { approve, note });
      setMessage(status === 200 ? (approve ? `„${request.orgName}“ ist freigegeben${typeof body.code === 'string' ? ` (Code ${body.code})` : ''}.` : `Antrag „${request.orgName}“ ist abgelehnt.`) : explain(status, body));
      if (status === 200) await load();
    } catch {
      setMessage('Keine Verbindung zum Spieleserver.');
    } finally {
      setBusy(false);
    }
  };

  const block = async (blocked: boolean) => {
    const target = parseOrgCode(code);
    if (!target) return setMessage('Das ist kein gültiger Organisations-Code (sechs Bilder).');
    setBusy(true);
    setMessage(null);
    try {
      const { status, body } = await call('POST', `org-sperre/${encodeURIComponent(target)}`, { blocked });
      setMessage(status === 200 ? (blocked ? 'Die Organisation ist gesperrt.' : 'Die Organisation ist wieder frei.') : status === 404 && body.error !== 'aus' ? 'Das gibt es nicht (mehr).' : explain(status, body));
    } catch {
      setMessage('Keine Verbindung zum Spieleserver.');
    } finally {
      setBusy(false);
    }
  };

  return { key, setKey, list, message, setMessage, kind, setKind, requests, code, setCode, busy, load, remove, decide, block };
}
