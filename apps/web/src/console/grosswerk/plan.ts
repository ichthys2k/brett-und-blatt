/*
 * Großwerk selbst bauen (#2577, Z3): Abschnitte großer Bauwerke nach Bauplan setzen. Jede Stelle braucht das richtige Teil und
 * etwas, das sie trägt; die Schrittliste sagt, was als Nächstes dran ist. Rein, ohne React und DOM.
 */

export const PARTS = {
  fundament: { name: 'Fundamentplatte' },
  quader: { name: 'Quader' },
  geruest: { name: 'Lehrgerüst' },
  bogen: { name: 'Bogenstein' },
  schluss: { name: 'Schlussstein' },
  balken: { name: 'Balken' },
  ziegel: { name: 'Ziegel' },
  mast: { name: 'Mastbalken' },
  strebe: { name: 'Strebe' },
  ausleger: { name: 'Ausleger' },
  rolle: { name: 'Rolle' },
  seil: { name: 'Seil' },
  korb: { name: 'Korb' },
  stange: { name: 'Baugerüst' },
  stuhl: { name: 'Glockenstuhl' },
  glocke: { name: 'Glocke' },
  spitze: { name: 'Turmspitze' },
  engel: { name: 'Engel' },
} as const;
export type PartId = keyof typeof PARTS;
/** Werkzeug: das Gerüst wieder herausnehmen. */
export const REMOVE = 'weg';
export type Choice = PartId | typeof REMOVE;

export interface Spot {
  id: string;
  part: PartId;
  /** Was darunter schon stehen muss. */
  on: readonly string[];
  label: string;
  /** Umriss im Bauplan (400 × 290). */
  d: string;
  /** Erst möglich, wenn das Gerüst wieder heraus ist. */
  afterFree?: true;
  /** Erscheint erst, wenn alles darunter steht (verdeckt sonst andere Stellen). */
  late?: true;
}

export interface Step {
  label: string;
  /** Was zu tun ist, in einem Satz. */
  hint: string;
  /** Die Stellen dieses Schritts; leer heißt: das Gerüst herausnehmen. */
  spots: readonly string[];
}

export interface Work {
  id: string;
  name: string;
  spots: readonly Spot[];
  steps: readonly Step[];
  /** Ein Gerüst, das nur zum Bauen da ist. */
  temp?: {
    spot: string;
    /** Erst wenn diese Stelle steht, darf es heraus. */
    safe: string;
    /** Zu früh heraus: Diese Teile fallen herunter. Ohne Angabe lässt es sich noch nicht herausnehmen. */
    falls?: PartId;
    /** Meldung, wenn es richtig herauskommt. */
    freed: string;
  };
  done: string;
}

const box = (x: number, y: number, w: number, h: number): string => `M${x} ${y}h${w}v${h}h${-w}Z`;
const spot = (id: string, part: PartId, on: readonly string[], label: string, d: string, extra: Partial<Spot> = {}): Spot => ({ id, part, on, label, d, ...extra });
const step = (label: string, hint: string, ...spots: string[]): Step => ({ label, hint, spots });
const sides = [['l', 'links'], ['r', 'rechts']] as const;

const [CX, CY, IN, OUT] = [200, 150, 60, 90];
const polar = (radius: number, degrees: number): string =>
  `${(CX + radius * Math.cos((degrees * Math.PI) / 180)).toFixed(1)} ${(CY - radius * Math.sin((degrees * Math.PI) / 180)).toFixed(1)}`;
/** Ein Stein des Bogens: Keil zwischen zwei Winkeln (180° = links). Nur für die Zeichnung. */
const wedge = (from: number, to: number): string =>
  `M${polar(OUT, from)}A${OUT} ${OUT} 0 0 1 ${polar(OUT, to)}L${polar(IN, to)}A${IN} ${IN} 0 0 0 ${polar(IN, from)}Z`;
const ARC = 180 / 7;

