import { PlayerFigure } from '@brett-und-blatt/ui';
import { botPortraitUrl } from '../lib/botPortraits';
import { useFigure } from '../lib/figureStore';
import { memberPortrait, ownPortrait, passPortrait, portraitUrl, portraitView, useProfileKind, type Portrait } from '../lib/profilePicture';

export interface AvatarProps {
  /** Avatar-Emoji der Person bzw. `bot:<kennung>`. */
  value: string;
  /** Groß und animiert; sonst Standbild. */
  large?: boolean;
  /** Das ist die eigene Person: eigene Wahl (Tier oder Figur) samt Fell und Zubehör. */
  own?: boolean;
  /** Ein anderer Pass dieses Geräts (Passwechsel, Rangliste). */
  pass?: { id: string; guest?: boolean };
  /** Mitglied in Raum oder Party: seine übertragene Figur; gezeigt nur, wenn es „Meine Figur“ gewählt hat. */
  figure?: string | null | undefined;
}

/** Das Profilbild einer Person: ihr Begleittier oder ihre Spielfigur; Computer-Sitze behalten ihr Porträt. */
export function Avatar({ value, large = false, own = false, pass, figure }: AvatarProps) {
  // Bot-Sitze tragen `bot:<kennung>` (#311); ohne Bild bleibt das Roboter-Emoji.
  if (value.startsWith('bot:')) return <Picture url={botPortraitUrl(value)} emoji="🤖" />;
  if (own) return <OwnAvatar value={value} large={large} />;
  return <Shown portrait={pass ? passPortrait({ ...pass, avatar: value }) : memberPortrait(value, figure)} emoji={value} large={large} />;
}

function OwnAvatar({ value, large }: { value: string; large: boolean }) {
  const kind = useProfileKind();
  const figure = useFigure();
  return <Shown portrait={ownPortrait(value, kind, figure)} emoji={value} large={large} />;
}

function Shown({ portrait, emoji, large }: { portrait: Portrait | null; emoji: string; large: boolean }) {
  if (!portrait || !large) return <Picture url={portrait ? portraitUrl(portrait) : undefined} emoji={emoji} />;
  const figure = portrait.kind === 'figure';
  return (
    <span className="bub-av-img bub-av-live">
      <PlayerFigure spec={portrait.spec} view={portraitView(portrait.kind)} who={figure ? 'person' : 'pet'} person={figure} pet={!figure} size="100%" idle />
    </span>
  );
}

function Picture({ url, emoji }: { url: string | undefined; emoji: string }) {
  if (!url) return <>{emoji}</>;
  return (
    <>
      <img className="bub-av-img" src={url} alt="" draggable={false} loading="lazy" decoding="async" />
      <span className="bub-av-emoji">{emoji}</span>
    </>
  );
}
