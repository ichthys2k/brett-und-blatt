import { BUILDINGS, GUILDS, type BuildingId, type GuildId } from './buildings';
import { GOLDEN_BOOSTS, type GoldenBoost } from './boosts';
import { FEST_IDS, type FestId } from './calendar';
import { FED_DAYS_KEPT } from './sourdough';
import { BAKES_KEPT, CREDITED_LIMIT, DEVICES_LIMIT, GAMES_EVER_LIMIT, IMPORTS_KEPT, SHOP_OWNED_LIMIT, createBrezelbach, pruneDays, pruneHerald, pruneXmas, type Bake, type BrezelbachState, type DayLog, type DeviceLedger, type Kept, type SourdoughLedger } from './state';

/*
 * Abgleich zwischen Geräten (#824, Plan Abschnitt 8): Jedes Gerät führt sein eigenes Kassenbuch mit nur wachsenden
 * Zählern. Zusammengeführt wird je Gerät und Zähler der größere Wert, der Stand ist die Summe über alle Geräte.
 * Die Zusammenführung ist kommutativ, assoziativ und idempotent – Reihenfolge und Wiederholung des Abgleichs sind egal,
 * und keine Brezel geht verloren.
 */

/** Größte Länge des Blocks als JSON (Zeichen); darüber wird gekürzt (`compactBrezelbach`). */
export const BREZELBACH_MAX_CHARS = 30_000;

function mergeDay(a: DayLog | undefined, b: DayLog | undefined): DayLog {
  const games: Record<string, number> = { ...(a?.games ?? {}) };
  for (const [id, n] of Object.entries(b?.games ?? {})) games[id] = Math.max(games[id] ?? 0, n);
  const golden = Math.max(a?.golden ?? 0, b?.golden ?? 0);
  const stars = Math.max(a?.stars ?? 0, b?.stars ?? 0);
  return { seconds: Math.max(a?.seconds ?? 0, b?.seconds ?? 0), games, ...(golden > 0 ? { golden } : {}), ...(stars > 0 ? { stars } : {}) };
}

/** Früher Abschnitte (#843): je Zähler der größere Wert, Mengen vereinigt. */
function mergeKept(a: Kept | undefined, b: Kept | undefined): Kept | undefined {
  if (!a && !b) return undefined;
  const bought: Kept['bought'] = {};
  for (const { id } of BUILDINGS) {
    const n = Math.max(a?.bought[id] ?? 0, b?.bought[id] ?? 0);
    if (n > 0) bought[id] = n;
  }
  const guilds: Kept['guilds'] = {};
  for (const g of GUILDS) if (a?.guilds[g.id] || b?.guilds[g.id]) guilds[g.id] = 1;
  const upgrades: Kept['upgrades'] = {};
  for (const id of new Set([...Object.keys(a?.upgrades ?? {}), ...Object.keys(b?.upgrades ?? {})])) upgrades[id] = 1;
  return { earned: Math.max(a?.earned ?? 0, b?.earned ?? 0), clicks: Math.max(a?.clicks ?? 0, b?.clicks ?? 0), bought, upgrades, guilds };
}

/** Sauerteig (#928): Zähler größerer Wert, `started` der frühere (über 0), gefütterte Tage vereinigt. */
function mergeSourdough(a: SourdoughLedger | undefined, b: SourdoughLedger | undefined): SourdoughLedger | undefined {
  if (!a && !b) return undefined;
  const starts = [a?.started ?? 0, b?.started ?? 0].filter((t) => t > 0);
  const fed = [...new Set([...(a?.fed ?? []), ...(b?.fed ?? [])])].sort().slice(-FED_DAYS_KEPT);
  return {
    started: starts.length > 0 ? Math.min(...starts) : 0,
    fedMs: Math.max(a?.fedMs ?? 0, b?.fedMs ?? 0),
    lostMs: Math.max(a?.lostMs ?? 0, b?.lostMs ?? 0),
    harvested: Math.max(a?.harvested ?? 0, b?.harvested ?? 0),
    spent: Math.max(a?.spent ?? 0, b?.spent ?? 0),
    ...(fed.length > 0 ? { fed } : {}),
  };
}