const GATE: Work = {
  id: 'tor',
  name: 'Stadttor',
  spots: [
    ...sides.map(([s, side]) => spot(`fund-${s}`, 'fundament', [], `Fundament ${side}`, box(s === 'l' ? 98 : 248, 258, 54, 18))),
    ...sides.flatMap(([s, side]) => [1, 2, 3].map((n) => spot(`pfeiler-${s}${n}`, 'quader', [n === 1 ? `fund-${s}` : `pfeiler-${s}${n - 1}`], `Pfeiler ${side}, ${n}. Stein`, box(s === 'l' ? 110 : 260, 258 - n * 36, 30, 36)))),
    spot('geruest', 'geruest', ['pfeiler-l3', 'pfeiler-r3'], 'Im Tor', 'M142 258V150A58 58 0 0 1 258 150V258H246V152A46 46 0 0 0 154 152V258Z M154 186H246V196H154Z'),
    ...sides.flatMap(([s, side]) => [1, 2, 3].map((n) => spot(`bogen-${s}${n}`, 'bogen', ['geruest', n === 1 ? `pfeiler-${s}3` : `bogen-${s}${n - 1}`], `Bogen ${side}, ${n}. Stein`,
      s === 'l' ? wedge(180 - (n - 1) * ARC, 180 - n * ARC) : wedge(n * ARC, (n - 1) * ARC)))),
    spot('schluss', 'schluss', ['bogen-l3', 'bogen-r3'], 'Ganz oben im Bogen', wedge(180 - 3 * ARC, 3 * ARC)),
    spot('mauer-l', 'quader', ['schluss'], 'Mauer links über dem Bogen', 'M110 56H200V60A90 90 0 0 0 110 150Z'),
    spot('mauer-r', 'quader', ['schluss'], 'Mauer rechts über dem Bogen', 'M290 56H200V60A90 90 0 0 1 290 150Z'),
    spot('balken-l', 'balken', ['mauer-l', 'mauer-r'], 'Dachbalken links', 'M96 56L200 14V28L130 56Z', { afterFree: true }),
    spot('balken-r', 'balken', ['mauer-l', 'mauer-r'], 'Dachbalken rechts', 'M304 56L200 14V28L270 56Z', { afterFree: true }),
    spot('ziegel-l', 'ziegel', ['balken-l', 'balken-r'], 'Dach links', 'M74 56L200 0V18L112 56Z', { afterFree: true, late: true }),
    spot('ziegel-r', 'ziegel', ['balken-l', 'balken-r'], 'Dach rechts', 'M326 56L200 0V18L288 56Z', { afterFree: true, late: true }),
  ],
  steps: [
    step('Fundament', 'Leg links und rechts eine Fundamentplatte.', 'fund-l', 'fund-r'),
    step('Pfeiler', 'Setz auf jede Platte drei Quader, von unten nach oben.', ...['l', 'r'].flatMap((s) => [1, 2, 3].map((n) => `pfeiler-${s}${n}`))),
    step('Lehrgerüst', 'Stell das Lehrgerüst ins Tor. Es hält den Bogen beim Bauen.', 'geruest'),
    step('Bogen', 'Setz die Bogensteine von den Pfeilern nach oben.', ...['l', 'r'].flatMap((s) => [1, 2, 3].map((n) => `bogen-${s}${n}`))),
    step('Schlussstein', 'Setz den Schlussstein ganz oben ein.', 'schluss'),
    step('Mauer', 'Setz links und rechts einen Quader über den Bogen.', 'mauer-l', 'mauer-r'),
    step('Gerüst raus', 'Wähle „Wegnehmen“ und tippe auf das braune Gerüst im Tor.'),
    step('Balken', 'Leg die zwei Dachbalken.', 'balken-l', 'balken-r'),
    step('Ziegel', 'Deck das Dach mit Ziegeln.', 'ziegel-l', 'ziegel-r'),
  ],
  temp: { spot: 'geruest', safe: 'schluss', falls: 'bogen', freed: 'Das Gerüst ist weg und der Bogen steht! Jeder Stein drückt auf seine Nachbarn, so hält er sich selbst.' },
  done: 'Geschafft! Das Tor steht.',
};

