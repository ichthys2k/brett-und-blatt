import type { Worksheet } from '@brett-und-blatt/engine';
import { KnsBanner, KnsButton, KnsEmpty, KnsPage } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { navigate, paths } from '../../../lib/router';
import { loadReceivedSheet, saveReceivedSheet } from '../../../lib/worksheetAnswers';
import { fetchSharedWorksheet } from '../../../lib/worksheetShare';
import { useWorksheets } from '../../../lib/worksheetStore';
import { ConsoleFrame } from '../../ConsoleFrame';
import { ConsoleLoading } from '../../ConsoleState';
import { SolveSheet } from './SolveSheet';

/*
 * `#/blatt` (#2247, Etappe 6): ein Arbeitsblatt am Gerät lösen. `?k=` ein weitergegebenes Blatt (verschlüsselt abgelegt, Schlüssel im
 * Link), `?id=` ein eigenes Blatt zum Ausprobieren; `&f=B` die zweite Fassung.
 */

export function ConsoleSheetSolve({ sheet, shareKey, version }: { sheet?: string; shareKey?: string; version: 'A' | 'B' }) {
  return <ConsoleFrame tab="learn">{shareKey ? <Received shareKey={shareKey} version={version} /> : <Own id={sheet ?? ''} version={version} />}</ConsoleFrame>;
}

const missing = <KnsEmpty icon="📄" title="Dieses Arbeitsblatt gibt es nicht (mehr). Ist der Link vollständig?" />;

function Own({ id, version }: { id: string; version: 'A' | 'B' }) {
  const sheet = useWorksheets().find((s) => s.id === id && s.deletedAt === undefined);
  if (!sheet) return <KnsPage title="Arbeitsblatt">{missing}</KnsPage>;
  return (
    <SolveSheet sheet={sheet} version={version}>
      <KnsBanner title="Ausprobieren" action={<KnsButton onClick={() => navigate(paths.worksheet(sheet.id))}>Zurück zum Blatt</KnsButton>}>
        So sehen Kinder das Blatt.
      </KnsBanner>
    </SolveSheet>
  );
}

function Received({ shareKey, version }: { shareKey: string; version: 'A' | 'B' }) {
  // Zuerst die Kopie vom letzten Mal (auch ohne Netz), dann der aktuelle Stand.
  const [sheet, setSheet] = useState<Worksheet | null>(() => loadReceivedSheet(shareKey));
  const [state, setState] = useState<'loading' | 'ok' | 'missing' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setState('loading');
    void fetchSharedWorksheet(shareKey).then((result) => {
      if (!live) return;
      if (typeof result === 'string') return setState(result);
      saveReceivedSheet(shareKey, result);
      setSheet(result);
      setState('ok');
    });
    return () => {
      live = false;
    };
  }, [shareKey, attempt]);
  const retry = <KnsButton onClick={() => setAttempt(attempt + 1)}>Noch einmal versuchen</KnsButton>;
  if (!sheet)
    return (
      <KnsPage title="Arbeitsblatt">
        {state === 'loading' ? <ConsoleLoading /> : state === 'missing' ? missing : <KnsEmpty icon="⚠️" title="Das Blatt ließ sich nicht öffnen. Bist du online?" action={retry} />}
      </KnsPage>
    );
  return (
    <SolveSheet sheet={sheet} version={version}>
      {state === 'missing' && <KnsBanner title="Dieses Blatt wird nicht mehr weitergegeben. Du siehst die Fassung von deinem letzten Besuch." />}
      {state === 'error' && <KnsBanner title="Keine Verbindung: Du siehst die Fassung von deinem letzten Besuch." action={retry} />}
    </SolveSheet>
  );
}