/** Übernommene Spielstände (#847): Vereinigung. */
function mergeImports(a: DeviceLedger, b: DeviceLedger): string[] | undefined {
  const ids = [...new Set([...(a.imports ?? []), ...(b.imports ?? [])])].sort().slice(-IMPORTS_KEPT);
  return ids.length > 0 ? ids : undefined;
}

/** Lebenszähler und -mengen (#881): Zähler größerer Wert, Mengen vereinigt – in beiden Zweigen von `mergeLedger`. */
function mergeLifetime(a: DeviceLedger, b: DeviceLedger): Pick<DeviceLedger, 'pastry' | 'sourdough' | 'levels' | 'staff' | 'bakery' | 'namedEver' | 'bookStamps' | 'knowledge' | 'discoveryLevels' | 'fest' | 'festCounts' | 'festYears' | 'born' | 'queue' | 'slots' | 'hofBoost' | 'hofMarks' | 'heraldCount' | 'gamesEver' | 'goldenCount' | 'privileges' | 'xmas' | 'treats' | 'santa' | 'starCount' | 'crib' | 'shop' | 'playSec' | 'shopMin'> {
  const heraldCount = Math.max(a.heraldCount ?? 0, b.heraldCount ?? 0);
  const gamesEver = [...new Set([...(a.gamesEver ?? []), ...(b.gamesEver ?? [])])].sort().slice(0, GAMES_EVER_LIMIT);
  const privileges: Record<string, 1> = {};
  for (const id of new Set([...Object.keys(a.privileges ?? {}), ...Object.keys(b.privileges ?? {})])) privileges[id] = 1;
  const goldenCount = Math.max(a.goldenCount ?? 0, b.goldenCount ?? 0);
  const xmas: Record<string, { doors: number; feasts: number }> = {};
  for (const y of new Set([...Object.keys(a.xmas ?? {}), ...Object.keys(b.xmas ?? {})])) xmas[y] = { doors: (a.xmas?.[y]?.doors ?? 0) | (b.xmas?.[y]?.doors ?? 0), feasts: (a.xmas?.[y]?.feasts ?? 0) | (b.xmas?.[y]?.feasts ?? 0) };
  const treats = (a.treats ?? 0) | (b.treats ?? 0);
  const santa = Math.max(a.santa ?? 0, b.santa ?? 0);
  const shop = [...new Set([...(a.shop ?? []), ...(b.shop ?? [])])].slice(0, SHOP_OWNED_LIMIT);
  const starCount = Math.max(a.starCount ?? 0, b.starCount ?? 0);
  const crib = (a.crib ?? 0) | (b.crib ?? 0);
  const sourdough = mergeSourdough(a.sourdough, b.sourdough);
  const levels: Partial<Record<BuildingId, number>> = {};
  for (const { id } of BUILDINGS) {
    const n = Math.max(a.levels?.[id] ?? 0, b.levels?.[id] ?? 0);
    if (n > 0) levels[id] = n;
  }
  const staff = Math.max(a.staff ?? 0, b.staff ?? 0);
  const bakery = a.bakery && b.bakery ? (b.bakery.at > a.bakery.at ? b.bakery : a.bakery) : (a.bakery ?? b.bakery);
  const namedEver = a.namedEver || b.namedEver;
  const [pa, pb] = [a.pastry, b.pastry];
  const pastry = pa && pb ? (pb.at > pa.at || (pb.at === pa.at && pb.id > pa.id) ? pb : pa) : (pa ?? pb);
  const bookStamps = Math.max(a.bookStamps ?? 0, b.bookStamps ?? 0);
  const knowledge = Math.max(a.knowledge ?? 0, b.knowledge ?? 0);
  const playSec = Math.max(a.playSec ?? 0, b.playSec ?? 0);
  const shopMin = Math.max(a.shopMin ?? 0, b.shopMin ?? 0);
  const borns = [a.born ?? 0, b.born ?? 0].filter((t) => t > 0);
  const festYears: Record<string, number> = {};
  for (const y of new Set([...Object.keys(a.festYears ?? {}), ...Object.keys(b.festYears ?? {})])) festYears[y] = (a.festYears?.[y] ?? 0) | (b.festYears?.[y] ?? 0);
  const queue = a.queue && b.queue ? (b.queue.at > a.queue.at ? b.queue : a.queue) : (a.queue ?? b.queue);
  const hofBoost: Partial<Record<BuildingId, number>> = {};
  for (const { id } of BUILDINGS) {
    const n = Math.max(a.hofBoost?.[id] ?? 0, b.hofBoost?.[id] ?? 0);
    if (n > 0) hofBoost[id] = n;
  }
  const hofMarks = (a.hofMarks ?? 0) | (b.hofMarks ?? 0);
  const slots = a.slots && b.slots ? (b.slots.at > a.slots.at ? b.slots : a.slots) : (a.slots ?? b.slots);
  const fest: Partial<Record<FestId, number>> = {};
  for (const id of FEST_IDS) {
    const bits = (a.fest?.[id] ?? 0) | (b.fest?.[id] ?? 0);
    if (bits > 0) fest[id] = bits;
  }
  const festCounts: Record<string, number> = {};
  for (const key of new Set([...Object.keys(a.festCounts ?? {}), ...Object.keys(b.festCounts ?? {})])) festCounts[key] = Math.max(a.festCounts?.[key] ?? 0, b.festCounts?.[key] ?? 0);
  const discoveryLevels: Record<string, number> = {};
  for (const id of new Set([...Object.keys(a.discoveryLevels ?? {}), ...Object.keys(b.discoveryLevels ?? {})])) discoveryLevels[id] = Math.max(a.discoveryLevels?.[id] ?? 0, b.discoveryLevels?.[id] ?? 0);
  return { ...(Object.keys(festYears).length > 0 ? { festYears } : {}), ...(queue ? { queue: { ids: [...queue.ids], at: queue.at } } : {}),
    ...(slots ? { slots: { ids: [...slots.ids], at: slots.at } } : {}),
    ...(Object.keys(hofBoost).length > 0 ? { hofBoost } : {}),
    ...(hofMarks > 0 ? { hofMarks } : {}), ...(borns.length > 0 ? { born: Math.min(...borns) } : {}), ...(Object.keys(fest).length > 0 ? { fest } : {}), ...(Object.keys(festCounts).length > 0 ? { festCounts } : {}), ...(knowledge > 0 ? { knowledge } : {}), ...(playSec > 0 ? { playSec } : {}), ...(shopMin > 0 ? { shopMin } : {}), ...(Object.keys(discoveryLevels).length > 0 ? { discoveryLevels } : {}), ...(bookStamps > 0 ? { bookStamps } : {}), ...(bakery ? { bakery: { ...bakery } } : {}), ...(namedEver ? { namedEver: true as const } : {}), ...(pastry ? { pastry: { ...pastry } } : {}), ...(staff > 0 ? { staff } : {}), ...(sourdough ? { sourdough } : {}), ...(Object.keys(levels).length > 0 ? { levels } : {}), ...(starCount > 0 ? { starCount } : {}), ...(crib > 0 ? { crib } : {}), ...(santa > 0 ? { santa } : {}), ...(shop.length > 0 ? { shop } : {}), ...(treats > 0 ? { treats } : {}), ...(Object.keys(xmas).length > 0 ? { xmas: pruneXmas(xmas) } : {}), ...(Object.keys(privileges).length > 0 ? { privileges } : {}), ...(goldenCount > 0 ? { goldenCount } : {}), ...(heraldCount > 0 ? { heraldCount } : {}), ...(gamesEver.length > 0 ? { gamesEver } : {}) };
}

