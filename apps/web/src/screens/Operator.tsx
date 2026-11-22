import { askConfirm, askText } from '@brett-und-blatt/ui';
import { parseClassCode, parseOrgCode, type OrgRequestListing } from '@brett-und-blatt/online';
import { operatorWhat, useOperator, type OperatorKind } from '../lib/useOperator';
import { Button } from '../components/controls';
import { TavernPage } from '../components/TavernPage';
import { GAME_SERVER } from '../lib/server';
import { paths } from '../lib/router';
import { Avatar } from '../components/Avatar';

const FIELD = 'min-h-11 w-full rounded-xl border border-line bg-surface px-3';

/**
 * Betreiber-Seite (`#/betreiber`, nirgends verlinkt): Mit dem Betreiber-Schlüssel (`OPERATOR_KEY`) offene Turniere ansehen und löschen,
 * Turniere und Klassen auch per Code. Der Schlüssel bleibt nur im Speicher dieser Seite; ohne ihn zeigt der Server nichts.
 */
export function Operator() {
  const { key, setKey, list, message, setMessage, kind, setKind, requests, code, setCode, busy, load, remove: removeNow, decide: decideNow, block } = useOperator();
  const remove = async (what: OperatorKind, target: string, label: string) => {
    if (await askConfirm(`${operatorWhat(what)} „${label}“ endgültig löschen? Das lässt sich nicht rückgängig machen.`)) void removeNow(what, target, label);
  };
  const decide = async (request: OrgRequestListing, approve: boolean) => {
    const note = approve ? '' : await askText('Anmerkung für den Antragsteller (leer lassen ist erlaubt):');
    if (note !== null) void decideNow(request, approve, note);
  };

  if (!GAME_SERVER) return <TavernPage title="Betreiber" back={paths.menu}><p className="text-muted">Es gibt gerade keinen Spieleserver.</p></TavernPage>;

  return (
    <TavernPage title="Betreiber" subtitle="Turniere, Klassen und Organisationen verwalten." back={paths.menu}>
      <form
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          void load();
        }}
      >
        <label className="block space-y-1 text-sm">
          <span>Betreiber-Schlüssel</span>
          <input className={FIELD} type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} />
        </label>
        <Button type="submit" variant="primary" className="w-full" disabled={busy || key.trim().length < 16}>
          Anmelden und Turniere laden
        </Button>
        <p className="text-xs text-muted">Der Schlüssel bleibt nur auf dieser Seite im Speicher und wird nirgends gesichert.</p>
      </form>

      {list && (
        <section className="space-y-2" aria-labelledby="op-list">
          <h2 id="op-list" className="text-xl">
            Offene Turniere ({list.length})
          </h2>
          {list.length === 0 ? (
            <p className="text-sm text-muted">Gerade steht kein Turnier in der Liste. Nicht öffentliche Turniere erscheinen hier nicht; sie löschst du unten mit ihrem Code.</p>
          ) : (
            <ul className="space-y-2">
              {list.map((room) => (
                <li key={room.code} className="flex items-center gap-2 rounded-xl border border-line bg-surface p-3">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{room.gameName}</span>
                    <span className="block truncate text-xs text-muted">
                      {room.hostAvatar} {room.hostName} · {room.filledSeats} angemeldet · Code {room.code}
                    </span>
                  </span>
                  <Button variant="ghost" disabled={busy} onClick={() => remove('turnier', room.code, room.gameName)}>
                    🗑️ Löschen
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {requests && (
        <section className="space-y-2" aria-labelledby="op-requests">
          <h2 id="op-requests" className="text-xl">
            Anträge auf Organisationen ({requests.length})
          </h2>
          {requests.length === 0 ? (
            <p className="text-sm text-muted">Gerade ist kein Antrag offen.</p>
          ) : (
            <ul className="space-y-2">
              {requests.map((request) => (
                <li key={request.id} className="space-y-2 rounded-xl border border-line bg-surface p-3">
                  <span className="block font-medium">
                    {request.orgName} <span className="text-xs font-normal text-muted">({request.kind === 'verein' ? 'Verein' : request.kind === 'schule' ? 'Schule' : 'Klasse'})</span>
                  </span>
                  <span className="block text-xs text-muted">
                    <Avatar value={request.avatar} /> {request.name} · {new Date(request.at).toLocaleDateString('de-DE')}
                  </span>
                  <span className="block text-sm">{request.purpose}</span>
                  <span className="flex gap-2">
                    <Button variant="primary" disabled={busy} onClick={() => decide(request, true)}>
                      ✅ Freigeben
                    </Button>
                    <Button variant="ghost" disabled={busy} onClick={() => decide(request, false)}>
                      ❌ Ablehnen
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className="space-y-2" aria-labelledby="op-code">
        <h2 id="op-code" className="text-xl">
          Per Code löschen
        </h2>
        <select className={FIELD} aria-label="Was löschen?" value={kind} onChange={(e) => setKind(e.target.value as OperatorKind)}>
          <option value="turnier">Turnier (Code aus der Adresse)</option>
          <option value="klasse">Klasse (sechs Bilder)</option>
          <option value="serie">Serie</option>
          <option value="org">Organisation (sechs Bilder)</option>
        </select>
        <input className={FIELD} aria-label="Code" placeholder={kind === 'turnier' || kind === 'serie' ? 'K7M2QX4P' : '🐶🐱🦊🐻🐸🐧'} value={code} onChange={(e) => setCode(e.target.value)} />
        <Button
          disabled={busy || key.trim().length < 16 || !code.trim()}
          onClick={() => {
            const target = kind === 'klasse' ? parseClassCode(code) : kind === 'org' ? parseOrgCode(code) : code.trim().toUpperCase();
            if (!target) return setMessage('Das ist kein gültiger Code.');
            remove(kind, target, code.trim());
          }}
        >
          🗑️ Löschen
        </Button>
        {kind === 'org' && (
          <span className="flex gap-2">
            <Button variant="ghost" disabled={busy || key.trim().length < 16 || !code.trim()} onClick={() => void block(true)}>
              🔒 Sperren
            </Button>
            <Button variant="ghost" disabled={busy || key.trim().length < 16 || !code.trim()} onClick={() => void block(false)}>
              🔓 Entsperren
            </Button>
          </span>
        )}
      </section>

      {message && (
        <p role="status" className="rounded-xl bg-surface-2 p-3 text-sm">
          {message}
        </p>
      )}
    </TavernPage>
  );
}
