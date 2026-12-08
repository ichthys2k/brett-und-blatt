import { useEffect, useState } from 'react';
import { avatarClipUrls, avatarLargeUrl, avatarUrl } from '../lib/avatarArt';
import { botPortraitUrl } from '../lib/botPortraits';
import { useMotionAllowed } from '../lib/motionAllowed';
import { moodClipUrls } from '../lib/moodClips';

/**
 * Avatar als gemaltes Bild (#312) mit dem Emoji dahinter: Nur im Taverne-Aussehen ersetzt das Bild das Emoji
 * (CSS in look.css); „Schlicht“, erhöhter Kontrast und Avatare ohne Bild zeigen das Emoji. `large` nimmt die
 * Großfassung (384 px) für die Bühne der Porträtgalerie (#801); `animated` legt dort, wo es eine bewegte Fassung
 * gibt, die Schleife über das Standbild (#1395).
 */
export function Avatar({ value, large = false, animated = false, mood }: { value: string; large?: boolean; animated?: boolean; mood?: string | undefined }) {
  // Bot-Sitze tragen `bot:<kennung>` (#311); ohne Bild bleibt das Roboter-Emoji.
  const isBot = value.startsWith('bot:');
  const url = isBot ? botPortraitUrl(value) : large ? avatarLargeUrl(value) : avatarUrl(value);
  if (!url) return <>{isBot ? '🤖' : value}</>;
  const img = <img className="bub-av-img" src={url} alt="" draggable={false} loading="lazy" decoding="async" />;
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
      {animated && !isBot && <AvatarClip key={value} value={value} />}
      <span className="bub-av-emoji">{isBot ? '🤖' : value}</span>
    </>
  );
}

/**
 * Bewegte Schleife über dem Standbild (#1395). Das Standbild bleibt darunter stehen und ist der Rückfall: Die
 * Schleife erscheint erst, wenn sie wirklich läuft, und gar nicht bei „Bewegung reduzieren“, Datensparmodus,
 * fehlender Datei oder einem Abspielfehler. Stumm, ohne Bedienelemente, nur im Taverne-Aussehen (look.css).
 */
function AvatarClip({ value }: { value: string }) {
  const allowed = useMotionAllowed();
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const sources = avatarClipUrls(value);
  if (!allowed || failed || sources.length === 0) return null;
  return (
    <video
      className="bub-av-clip"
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
