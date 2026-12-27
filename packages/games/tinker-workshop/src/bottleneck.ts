/**
 * „Wo ist es eng?“: Beginnt an einem Ziel, das zu wenig bekommt, und folgt den Zutaten rückwärts, auf
 * die am längsten gewartet wird, bis zu der Stelle, die nicht mehr schafft oder an der es stockt.
 */
import {
  advanceSite, BUILDINGS, TICKS_PER_MINUTE, WARES, type BuildingNode, type Node, type Site, type Strand,
} from '@brett-und-blatt/fabrik';
import { puzzleOf, type Goal } from './puzzles';
import { closeMinute, createRunSite, newTally, type TinkerState } from './rules';

export type BottleneckKind =
  /** An `building` kommt gar keine Bahn an. */
  | 'no-belt'
  /** Zu `building` führt keine Bahn von einer Stelle, die `ware` herstellt. */
  | 'missing'
  /** Vor `building` liegt `ware`, die es nicht annimmt. */
  | 'clogged'
  /** `building` arbeitet ohne Pause. */
  | 'busy'
  /** `building` wird seine Ware nicht schnell genug los. */
  | 'jammed';

export interface Bottleneck {
  kind: BottleneckKind;
  building: number;
  ware: number;
}

/** Ab diesem Anteil gilt eine Werkstatt als voll ausgelastet. */
const BUSY = 0.95;

interface Share {
  worked: number;
  starved: number;
  /** Je Zutat: Takte ohne genug davon. */
  lack: number[];
}

const isMachine = (node: Node | null): node is BuildingNode => node?.kind === 'building' && (node as BuildingNode).type.kind === 'machine';

/** Werkstätten, die `ware` herstellen und über Bahnen, Weichen und Stöße bei `b` ankommen. */
function producers(b: BuildingNode, ware: number): BuildingNode[] {
  const found = new Set<BuildingNode>();
  const seen = new Set<Strand>();
  const back = (strand: Strand): void => {
    if (seen.has(strand)) return;
    seen.add(strand);
    const from = strand.from;
    if (!from) return;
    if (isMachine(from)) {
      if (from.recipe!.outputs.some(([w]) => w === ware)) found.add(from);
    } else from.ins.forEach(back);
  };
  b.ins.forEach(back);
  return [...found].sort((a, c) => a.id - c.id);
}

/** Je Werkstatt und Ziel die Waren, für die keine Bahn von einer passenden Stelle ankommt. */
export function missingInputs(site: Site): { at: number; wares: number[] }[] {
  return [...site.buildings.values()].flatMap((b) => {
    const needs = b.type.kind === 'target' || b.type.kind === 'store' ? [b.filter] : b.type.kind === 'machine' ? b.recipe!.inputs.map(([ware]) => ware) : [];
    const wares = needs.filter((ware) => producers(b, ware).length === 0);
    return wares.length > 0 ? [{ at: b.at, wares }] : [];
  });
}

/** Rechnet die letzte Minute vor `end` Takt für Takt und zählt, was jede Werkstatt tut. */
function measure(site: Site, end: number): Map<number, Share> {
  const shares = new Map<number, Share>();
  advanceSite(site, end - TICKS_PER_MINUTE);
  const machines = [...site.buildings.values()].filter(isMachine);
  for (const m of machines) shares.set(m.id, { worked: 0, starved: 0, lack: m.recipe!.inputs.map(() => 0) });
  for (let tick = end - TICKS_PER_MINUTE + 1; tick <= end; tick++) {
    advanceSite(site, tick);
    for (const m of machines) {
      const share = shares.get(m.id)!;
      if (m.busyUntil >= 0) {
        share.worked++;
        continue;
      }
      let starved = false;
      m.recipe!.inputs.forEach(([, need], i) => {
        if (m.input[i]! >= need) return;
        share.lack[i]!++;
        starved = true;
      });
      if (starved) share.starved++;
    }
  }
  return shares;
}

