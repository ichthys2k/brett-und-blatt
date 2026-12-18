import { ORG_KINDS, parseOrgCode, type OrgKind, type OrgRequestMine } from '@brett-und-blatt/online';
import { KnsBanner, KnsButton, KnsChoiceRow, KnsDialog, KnsEmpty, KnsField, KnsInfoRow, KnsLinkRow, KnsList, KnsListItem, KnsPage, KnsSection, KnsTextRow } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { KIND_LABEL } from '../../lib/orgLabels';
import { loadMyOrgRequests, loadOrgs, submitOrgRequest } from '../../lib/orgServer';
import { navigate, paths } from '../../lib/router';
import { GAME_SERVER } from '../../lib/server';
import { storage } from '../../lib/storage';
import { ConsoleEmojiKeypad } from '../ConsoleCodeEntry';
import { ConsoleFrame } from '../ConsoleFrame';
import { ConsoleOrgNotice } from '../ConsoleOrgNotice';

/**
 * „Verein oder Schule“ in der Konsole (#648, U11 Teil 2), Muster „Liste mit Aktion“: „Mit Code öffnen“ und „Gruppe
 * beantragen“ (geführt im Fenster), offene Anträge, eigene Gruppen; Entscheidungen als Hinweis oben.
 */
export function ConsoleOrgs() {
  const profile = storage.loadProfile();
  const [known] = useState(loadOrgs);
  const [requests, setRequests] = useState<OrgRequestMine[]>([]);
  const [dialog, setDialog] = useState<null | 'open' | 'apply'>(null);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<OrgKind>('verein');
  const [purpose, setPurpose] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    void loadMyOrgRequests().then((list) => alive && setRequests(list));
    return () => {
      alive = false;
    };
  }, []);
  const page = (content: React.ReactNode) => (
    <ConsoleFrame tab="together">
      <KnsPage title="Verein oder Schule" subtitle="Eine Gruppe mit Rollen: Wer darf Turniere leiten, Ergebnisse eintragen oder nur zusehen." className="kns-tournament">
        {content}
      </KnsPage>
    </ConsoleFrame>
  );
  if (!GAME_SERVER) return page(<KnsEmpty icon="🏛️" title="Es gibt gerade keinen Spieleserver." />);
  if (!profile) return page(<KnsEmpty icon="🪪" title="Dafür brauchst du einen Namen." action={<KnsLinkRow label="Profil anlegen" href={paths.pass} />} />);
  const openRequests = requests.filter((r) => r.status === 'open');
  const open = (input: string) => {
    const code = parseOrgCode(input);
    if (!code) return setError('Das ist kein Code. Er besteht aus sechs Bildern.');
    navigate(paths.org(code));
  };
  const submit = async () => {
    setBusy(true);
    setError(null);
    setInfo(null);
    const result = await submitOrgRequest({ orgName: name, kind, purpose });
    setBusy(false);
    if ('error' in result) return setError(result.error);
    setInfo('Dein Antrag ist angekommen. Du erfährst hier und auf „Online Spiel“, sobald entschieden ist.');
    setName('');
    setPurpose('');
    setDialog(null);
    setRequests(await loadMyOrgRequests());
  };
  return page(
    <>
      <ConsoleOrgNotice />
      <div className="kns-tournament-actions">
        <KnsButton variant="primary" size="l" data-kns-autofocus="" onClick={() => setDialog('open')}>
          🔑 Mit Code öffnen
        </KnsButton>
        {openRequests.length === 0 && (
          <KnsButton size="l" onClick={() => setDialog('apply')}>
            📝 Gruppe beantragen
          </KnsButton>
        )}
      </div>
      {openRequests.length > 0 && (
        <KnsSection title="Anträge">
          {openRequests.map((r) => (
            <KnsInfoRow key={r.id} label={`„${r.orgName}“ (${KIND_LABEL[r.kind]})`} hint="Wartet auf Freigabe." value="⏳" />
          ))}
        </KnsSection>
      )}
      {info && <KnsBanner tone="success">{info}</KnsBanner>}
      <KnsSection title="Meine Gruppen">
        {known.length === 0 ? (
          <KnsEmpty icon="🏛️" title="Noch keine Gruppe." text="Mit dem Code vom Betreiber öffnen oder eine eigene beantragen." />
        ) : (
          <div className="kns-tournament-list">
            <KnsList>
              {known.map((item) => (
                <KnsListItem key={item.code} leading="🏛️" title={item.name} trailing="›" href={paths.org(item.code)} />
              ))}
            </KnsList>
          </div>
        )}
      </KnsSection>
      {dialog === 'open' && (
        <KnsDialog title="Mit Code öffnen" size="m" onClose={() => setDialog(null)}>
          <p className="kns-online-text">Den Code aus sechs Bildern bekommst du vom Betreiber. Eine Einladung öffnet die Gruppe von selbst.</p>
          <ConsoleEmojiKeypad length={6} onComplete={open} />
          {error && <KnsBanner tone="danger">{error}</KnsBanner>}
        </KnsDialog>
      )}
      {dialog === 'apply' && (
        <KnsDialog
          title="Gruppe beantragen"
          size="m"
          onClose={() => setDialog(null)}
          actions={
            <KnsButton variant="primary" disabled={busy || !name.trim() || !purpose.trim()} onClick={() => void submit()}>
              Antrag stellen
            </KnsButton>
          }
        >
          <KnsSection hint="Der Betreiber der Seite gibt jede neue Gruppe frei. Du wirst ihr Betreiber und kannst dann Rollen vergeben.">
            <KnsTextRow label="Name der Gruppe" placeholder="z. B. SV Beispiel" value={name} maxLength={40} onChange={setName} />
            <KnsChoiceRow<OrgKind> label="Art" value={kind} onChange={setKind} choices={ORG_KINDS.map((k) => ({ value: k, label: KIND_LABEL[k] }))} />
            <div className="kns-row kns-row-wide">
              <KnsField label="Wofür ist die Gruppe gedacht?" hint="Kurz, höchstens 200 Zeichen.">
                <textarea rows={3} maxLength={200} value={purpose} onChange={(event) => setPurpose(event.target.value)} />
              </KnsField>
            </div>
          </KnsSection>
          {error && <KnsBanner tone="danger">{error}</KnsBanner>}
        </KnsDialog>
      )}
    </>,
  );
}