const LIFT: Work = {
  id: 'aufzug',
  name: 'Lastenaufzug',
  spots: [
    spot('platte', 'fundament', [], 'Fundament', box(90, 258, 120, 18)),
    spot('mast-1', 'mast', ['platte'], 'Mast, 1. Stück', box(140, 198, 20, 60)),
    spot('mast-2', 'mast', ['mast-1'], 'Mast, 2. Stück', box(140, 138, 20, 60)),
    spot('mast-3', 'mast', ['mast-2'], 'Mast, 3. Stück', box(140, 78, 20, 60)),
    spot('strebe', 'strebe', ['mast-3'], 'Schräg am Mast', 'M188 258L146 178L160 170L206 258Z'),
    spot('ausleger', 'ausleger', ['mast-3', 'strebe'], 'Oben am Mast', box(120, 62, 180, 16)),
    spot('rolle', 'rolle', ['ausleger'], 'Vorn am Ausleger', 'M268 92a14 14 0 1 0 28 0a14 14 0 1 0 -28 0Z'),
    spot('seil', 'seil', ['rolle'], 'An der Rolle', box(293, 92, 7, 124)),
    spot('korb', 'korb', ['seil'], 'Unten am Seil', 'M268 216H324L316 252H276Z'),
  ],
  steps: [
    step('Fundament', 'Leg die Fundamentplatte.', 'platte'),
    step('Mast', 'Bau den Mast aus drei Stücken, von unten nach oben.', 'mast-1', 'mast-2', 'mast-3'),
    step('Strebe', 'Stütz den Mast mit der Strebe ab, sonst kippt er.', 'strebe'),
    step('Ausleger', 'Leg den Ausleger oben auf den Mast.', 'ausleger'),
    step('Rolle', 'Häng die Rolle vorn an den Ausleger.', 'rolle'),
    step('Seil', 'Leg das Seil über die Rolle.', 'seil'),
    step('Korb', 'Häng den Korb unten ans Seil.', 'korb'),
  ],
  done: 'Geschafft! Der Aufzug steht. Die Rolle dreht die Richtung um: Du ziehst nach unten und die Last fährt hoch.',
};

const TOWER: Work = {
  id: 'turm',
  name: 'Kirchturm',
  spots: [
    spot('sockel', 'fundament', [], 'Fundament', box(140, 258, 120, 18)),
    ...sides.flatMap(([s, side]) => [1, 2, 3, 4].map((n) => spot(`wand-${s}${n}`, 'quader', [n === 1 ? 'sockel' : `wand-${s}${n - 1}`, ...(n > 2 ? ['stange'] : [])], `Turmwand ${side}, ${n}. Stein`, box(s === 'l' ? 150 : 220, 258 - n * 36, 30, 36)))),
    spot('stange', 'stange', ['wand-l2', 'wand-r2'], 'Neben dem Turm', `${box(128, 90, 8, 186)}${box(264, 90, 8, 186)}${box(112, 186, 38, 7)}${box(250, 186, 38, 7)}`),
    spot('stuhl', 'stuhl', ['wand-l4', 'wand-r4'], 'Oben auf den Wänden', `${box(150, 74, 14, 40)}${box(236, 74, 14, 40)}${box(150, 64, 100, 10)}`),
    spot('glocke', 'glocke', ['stuhl'], 'Im Glockenstuhl', 'M182 110C190 104 186 78 200 78S210 104 218 110Z'),
    spot('spitze', 'spitze', ['glocke'], 'Ganz oben', 'M140 64L200 28L260 64Z'),
    spot('engel', 'engel', ['spitze'], 'Auf der Spitze', 'M200 2L212 28H188Z'),
  ],
  steps: [
    step('Fundament', 'Leg die Fundamentplatte.', 'sockel'),
    step('Unten mauern', 'Setz auf jeder Seite zwei Quader.', 'wand-l1', 'wand-l2', 'wand-r1', 'wand-r2'),
    step('Baugerüst', 'Stell das Baugerüst auf. So kommst du höher hinauf.', 'stange'),
    step('Oben mauern', 'Setz auf jeder Seite noch zwei Quader.', 'wand-l3', 'wand-l4', 'wand-r3', 'wand-r4'),
    step('Glockenstuhl', 'Setz den Glockenstuhl aus Holz auf die Wände.', 'stuhl'),
    step('Glocke', 'Häng die Glocke in den Glockenstuhl.', 'glocke'),
    step('Spitze', 'Setz die Turmspitze auf.', 'spitze'),
    step('Engel', 'Stell den Engel auf die Spitze.', 'engel'),
    step('Gerüst raus', 'Wähle „Wegnehmen“ und tippe auf das Gerüst neben dem Turm.'),
  ],
  temp: { spot: 'stange', safe: 'engel', freed: 'Das Gerüst ist weg. Der Turm steht!' },
  done: 'Geschafft! Der Turm steht, und auf der Spitze glänzt der Engel.',
};

