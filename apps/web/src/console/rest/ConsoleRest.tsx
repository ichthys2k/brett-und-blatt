import { parseClassCode, parseOrgCode, type OrgRequestListing } from '@brett-und-blatt/online';
import { parseCrest } from '@brett-und-blatt/engine';
import { KnsActionRow, KnsBanner, KnsButton, KnsChoiceRow, KnsConfirm, KnsDialog, KnsEmpty, KnsInfoRow, KnsLinkRow, KnsPage, KnsSection, KnsTextRow, KnsToggleRow, PlayerCrest } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { Avatar } from '../../components/Avatar';
import { t } from '../../i18n';
import { accountLabel } from '../../lib/accountLogin';
import { useAccountReturn } from '../../lib/useAccountReturn';
import { fetchShare, type PassSnapshot } from '../../lib/passShare';
import { findGame } from '../../lib/registry';
import { navigate, paths } from '../../lib/router';
import { GAME_SERVER } from '../../lib/server';
import { STAMP_ICON, STAMP_LABEL } from '../../lib/stamps';
import { LEVELS } from '../../lib/stufen';
import { operatorWhat, useOperator, type OperatorKind } from '../../lib/useOperator';
import { ImprintText, PrivacyText } from '../../components/LegalTexts';
import { ConsoleFrame } from '../ConsoleFrame';
import { ConsoleLoading } from '../ConsoleState';
import { OperatorLibrary } from './OperatorLibrary';

/*
 * Die übrigen Seiten der Konsole (#652, U14): Impressum und Datenschutz (Muster „Text“, eine Textquelle mit der
 * klassischen Seite), Betreiber (Muster „Formular“, Logik in `lib/useOperator.ts`) und ein geteilter Pass.
 */

/** Impressum bzw. Datenschutz: Lesetext in angenehmer Zeilenlänge. */
export function ConsoleLegal({ page }: { page: 'imprint' | 'privacy' }) {
  return (
    <ConsoleFrame tab="me">
      <KnsPage title={page === 'imprint' ? t('legal.imprint') : t('legal.privacy')}>
        <article className="kns-reading" tabIndex={0}>
          {page === 'imprint' ? <ImprintText /> : <PrivacyText />}
        </article>
        <KnsSection>
          <KnsLinkRow label={page === 'imprint' ? t('legal.privacy') : t('legal.imprint')} href={page === 'imprint' ? paths.privacy : paths.imprint} />
        </KnsSection>
      </KnsPage>
    </ConsoleFrame>
  );
}

