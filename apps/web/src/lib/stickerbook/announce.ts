import { announceReward } from '../rewardFx';
import { rewardsHidden } from '../rewards';
import type { Chapter, Sticker } from './catalog';

/*
 * Ankündigung neuer Sticker am Partieende: eine einzige Karte je Partie über die vorhandene Belohnungsanimation
 * (`rewardFx.ts`; in 3D erscheint keine Karte). Eingeklebt werden sie erst beim nächsten Öffnen des Buchs.
 */

/** Sticker, die vorher noch fehlten und jetzt da sind. */
export function newStickers<T extends Sticker>(before: ReadonlySet<string>, after: readonly T[]): T[] {
  return after.filter((x) => x.got && !before.has(x.id));
}

const stickersOf = (chapters: readonly Chapter[]): (Sticker & { page: string })[] => chapters.flatMap((c) => c.spreads.flatMap((p) => p.stickers.map((sticker) => ({ ...sticker, page: c.id.startsWith('spiele-') ? p.title : c.title }))));

/** Merkt sich den Stand jetzt und kündigt später an, was dazugekommen ist. */
export function watchStickers(read: () => Chapter[]): () => number {
  const before = new Set(stickersOf(read()).flatMap((x) => (x.got ? [x.id] : [])));
  return () => {
    if (rewardsHidden()) return 0;
    const fresh = newStickers(before, stickersOf(read()));
    if (fresh.length === 0) return 0;
    for (const x of fresh) before.add(x.id);
    const names = fresh.slice(0, 3).map((x) => `${x.name} (${x.page})`);
    announceReward({
      kind: 'sticker',
      pretzels: 0,
      title: fresh.length === 1 ? 'Neuer Sticker!' : `${fresh.length} neue Sticker!`,
      detail: `${names.join(', ')}${fresh.length > 3 ? ' und mehr' : ''}. Im Stickerbuch ${fresh.length === 1 ? 'wird er' : 'werden sie'} eingeklebt.`,
    });
    return fresh.length;
  };
}
