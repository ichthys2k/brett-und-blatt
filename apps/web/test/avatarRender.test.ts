import { avatarImageOf } from '@brett-und-blatt/ui';
import { describe, expect, it } from 'vitest';
import '../src/lib/avatarRender';
import { BOT_GAMES, botAvatar } from '../src/lib/botPortraits';

describe('Avatar-Bilder für die gemeinsamen Bausteine', () => {
  it('Spielerchip und Großansicht bekommen für jeden Bot-Sitz das gemalte Bot-Porträt', () => {
    for (const game of [...BOT_GAMES, 'unbekanntes-spiel']) {
      const url = avatarImageOf(botAvatar(game));
      expect(url, game).toMatch(/bot-[a-z-]+.*\.webp/);
    }
  });

  it('Menschen zeigen ihr Begleittier als Zeichnung, nicht mehr das gemalte Porträt', () => {
    expect(avatarImageOf('🦊')).toMatch(/^data:image\/svg\+xml/);
    expect(avatarImageOf('kein-avatar')).toBeUndefined();
  });
});