/** Betreiber-Seite (`#/betreiber`, nirgends verlinkt). */
export function ConsoleOperator() {
  const op = useOperator();
  const [confirm, setConfirm] = useState<null | { what: OperatorKind; target: string; label: string }>(null);
  const [rejecting, setRejecting] = useState<OrgRequestListing | null>(null);
  const [note, setNote] = useState('');
  const keyOk = op.key.trim().length >= 16;
  if (!GAME_SERVER)
    return (
      <ConsoleFrame tab="me">
        <KnsPage title="Betreiber">
          <KnsEmpty icon="🛠" title="Es gibt gerade keinen Spieleserver." />
        </KnsPage>
      </ConsoleFrame>
    );
  return (
    <ConsoleFrame tab="me">
      <KnsPage title="Betreiber" subtitle="Turniere, Klassen und Organisationen verwalten.">
        <KnsSection hint="Der Schlüssel bleibt nur auf dieser Seite im Speicher und wird nirgends gesichert.">
          <KnsTextRow label="Betreiber-Schlüssel" type="password" autoComplete="off" value={op.key} onChange={op.setKey} />
          <KnsActionRow label="Anmelden und Turniere laden" action="🔑" variant="primary" disabled={op.busy || !keyOk} onAction={() => void op.load()} />
        </KnsSection>
        {op.list && (
          <KnsSection
            title={`Turniere (${op.list.length})`}
            hint="Offene, laufende, beendete und nicht öffentliche. Ein älteres Turnier erscheint erst, wenn es jemand geöffnet oder der Server es wegen einer Frist geweckt hat; bis dahin löschst du es unten mit seinem Code."
          >
            {op.list.map((entry) => (
              <KnsActionRow
                key={entry.code}
                label={entry.name}
                hint={`${entry.phase === 'signup' ? 'offen' : entry.phase === 'running' ? 'läuft' : 'beendet'}${entry.isPublic ? '' : ' · nicht öffentlich'}${entry.local ? ' · vor Ort' : ''} · ${entry.leaderName} · ${entry.players} dabei · angelegt ${new Date(entry.createdAt).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })} · Code ${entry.code}`}
                action="🗑️ Löschen"
                variant="danger"
                disabled={op.busy}
                onAction={() => setConfirm({ what: 'turnier', target: entry.code, label: entry.name })}
              />
            ))}
          </KnsSection>
        )}
        {op.requests && (
          <KnsSection title={`Anträge auf Organisationen (${op.requests.length})`} hint={op.requests.length === 0 ? 'Gerade ist kein Antrag offen.' : undefined}>
            {op.requests.map((request) => (
              <div key={request.id} className="kns-row">
                <span className="kns-row-text">
                  <span className="kns-row-label">
                    {request.orgName} ({request.kind === 'verein' ? 'Verein' : request.kind === 'schule' ? 'Schule' : 'Klasse'})
                  </span>
                  <span className="kns-row-hint">
                    <Avatar value={request.avatar} /> {request.name} · {new Date(request.at).toLocaleDateString('de-DE')} · {request.purpose}
                  </span>
                </span>
                <span className="kns-row-control">
                  <KnsButton variant="primary" disabled={op.busy} onClick={() => void op.decide(request, true)}>
                    ✅ Freigeben
                  </KnsButton>
                  <KnsButton disabled={op.busy} onClick={() => (setNote(''), setRejecting(request))}>
                    ❌ Ablehnen
                  </KnsButton>
                </span>
              </div>
            ))}
          </KnsSection>
        )}
        <OperatorLibrary operatorKey={op.key} />
        <KnsSection title="Per Code">
          <KnsChoiceRow<OperatorKind>
            label="Was?"
            mode="dialog"
            value={op.kind}
            onChange={op.setKind}
            choices={[
              { value: 'turnier', label: 'Turnier (Code aus der Adresse)' },
              { value: 'klasse', label: 'Klasse (sechs Bilder)' },
              { value: 'serie', label: 'Serie' },
              { value: 'org', label: 'Organisation (sechs Bilder)' },
            ]}
          />
          <KnsTextRow label="Code" placeholder={op.kind === 'turnier' || op.kind === 'serie' ? 'K7M2QX4P' : '🐶🐱🦊🐻🐸🐧'} value={op.code} onChange={op.setCode} />
          <KnsActionRow
            label="Löschen"
            action="🗑️"
            variant="danger"
            disabled={op.busy || !keyOk || !op.code.trim()}
            onAction={() => {
              const target = op.kind === 'klasse' ? parseClassCode(op.code) : op.kind === 'org' ? parseOrgCode(op.code) : op.code.trim().toUpperCase();
              if (!target) return op.setMessage('Das ist kein gültiger Code.');
              setConfirm({ what: op.kind, target, label: op.code.trim() });
            }}
          />
          {op.kind === 'org' && (
            <>
              <KnsActionRow label="Organisation sperren" action="🔒" disabled={op.busy || !keyOk || !op.code.trim()} onAction={() => void op.block(true)} />
              <KnsActionRow label="Organisation entsperren" action="🔓" disabled={op.busy || !keyOk || !op.code.trim()} onAction={() => void op.block(false)} />
            </>
          )}
        </KnsSection>
        {op.message && (
          <KnsBanner floating onClose={() => op.setMessage(null)}>
            {op.message}
          </KnsBanner>
        )}
      </KnsPage>
      {confirm && (
        <KnsConfirm
          title={`${operatorWhat(confirm.what)} „${confirm.label}“ endgültig löschen?`}
          text={confirm.what === 'turnier' ? 'Es verschwindet für alle, mit Teilnehmern, Tabellen und Ergebnissen. Das lässt sich nicht rückgängig machen.' : 'Das lässt sich nicht rückgängig machen.'}
          action="Löschen"
          danger
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            void op.remove(confirm.what, confirm.target, confirm.label);
            setConfirm(null);
          }}
        />
      )}
      {rejecting && (
        <KnsDialog
          title={`Antrag „${rejecting.orgName}“ ablehnen`}
          size="s"
          onClose={() => setRejecting(null)}
          actions={
            <KnsButton
              variant="danger"
              onClick={() => {
                void op.decide(rejecting, false, note);
                setRejecting(null);
              }}
            >
              Ablehnen
            </KnsButton>
          }
        >
          <KnsSection>
            <KnsTextRow label="Anmerkung für den Antragsteller" hint="Leer lassen ist erlaubt." value={note} onChange={setNote} />
          </KnsSection>
        </KnsDialog>
      )}
    </ConsoleFrame>
  );
}

