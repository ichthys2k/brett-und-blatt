import { BUILDINGS, type BuildingId } from './buildings';
import { DAILY_CAP_SECONDS } from './reward';
import { STAFF, staffInfo, type Staff } from './away';
import { DISCOVERIES } from './tree';
import { bookStampCount, buildingRate, dayKey, discoveryLevel, festTotal, gamesOfDay, hasDiscovery, knowledgeBalance, knowledgeEarned, levelOf, owned, production, secondsOn, sourdoughActive, sourdoughHarvested, staffLevel, totalClicks, totalEarned, eraEarned, type BrezelbachState } from './state';

/** Das Backbuch (#877): Zahlen zum Dorf und die heutige Tagesration, alles aus vorhandenen Zählern. */
export interface BakeBook {
  /** Heute gutgeschriebene Backzeit (Sekunden). */
  todaySeconds: number;
  capSeconds: number;
  full: boolean;
  /** Partien heute ohne Lernrunden. */
  gamesToday: number;
  /** Verschiedene Spiele heute ohne Lernrunden. */
  distinctToday: number;
  lessonsToday: number;
  totalEarned: number;
  eraEarned: number;
  clicks: number;
  buildings: number;
  rate: number;
  /** Wissen (#941): insgesamt erspielt und zum Ausgeben. */
  knowledgeEarned: number;
  knowledgeBalance: number;
  /** Entdeckungen gemacht (bei wiederholbaren zählt jede Stufe) und wie viele es gibt. */
  discoveries: number;
  discoveriesTotal: number;
  /** Sauerteig (#928): angestellt, geerntete Ansätze und gehobene Stufen. */
  sourdough: boolean;
  harvested: number;
  levels: number;
  /** Striche im Stempelbuch (#939) und Fundstücke der Feste (#929). */
  strokes: number;
  festFinds: number;
  /** Die Öfen (#943): so lange glühen sie ohne dich voll, die Angestellten dazu und die nächste Stufe (`null` ganz oben). */
  ovenFullMs: number;
  staff: Staff;
  nextStaff: Staff | null;
  /** Nur Gebäude mit Stückzahl > 0, nach Ertrag absteigend; `share` ist der Anteil (0..1) an der Produktion ohne Zunfttag. */
  perBuilding: { id: BuildingId; count: number; rate: number; share: number }[];
}

export function bakeBook(state: BrezelbachState, now: number): BakeBook {
  const day = dayKey(now);
  const todaySeconds = secondsOn(state, day);
  const games = gamesOfDay(state, day);
  const play = Object.entries(games).filter(([id, n]) => id !== 'lernen' && n > 0);
  const rows = BUILDINGS.map((b) => ({ id: b.id, count: owned(state, b.id), rate: owned(state, b.id) * buildingRate(state, b.id) })).filter((r) => r.count > 0);
  const sum = rows.reduce((s, r) => s + r.rate, 0);
  return {
    todaySeconds,
    capSeconds: DAILY_CAP_SECONDS,
    full: todaySeconds >= DAILY_CAP_SECONDS,
    gamesToday: play.reduce((s, [, n]) => s + n, 0),
    distinctToday: play.length,
    lessonsToday: games.lernen ?? 0,
    totalEarned: totalEarned(state),
    eraEarned: eraEarned(state),
    clicks: totalClicks(state),
    buildings: rows.reduce((s, r) => s + r.count, 0),
    rate: production(state, now),
    knowledgeEarned: knowledgeEarned(state),
    knowledgeBalance: knowledgeBalance(state),
    discoveries: DISCOVERIES.reduce((n, d) => n + (d.repeatable ? discoveryLevel(state, d.id) : hasDiscovery(state, d.id) ? 1 : 0), 0),
    discoveriesTotal: DISCOVERIES.length,
    sourdough: sourdoughActive(state),
    harvested: sourdoughHarvested(state),
    levels: BUILDINGS.reduce((n, b) => n + levelOf(state, b.id), 0),
    strokes: bookStampCount(state),
    festFinds: festTotal(state),
    ovenFullMs: staffInfo(staffLevel(state)).fullMs,
    staff: staffInfo(staffLevel(state)),
    nextStaff: staffLevel(state) < STAFF.length - 1 ? staffInfo(staffLevel(state) + 1) : null,
    perBuilding: rows.map((r) => ({ ...r, share: sum > 0 ? r.rate / sum : 0 })).sort((a, b) => b.rate - a.rate),
  };
}
