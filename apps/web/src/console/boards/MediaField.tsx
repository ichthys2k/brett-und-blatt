/*
 * Bild, Ton oder Video eines Felds im Tafel-Editor: wählen, ansehen, entfernen und bei Bildern die gesuchte Stelle markieren.
 * Die Datei bleibt auf diesem Gerät (`mediaStore.ts`); im Feld steht nur ihre zufällige Kennung.
 */
import { KnsActionRow, KnsBanner, KnsButton, KnsSection, KnsToggleRow } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { clampMark, MB, MEDIA_ACCEPT, MEDIA_MAX, type MediaMark } from '../../../../../packages/games/grosser-preis/src/media';
import { addMedia, loadMedia, MediaError, type StoredMedia } from '../../../../../packages/games/grosser-preis/src/mediaStore';

/** Schritt der Pfeilknöpfe (Controller und Tastatur). */
const STEP = 0.02;
const ARROWS = [
  ['◀', 'Markierung nach links', -STEP, 0],
  ['▲', 'Markierung nach oben', 0, -STEP],
  ['▼', 'Markierung nach unten', 0, STEP],
  ['▶', 'Markierung nach rechts', STEP, 0],
] as const;

interface Props {
  id: string | undefined;
  /** Markierung des Bilds, wie sie beim Übernehmen gespeichert wird; `undefined`: noch nicht geladen. */
  mark: MediaMark | null | undefined;
  /** „Stelle im Bild zeigen“ gibt es nicht bei Reihenfolge-Fragen. */
  allowMark: boolean;
  onFile: (id: string | undefined) => void;
  onMark: (mark: MediaMark | null) => void;
  /** Frisch gespeicherte Datei melden, damit sie beim Verwerfen wieder gelöscht wird. */
  onAdded: (id: string) => void;
}

export function MediaField({ id, mark, allowMark, onFile, onMark, onAdded }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ record: StoredMedia; url: string } | null>(null);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setFile(null);
    setMissing(false);
    if (!id) return;
    let url: string | null = null;
    let gone = false;
    void loadMedia(id).then((record) => {
      if (gone) return;
      if (!record) return setMissing(true);
      url = URL.createObjectURL(record.blob);
      setFile({ record, url });
      onMark(record.mark ?? null);
    });
    return () => {
      gone = true;
      if (url) URL.revokeObjectURL(url);
    };
    // `onMark` übernimmt nur den gespeicherten Stand.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const pick = async (chosen: File | undefined) => {
    if (input.current) input.current.value = '';
    if (!chosen) return;
    setError(null);
    setBusy(true);
    try {
      const record = await addMedia(chosen);
      onAdded(record.id);
      onMark(null);
      onFile(record.id);
    } catch (e) {
      setError(e instanceof MediaError ? e.message : 'Die Datei konnte nicht gelesen werden.');
    } finally {
      setBusy(false);
    }
  };
  const point = (event: MouseEvent<HTMLImageElement>) => {
    // Nur ein echter Klick setzt die Stelle; mit Tastatur und Controller verschieben die Pfeile.
    if (!mark || event.detail === 0) return;
    const box = event.currentTarget.getBoundingClientRect();
    onMark(clampMark((event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height));
  };

  const image = file?.record.kind === 'image';
  return (
    <KnsSection
      title="Bild, Ton oder Video"
      hint={`Freiwillig. Die Datei bleibt auf diesem Gerät: Sie wird nicht hochgeladen und geht beim Teilen nicht mit. Ton bis ${MEDIA_MAX.audio / MB} MB, Video bis ${MEDIA_MAX.video / MB} MB, Bilder werden verkleinert.`}
    >
      <KnsActionRow label={id ? 'Andere Datei wählen' : 'Datei wählen'} hint="jpg, png, webp, gif, mp3, ogg, wav, m4a, mp4, webm" action={busy ? '⏳ Speichert …' : '📂 Auswählen'} disabled={busy} onAction={() => input.current?.click()} />
      <input ref={input} type="file" accept={MEDIA_ACCEPT} hidden onChange={(event) => void pick(event.target.files?.[0])} />
      {error && <KnsBanner tone="danger">{error}</KnsBanner>}
      {id && missing && <KnsBanner tone="warning">Die Datei liegt nicht (mehr) auf diesem Gerät. Bitte neu wählen oder entfernen.</KnsBanner>}
      {file && (
        <div className="kns-board-media">
          {image ? (
            <span className="kns-board-picture" data-mark={!!mark || undefined}>
              <img src={file.url} alt="Gewähltes Bild" onClick={point} draggable={false} />
              {allowMark && mark && <span className="kns-board-mark" style={{ left: `${mark.x * 100}%`, top: `${mark.y * 100}%` }} />}
            </span>
          ) : file.record.kind === 'audio' ? (
            <audio key={file.url} src={file.url} controls preload="metadata" />
          ) : (
            <video key={file.url} src={file.url} controls preload="metadata" playsInline />
          )}
        </div>
      )}
      {image && allowMark && mark !== undefined && (
        <KnsToggleRow label="Stelle im Bild zeigen" hint="Bild anklicken oder mit den Pfeilen verschieben. Die Markierung erscheint erst mit der Lösung; geantwortet wird mündlich." checked={!!mark} onChange={(on) => onMark(on ? { x: 0.5, y: 0.5 } : null)} />
      )}
      {image && allowMark && mark && (
        <div className="kns-board-arrows" role="group" aria-label="Markierung verschieben">
          {ARROWS.map(([sign, label, dx, dy]) => (
            <KnsButton key={label} aria-label={label} onClick={() => onMark(clampMark(mark.x + dx, mark.y + dy))}>
              {sign}
            </KnsButton>
          ))}
        </div>
      )}
      {id && <KnsActionRow label="Datei entfernen" action="🗑️" onAction={() => (onMark(null), onFile(undefined))} />}
    </KnsSection>
  );
}
