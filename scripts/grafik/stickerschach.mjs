// Schreibt die Vorschaubilder der Sticker-Bande (`stickerfiguren.ts`) in den Figuren-Ordner des Schachs.
import { writeFileSync } from 'node:fs';
import { stickerChessSvg } from '../../packages/games/chess/src/ui/stickerfiguren.ts';

const dir = new URL('../../packages/games/chess/src/ui/figuren/', import.meta.url);
for (const type of ['k', 'q', 'r', 'b', 'n', 'p']) for (const white of [true, false]) writeFileSync(new URL(`sticker-${type}-${white ? 'w' : 'b'}.svg`, dir), stickerChessSvg(type, white));
