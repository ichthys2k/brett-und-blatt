/**
 * Vertragsprüfung der Tischbeschreibung (Tisch-Baukasten S1, #964): In Zufallspartien wird für
 * jeden Platz am Zug aus Sicht und erlaubten Zügen der Tisch gebaut und geprüft:
 * - jede Handlung gehört zu genau einem Zug, jeder Zug hat (sofern nicht ausgenommen) eine Handlung;
 * - Wege sind eindeutig, keiner ist Anfang eines anderen;
 * - Antippen entlang des Wegs führt genau zu diesem Zug, auch mit übersprungenem Vorrat;
 * - Stellen und Objekte verweisen auf vorhandene Zonen, Objekt-Kennungen sind eindeutig;
 * - der Tisch ist reines JSON und hängt nur an der Sicht (nichts Verdecktes).
 */
import { canonicalJson } from '../canonical';
import { Rng } from '../random';
import { actionsFrom, select, selectionSets } from '../table/select';
import { spotKey, type Spot, type TableOf, type TableSpec, type Zone } from '../table/types';
import { resolveOptions } from '../module-helpers';
import type { AnyGameModule, Options } from '../types';
import type { ContractCheck } from './contract';

export interface TableContractOptions {
  /** Züge, die bewusst nicht auf dem Tisch liegen (Passen, Aufgeben …): true = ausgenommen. */
  offTable?: (move: unknown) => boolean;
  randomGames?: number;
  seatCounts?: number[];
  maxMoves?: number;
  seed?: string;
  options?: Options;
}

function fail(message: string): never {
  throw new Error(message);
}

function spotSize(zone: Zone, spec: TableSpec): number {
  const objectsIn = () => spec.objects.filter((o) => o.spot.zone === zone.id).length;
  switch (zone.kind) {
    case 'hand':
    case 'row':
    case 'trick':
      return objectsIn();
    case 'pile':
    case 'stock':
    case 'chips':
      return 1;
    case 'seat-hand':
      return zone.count;
    case 'grid':
      return zone.cols * zone.rows;
    case 'points':
      return zone.points.length;
    case 'rack':
      return zone.cols * zone.rows;
    case 'supply':
      return Number.MAX_SAFE_INTEGER;
    case 'buttons':
      return zone.buttons.length;
    case 'arena':
      return zone.slots;
    case 'hero':
      return 1;
    case 'mana':
      return 0;
    case 'bench':
      return zone.count;
    case 'dice':
      return zone.values.length;
    case 'cup':
    case 'bell':
      return 1;
    case 'sign':
      return 0;
    case 'entry':
      return 1;
    case 'meter':
      return 0;
  }
}

const key = (path: readonly Spot[]): string => path.map(spotKey).join('>');

