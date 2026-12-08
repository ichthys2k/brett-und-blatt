import { setAvatarImageResolver, setAvatarMoodRenderer, setAvatarRenderer } from '@brett-und-blatt/ui';
import { Avatar, MoodClip } from '../components/Avatar';
import { moodClipUrls } from './moodClips';
import { avatarUrl } from './avatarArt';
import { botPortraitUrl } from './botPortraits';

// Spielerchips und andere Bausteine der gemeinsamen Bibliothek zeigen Avatare mit gemaltem Bild.
setAvatarRenderer((avatar) => <Avatar value={avatar} />);
// Großansicht des Spielerchips (#422) und Porträt im Wappenschild (#491): dasselbe gemalte Bild – für Bot-Sitze
// (`bot:<kennung>`, #311) das Bot-Porträt, sonst der Avatar.
setAvatarImageResolver((avatar) => (avatar.startsWith('bot:') ? botPortraitUrl(avatar) : avatarUrl(avatar)));
// Gefühls-Clips nach dem Partieende (#1420) im Spielerchip und im Wappenschild; ohne Clip bleibt das Standbild.
setAvatarMoodRenderer((avatar, mood) => (moodClipUrls(avatar, mood).length > 0 ? <MoodClip key={`${avatar}:${mood}`} value={avatar} mood={mood} /> : null));
