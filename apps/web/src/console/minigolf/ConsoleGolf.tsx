import { useState } from 'react';
import { LOBBY_WORLD_ID } from '../../lib/worlds';
import { ankunftMerken } from '../../lib/mutschelbachPortale';
import { MINIGOLF_EINSTIEG } from '../../lib/weltEinstieg';
import { ConsoleWorld } from '../welten/ConsoleWorld';

/*
 * Minigolf `#/minigolf` (#2112): der Minigolf-Park in Mutschelbach, direkt am ersten Abschlag. Ohne Code allein, mit Code im
 * privaten Raum (dieselben Adressen wie früher, damit Einladungen und die Party weiter passen). Der Park selbst steckt in
 * `packages/worlds/mutschelbach` (`src/golf`, `src/ui/Golf.tsx`).
 */
export function ConsoleGolf({ code }: { code?: string }) {
  // Je Adresse neu: Auch wer aus dem Park heraus einen Raum öffnet, steht danach wieder am ersten Abschlag.
  return <GolfWelt key={code ?? 'allein'} {...(code ? { code } : {})} />;
}

function GolfWelt({ code }: { code?: string }) {
  // Vor dem ersten Zeichnen der Welt: Sie liest den Merkzettel beim Betreten.
  useState(() => ankunftMerken('golf-1'));
  return <ConsoleWorld worldId={LOBBY_WORLD_ID} einstieg={MINIGOLF_EINSTIEG} {...(code ? { code } : {})} />;
}