const nameOf = (id: string) => findGame(id)?.name ?? id;

/** Ein geteilter Pass (#149): Schnappschuss, nur lesen. */
export function ConsolePassView({ passKey }: { passKey: string }) {
  const [state, setState] = useState<PassSnapshot | 'loading' | 'missing' | 'error'>('loading');
  useEffect(() => {
    let live = true;
    setState('loading');
    void fetchShare(passKey).then((result) => live && setState(result));
    return () => {
      live = false;
    };
  }, [passKey]);
  const snap = typeof state === 'object' ? state : null;
  const crest = snap?.crest ? parseCrest(snap.crest) : null;
  return (
    <ConsoleFrame tab="me">
      <KnsPage title="Spielerpass" subtitle="Von jemandem geteilt – ein Schnappschuss.">
        {state === 'loading' && <ConsoleLoading />}
        {state === 'missing' && <KnsEmpty icon="🪪" title="Diesen Pass gibt es nicht (mehr). Vielleicht wurde das Teilen beendet." />}
        {state === 'error' && <KnsEmpty icon="⚠️" title="Der Pass konnte nicht geöffnet werden. Ist der Link vollständig?" />}
        {snap && (
          <>
            <section className="kns-pass-cover">
              {crest ? <PlayerCrest spec={crest} size={96} label={`Wappen von ${snap.name}`} /> : <span className="kns-tool-big">{snap.avatar}</span>}
              <div className="kns-pass-cover-text">
                <h2 className="kns-title">{snap.name}</h2>
                {snap.level !== undefined && LEVELS[snap.level] && <p className="kns-pass-cover-level">Stufe {snap.level}: {LEVELS[snap.level]!.title}</p>}
                {snap.at > 0 && <p className="kns-row-hint">Stand {new Date(snap.at).toLocaleDateString('de-DE', { dateStyle: 'long' })}</p>}
              </div>
            </section>
            {snap.stamps && (
              <KnsSection title="Stempel">
                {snap.stamps.length === 0 && <KnsInfoRow label="Noch keine." value="" />}
                {snap.stamps.map((item) => (
                  <KnsInfoRow key={item.gameId} label={nameOf(item.gameId)} hint={item.kinds.map((kind) => STAMP_LABEL[kind]).join(', ')} value={item.kinds.map((kind) => STAMP_ICON[kind]).join(' ')} />
                ))}
              </KnsSection>
            )}
            {snap.trophies && (
              <KnsSection title="Pokalschrank">
                {snap.trophies.length === 0 && <KnsInfoRow label="Noch keine Pokale." value="" />}
                {snap.trophies.map((trophy) => (
                  <KnsInfoRow key={`${trophy.gameId}-${trophy.at}`} label={`🏆 ${nameOf(trophy.gameId)}`} value={new Date(trophy.at).toLocaleDateString('de-DE')} />
                ))}
              </KnsSection>
            )}
            {snap.favorites && snap.favorites.length > 0 && (
              <KnsSection title="Lieblingsspiele">
                {snap.favorites.map((id) => (
                  <KnsInfoRow key={id} label={`⭐ ${nameOf(id)}`} value="" />
                ))}
              </KnsSection>
            )}
          </>
        )}
      </KnsPage>
    </ConsoleFrame>
  );
}

