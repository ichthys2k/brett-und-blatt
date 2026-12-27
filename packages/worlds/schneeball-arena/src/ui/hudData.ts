import type { AbilityView, ScoreSide, ShopItem, StrategyMapPoint, TeamBoardTeam } from '@brett-und-blatt/hud/light';
import { TEAM_INFO, type ActorView, type RosterEntry } from '@brett-und-blatt/strategie/light';

import { spawnOf } from '../arena';
import { MAPS } from '../maps';
import { kindIndex } from '../types';
import { BELL_SPOTS, FIRE_SPOTS, MANTLE_SPOT } from '../yards';
import type { ArenaFrame, ArenaOwn } from '../game';
import { HEROES, HERO_IDS, SLOTS, maxRank } from '../heroes';
import { ITEMS, priceFor } from '../items';
import { abilitiesFor, abilitiesOf } from '../view';
import type { Portraits } from './HeroPicker';
import { ABILITY_ICONS, ICON, ITEM_ICONS } from './icons';
import { whyNot } from './session';
import { KIND, isFlipped, isHeroKind } from './targets';

/* Übersetzung des Rahmens in die Eingaben der HUD-Bausteine. Reine Funktionen. */

export function abilityViews(own: ArenaOwn, aiming: number | null, keys: boolean): AbilityView[] {
  const id = HERO_IDS[own.hero]!;
  const echo = own.echo ? abilitiesOf(own.echo[0]!)[own.echo[1]!] : undefined;
  if (own.giant) {
    return abilitiesFor(own).map((def, i) => {
      const why = whyNot(own, i);
      return {
        id: SLOTS[i]!,
        name: def.name,
        icon: i === 0 ? ICON.ball : ICON.schneemann,
        ...(keys ? { key: SLOTS[i]!.toUpperCase() } : {}),
        hint: def.describe(1),
        cooldown: own.giant![1 + i]!,
        cooldownMax: def.cooldown[0]!,
        ready: why === '',
        active: aiming === i,
        rank: 1,
        maxRank: 1,
        canLevel: false,
        ...(why ? { reason: why } : {}),
      };
    });
  }
  return abilitiesOf(own.hero).map((def, i) => {
    const rank = own.ranks[i]!;
    const why = whyNot(own, i);
    return {
      id: SLOTS[i]!,
      name: id === 'memo' && i === 2 && echo ? `Gemerkt: ${echo.name}` : def.name,
      icon: ABILITY_ICONS[id][i]!,
      ...(keys ? { key: SLOTS[i]!.toUpperCase() } : {}),
      hint: def.describe(Math.max(1, rank), own.craft),
      cooldown: own.cd[i]!,
      cooldownMax: own.cdMax[i]!,
      ...(rank > 0 ? { cost: def.cost[rank - 1]! } : {}),
      ready: why === '',
      active: aiming === i,
      rank,
      maxRank: def.cost.length,
      canLevel: own.points > 0 && rank < maxRank(SLOTS[i]!, own.level),
      ...(why ? { reason: why } : {}),
    };
  });
}

/** Schneestand beider Teams als halbe Balken; der Text nennt die gesammelten Fahnen. */
export function scoreSides(f: ArenaFrame): [ScoreSide, ScoreSide] {
  const snowmen = f.snow.length - 2;
  const half = snowmen / 2;
  const strength = (from: number, banner: number): number => (f.snow.slice(from, from + half).reduce((a, b) => a + b, 0) + f.snow[banner]! * 2) / (half * 100 + 200);
  return ([[1, 0, snowmen], [2, half, snowmen + 1]] as const).map(([team, from, banner]) => ({ ...TEAM_INFO[team], name: TEAM_INFO[team].name, share: strength(from, banner) * 0.5 })) as unknown as [ScoreSide, ScoreSide];
}

export function shopItems(own: ArenaOwn): ShopItem[] {
  return ITEMS.map((item, i) => {
    const { price, slot } = priceFor(own.items, i);
    const owned = own.items.filter((x) => x === i).length;
    const blocked = !own.home ? 'Einkaufen geht nur am Ofen' : slot < 0 && !own.items.includes(-1) ? 'Alle Plätze belegt' : undefined;
    return {
      id: item.id,
      name: item.name,
      icon: ITEM_ICONS[item.id]!,
      cost: price,
      text: slot >= 0 ? `${item.text} (ersetzt ${ITEMS[own.items[slot]!]!.name})` : item.text,
      ...(owned ? { owned } : {}),
      afford: own.cookies >= price,
      ...(blocked ? { blocked } : {}),
      recommended: own.next === i,
    };
  }).sort((a, b) => Number(b.recommended) - Number(a.recommended));
}

/** Name am Schild: online der Name des Menschen, sonst der Rufname der Figur. */
export function heroLabel(row: readonly number[], roster: readonly RosterEntry[], own: number, me: string): string {
  const hero = HERO_IDS[row[1]!]!;
  if (row[0] === own) return roster.length > 1 ? (roster.find((r) => r.id === me)?.name ?? 'Du') : 'Du';
  const human = roster.find((r) => r.id !== me && r.team === row[2] && r.pick === hero);
  return human?.name ?? HEROES[hero].short;
}

