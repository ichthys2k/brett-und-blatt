import { CLASS_CODE_LENGTH, parseClassCode } from '@brett-und-blatt/online';
import { KnsActionRow, KnsBanner, KnsButton, KnsDialog, KnsEmpty, KnsLinkRow, KnsList, KnsListItem, KnsPage, KnsSection, KnsTextRow } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { createClassOnServer, loadClasses, rememberClass } from '../../lib/classes';
import { navigate, paths } from '../../lib/router';
import { offerAccountOnOnlineUse } from '../../lib/playerPass';
import { GAME_SERVER } from '../../lib/server';
import { storage } from '../../lib/storage';
import { ConsoleEmojiKeypad } from '../ConsoleCodeEntry';
import { ConsoleFrame } from '../ConsoleFrame';
import { PlayerCodeTip } from './ConsoleClass';

/**
 * Klassen in der Konsole (#648, U11), Muster „Liste mit Aktion“: „Klasse anlegen“ und „Mit Code beitreten“ als
 * Hauptaktionen (je ein Fenster), darunter die eigenen Klassen.
 */
export function ConsoleClasses() {
  const profile = storage.loadProfile();
  const [known, setKnown] = useState(loadClasses);
  const [dialog, setDialog] = useState<null | 'create' | 'join'>(null);
  const [name, setName] = useState('');
  const [pasted, setPasted] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const page = (content: React.ReactNode) => (
    <ConsoleFrame tab="online">
      <KnsPage title="Klassen" subtitle="Eine Gruppe, die bleibt: Klasse, AG, Verein oder Familie." className="kns-tournament">
        {content}
      </KnsPage>
    </ConsoleFrame>
  );
  if (!GAME_SERVER) return page(<KnsEmpty icon="🎒" title="Es gibt gerade keinen Spieleserver." />);
  if (!profile) return page(<KnsEmpty icon="🪪" title="Für Klassen brauchst du einen Namen." action={<KnsLinkRow label="Profil anlegen" href={paths.pass} />} />);
  const open = (input: string) => {
    const code = parseClassCode(input);
    if (!code) return setError('Das ist kein Klassencode. Er besteht aus sechs Bildern.');
    navigate(paths.class(code));
  };
  const create = async () => {
    setBusy(true);
    setError(null);
    const result = await createClassOnServer(name.trim());
    setBusy(false);
    if ('error' in result) return setError(result.error);
    rememberClass({ code: result.code, name: name.trim() });
    offerAccountOnOnlineUse();
    setKnown(loadClasses());
    navigate(paths.class(result.code));
  };
  return page(
    <>
      <div className="kns-tournament-actions">
        <KnsButton variant="primary" size="l" data-kns-autofocus="" onClick={() => setDialog('create')}>
          ➕ Klasse anlegen
        </KnsButton>
        <KnsButton size="l" onClick={() => setDialog('join')}>
          🔑 Mit Code beitreten
        </KnsButton>
      </div>
      <PlayerCodeTip />
      <KnsSection title="Meine Klassen">
        {known.length === 0 ? (
          <KnsEmpty icon="🎒" title="Noch keine Klasse." text="Lege eine an oder tritt mit dem Code bei, den dir die Lehrkraft gibt." />
        ) : (
          <div className="kns-tournament-list">
            <KnsList>
              {known.map((item) => (
                <KnsListItem key={item.code} leading="🎒" title={item.name} trailing="›" href={paths.class(item.code)} />
              ))}
            </KnsList>
          </div>
        )}
      </KnsSection>
      <KnsSection title="Im Klassenraum">
        <KnsLinkRow label="Stillarbeit mit Tieren" hint="Am Beamer: Solange es leise ist, kommen Tiere auf die Wiese." href={paths.stillarbeit} />
      </KnsSection>
      {dialog === 'create' && (
        <KnsDialog
          title="Klasse anlegen"
          size="s"
          onClose={() => setDialog(null)}
          actions={
            <KnsButton variant="primary" disabled={busy || !name.trim()} onClick={() => void create()}>
              Anlegen
            </KnsButton>
          }
        >
          <KnsSection hint="Du wirst die Leitung. Ohne Aktivität wird eine Klasse nach einem Jahr gelöscht.">
            <KnsTextRow label="Name der Klasse" value={name} maxLength={30} onChange={setName} />
          </KnsSection>
          {error && <KnsBanner tone="danger">{error}</KnsBanner>}
        </KnsDialog>
      )}
      {dialog === 'join' && (
        <KnsDialog title="Mit Code beitreten" size="m" onClose={() => setDialog(null)}>
          <p className="kns-online-text">Den Code mit sechs Bildern gibt dir die Lehrkraft, oder du scannst den QR-Code mit der Kamera.</p>
          <ConsoleEmojiKeypad length={CLASS_CODE_LENGTH} onComplete={open} />
          <KnsSection>
            <KnsTextRow label="Klassencode oder Link" placeholder="🐶🐱🦊🐻🐸🐧" value={pasted} onChange={setPasted} />
            <KnsActionRow label="Weiter" action="➡️" variant="primary" disabled={!pasted.trim()} onAction={() => open(pasted)} />
          </KnsSection>
          {error && <KnsBanner tone="danger">{error}</KnsBanner>}
        </KnsDialog>
      )}
    </>,
  );
}