/** Rechnet `site` (Takt 0) bis `end` und nennt die engste Stelle, null wenn jedes Ziel genug bekommt. */
export function findBottleneck(site: Site, goals: readonly Goal[], end: number): Bottleneck | null {
  const tally = newTally(goals);
  for (let minute = 1; minute * TICKS_PER_MINUTE < end; minute++) {
    advanceSite(site, minute * TICKS_PER_MINUTE);
    closeMinute(site, goals, minute, tally);
  }
  /** Was bis jetzt am Ziel angekommen ist, beim Lager sein Inhalt. */
  const arrived = (goal: Goal): number => {
    const b = site.buildings.get(goal.target)!;
    return goal.wagon ? b.input[goal.ware]! : b.total;
  };
  const before = goals.map(arrived);
  const shares = measure(site, end);
  // Ein Wagen, der zuletzt voll war, ist zufrieden, auch wenn das Lager gerade voll steht.
  const rates = goals.map((goal, i) => (goal.wagon && tally.loads[i]! >= goal.wagon.amount ? 1 : (arrived(goal) - before[i]!) / goal.perMinute));
  const worst = rates.reduce((best, rate, i) => (rate < 1 && (best < 0 || rate < rates[best]!) ? i : best), -1);
  if (worst < 0) return null;

  const seen = new Set<number>();
  const visit = (b: BuildingNode, ware: number): Bottleneck => {
    seen.add(b.id);
    if (b.ins.length === 0) return { kind: 'no-belt', building: b.id, ware };
    const accepts = (w: number): boolean => (b.type.kind !== 'machine' ? w === b.filter : b.recipe!.inputs.some(([input]) => input === w));
    const stuck = b.ins.find((s) => s.count > 0 && !accepts(s.ware[s.head]!));
    if (stuck) return { kind: 'clogged', building: b.id, ware: stuck.ware[stuck.head]! };
    const from = producers(b, ware);
    if (from.length === 0) return { kind: 'missing', building: b.id, ware };
    const share = (m: BuildingNode): Share => shares.get(m.id)!;
    const idle = from.filter((m) => share(m).worked < BUSY * TICKS_PER_MINUTE);
    if (idle.length === 0) return { kind: 'busy', building: from[0]!.id, ware };
    // Zuerst die, die am längsten auf Zutaten wartet.
    const waiting = idle
      .filter((m) => share(m).starved > 0.05 * TICKS_PER_MINUTE && !seen.has(m.id))
      .sort((a, c) => share(c).starved - share(a).starved)[0];
    if (waiting) {
      const { lack } = share(waiting);
      const most = lack.indexOf(Math.max(...lack));
      return visit(waiting, waiting.recipe!.inputs[most]![0]);
    }
    return { kind: 'jammed', building: idle[0]!.id, ware };
  };
  const goal = goals[worst]!;
  return visit(site.buildings.get(goal.target)!, goal.ware);
}

/** Wortart je Gebäude für ganze Sätze: der, die oder das. */
const ARTICLE: Record<string, 'der' | 'die' | 'das'> = {
  field: 'der', well: 'der', woodlot: 'der', 'clay-pit': 'die', 'rag-collector': 'der', mill: 'die', 'kneading-room': 'die',
  oven: 'der', sawmill: 'das', pottery: 'die', kiln: 'der', 'paper-mill': 'die', brickworks: 'die',
  pasture: 'die', 'spinning-room': 'die', loom: 'der',
};

export function bottleneckText(site: Site, { kind, building, ware }: Bottleneck): string {
  const b = site.buildings.get(building)!;
  const { key, name } = BUILDINGS[b.type.id]!;
  const article = ARTICLE[key] ?? 'die';
  const good = WARES[ware]!.name;
  const target = b.type.kind === 'target' || b.type.kind === 'store';
  const end = b.type.kind === 'store' ? 'Lager' : 'Ziel';
  const subject = target ? `das ${end} für ${WARES[b.filter]!.name}` : `${article} ${name}`;
  const Subject = subject[0]!.toUpperCase() + subject.slice(1);
  const dative = target ? `zum ${end} für ${WARES[b.filter]!.name}` : `${article === 'die' ? 'zur' : 'zum'} ${name}`;
  switch (kind) {
    case 'no-belt': return `${Subject} ist leer: Hier kommt keine Bahn an.`;
    case 'missing': return `Für ${good} führt keine Bahn ${dative}.`;
    case 'clogged': return `Vor ${target ? `dem ${end}` : article === 'die' ? `der ${name}` : `dem ${name}`} liegt ${good} und verstopft die Bahn.`;
    case 'busy': return `${Subject} arbeitet ohne Pause. ${article === 'der' ? 'Ein zweiter' : article === 'das' ? 'Ein zweites' : 'Eine zweite'} würde helfen.`;
    case 'jammed': return `${Subject} wird ${article === 'die' ? 'ihre' : 'seine'} Ware nicht los. Die Bahn bringt nicht alles weiter.`;
  }
}

/** Die engste Stelle eines gelaufenen Baus samt Satz und Feld, null wenn alles ankommt. */
export function diagnose(state: TinkerState): (Bottleneck & { at: number; text: string }) | null {
  if (!state.run || state.run.solved) return null;
  const site = createRunSite(state);
  const found = findBottleneck(site, puzzleOf(state.puzzle).goals, state.run.minutes.length * TICKS_PER_MINUTE);
  return found && { ...found, at: site.buildings.get(found.building)!.at, text: bottleneckText(site, found) };
}
