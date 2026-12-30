import { ROOM_CODE_LENGTH, ROOM_EMOJIS } from '@brett-und-blatt/online';
import { KnsActionRow, KnsBanner, KnsButton } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState } from 'react';
import { t } from '../i18n';
import { scanSupported, startScan, type Scan } from '../lib/qrScan';

/*
 * Raumcode eingeben in der Konsole (#641, Nachbau nach „kompletter Neubau“): Emoji-Tastatur und QR-Scanner aus
 * `Kns…`-Teilen statt `EmojiKeypad`/`QrScanner` der klassischen Seite. Die Tasten stehen im Raster, das Steuerkreuz
 * wandert darin, A tippt; B bzw. ⌫ löscht das letzte Zeichen.
 */

/** Emoji-Tastatur: Ist der Code vollständig, meldet sie ihn einmal. */
export function ConsoleEmojiKeypad({ onComplete, length = ROOM_CODE_LENGTH, emojis = ROOM_EMOJIS, keysClass = '' }: { onComplete: (code: string) => void; length?: number; emojis?: readonly string[]; keysClass?: string }) {
  const [parts, setParts] = useState<string[]>([]);
  const add = (emoji: string) => setParts((current) => (current.length >= length ? current : [...current, emoji]));
  const complete = parts.length === length ? parts.join('') : null;
  useEffect(() => {
    if (complete) onComplete(complete);
    // Nur ein neuer vollständiger Code löst aus.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [complete]);
  return (
    <div className="kns-keypad">
      <div className="kns-keypad-slots" aria-live="polite" aria-label={t('console.online.codeSoFar')}>
        {Array.from({ length }, (_, i) => (
          <span key={i} className="kns-keypad-slot bub-roomcode">
            {parts[i] ?? ''}
          </span>
        ))}
        <KnsButton variant="quiet" aria-label={t('online.codeDelete')} disabled={parts.length === 0} onClick={() => setParts(parts.slice(0, -1))}>
          ⌫
        </KnsButton>
      </div>
      <div className={`kns-keypad-keys ${keysClass}`.trim()}>
        {emojis.map((emoji, index) => (
          <button key={emoji} type="button" className="kns-keypad-key bub-roomcode" data-kns-autofocus={index === 0 ? '' : undefined} onClick={() => add(emoji)}>
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
}

/** „QR-Code scannen“ als Zeile; öffnet die Kamera darunter und meldet den gelesenen Text. */
export function ConsoleQrScanner({ onFound, accept }: { onFound: (text: string) => void; accept?: (raw: string) => string | null }) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const scan = useRef<Scan | null>(null);
  useEffect(() => {
    if (!open || !video.current) return;
    let cancelled = false;
    void startScan(
      video.current,
      (text) => {
        setOpen(false);
        onFound(text);
      },
      (error) => setMessage(error),
      accept,
    ).then((s) => {
      if (cancelled) s.stop();
      else scan.current = s;
    });
    return () => {
      cancelled = true;
      scan.current?.stop();
      scan.current = null;
    };
    // Die Kamera soll nicht bei jedem neuen `onFound` neu starten.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  return (
    <>
      <KnsActionRow
        label={`📷 ${t('console.online.scan')}`}
        action={open ? t('console.online.scanStop') : t('console.online.scanStart')}
        onAction={() => {
          setMessage(scanSupported() ? null : t('console.online.scanUnsupported'));
          setOpen((o) => !o);
        }}
      />
      {open && scanSupported() && <video ref={video} className="kns-scan-video" playsInline muted aria-label={t('console.online.scanVideo')} />}
      {message && <KnsBanner>{message}</KnsBanner>}
    </>
  );
}