/** Prüft eine einzelne Tischbeschreibung gegen die erlaubten Züge. */
export function checkTable(spec: TableSpec, moves: readonly unknown[], offTable: (move: unknown) => boolean = () => false, where = ''): void {
  const at = where ? ` (${where})` : '';
  if (canonicalJson(JSON.parse(JSON.stringify(spec))) !== canonicalJson(spec)) fail(`Tisch ist kein reines JSON${at}`);
  const zones = new Map(spec.zones.map((z) => [z.id, z]));
  if (zones.size !== spec.zones.length) fail(`Zonen-Kennungen doppelt${at}`);
  const { supplies, unordered } = selectionSets(spec);
  for (const z of unordered) if (!zones.has(z)) fail(`Ungeordnete Zone ${z} fehlt${at}`);
  const validSpot = (s: Spot, what: string) => {
    const zone = zones.get(s.zone) ?? fail(`${what}: unbekannte Zone ${s.zone}${at}`);
    const limit = zone.kind === 'rack' && what.startsWith('Handlung') ? zone.cols : spotSize(zone, spec);
    if (!Number.isInteger(s.at) || s.at < 0 || s.at >= limit) fail(`${what}: Stelle ${spotKey(s)} außerhalb der Zone${at}`);
  };
  const ids = new Set<string>();
  for (const o of spec.objects) {
    if (ids.has(o.id)) fail(`Objekt-Kennung doppelt: ${o.id}${at}`);
    ids.add(o.id);
    validSpot(o.spot, `Objekt ${o.id}`);
  }
  // Figuren stehen nur auf Sockeln (Kampftisch).
  for (const o of spec.objects) if (o.kind === 'figure' && zones.get(o.spot.zone)?.kind !== 'arena') fail(`Figur ${o.id} steht nicht auf einem Sockel${at}`);
  // Karten: verdeckte Karten haben kein Bild, fremde Hände zeigen nur, was offen liegt.
  for (const o of spec.objects) {
    if (o.kind === 'card' && o.face && (typeof o.face.center !== 'string' || typeof o.face.corner !== 'string')) fail(`Karte ${o.id} hat ein unvollständiges Bild${at}`);
  }
  // Gleiche Karten-IDs in der Hand machen die erste Karte unwählbar (ANK-7).
  const handIds = new Set<string>();
  for (const o of spec.objects) {
    if (o.kind !== 'card' || o.spot.zone !== 'hand') continue;
    if (handIds.has(o.id)) fail(`Karte ${o.id} liegt doppelt in der Hand${at}`);
    handIds.add(o.id);
  }
  const used = new Set<number>();
  const paths = new Set<string>();
  for (const a of spec.actions) {
    if (!Number.isInteger(a.move) || a.move < 0 || a.move >= moves.length) fail(`Handlung zeigt auf keinen Zug (${a.move})${at}`);
    if (a.set) {
      const template = moves[a.move];
      const first = a.set.field.split('.')[0]!;
      if (typeof template !== 'object' || template === null || (first !== '*' && !(first in template))) fail(`Handlung mit freier Wahl: Zug ${a.move} hat kein Feld ${a.set.field}${at}`);
      if (a.kind !== 'enter' && !Number.isInteger(a.set.value)) fail(`Handlung mit freier Wahl: Wert ${a.set.value} ist keine ganze Zahl${at}`);
    } else if (used.has(a.move)) fail(`Zug ${a.move} hat mehrere Handlungen${at}`);
    used.add(a.move);
    if (a.path.length === 0) fail(`Handlung ohne Weg (Zug ${a.move})${at}`);
    a.path.forEach((s, i) => validSpot(s, `Handlung ${a.move}, Schritt ${i + 1}`));
    const key = a.path.map(spotKey).join('>');
    if (paths.has(key)) fail(`Weg doppelt: ${key}${at}`);
    paths.add(key);
  }
  // Kein Weg ist Anfang eines anderen: Menge aller echten Anfänge (linear statt paarweise).
  const prefixes = new Set<string>();
  for (const a of spec.actions) for (let k = 1; k < a.path.length; k++) prefixes.add(a.path.slice(0, k).map(spotKey).join('>'));
  for (const a of spec.actions) {
    const key = a.path.map(spotKey).join('>');
    if (prefixes.has(key)) fail(`Weg ${key} ist Anfang eines anderen${at}`);
  }
  // Schritt für Schritt antippen führt genau zu diesem Zug – bei sehr vielen Handlungen (Drücken im Binokel:
  // alle Kombinationen) an einer festen Stichprobe von höchstens 300.
  const stride = Math.max(1, Math.ceil(spec.actions.length / 300));
  const extraStride = Math.max(1, Math.ceil(spec.actions.length / stride / 40));
  const tapAlong = (a: (typeof spec.actions)[number], order: readonly Spot[], how: string) => {
    let path: Spot[] = [];
    for (const [i, s] of order.entries()) {
      const r = select(spec.actions, path, s, supplies, unordered);
      if (i === order.length - 1) {
        if (r.kind !== 'move' || r.action !== a) fail(`Antippen von ${order.map(spotKey).join('>')}${how} ergibt nicht Zug ${a.move}${at}`);
      } else if (r.kind !== 'more') fail(`Antippen${how} bricht bei Schritt ${i + 1} ab (Zug ${a.move})${at}`);
      else path = r.path;
    }
  };
  spec.actions.forEach((a, n) => {
    if (n % stride !== 0) return;
    tapAlong(a, a.path, '');
    // Ungeordneter Anfang (eigene Hand): Wege führen ihn aufsteigend, keiner ist als Menge Anfang eines anderen,
    // und rückwärts angetippt ergibt sich derselbe Zug.
    const zone = a.path[0]!.zone;
    // Die Mengenprüfungen sind teurer (jede Probe läuft über alle Handlungen): nur an höchstens 40 Handlungen.
    if (!unordered.has(zone) || (n / stride) % extraStride !== 0) return;
    let lead = 0;
    while (lead < a.path.length && a.path[lead]!.zone === zone) lead++;
    for (let i = 1; i < lead; i++) if (a.path[i]!.at <= a.path[i - 1]!.at) fail(`Weg ${key(a.path)}: ungeordneter Anfang nicht aufsteigend${at}`);
    if (actionsFrom(spec.actions, a.path, unordered).length !== 1) fail(`Weg ${key(a.path)} ist als Menge Anfang eines anderen${at}`);
    if (lead > 1) tapAlong(a, [...a.path.slice(0, lead).reverse(), ...a.path.slice(lead)], ' (rückwärts)');
  });
  moves.forEach((m, i) => {
    if (!used.has(i) && !offTable(m)) fail(`Zug ${i} (${JSON.stringify(m)}) liegt nicht auf dem Tisch${at}`);
  });
}

