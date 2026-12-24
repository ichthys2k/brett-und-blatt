import { useState } from 'react';
import { LOBBY_WORLD_ID } from '../../lib/worlds';
import { ankunftMerken } from '../../lib/mutschelbachPortale';
import { ConsoleWorld } from '../welten/ConsoleWorld';

/*
 * Minigolf `#/minigolf` (#2112): der Minigolf-Park in Mutschelbach, direkt am ersten Abschlag. Ohne Code allein, mit Code im
 * privaten Raum (dieselben Adressen wie früher, damit Einladungen und die Party weiter passen). Der Park selbst steckt in
 * `packages/worlds/mutschelbach` (`src/golf`, `src/ui/Golf.tsx`).
 */
export function ConsoleGolf({ code }: { code?: string }) {
  // Vor dem ersten Zeichnen der Welt: Sie liest den Merkzettel beim Betreten.
  useState(() => ankunftMerken('golf-1'));
  return <ConsoleWorld key={code ?? 'allein'} worldId={LOBBY_WORLD_ID} {...(code ? { code } : {})} />;
}