/** Rückkehr von der Konto-Anmeldung (`#/konto?ticket=…`): verknüpfen, öffnen oder lösen. */
export function ConsoleAccountReturn({ ticket, error, reason }: { ticket?: string; error?: string; reason?: string }) {
  const [ask, setAsk] = useState<{ text: string; resolve: (ok: boolean) => void } | null>(null);
  const acc = useAccountReturn(ticket, error, reason, (text) => new Promise<boolean>((resolve) => setAsk({ text, resolve })));
  const provider = acc.state ? accountLabel(acc.state.session.provider) : '';
  return (
    <ConsoleFrame tab="me">
      <KnsPage title="Konto" subtitle="Anmeldung">
        {acc.busy && <KnsEmpty icon="⏳" title="Einen Moment …" />}
        {acc.message && <KnsBanner tone="danger">{acc.message}</KnsBanner>}
        {acc.done && <KnsBanner tone="success" title={acc.done} action={<KnsButton variant="primary" onClick={() => navigate(paths.pass)}>Zum Pass</KnsButton>} />}
        {acc.state?.intent === 'link' && (
          <KnsSection title={`Verknüpfen mit deinem ${provider}-Konto`} hint={acc.state.exists ? 'Dieses Konto ist schon mit einem Pass verknüpft. Wenn du fortfährst, gilt es künftig für diesen Pass.' : undefined}>
            <KnsToggleRow label="Zusätzlich mit PIN schützen" hint="Für Erwachsene sicherer: Das Konto allein reicht dann nicht, um den Pass zu öffnen. Für Schulkonten genügt das Konto." checked={acc.withPin} onChange={acc.setWithPin} />
            {acc.withPin && <KnsTextRow label="PIN oder Passwort" hint="PIN: sechs Ziffern. Passwort: mindestens 8 Zeichen." type="password" autoComplete="off" value={acc.pin} onChange={acc.setPin} />}
            <KnsActionRow label={acc.state.exists ? 'Ersetzen und verknüpfen' : 'Verknüpfen'} action="🔗" variant="primary" disabled={acc.busy} onAction={() => void acc.link()} />
          </KnsSection>
        )}
        {acc.state?.intent === 'login' &&
          (!acc.state.exists ? (
            <KnsBanner>Zu diesem {provider}-Konto gehört noch kein Pass. Öffne deinen Pass zuerst auf einem Gerät, auf dem du ihn hast, und verknüpfe das Konto im Pass unter „Mit Konto anmelden“.</KnsBanner>
          ) : (
            <KnsSection title={`Anmelden mit deinem ${provider}-Konto`}>
              {acc.state.pin && <KnsTextRow label="PIN oder Passwort" type="password" autoComplete="off" value={acc.pin} onChange={acc.setPin} />}
              <KnsActionRow label="Pass öffnen" action="🔓" variant="primary" disabled={acc.busy} onAction={() => void acc.open()} />
            </KnsSection>
          ))}
        {acc.state?.intent === 'unlink' &&
          (!acc.state.exists ? (
            <KnsBanner>Dieses {provider}-Konto ist mit keinem Pass verknüpft.</KnsBanner>
          ) : (
            <KnsSection title={`Verknüpfung mit dem ${provider}-Konto lösen?`} hint="Dein Pass bleibt erhalten; nur der Weg über das Konto fällt weg.">
              <KnsActionRow label="Verknüpfung lösen" action="✂️" variant="danger" disabled={acc.busy} onAction={() => void acc.unlink()} />
            </KnsSection>
          ))}
        {!acc.busy && !acc.state && !acc.done && <KnsLinkRow label="Zurück zum Pass" href={paths.pass} />}
      </KnsPage>
      {ask && (
        <KnsConfirm
          title="Pass ersetzen?"
          text={ask.text}
          action="Ersetzen"
          danger
          onCancel={() => (ask.resolve(false), setAsk(null))}
          onConfirm={() => (ask.resolve(true), setAsk(null))}
        />
      )}
    </ConsoleFrame>
  );
}
