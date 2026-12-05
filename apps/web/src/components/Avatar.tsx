import { useState } from 'react';
import { avatarClipUrls, avatarLargeUrl, avatarUrl } from '../lib/avatarArt';
import { botPortraitUrl } from '../lib/botPortraits';
import { useMotionAllowed } from '../lib/motionAllowed';

/**
 * Avatar als gemaltes Bild (#312) mit dem Emoji dahinter: Nur im Taverne-Aussehen ersetzt das Bild das Emoji
 * (CSS in look.css); „Schlicht“, erhöhter Kontrast und Avatare ohne Bild zeigen das Emoji. `large` nimmt die
 * Großfassung (384 px) für die Bühne der Porträtgalerie (#801); `animated` legt dort, wo es eine bewegte Fassung
 * gibt, die Schleife über das Standbild (#1395).
 */
export function Avatar({ value, large = false, animated = false }: { value: string; large?: boolean; animated?: boolean }) {
  // Bot-Sitze tragen `bot:<kennung>` (#311); ohne Bild bleibt das Roboter-Emoji.
  const isBot = value.startsWith('bot:');
  const url = isBot ? botPortraitUrl(value) : large ? avatarLargeUrl(value) : avatarUrl(value);
  if (!url) return <>{isBot ? '🤖' : value}</>;
  return (
    <>
      <img className="bub-av-img" src={url} alt="" draggable={false} loading="lazy" decoding="async" />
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