/** Zeitspannen zweier Fassungen desselben Geräts: je Beginn gilt die längere (sie wachsen nur), die jüngsten bleiben. */
function mergeBakes(a: Bake[] | undefined, b: Bake[] | undefined): Bake[] | undefined {
  const byStart = new Map<number, Bake>();
  for (const bake of [...(a ?? []), ...(b ?? [])]) {
    const known = byStart.get(bake[0]);
    if (!known || bake[1] > known[1] || (bake[1] === known[1] && bake[2] > known[2])) byStart.set(bake[0], [bake[0], bake[1], bake[2]]);
  }
  const list = [...byStart.values()].sort((x, y) => x[0] - y[0]).slice(-BAKES_KEPT);
  return list.length > 0 ? list : undefined;
}

/** Fasst Zeitspannen zu einer geordneten Liste ohne Überlappung zusammen. */
function unionSpans(spans: [number, number][]): [number, number][] {
  const sorted = [...spans].sort((x, y) => x[0] - y[0]);
  const out: [number, number][] = [];
  for (const [from, to] of sorted) {
    const last = out[out.length - 1];
    if (last && from <= last[1]) last[1] = Math.max(last[1], to);
    else out.push([from, to]);
  }
  return out;
}

/**
 * Doppelte Produktion (#1354): Haben zwei Geräte vor dem Abgleich dieselbe Zeit gutgeschrieben, zählt sie nur einmal.
 * Das Gerät mit der kleineren Kennung behält seine Zeit, jedes andere zieht den Anteil seiner Zeitspannen ab, der in
 * einer Zeitspanne eines Geräts mit kleinerer Kennung liegt (`dup`, wächst nur). Gerechnet wird nur unter Kassenbüchern
 * gleicher Stufe; der Abzug hängt nur von der Menge der Zeitspannen ab, nicht von der Reihenfolge des Abgleichs.
 */
