import './glyphArt';
import { setAvatarImageResolver, setAvatarMoodRenderer, setAvatarRenderer } from '@brett-und-blatt/ui';
import { Avatar, AvatarLoop, MoodClip } from '../components/Avatar';
import { moodClipUrls } from './moodClips';
import { avatarClipUrls, avatarUrl } from './avatarArt';
import { botPortraitUrl } from './botPortraits';

// Spielerchips und andere Bausteine der gemeinsamen Bibliothek zeigen Avatare mit gemaltem Bild.
setAvatarRenderer((avatar) => <Avatar value={avatar} />);
// Großansicht des Spielerchips (#422) und Porträt im Wappenschild (#491): dasselbe gemalte Bild – für Bot-Sitze
// (`bot:<kennung>`, #311) das Bot-Porträt, sonst der Avatar.
setAvatarImageResolver((avatar) => (avatar.startsWith('bot:') ? botPortraitUrl(avatar) : avatarUrl(avatar)));
// Während der Runde läuft die ruhige Tier-Schleife (#1395) im Spielerchip und Wappenschild; nach Partieende übernimmt
// ggf. der Gefühls-Clip (#1420). Ohne Clip bleibt das Standbild.
setAvatarMoodRenderer((avatar, mood) => {
  if (mood && moodClipUrls(avatar, mood).length > 0) return <MoodClip key={`${avatar}:${mood}`} value={avatar} mood={mood} />;
  if (!avatar.startsWith('bot:') && avatarClipUrls(avatar).length > 0) return <AvatarLoop key={`${avatar}:idle`} value={avatar} />;
  return null;
});
