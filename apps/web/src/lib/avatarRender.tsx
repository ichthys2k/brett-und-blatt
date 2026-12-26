import './glyphArt';
import { setAvatarImageResolver, setAvatarRenderer } from '@brett-und-blatt/ui';
import { Avatar } from '../components/Avatar';
import { botPortraitUrl } from './botPortraits';
import { pictureUrl } from './profilePicture';

// Spielerchips und andere Bausteine der gemeinsamen Bibliothek zeigen das Profilbild (Tier; Bots ihr Porträt).
setAvatarRenderer((avatar) => <Avatar value={avatar} />);
// Großansicht des Spielerchips (#422) und großer Platz (#491): dasselbe Bild als Adresse.
setAvatarImageResolver((avatar) => (avatar.startsWith('bot:') ? botPortraitUrl(avatar) : pictureUrl(avatar)));
