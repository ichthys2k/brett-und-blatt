import { avatarImageOf } from '@brett-und-blatt/ui';
import { describe, expect, it } from 'vitest';
import '../src/lib/avatarRender';
import { BOT_GAMES, botAvatar } from '../src/lib/botPortraits';

describe('Avatar-Bilder für die gemeinsamen Bausteine', () => {
  it('Wappenschild und Großansicht bekommen für jeden Bot-Sitz das gemalte Bot-Porträt', () => {
    for (const game of [...BOT_GAMES, 'unbekanntes-spiel']) {
      const url = avatarImageOf(botAvatar(game));
      expect(url, game).toMatch(/bot-[a-z-]+.*\.webp/);
    }
  });

  it('Menschen behalten ihren gemalten Avatar', () => {
    expect(avatarImageOf('🦊')).toMatch(/avatar-.*\.webp/);
    expect(avatarImageOf('kein-avatar')).toBeUndefined();
  });
});