/** Prüfungen für `for (const check of tableContractChecks(modul, tisch)) it(check.name, check.run)`. */
export function tableContractChecks(module: AnyGameModule, table: TableOf, options: TableContractOptions = {}): ContractCheck[] {
  const seatCounts = options.seatCounts ?? [module.info.players.min];
  const games = options.randomGames ?? 12;
  const maxMoves = options.maxMoves ?? 400;
  const opts = resolveOptions(module, options.options ?? {});
  return [
    {
      name: 'Tisch: jede Handlung ist genau ein Zug, Wege sind eindeutig, nichts außerhalb der Sicht',
      run() {
        for (const seats of seatCounts) {
          for (let g = 0; g < games; g++) {
            const seed = `${options.seed ?? 'tisch'}/${seats}/${g}`;
            const rng = Rng.fromSeed(seed, 'tischzüge');
            let state = module.setup(seats, opts, seed);
            for (let step = 0; step < maxMoves && !module.result(state); step++) {
              const actors = module.currentPlayers(state);
              for (const actor of actors) {
                if (actor === 'system') continue;
                const view = module.playerView(state, actor);
                const moves = module.legalMoves(state, actor);
                const spec = table(view, moves, actor);
                checkTable(spec, moves, options.offTable, `${seed}, Zug ${step}, Platz ${actor}`);
                // Nur die Sicht zählt: gleiche Sicht und Züge ergeben denselben Tisch.
                if (canonicalJson(table(JSON.parse(JSON.stringify(view)), moves, actor)) !== canonicalJson(spec)) fail('Tisch hängt nicht nur an Sicht und Zügen');
              }
              // Wer nicht am Zug ist, bekommt einen Tisch ohne Handlungen.
              for (let seat = 0; seat < seats; seat++) {
                if (actors.includes(seat)) continue;
                const spec = table(module.playerView(state, seat), [], seat);
                if (spec.actions.length > 0) fail(`Platz ${seat} ist nicht am Zug, hat aber Handlungen`);
                checkTable(spec, [], options.offTable, `${seed}, Zug ${step}, Zuschauer ${seat}`);
              }
              const actor = rng.pick(actors);
              const moves = module.legalMoves(state, actor);
              state = module.applyMove(state, actor, actor === 'system' ? moves[0] : rng.pick(moves)).state;
            }
          }
        }
      },
    },
  ];
}
