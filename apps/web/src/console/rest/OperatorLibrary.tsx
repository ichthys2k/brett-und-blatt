import { askConfirm, askText, KnsActionRow, KnsBanner, KnsButton, KnsDialog, KnsSection } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { loadPublicPreview, type OperatorPublicPack, type PackPreview } from '../../lib/publicLibrary';
import { GAME_SERVER } from '../../lib/server';
import { PublicPreview } from '../learn/ConsolePublicLibrary';

/** Betreiber (#1144): Einreichungen der öffentlichen Bibliothek ansehen, freigeben, ablehnen und Freigegebenes entfernen. */
export function OperatorLibrary({ operatorKey }: { operatorKey: string }) {
  const [packs, setPacks] = useState<OperatorPublicPack[] | null>(null);
  const [open, setOpen] = useState<{ pack: OperatorPublicPack; preview: PackPreview } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const headers = { Authorization: `Bearer ${operatorKey.trim()}` };
  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setNote(null);
    try {
      await task();
    } catch (e) {
      setNote((e as Error).message || 'Keine Verbindung zum Spieleserver.');
    } finally {
      setBusy(false);
    }
  };
  const load = async () => {
    const response = await fetch(`${GAME_SERVER}/betreiber/bibliothek`, { headers });
    if (!response.ok) throw new Error(response.status === 401 ? 'Der Schlüssel ist falsch.' : `Fehler ${response.status}.`);
    setPacks(((await response.json()) as { packs: OperatorPublicPack[] }).packs);
  };
  const decide = async (pack: OperatorPublicPack, body: Record<string, unknown>) => {
    const response = await fetch(`${GAME_SERVER}/betreiber/bibliothek/${pack.id}`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!response.ok) throw new Error(((await response.json().catch(() => ({}))) as { error?: string }).error ?? `Fehler ${response.status}.`);
    setOpen(null);
    await load();
  };
  const reject = async (pack: OperatorPublicPack) => {
    const reason = await askText({ title: `„${pack.name}“ ablehnen`, text: 'Grund (sieht die einreichende Person):', action: 'Ablehnen', danger: true });
    if (reason !== null) await run(() => decide(pack, { approve: false, reason }));
  };
  const remove = async (pack: OperatorPublicPack) => {
    if (await askConfirm({ title: `„${pack.name}“ aus der Bibliothek entfernen?`, action: 'Entfernen', danger: true })) await run(() => decide(pack, { remove: true }));
  };
  const waiting = packs?.filter((p) => p.status === 'pending') ?? [];
  return (
    <KnsSection title="Öffentliche Bibliothek" hint={packs ? `${waiting.length} warten, ${packs.length - waiting.length} sind freigegeben.` : undefined}>
      <KnsActionRow label="Einreichungen laden" action="📚" disabled={busy || operatorKey.trim().length < 16} onAction={() => void run(load)} />
      {packs?.map((pack) => (
        <KnsActionRow
          key={pack.id}
          label={`${pack.status === 'pending' ? '⏳ ' : ''}${pack.name}`}
          hint={[pack.subject, pack.level, pack.topic, `${pack.cards} Karten`, `von ${pack.author}`, `Schule ${pack.school}`].join(' · ')}
          action="Ansehen"
          disabled={busy}
          onAction={() => void run(async () => setOpen({ pack, preview: await loadPublicPreview(pack.id, operatorKey.trim(), 500) }))}
        />
      ))}
      {note && <KnsBanner>{note}</KnsBanner>}
      {open && (
        <KnsDialog
          title={open.pack.name}
          size="l"
          onClose={() => setOpen(null)}
          actions={
            open.pack.status === 'pending' ? (
              <>
                <KnsButton disabled={busy} onClick={() => void reject(open.pack)}>
                  ❌ Ablehnen
                </KnsButton>
                <KnsButton variant="primary" disabled={busy} onClick={() => void run(() => decide(open.pack, { approve: true }))}>
                  ✅ Freigeben
                </KnsButton>
              </>
            ) : (
              <KnsButton disabled={busy} onClick={() => void remove(open.pack)}>
                🗑️ Entfernen
              </KnsButton>
            )
          }
        >
          <PublicPreview preview={open.preview} />
        </KnsDialog>
      )}
    </KnsSection>
  );
}
