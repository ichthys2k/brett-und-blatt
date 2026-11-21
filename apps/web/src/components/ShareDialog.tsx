import { useState } from 'react';
import { SHARE_LABEL, SHARE_SECTIONS, canShareLevel, currentShareLink, publishShare, stopShare, type ShareSection } from '../lib/passShare';
import { shareCardImage } from '../lib/passShareImage';
import { useRewardsHidden } from '../lib/rewards';
import { Button } from './controls';

/** Pass teilen (#149): Teile wählen, dann als Link (verschlüsselt auf dem Server) oder als Bild. */
export function ShareDialog({ online }: { online: boolean }) {
  const [open, setOpen] = useState(false);
  const [sections, setSections] = useState<ShareSection[]>(['crest', 'stamps', 'trophies']);
  const [link, setLink] = useState<string | null>(() => currentShareLink());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useRewardsHidden(); // zeichnet neu, wenn „Belohnungen nicht anzeigen“ wechselt
  const levelOk = canShareLevel();
  const chosen = sections.filter((section) => section !== 'level' || levelOk);
  const toggle = (section: ShareSection) => setSections((list) => (list.includes(section) ? list.filter((s) => s !== section) : [...list, section]));
  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setMessage(null);
    try {
      await task();
    } catch {
      setMessage('Das hat nicht geklappt. Bitte später noch einmal versuchen.');
    } finally {
      setBusy(false);
    }
  };

  const shareImage = () =>
    run(async () => {
      if (!(await shareCardImage(chosen))) throw new Error('png');
    });

  if (!open) {
    return (
      <Button className="w-full" onClick={() => setOpen(true)}>
        🔗 Pass teilen
      </Button>
    );
  }
  return (
    <section className="space-y-3 rounded-2xl border border-line bg-surface p-4" aria-labelledby="share-title">
      <h2 id="share-title" className="text-xl font-bold">
        Pass teilen
      </h2>
      <p className="text-sm text-muted">Das ist ein Schnappschuss von heute. Gezeigt werden Name und Bild und nur, was du hier ankreuzt – nie dein Code.</p>
      <fieldset className="grid grid-cols-2 gap-2">
        <legend className="sr-only">Was soll sichtbar sein?</legend>
        {SHARE_SECTIONS.map((section) => (
          <label key={section} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="h-4 w-4 accent-accent"
              checked={section === 'level' ? levelOk && sections.includes(section) : sections.includes(section)}
              disabled={section === 'level' && !levelOk}
              onChange={() => toggle(section)}
            />
            {SHARE_LABEL[section]}
          </label>
        ))}
      </fieldset>
      {!levelOk && <p className="text-xs text-muted">Die Stufe lässt sich nur mit einem Pass teilen, bei dem Belohnungen angezeigt werden.</p>}
      <div className="grid gap-2 sm:grid-cols-2">
        <Button disabled={busy} onClick={shareImage}>
          🖼️ Als Bild
        </Button>
        {online && (
          <Button variant="primary" disabled={busy} onClick={() => run(async () => setLink(await publishShare(chosen)))}>
            🔗 {link ? 'Link aktualisieren' : 'Link erstellen'}
          </Button>
        )}
      </div>
      {link && (
        <div className="space-y-2">
          <input readOnly className="min-h-11 w-full rounded-xl border border-line bg-surface px-3 text-xs" value={link} aria-label="Link zum Pass" onFocus={(e) => e.currentTarget.select()} />
          <div className="grid gap-2 sm:grid-cols-2">
            <Button
              onClick={() => {
                void navigator.clipboard?.writeText(link).then(() => setMessage('Link kopiert.'));
              }}
            >
              Kopieren
            </Button>
            <Button
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await stopShare();
                  setLink(null);
                  setMessage('Geteilt wird nicht mehr; der Link zeigt nichts mehr.');
                })
              }
            >
              Teilen beenden
            </Button>
          </div>
          <p className="text-xs text-muted">Wer den Link hat, kann den Schnappschuss ansehen. Nach einem Jahr ohne Abruf wird er gelöscht.</p>
        </div>
      )}
      {message && <p role="status" className="text-sm">{message}</p>}
      <Button variant="ghost" onClick={() => setOpen(false)}>
        Schließen
      </Button>
    </section>
  );
}