function removeDoubleBakes(entries: (readonly [string, DeviceLedger])[]): (readonly [string, DeviceLedger])[] {
  return entries.map(([id, ledger]) => {
    if (!ledger.bakes) return [id, ledger] as const;
    const others = unionSpans(
      entries.filter(([other, l]) => other < id && (l.rank ?? 0) === (ledger.rank ?? 0) && l.bakes).flatMap(([, l]) => l.bakes!.map((b): [number, number] => [b[0], b[1]])),
    );
    if (others.length === 0) return [id, ledger] as const;
    let dup = 0;
    for (const [from, to, pretzels] of ledger.bakes) {
      let covered = 0;
      for (const [oFrom, oTo] of others) covered += Math.max(0, Math.min(to, oTo) - Math.max(from, oFrom));
      dup += (pretzels * Math.min(covered, to - from)) / (to - from);
    }
    const next = Math.min(Math.max(ledger.dup ?? 0, dup), ledger.earned);
    return next > (ledger.dup ?? 0) ? ([id, { ...ledger, dup: next }] as const) : ([id, ledger] as const);
  });
}

function mergeLedger(a: DeviceLedger | undefined, b: DeviceLedger | undefined): DeviceLedger {
  if (!a) return structuredCloneLedger(b!);
  if (!b) return structuredCloneLedger(a);
  const rankA = a.rank ?? 0;
  const rankB = b.rank ?? 0;
  // Eine höhere Stufe gewinnt als Ganzes: ein Aufstieg beginnt das Backen neu, ältere Zähler dürfen es nicht zurückbringen.
  if (rankA !== rankB) {
    const high = structuredCloneLedger(rankA > rankB ? a : b);
    const days: Record<string, DayLog> = {};
    for (const day of new Set([...Object.keys(a.days), ...Object.keys(b.days)])) days[day] = mergeDay(a.days[day], b.days[day]);
    const kept = mergeKept(a.kept, b.kept);
    const herald = pruneHerald([...(a.herald ?? []), ...(b.herald ?? [])]);
    const imports = mergeImports(a, b);
    return { ...high, lastTick: Math.max(a.lastTick, b.lastTick), days: pruneDays(days), ...(herald.length > 0 ? { herald } : {}), ...(imports ? { imports } : {}), ...(kept ? { kept } : {}), ...mergeLifetime(a, b) };
  }
  const bought: DeviceLedger['bought'] = {};
  for (const { id } of BUILDINGS) {
    const n = Math.max(a.bought[id] ?? 0, b.bought[id] ?? 0);
    if (n > 0) bought[id] = n;
  }
  const days: Record<string, DayLog> = {};
  for (const day of new Set([...Object.keys(a.days), ...Object.keys(b.days)])) days[day] = mergeDay(a.days[day], b.days[day]);
  const guildUntil: Partial<Record<GuildId, number>> = {};
  for (const g of GUILDS) {
    const t = Math.max(a.guildUntil?.[g.id] ?? 0, b.guildUntil?.[g.id] ?? 0);
    if (t > 0) guildUntil[g.id] = t;
  }
  const goldenUntil: Partial<Record<GoldenBoost, number>> = {};
  for (const kind of GOLDEN_BOOSTS) {
    const t = Math.max(a.goldenUntil?.[kind] ?? 0, b.goldenUntil?.[kind] ?? 0);
    if (t > 0) goldenUntil[kind] = t;
  }
  const upgrades: Record<string, number> = {};
  for (const id of new Set([...Object.keys(a.upgrades ?? {}), ...Object.keys(b.upgrades ?? {})])) upgrades[id] = 1;
  const kept = mergeKept(a.kept, b.kept);
  const herald = pruneHerald([...(a.herald ?? []), ...(b.herald ?? [])]);
  const imports = mergeImports(a, b);
  return {
    ...mergeLifetime(a, b),
    ...(imports ? { imports } : {}),
    ...(herald.length > 0 ? { herald } : {}),
    ...(rankA > 0 ? { rank: rankA } : {}),
    ...(kept ? { kept } : {}),
    ...(Object.keys(guildUntil).length > 0 ? { guildUntil } : {}),
    ...(Object.keys(goldenUntil).length > 0 ? { goldenUntil } : {}),
    ...(Object.keys(upgrades).length > 0 ? { upgrades } : {}),
    ...(mergeBakes(a.bakes, b.bakes) ? { bakes: mergeBakes(a.bakes, b.bakes)! } : {}),
    ...(Math.max(a.dup ?? 0, b.dup ?? 0) > 0 ? { dup: Math.max(a.dup ?? 0, b.dup ?? 0) } : {}),
    earned: Math.max(a.earned, b.earned),
    spent: Math.max(a.spent, b.spent),
    clicks: Math.max(a.clicks, b.clicks),
    bought,
    lastTick: Math.max(a.lastTick, b.lastTick),
    days: pruneDays(days),
  };
}

