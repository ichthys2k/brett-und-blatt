import { announce, announceTimeLeft } from '@brett-und-blatt/ui/announcer';
import type { SquadView } from '../view';

/** Was der Ansager zwischen zwei Bildern der Runde sagt (für die eigene Figur `me`). */
export function announceSquad(a: SquadView, b: SquadView, me: number): void {
  const was = a.own.find((f) => f.id === me);
  const now = b.own.find((f) => f.id === me);
  if (was && now && was.state !== now.state) {
    if (now.state === 'snowed') announce('eingeschneit');
    else if (now.state === 'out') announce('ausgeschieden');
    else if (now.state === 'up' && was.state === 'snowed') announce('aufgetaut');
  }
  if (a.arena && b.arena && b.phase === 'play') announceTimeLeft(a.arena.left, b.arena.left);
  if (b.phase === 'play' && a.storm.stage !== b.storm.stage && b.storm.stage === 'shrink') announce('sturm');
  if (b.drops.length > a.drops.length) announce('paketballon');
  if (!b.arena && a.squadsLeft > 3 && b.squadsLeft === 3) announce('dreiSquads');
  if (a.place === 0 && b.place > 0) announce(b.place === 1 ? 'gewonnen' : 'verloren');
}
