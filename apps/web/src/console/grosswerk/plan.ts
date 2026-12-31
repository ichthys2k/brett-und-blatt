/*
 * Großwerk selbst bauen, ein Abschnitt zur Probe (#2577, Z3): ein steinernes Tor nach Bauplan. Jede Stelle braucht das richtige
 * Teil und etwas, das sie trägt; der Bogen braucht ein Lehrgerüst, bis der Schlussstein sitzt. Rein, ohne React und DOM.
 */

export const PARTS = {
  fundament: { name: 'Fundamentplatte' },
  quader: { name: 'Quader' },
  geruest: { name: 'Lehrgerüst' },
  bogen: { name: 'Bogenstein' },
  schluss: { name: 'Schlussstein' },
  balken: { name: 'Balken' },
  ziegel: { name: 'Ziegel' },
} as const;
export type PartId = keyof typeof PARTS;
export const PART_IDS = Object.keys(PARTS) as PartId[];
/** Werkzeug: das Lehrgerüst wieder herausnehmen. */
export const REMOVE = 'weg';
export type Choice = PartId | typeof REMOVE;

export interface Spot {
  id: string;
  part: PartId;
  /** Was darunter schon stehen muss. */
  on: readonly string[];
  label: string;
}

const spot = (id: string, part: PartId, on: readonly string[], label: string): Spot => ({ id, part, on, label });
const sides = [['l', 'links'], ['r', 'rechts']] as const;

export const SPOTS: readonly Spot[] = [
  ...sides.map(([s, side]) => spot(`fund-${s}`, 'fundament', [], `Fundament ${side}`)),
  ...sides.flatMap(([s, side]) => [1, 2, 3].map((n) => spot(`pfeiler-${s}${n}`, 'quader', [n === 1 ? `fund-${s}` : `pfeiler-${s}${n - 1}`], `Pfeiler ${side}, ${n}. Stein`))),
  spot('geruest', 'geruest', ['pfeiler-l3', 'pfeiler-r3'], 'Im Tor'),
  ...sides.flatMap(([s, side]) => [1, 2, 3].map((n) => spot(`bogen-${s}${n}`, 'bogen', ['geruest', n === 1 ? `pfeiler-${s}3` : `bogen-${s}${n - 1}`], `Bogen ${side}, ${n}. Stein`))),
  spot('schluss', 'schluss', ['bogen-l3', 'bogen-r3'], 'Ganz oben im Bogen'),
  ...sides.map(([s, side]) => spot(`mauer-${s}`, 'quader', ['schluss'], `Mauer ${side} über dem Bogen`)),
  ...sides.map(([s, side]) => spot(`balken-${s}`, 'balken', ['mauer-l', 'mauer-r'], `Dachbalken ${side}`)),
  ...sides.map(([s, side]) => spot(`ziegel-${s}`, 'ziegel', ['balken-l', 'balken-r'], `Dach ${side}`)),
];

export interface Build {
  done: ReadonlySet<string>;
  /** Das Gerüst wurde nach dem Schlussstein herausgenommen; es kommt nicht wieder. */
  freed: boolean;
}
export const START: Build = { done: new Set(), freed: false };

export interface Result {
  build: Build;
  /** `fall`: Die Bogensteine sind heruntergefallen. */
  kind: 'set' | 'no' | 'fall' | 'free';
  text: string;
}

export const isFinished = (build: Build): boolean => build.freed && SPOTS.every((s) => s.id === 'geruest' || build.done.has(s.id));

const ROOF = new Set<PartId>(['balken', 'ziegel']);
const SCAFFOLD_OUT = 'Wähle „Wegnehmen“ und tippe auf das braune Gerüst im Tor.';

export function place(build: Build, id: string, choice: Choice): Result {
  const no = (text: string): Result => ({ build, kind: 'no', text });
  const target = SPOTS.find((s) => s.id === id)!;
  if (choice === REMOVE) {
    if (id !== 'geruest' || !build.done.has(id)) return no('Wegnehmen kannst du nur das Lehrgerüst.');
    const done = new Set(build.done);
    done.delete('geruest');
    if (build.done.has('schluss')) return { build: { done, freed: true }, kind: 'free', text: 'Das Gerüst ist weg und der Bogen steht! Jeder Stein drückt auf seine Nachbarn, so hält er sich selbst.' };
    let fell = 0;
    for (const spot_ of SPOTS) if (spot_.part === 'bogen' && done.delete(spot_.id)) fell += 1;
    return {
      build: { done, freed: false }, kind: fell > 0 ? 'fall' : 'free',
      text: fell > 0 ? 'Rums! Ohne Schlussstein hält der Bogen nicht. Die Bogensteine sind heruntergefallen. Stell das Gerüst wieder auf.' : 'Das Gerüst ist wieder weg.',
    };
  }
  if (build.done.has(id)) return no('Hier steht schon etwas.');
  if (build.freed && id === 'geruest') return no('Der Bogen steht schon von selbst, das Gerüst wird nicht mehr gebraucht.');
  // Vor dem Dach muss das Gerüst heraus; das gilt, egal welches Teil gerade gewählt ist.
  if (ROOF.has(target.part) && !build.freed && build.done.has('schluss')) return no(`Zuerst muss das Gerüst heraus, sonst bleibt es für immer im Tor. ${SCAFFOLD_OUT}`);
  if (target.part === 'balken' && choice === 'ziegel') return no('Die Ziegel brauchen Halt. Leg zuerst die beiden Dachbalken.');
  if (choice !== target.part) return no(`Hier gehört kein Teil „${PARTS[choice].name}“ hin. Schau dir die Form an.`);
  const missing = target.on.find((on) => !build.done.has(on) && !(build.freed && on === 'geruest'));
  if (missing === 'geruest') return no('Ohne Gerüst fällt der Bogenstein herunter. Stell zuerst das Lehrgerüst ins Tor.');
  if (missing) return no('Darunter fehlt noch etwas. Bau von unten nach oben.');
  const next: Build = { done: new Set(build.done).add(id), freed: build.freed };
  if (isFinished(next)) return { build: next, kind: 'set', text: 'Geschafft! Das Tor steht.' };
  if (!next.freed && next.done.has('schluss')) return { build: next, kind: 'set', text: `${id === 'schluss' ? 'Der Schlussstein sitzt!' : 'Sitzt.'} Jetzt darf das Gerüst heraus: ${SCAFFOLD_OUT}` };
  return { build: next, kind: 'set', text: 'Sitzt.' };
}