function structuredCloneLedger(l: DeviceLedger): DeviceLedger {
  return {
    ...l,
    bought: { ...l.bought },
    days: Object.fromEntries(Object.entries(l.days).map(([day, log]) => [day, { ...log, games: { ...log.games } }])),
    ...(l.guildUntil ? { guildUntil: { ...l.guildUntil } } : {}),
    ...(l.goldenUntil ? { goldenUntil: { ...l.goldenUntil } } : {}),
    ...(l.sourdough ? { sourdough: { ...l.sourdough, ...(l.sourdough.fed ? { fed: [...l.sourdough.fed] } : {}) } } : {}),
    ...(l.levels ? { levels: { ...l.levels } } : {}),
    ...(l.upgrades ? { upgrades: { ...l.upgrades } } : {}),
    ...(l.herald ? { herald: [...l.herald] } : {}),
    ...(l.imports ? { imports: [...l.imports] } : {}),
    ...(l.gamesEver ? { gamesEver: [...l.gamesEver] } : {}),
    ...(l.privileges ? { privileges: { ...l.privileges } } : {}),
    ...(l.xmas ? { xmas: Object.fromEntries(Object.entries(l.xmas).map(([y, x]) => [y, { ...x }])) } : {}),
    ...(l.kept ? { kept: { ...l.kept, bought: { ...l.kept.bought }, upgrades: { ...l.kept.upgrades }, guilds: { ...l.kept.guilds } } } : {}),
  };
}

/**
 * Führt zwei Stände zusammen. Gibt es mehr als `DEVICES_LIMIT` Geräte, bleiben die zuletzt aktiven
 * (in der Praxis hat ein Pass nur wenige Geräte).
 */
