import './glyphArt';
import { setAvatarImageResolver, setAvatarRenderer } from '@brett-und-blatt/ui';
import { Avatar } from '../components/Avatar';
import { avatarUrl } from './avatarArt';
import { botPortraitUrl } from './botPortraits';

// Spielerchips und andere Bausteine der gemeinsamen Bibliothek zeigen Avatare mit gemaltem Bild.
setAvatarRenderer((avatar) => <Avatar value={avatar} />);
// Großansicht des Spielerchips (#422) und Porträt im Wappenschild (#491): dasselbe gemalte Bild – für Bot-Sitze
// (`bot:<kennung>`, #311) das Bot-Porträt, sonst der Avatar.
setAvatarImageResolver((avatar) => (avatar.startsWith('bot:') ? botPortraitUrl(avatar) : avatarUrl(avatar)));
