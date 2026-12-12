import { useEffect, useRef, useState, type RefObject } from 'react';
import { avatarClipUrls, avatarLargeUrl, avatarUrl } from '../lib/avatarArt';
import { botPortraitUrl } from '../lib/botPortraits';
import { useMotionAllowed } from '../lib/motionAllowed';
import { moodClipUrls } from '../lib/moodClips';

/**
 * Avatar als gemaltes Bild (#312) mit dem Emoji dahinter: In jedem Aussehen (seit #1513) ersetzt das Bild das Emoji
 * (CSS in look.css); nur Avatare ohne Bild zeigen das Emoji. Bewegte Schleifen bleiben dem Taverne-Aussehen vorbehalten. `large` nimmt die
 * Großfassung (384 px) für die Bühne der Porträtgalerie (#801); `animated` legt dort, wo es eine bewegte Fassung
 * gibt, die Schleife über das Standbild (#1395).
 */
export function Avatar({ value, large = false, animated = false, mood }: { value: string; large?: boolean; animated?: boolean; mood?: string | undefined }) {
  // Bot-Sitze tragen `bot:<kennung>` (#311); ohne Bild bleibt das Roboter-Emoji.
  const isBot = value.startsWith('bot:');
  const url = isBot ? botPortraitUrl(value) : large ? avatarLargeUrl(value) : avatarUrl(value);
  const imgRef = useRef<HTMLImageElement>(null);
  if (!url) return <>{isBot ? '🤖' : value}</>;
  const img = <img ref={imgRef} className="bub-av-img" src={url} alt="" draggable={false} loading="lazy" decoding="async" />;
  // Mit Gefühl (#1420) liegen Standbild und Clip gestapelt in einem Kästchen, damit der Clip überall genau darüber sitzt.
  if (mood) {
    return (
      <>
        <span className="bub-av-stack">
          {img}
          <MoodClip key={`${value}:${mood}`} value={value} mood={mood} />
        </span>
        <span className="bub-av-emoji">{isBot ? '🤖' : value}</span>
      </>
    );
  }
  return (
    <>
      {img}
      {animated && !isBot && <AvatarClip key={value} value={value} anchorRef={imgRef} />}
      <span className="bub-av-emoji">{isBot ? '🤖' : value}</span>
    </>
  );
}

/** Beobachtet, ob das Standbild sichtbar ist – damit in Auswahllisten nur sichtbare Schleifen laufen. */
function useInView(ref: RefObject<Element | null>, enabled: boolean): boolean {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!enabled) {
      setVisible(false);
      return;
    }
    const node = ref.current;
    if (!node || typeof IntersectionObserver !== 'function') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver((entries) => setVisible(entries.some((entry) => entry.isIntersecting)), {
      rootMargin: '80px',
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref, enabled]);
  return visible;
}

/**
 * Bewegte Schleife über dem Standbild (#1395). Das Standbild bleibt darunter stehen und ist der Rückfall: Die
 * Schleife erscheint erst, wenn sie wirklich läuft, und gar nicht bei „Bewegung reduzieren“, Datensparmodus,
 * fehlender Datei oder einem Abspielfehler. Stumm, ohne Bedienelemente, nur im Taverne-Aussehen (look.css).
 * Mit `anchorRef` wird das Video außerhalb des sichtbaren Bereichs entfernt (Auswahllisten mit vielen Tieren);
 * ohne `anchorRef` (z. B. Spielerchips in der Seitenleiste) läuft es unmittelbar über dem Porträt (`data-overlay`).
 */
export function AvatarLoop({ value, anchorRef }: { value: string; anchorRef?: RefObject<Element | null> }) {
  const allowed = useMotionAllowed();
  const sources = avatarClipUrls(value);
  const fallbackRef = useRef<Element | null>(null);
  const inView = useInView(anchorRef ?? fallbackRef, Boolean(anchorRef) && allowed && sources.length > 0);
  const visible = anchorRef ? inView : true;
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!visible) setPlaying(false);
  }, [visible]);
  if (!allowed || !visible || failed || sources.length === 0) return null;
  return (
    <video
      className="bub-av-clip"
      data-overlay={!anchorRef ? '' : undefined}
      data-playing={playing || undefined}
      autoPlay
      muted
      loop
      playsInline
      disablePictureInPicture
      preload="auto"
      aria-hidden="true"
      tabIndex={-1}
      onPlaying={() => setPlaying(true)}
      onError={() => setFailed(true)}
    >
      {sources.map((source) => (
        <source key={source.type} src={source.src} type={source.type} onError={source === sources.at(-1) ? () => setFailed(true) : undefined} />
      ))}
    </video>
  );
}

function AvatarClip({ value, anchorRef }: { value: string; anchorRef: RefObject<Element | null> }) {
  return <AvatarLoop value={value} anchorRef={anchorRef} />;
}

/** Wartezeit, bevor ein Gefühls-Clip startet: Siegerehrung und Treppchen sollen erst stehen. */
const MOOD_DELAY_MS = 700;

/**
 * Gefühls-Clip über dem Standbild (#1420): spielt einmal (vorwärts und zurück, beginnt und endet im Standbild) und
 * blendet danach wieder aus. Wie die Schleife nur mit erlaubter Bewegung, ohne Datensparmodus und im Taverne-Aussehen;
 * die Datei lädt erst, wenn der Clip gebraucht wird. Ohne Clip oder bei einem Fehler bleibt das Standbild.
 */
export function MoodClip({ value, mood }: { value: string; mood: string }) {
  const allowed = useMotionAllowed();
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [done, setDone] = useState(false);
  const sources = moodClipUrls(value, mood);
  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), MOOD_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, []);
  if (!allowed || !ready || done || sources.length === 0) return null;
  return (
    <video
      className="bub-av-clip"
      data-mood={mood}
      data-playing={playing || undefined}
      autoPlay
      muted
      playsInline
      disablePictureInPicture
      preload="auto"
      aria-hidden="true"
      tabIndex={-1}
      onPlaying={() => setPlaying(true)}
      onEnded={() => setDone(true)}
      onError={() => setDone(true)}
    >
      {sources.map((source) => (
        <source key={source.type} src={source.src} type={source.type} onError={source === sources.at(-1) ? () => setDone(true) : undefined} />
      ))}
    </video>
  );
}