export function mergeBrezelbach(remote: BrezelbachState, local: BrezelbachState): BrezelbachState {
  // „Von vorn beginnen“: Der Stand mit dem jüngeren Neubeginn gewinnt, ältere Stände zählen nicht mehr.
  const remoteReset = remote.resetAt ?? 0;
  const localReset = local.resetAt ?? 0;
  if (remoteReset !== localReset) {
    const fresh = remoteReset > localReset ? remote : local;
    return mergeBrezelbach(fresh, { ...createBrezelbach(), resetAt: fresh.resetAt });
  }
  const merged = createBrezelbach();
  if (remoteReset > 0) merged.resetAt = remoteReset;
  const ids = [...new Set([...Object.keys(local.devices), ...Object.keys(remote.devices)])];
  const ledgers = removeDoubleBakes(ids.map((id) => [id, mergeLedger(remote.devices[id], local.devices[id])] as const));
  ledgers.sort(([idA, a], [idB, b]) => b.lastTick - a.lastTick || (idA < idB ? -1 : idA > idB ? 1 : 0));
  for (const [id, ledger] of ledgers.slice(0, DEVICES_LIMIT).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) merged.devices[id] = ledger;
  // Gemerkte Partien: die eigenen zuletzt, damit sie beim Kürzen bleiben (die Reihenfolge zählt für `sameBrezelbach` nicht).
  merged.credited = [...new Set([...remote.credited.filter((id) => !local.credited.includes(id)), ...local.credited])].slice(-CREDITED_LIMIT);
  return compactBrezelbach(merged);
}

/**
 * Hält den Block unter `BREZELBACH_MAX_CHARS`: erst weniger gemerkte Partien, dann ein kürzeres Tagesbuch (zuletzt nur
 * noch der jüngste Tag mit den meistgespielten Spielen). Die Zähler für Brezeln und Gebäude bleiben immer vollständig.
 */
export function compactBrezelbach(state: BrezelbachState): BrezelbachState {
  const fits = (s: BrezelbachState) => JSON.stringify(s).length <= BREZELBACH_MAX_CHARS;
  if (fits(state)) return state;
  let next: BrezelbachState = { ...state, credited: state.credited.slice(-50) };
  // Die Zeitspannen für den Abgleich (#1354) sind verzichtbar: lieber weniger davon als weniger Tagesbuch.
  if (Object.values(next.devices).some((l) => l.bakes && l.bakes.length > 8)) {
    next = { ...next, devices: Object.fromEntries(Object.entries(next.devices).map(([id, ledger]) => [id, ledger.bakes ? { ...ledger, bakes: ledger.bakes.slice(-8) } : ledger])) };
    if (fits(next)) return next;
  }
  const steps: [days: number, games: number][] = [
    [2, Infinity],
    [1, Infinity],
    [1, 10],
    [1, 3],
  ];
  for (const [keepDays, keepGames] of steps) {
    if (fits(next)) return next;
    next = { ...next, devices: Object.fromEntries(Object.entries(next.devices).map(([id, ledger]) => [id, { ...ledger, days: trimDays(ledger.days, keepDays, keepGames) }])) };
  }
  return next;
}

function trimDays(days: Record<string, DayLog>, keepDays: number, keepGames: number): Record<string, DayLog> {
  const keep = Object.keys(days).sort().slice(-keepDays);
  return Object.fromEntries(
    keep.map((day) => {
      const log = days[day]!;
      const games = Object.entries(log.games)
        .sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1))
        .slice(0, keepGames);
      return [day, { ...log, games: Object.fromEntries(games) }];
    }),
  );
}

/** Gleicher Inhalt, unabhängig von der Reihenfolge der Schlüssel und gemerkten Partien. */
export function sameBrezelbach(a: BrezelbachState, b: BrezelbachState): boolean {
  return canonical(a) === canonical(b);
}

function canonical(state: BrezelbachState): string {
  const sort = (value: unknown): unknown =>
    Array.isArray(value)
      ? [...value].map(sort).sort()
      : value && typeof value === 'object'
        ? Object.fromEntries(Object.entries(value).sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0)).map(([k, v]) => [k, sort(v)]))
        : value;
  return JSON.stringify(sort(state));
}