export function teamBoard(f: ArenaFrame, roster: readonly RosterEntry[], me: string, faces: Readonly<Record<1 | 2, Portraits>>): TeamBoardTeam[] {
  return ([1, 2] as const).map((team) => ({
    name: TEAM_INFO[team].name,
    color: TEAM_INFO[team].color,
    mark: TEAM_INFO[team].mark,
    total: f.flags[team - 1] === 1 ? '1 Fahne' : `${f.flags[team - 1]} Fahnen`,
    members: f.heroes
      .filter((h) => h[2] === team)
      .map((h) => {
        const hero = HERO_IDS[h[1]!]!;
        const label = heroLabel(h, roster, f.own?.id ?? 0, me);
        const src = faces[team][hero];
        return {
          id: String(h[0]),
          name: label === HEROES[hero].short || label === 'Du' ? HEROES[hero].name : `${label} – ${HEROES[hero].short}`,
          icon: src ? ({ kind: 'image', src } as const) : ICON.team,
          level: h[3]!,
          state: h[4] === 2 ? (h[6]! > 0 ? `trocknet, noch ${h[6]} s` : 'trocknet am Ofen') : h[4] === 1 ? 'spielt mit' : 'gerade nicht zu sehen',
          ...(h[5]! >= 0 ? { dry: h[4] === 2 ? 0 : h[5]! / 100 } : {}),
          ...(h[0] === f.own?.id ? { mine: true } : {}),
        };
      }),
  }));
}

/** Farbe der Punkte, solange man nur Kartenrücken sieht. */
export const CARD_BACK = '#9b8fc4';

/** Zeichen der Karte aus den sichtbaren Figuren. */
export function mapPoints(list: readonly ActorView[], f: ArenaFrame): StrategyMapPoint[] {
  const out: StrategyMapPoint[] = [];
  MAPS[f.map ?? 'marktplatz'].boons.forEach((b, i) => {
    if (f.boons[i]) out.push({ id: `b${i}`, x: b.x, z: b.z, shape: 'dot', color: b.kind === 'punsch' ? '#d8344f' : '#8a5230', size: 3 });
  });
  const later: StrategyMapPoint[] = [];
  // Winterbäckerei: Zutaten als goldene Rauten, die beiden Öfen als Ringe.
  f.items?.forEach(([x, z], i) => out.push({ id: `z${i}`, x: x! / 10, z: z! / 10, shape: 'diamond', color: '#ffc93c', size: 3 }));
  if (f.stock) {
    for (const team of [1, 2] as const) {
      const [x, z] = spawnOf(team);
      later.push({ id: `ofen${team}`, x, z, shape: 'ring', color: TEAM_INFO[team].color, size: 11 });
    }
  }
  if (f.bells) {
    BELL_SPOTS.forEach(([x, z], i) => {
      const owner = f.bells![i] as 0 | 1 | 2;
      later.push({ id: `glocke${i}`, x, z, shape: 'diamond', color: owner ? TEAM_INFO[owner].color : '#ffd84a', size: 9 }, { id: `glocke${i}-rand`, x, z, shape: 'ring', color: '#ffffff', size: 12 });
    });
    f.slides?.forEach(([team, x, z], i) => later.push({ id: `lawine${i}`, x: x! / 10, z: z! / 10, shape: 'square', color: TEAM_INFO[team as 1 | 2].color, size: 7 }));
  }
  if (f.giant) {
    FIRE_SPOTS.forEach(([x, z], i) => {
      const owner = f.giant![i] as 0 | 1 | 2;
      later.push({ id: `schale${i}`, x, z, shape: 'dot', color: owner ? TEAM_INFO[owner].color : '#ff8a2a', size: 8 }, { id: `schale${i}-rand`, x, z, shape: 'ring', color: '#ff8a2a', size: 12 });
    });
    if (!f.giant[6] && f.event?.[0]) later.push({ id: 'mantel', x: MANTLE_SPOT[0], z: MANTLE_SPOT[1], shape: 'diamond', color: '#e9f4ff', size: 8 });
  }
  for (const v of list) {
    const color = v.team ? TEAM_INFO[v.team].color : '#b98a3c';
    const base = { id: String(v.id), x: v.x, z: v.z, color };
    if (v.kind === KIND.stall) continue;
    if (v.kind === KIND.banner) out.push({ ...base, shape: 'flag', size: 7 });
    else if (v.kind === KIND.snowman) {
      if (v.dry > 0) out.push({ ...base, shape: 'square', size: 4.5 });
    } else if (v.kind === KIND.fake) out.push({ ...base, shape: 'square', size: 4.5 });
    else if (v.kind === KIND.camp) out.push({ ...base, shape: 'diamond', size: 2.8 });
    else if (isHeroKind(v.kind)) later.push({ ...base, shape: 'dot', size: 6, ...(isFlipped(f.own) && v.id !== f.own?.id ? { color: CARD_BACK } : {}) });
    else if (v.kind === kindIndex('schneeriese')) later.push({ ...base, shape: 'diamond', size: 11 });
    else if (v.kind === kindIndex('mutschelmann')) later.push({ ...base, shape: 'diamond', size: 9 });
    else out.push({ ...base, shape: 'dot', size: 2.4 });
    if (v.id === f.own?.id) later.push({ ...base, id: 'ich', shape: 'ring', color: '#ffd84a', size: 9 });
  }
  if (f.ball) {
    const [x, z, , push] = f.ball;
    const color = push === 1 || push === 2 ? TEAM_INFO[push].color : push === 3 ? '#ffd84a' : '#5b6b80';
    later.push({ id: 'kugel', x: x! / 10, z: z! / 10, shape: 'dot', color: '#ffffff', size: 9 }, { id: 'kugel-rand', x: x! / 10, z: z! / 10, shape: 'ring', color, size: 12 });
  }
  return [...out, ...later];
}
