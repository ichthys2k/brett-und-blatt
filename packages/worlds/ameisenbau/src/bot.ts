import { nextRandom } from '@brett-und-blatt/strategie/light';
import { BOT_TUNE, ROOMS, UNITS, type BotTune, type RoomKind } from './data';
import { execute } from './game';
import { Ground, HOMES, blockCentre, nestOf } from './map';
import { canDig, colonyOf, roomAt, roomsOf, sees, supplyOf, usedOf, type AntState, type AntUnit, type Team } from './state';

/*
 * Der Bot spielt mit denselben Befehlen wie Menschen und weiß nur, was sein Volk sieht. Die Stufen unterscheiden sich in
 * Tempo, Größe des Volks, Zahl der Kammern und Wächterinnen.
 */

/** Reihenfolge der Kammern; jede Stufe nimmt so viele davon, wie `BotTune.rooms` erlaubt. */
const PLAN: readonly RoomKind[] = ['kinderstube', 'vorratskammer', 'kinderstube', 'wachstube', 'pilzgarten', 'kinderstube', 'pilzgarten', 'vorratskammer', 'kinderstube'];

export function botStep(s: AntState, team: Team): void {
  const c = colonyOf(s, team);
  if (s.time < c.think) return;
  const tune = BOT_TUNE[s.options.bots];
  c.think = s.time + tune.every * (0.85 + nextRandom(s) * 0.3);
  const own = s.units.filter((u) => u.team === team && !u.wet);
  const workers = own.filter((u) => u.kind === 'arbeiterin');
  const idle = workers.filter((u) => u.orders.length === 0 && u.habit < 0).map((u) => u.id);
  if (idle.length > 0) execute(s, team, { c: 'gather', u: idle });

  build(s, team, tune, workers);
  hatchMore(s, team, tune);
  guard(s, team, own.filter((u) => u.kind === 'waechterin'));
}

const free = (workers: readonly AntUnit[]): AntUnit[] => workers.filter((u) => !u.orders.some((o) => o.k === 'dig' || o.k === 'make'));

function build(s: AntState, team: Team, tune: BotTune, workers: readonly AntUnit[]): void {
  const mine = s.rooms.filter((r) => r.team === team);
  const open = mine.find((r) => r.done < 1);
  const busy = workers.some((u) => u.orders.some((o) => o.k === 'dig' || o.k === 'make'));
  const pick = (block: number): number[] => {
    const [x, z] = blockCentre(block);
    return free(workers).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)).slice(0, 2).map((u) => u.id);
  };
  if (open) {
    if (!busy) execute(s, team, { c: 'use', u: pick(open.block), id: 2000 + open.block });
    return;
  }
  const next = PLAN[mine.length];
  if (!next || mine.length >= tune.rooms || busy) return;
  const spots = [...s.ground.keys()].filter((i) => nestOf(i) === team && s.ground[i] === Ground.raum && !roomAt(s, i));
  if (spots.length > 0) {
    if (colonyOf(s, team).crumbs < ROOMS[next].cost) return;
    // Vorratskammern an den Rand zum Futter, alles andere nah zur Königin.
    const [hx, hz] = HOMES[team];
    const far = (i: number) => Math.hypot(blockCentre(i)[0] - hx, blockCentre(i)[1] - hz) * (next === 'vorratskammer' ? -1 : 1);
    const at = spots.sort((a, b) => far(a) - far(b) || a - b)[0]!;
    execute(s, team, { c: 'build', u: pick(at), id: 2000 + at, k: next });
    return;
  }
  // Erst graben, wenn die nächste Kammer in Sicht ist.
  if (colonyOf(s, team).crumbs < ROOMS[next].cost * 0.4) return;
  const blocks = [...s.ground.keys()].filter((i) => nestOf(i) === team && canDig(s, i));
  if (blocks.length === 0) return;
  // Nach außen, zur Kartenmitte hin: So entsteht nebenbei ein zweiter Ausgang.
  const lean = (i: number) => Math.hypot(...blockCentre(i)) + ((i * 7) % 5) * 0.4;
  const b = blocks.sort((x, y) => lean(x) - lean(y))[0]!;
  execute(s, team, { c: 'use', u: pick(b), id: 1000 + b });
}

function hatchMore(s: AntState, team: Team, tune: BotTune): void {
  const c = colonyOf(s, team);
  if (c.queue.length >= tune.queue || usedOf(s, team) >= supplyOf(s, team)) return;
  const count = (k: AntUnit['kind']) => s.units.filter((u) => u.team === team && u.kind === k).length + c.queue.filter((q) => q === k).length;
  const [w, g] = [count('arbeiterin'), count('waechterin')];
  const wantsGuard = g < tune.guards && roomsOf(s, team, 'wachstube').length > 0 && w >= 8 + g;
  const kind = wantsGuard ? 'waechterin' : w < tune.workers ? 'arbeiterin' : null;
  if (!kind) return;
  // Für die nächste Kammer etwas zurücklegen, sobald die ersten Ameisen da sind.
  const next = PLAN[s.rooms.filter((r) => r.team === team).length];
  const saving = next && s.rooms.filter((r) => r.team === team).length < tune.rooms && usedOf(s, team) >= supplyOf(s, team) - 1 ? ROOMS[next].cost : 0;
  if (c.crumbs >= UNITS[kind].cost + saving) execute(s, team, { c: 'train', k: kind });
}

/** Wächterinnen stehen dort, wo die meisten eigenen sammeln, und eilen zu bedrängten Arbeiterinnen. */
function guard(s: AntState, team: Team, guards: readonly AntUnit[]): void {
  if (guards.length === 0) return;
  const foes = s.units.filter((u) => u.team !== team && !u.wet && u.kind === 'waechterin' && sees(s, team, u.x, u.z));
  const hurt = s.units.find((u) => u.team === team && !u.wet && u.calm < 2.5 && foes.some((f) => Math.hypot(f.x - u.x, f.z - u.z) < 8));
  let at: [number, number] | null = hurt ? [hurt.x, hurt.z] : null;
  if (!at) {
    let top = 0;
    s.sources.forEach((src, i) => {
      const n = s.units.filter((u) => u.team === team && u.habit === i).length;
      if (n <= top) return;
      top = n;
      const [hx, hz] = HOMES[team];
      const d = Math.hypot(src.x - hx, src.z - hz);
      // Auf der dem eigenen Bau abgewandten Seite.
      at = [src.x + ((src.x - hx) / d) * 2.5, src.z + ((src.z - hz) / d) * 2.5];
    });
  }
  if (!at) return;
  const [x, z] = at;
  const u = guards.filter((g) => g.orders.length === 0 && Math.hypot((g.post?.[0] ?? 99) - x, (g.post?.[1] ?? 99) - z) > 3.5).map((g) => g.id);
  if (u.length > 0) execute(s, team, { c: 'adv', u, x, z });
}