export const WORKS = [GATE, LIFT, TOWER] as const;

/** Die Teile, die in diesem Bauwerk vorkommen, in der Reihenfolge des Bauplans. */
export const partsOf = (work: Work): PartId[] => [...new Set(work.spots.map((s) => s.part))];

export interface Build {
  done: ReadonlySet<string>;
  /** Das Gerüst wurde nach seinem Einsatz herausgenommen; es kommt nicht wieder. */
  freed: boolean;
}
export const START: Build = { done: new Set(), freed: false };

export interface Result {
  build: Build;
  /** `fall`: Steine sind heruntergefallen. */
  kind: 'set' | 'no' | 'fall' | 'free';
  text: string;
}

export const isFinished = (work: Work, build: Build): boolean =>
  (!work.temp || build.freed) && work.spots.every((s) => s.id === work.temp?.spot || build.done.has(s.id));

const stepDone = (work: Work, build: Build, s: Step): boolean => (s.spots.length === 0 ? build.freed : s.spots.every((id) => build.done.has(id) || (build.freed && id === work.temp?.spot)));

/** Der Schritt, der gerade dran ist; `steps.length`, wenn alles steht. */
export function currentStep(work: Work, build: Build): number {
  const at = work.steps.findIndex((s) => !stepDone(work, build, s));
  return at < 0 ? work.steps.length : at;
}

const removeText = (work: Work): string => work.steps.find((s) => s.spots.length === 0)!.hint;

export function place(work: Work, build: Build, id: string, choice: Choice): Result {
  const no = (text: string): Result => ({ build, kind: 'no', text });
  const target = work.spots.find((s) => s.id === id)!;
  const temp = work.temp;
  if (choice === REMOVE) {
    if (!temp || id !== temp.spot || !build.done.has(id)) return no('Wegnehmen kannst du nur das Gerüst.');
    const done = new Set(build.done);
    done.delete(id);
    if (build.done.has(temp.safe)) return { build: { done, freed: true }, kind: 'free', text: temp.freed };
    if (!temp.falls) return no('Noch nicht: Oben fehlt noch etwas, dafür brauchst du das Gerüst.');
    let fell = 0;
    for (const s of work.spots) if (s.part === temp.falls && done.delete(s.id)) fell += 1;
    return {
      build: { done, freed: false }, kind: fell > 0 ? 'fall' : 'free',
      text: fell > 0 ? 'Rums! Ohne Schlussstein hält der Bogen nicht. Die Bogensteine sind heruntergefallen. Stell das Gerüst wieder auf.' : 'Das Gerüst ist wieder weg.',
    };
  }
  if (build.done.has(id)) return no('Hier steht schon etwas.');
  if (build.freed && id === temp?.spot) return no('Das Gerüst wird nicht mehr gebraucht.');
  // Manche Stellen kommen erst nach dem Gerüst; das gilt, egal welches Teil gerade gewählt ist.
  if (target.afterFree && !build.freed && temp && build.done.has(temp.safe)) return no(`Zuerst muss das Gerüst heraus, sonst bleibt es für immer stehen. ${removeText(work)}`);
  if (choice !== target.part) return no(`Hier gehört kein Teil „${PARTS[choice].name}“ hin. ${work.steps[currentStep(work, build)]?.hint ?? ''}`.trim());
  const missing = target.on.find((on) => !build.done.has(on) && !(build.freed && on === temp?.spot));
  if (missing !== undefined) return no(`Darunter oder daneben fehlt noch etwas. ${work.steps[currentStep(work, build)]!.hint}`);
  const next: Build = { done: new Set(build.done).add(id), freed: build.freed };
  if (isFinished(work, next)) return { build: next, kind: 'set', text: work.done };
  const now = currentStep(work, next);
  return { build: next, kind: 'set', text: now === currentStep(work, build) ? 'Sitzt.' : `Sitzt. Als Nächstes: ${work.steps[now]!.hint}` };
}
