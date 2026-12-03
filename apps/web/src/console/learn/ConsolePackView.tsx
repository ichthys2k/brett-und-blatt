import { packProblem, withoutScheduling, type ApkgData, type UserPack } from '@brett-und-blatt/engine';
import { KnsActionRow, KnsBanner, KnsEmpty, KnsInfoRow, KnsPage, KnsSection, math } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { fetchArchive } from '../../lib/archiveShare';
import { importApkg } from '../../lib/ankiPackage';
import { keepStorage, savePack as saveApkgPack } from '../../lib/ankiStore';
import { savePack } from '../../lib/library';
import { fetchPack } from '../../lib/packShare';
import { navigate, paths } from '../../lib/router';
import { ConsoleFrame } from '../ConsoleFrame';
import { ConsoleLoading } from '../ConsoleState';

const mb = (bytes: number): string => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

/**
 * Ein geteiltes Paket in der Konsole (#649, Nachbau von `screens/PackView.tsx`): ansehen und in die eigenen Pakete
 * übernehmen. Der Schlüssel steht nur im Link hinter dem #.
 */
export function ConsolePackView({ passKey, archive = false }: { passKey: string; archive?: boolean }) {
  return (
    <ConsoleFrame tab="library">
      {archive ? <ArchiveView passKey={passKey} /> : <TextPackView passKey={passKey} />}
    </ConsoleFrame>
  );
}

function States({ state }: { state: string }) {
  if (state === 'loading') return <ConsoleLoading />;
  if (state === 'missing') return <KnsEmpty icon="📦" title="Dieses Paket gibt es nicht (mehr). Vielleicht wurde das Teilen beendet." />;
  return <KnsEmpty icon="⚠️" title="Das Paket konnte nicht geöffnet werden. Ist der Link vollständig?" />;
}

function TextPackView({ passKey }: { passKey: string }) {
  const [state, setState] = useState<UserPack | 'loading' | 'missing' | 'error'>('loading');
  useEffect(() => {
    let live = true;
    void fetchPack(passKey).then((result) => live && setState(result));
    return () => {
      live = false;
    };
  }, [passKey]);
  return (
    <KnsPage title={typeof state === 'object' ? state.name : 'Geteiltes Paket'} subtitle="Von jemandem geteilt.">
      {typeof state !== 'object' ? (
        <States state={state} />
      ) : (
        <>
          <KnsSection title={`${state.rows.length} Paare`} hint={packProblem(state) ?? undefined}>
            {state.rows.slice(0, 20).map((row) => (
              <KnsInfoRow key={row.id} label={math(row.a)} value={math(row.b)} />
            ))}
          </KnsSection>
          <KnsSection hint="Geteilte Pakete stehen unter CC BY-SA 4.0: Du darfst sie nutzen, ändern und weitergeben, mit Nennung der Urheberin oder des Urhebers und unter derselben Lizenz.">
            <KnsActionRow
              label="In meine Pakete übernehmen"
              action="📥"
              variant="primary"
              onAction={() => {
                savePack(null, state.name, state.rows);
                navigate(paths.library);
              }}
            />
          </KnsSection>
        </>
      )}
    </KnsPage>
  );
}

function ArchiveView({ passKey }: { passKey: string }) {
  const [state, setState] = useState<{ data: ApkgData; bytes: number } | 'loading' | 'missing' | 'error'>('loading');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void (async () => {
      const bytes = await fetchArchive(passKey);
      if (typeof bytes === 'string') return live && setState(bytes);
      try {
        const data = await importApkg(bytes);
        if (live) setState({ data, bytes: bytes.length });
      } catch {
        if (live) setState('error');
      }
    })();
    return () => {
      live = false;
    };
  }, [passKey]);
  const name = typeof state === 'object' ? (state.data.collection.decks.find((d) => d.id !== 1)?.name.split('::')[0] ?? 'Geteiltes Anki-Paket') : 'Geteiltes Anki-Paket';
  return (
    <KnsPage title={name} subtitle="Von jemandem geteilt.">
      {typeof state !== 'object' ? (
        <States state={state} />
      ) : (
        <>
          <KnsSection>
            <KnsInfoRow label="Notizen" value={String(state.data.collection.notes.length)} />
            <KnsInfoRow label="Karten" value={String(state.data.cards.length)} />
            <KnsInfoRow label="Medien" value={`${state.data.media.size} (${mb(state.bytes)})`} />
          </KnsSection>
          {state.data.warnings.length > 0 && <KnsBanner tone="warning" title="Hinweise">{state.data.warnings.slice(0, 5).join(' · ')}</KnsBanner>}
          <KnsSection hint="Übernimm nur Pakete, denen du vertraust. Skripte aus fremden Vorlagen laufen bei uns nie. Wer ein Paket teilt, versichert, dass er es teilen darf.">
            <KnsActionRow
              label="In meine Anki-Pakete übernehmen"
              action="📥"
              variant="primary"
              disabled={busy}
              onAction={async () => {
                setBusy(true);
                setProblem(null);
                try {
                  await keepStorage();
                  // Der Lernstand des Absenders gehört nicht dazu: für dich beginnt das Paket neu.
                  await saveApkgPack(name, withoutScheduling(state.data));
                  navigate(paths.library);
                } catch {
                  setProblem('Das Speichern hat nicht geklappt (Speicher voll?).');
                  setBusy(false);
                }
              }}
            />
          </KnsSection>
          {problem && <KnsBanner tone="danger">{problem}</KnsBanner>}
        </>
      )}
    </KnsPage>
  );
}
