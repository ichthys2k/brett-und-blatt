import { Rng } from '@brett-und-blatt/engine';
import { INPUT_DEVICES, MAX_HOTBAR_SLOTS, MAX_TOUCH_ACTIONS, bindingsFor, hintFor, isReservedInput, resolveHotbar, type ActionDef, type InputDevice } from './actions';
import { countOf, createContainer } from './containers';
import { applyEnvelope, applyIntent, baseOf, createIntentSession, type HudIntent, type IntentEnvelope } from './intents';
import { CONTAINER_ID_PATTERN, ID_PATTERN, POUCH_MAX, stackLimit, defOf, type Container, type ContainerId, type Containers, type ItemId } from './items';
import type { HudSpec } from './layout';
import { SHARED_ITEMS } from './pass';
import { LAYOUT_PROBES, TOUCH_RESERVED, layoutFor, layoutProblems, layoutShapeProblems, placeWidgets, thumbProblems } from './place';
import { HUD_PREF_VARIANTS } from './prefs';
import { xrPanelProblems } from './panels';

/*
 * Vertragsprüfung je Welt (Abschnitt 2.8): `for (const check of hudContractChecks(hudSpec)) it(check.name, check.run)`.
 * Punkte 1–10; Punkt 8 prüft die Bildschirm-Aufstellungen (H1) mit allen Größen, Linkshänder und Daumenzonen (H2);
 * den VR-Teil (Tafeln, Winkelgrößen, Auslösegeste, Zeichenaufrufe) H3.
 */

/** Wörter, die Druck machen (gleiche Liste wie `PRESSURE_WORDS` in `packages/quests`, der Test hält beide gleich). */
export const HUD_PRESSURE_WORDS = ['nur noch', 'verlierst', 'verpasst', 'letzte chance', 'beeil', 'verfällt', 'verfaellt', 'countdown'] as const;

const EMOJI = /\p{Extended_Pictographic}/u;

export interface HudCheckOptions {
  /** Erwartete Welt-id (Ordnername); fehlt sie, wird nur das Muster geprüft. */
  world?: string;
  /** Startwert der Zufallsfolge für Punkt 9. */
  seed?: string;
  /** Anzahl zufälliger Zugvorschläge (Standard 500). */
  steps?: number;
}

export interface HudCheck {
  name: string;
  run: () => void;
}

function fail(message: string): never {
  throw new Error(message);
}

function unique(kind: string, ids: readonly string[], pattern: RegExp): void {
  const seen = new Set<string>();
  for (const id of ids) {
    if (!pattern.test(id)) fail(`${kind}: ungültige Kennung „${id}“`);
    if (seen.has(id)) fail(`${kind}: Kennung „${id}“ doppelt`);
    seen.add(id);
  }
}

function checkText(where: string, text: string | undefined): void {
  if (text === undefined) return;
  if (EMOJI.test(text)) fail(`${where}: Emoji im Text „${text}“`);
  const t = text.toLowerCase();
  const bad = HUD_PRESSURE_WORDS.filter((w) => t.includes(w));
  if (bad.length > 0) fail(`${where}: Druckwort ${bad.join(', ')} in „${text}“`);
}

/** Aktion sichtbar auf dem Bildschirm (Leistenplatz, Daumenknopf, Beutel-/Modus-/Menü-/Radialknopf, Befehlskarte, Knopf im Ereignisband)? */
function visiblePlace(spec: HudSpec, action: ActionDef): string | null {
  if (spec.hotbars.some((h) => h.slots.some((s) => s?.kind === 'action' && s.action === action.id))) return 'hotbar';
  if (spec.modes.some((m) => m.touchActions.includes(action.id))) return 'touchActions';
  if (action.id === 'bag' && spec.widgets.includes('bagButton')) return 'bagButton';
  if (action.id === 'mode' && spec.widgets.includes('modeButton')) return 'modeButton';
  if (action.id === 'radial' && spec.widgets.includes('radialButton')) return 'radialButton';
  if (action.prompt && spec.widgets.includes('feed')) return 'feed';
  if (action.group === 'menu' && spec.widgets.includes('menuButton')) return 'menuButton';
  if ((action.group === 'command' || action.group === 'build') && spec.widgets.includes('commandCard')) return 'commandCard';
  return null;
}

/** Zeiger-Geräte erreichen jeden sichtbaren Knopf; Tastatur und Controller brauchen eine Bindung oder einen Leistenplatz. */
const POINTER_DEVICES: readonly InputDevice[] = ['mouse', 'touch', 'xr-controller', 'xr-hand'];

function initialContainers(spec: HudSpec): Record<ContainerId, Container> {
  const out: Record<ContainerId, Container> = {};
  for (const def of spec.containers) out[def.id] = createContainer(def, { kind: 'player', id: 'p0' });
  return out;
}

function totals(containers: Containers, items: readonly ItemId[]): Record<ItemId, number> {
  const out: Record<ItemId, number> = {};
  for (const item of items) out[item] = countOf(containers, item);
  return out;
}

function checkShape(spec: HudSpec, containers: Containers, step: number): void {
  for (const c of Object.values(containers)) {
    if (c.form === 'grid' && c.slots.length !== (spec.containers.find((d) => d.id === c.id)?.size ?? c.slots.length)) fail(`Schritt ${step}: ${c.id} hat die Platzzahl geändert`);
    const kinds = new Set<string>();
    for (const s of c.slots) {
      if (!s) {
        if (c.form === 'pouch') fail(`Schritt ${step}: Lücke im Zählbeutel ${c.id}`);
        continue;
      }
      if (!Number.isInteger(s.count) || s.count < 1) fail(`Schritt ${step}: Anzahl ${s.count} in ${c.id}`);
      const limit = stackLimit(c, defOf(spec.items, s.item));
      if (s.count > limit) fail(`Schritt ${step}: ${s.item} über ${limit} in ${c.id}`);
      if (c.form === 'pouch') {
        const key = `${s.item}|${JSON.stringify(s.state ?? {})}`;
        if (kinds.has(key)) fail(`Schritt ${step}: ${s.item} doppelt im Zählbeutel ${c.id}`);
        kinds.add(key);
      }
    }
  }
  if (JSON.stringify(JSON.parse(JSON.stringify(containers))) !== JSON.stringify(containers)) fail(`Schritt ${step}: Behälter sind kein gültiges JSON`);
}

/** Zufälliger Zugvorschlag über die Behälter, Gegenstände und Rezepte der Welt. */
function randomIntent(rng: Rng, spec: HudSpec, containers: Containers): HudIntent {
  const ids = Object.keys(containers);
  const items = spec.items.map((i) => i.id);
  const slotOf = (id: ContainerId) => ({ container: id, index: rng.int(Math.max(1, containers[id]!.slots.length + 1)) });
  const someCount = () => (rng.chance(0.3) ? undefined : 1 + rng.int(rng.chance(0.2) ? 200 : 12));
  switch (rng.int(9)) {
    case 0:
    case 1:
      return { type: 'move', from: slotOf(rng.pick(ids)), to: slotOf(rng.pick(ids)), count: someCount() };
    case 2:
      return { type: 'quick', from: slotOf(rng.pick(ids)), count: someCount() };
    case 3:
      return { type: 'take', from: rng.pick(ids), item: rng.pick(items), count: 1 + rng.int(5) };
    case 4:
      return { type: 'drop', from: slotOf(rng.pick(ids)), count: 1 + rng.int(3) };
    case 5: {
      const recipes = spec.recipes ?? [];
      if (recipes.length === 0) return { type: 'sort', container: rng.pick(ids) };
      return { type: 'craft', recipe: rng.pick(recipes).id, times: 1 + rng.int(3), from: [rng.pick(ids)], to: rng.pick(ids) };
    }
    case 6:
      return { type: 'sort', container: rng.pick(ids) };
    case 7:
      return { type: 'consume', from: [rng.pick(ids)], item: rng.pick(items), count: 1 + rng.int(6), reason: 'probe' };
    default:
      return { type: 'grant', to: [rng.pick(ids)], stacks: [{ item: rng.pick(items), count: 1 + rng.int(rng.chance(0.1) ? POUCH_MAX : 30) }], reason: 'probe' };
  }
}

/** Erwartete Änderung der Summen je Art durch einen angenommenen Vorschlag. */
function expectedDelta(spec: HudSpec, intent: HudIntent, events: readonly { kind: string; item?: string; count?: number }[]): Record<ItemId, number> {
  const delta: Record<ItemId, number> = {};
  const add = (item: ItemId, n: number) => void (delta[item] = (delta[item] ?? 0) + n);
  if (intent.type === 'craft') {
    const r = spec.recipes!.find((x) => x.id === intent.recipe)!;
    for (const n of r.needs) add(n.item, -n.count * intent.times);
    for (const m of r.makes) add(m.item, m.count * intent.times);
  } else if (intent.type === 'grant') for (const s of intent.stacks) add(s.item, s.count);
  else if (intent.type === 'consume') add(intent.item, -intent.count);
  else if (intent.type === 'drop') for (const e of events) if (e.kind === 'dropped') add(e.item!, -e.count!);
  return delta;
}

/** Vertragsprüfungen für die `HudSpec` einer Welt. */
export function hudContractChecks(spec: HudSpec, options: HudCheckOptions = {}): HudCheck[] {
  const steps = options.steps ?? 500;
  const seed = options.seed ?? `hud:${spec.world}`;
  return [
    {
      name: 'HUD 1: Kennungen gültig und eindeutig',
      run: () => {
        if (!ID_PATTERN.test(spec.world)) fail(`Welt-id „${spec.world}“ ungültig`);
        if (options.world !== undefined && spec.world !== options.world) fail(`HudSpec.world „${spec.world}“ ist nicht der Ordnername „${options.world}“`);
        unique('Gegenstände', spec.items.map((i) => i.id), ID_PATTERN);
        unique('Behälter', spec.containers.map((c) => c.id), CONTAINER_ID_PATTERN);
        unique('Leisten', spec.hotbars.map((h) => h.id), ID_PATTERN);
        unique('Aktionen', spec.actions.map((a) => a.id), ID_PATTERN);
        unique('Modi', spec.modes.map((m) => m.id), ID_PATTERN);
        unique('Rezepte', (spec.recipes ?? []).map((r) => r.id), ID_PATTERN);
        unique('Kategorien', spec.categories.map((c) => c.id), ID_PATTERN);
        if (spec.modes.length === 0) fail('Mindestens ein Modus (Startmodus) fehlt');
        for (const c of spec.containers) {
          if (c.form === 'grid' && !(Number.isInteger(c.size) && c.size >= 1 && c.size <= 200)) fail(`Behälter ${c.id}: Platzzahl ${c.size}`);
        }
      },
    },
    {
      name: 'HUD 2: Gegenstände mit Namen, Kategorie, Symbol und Stapelgröße; Texte ohne Emoji und Druck',
      run: () => {
        const cats = new Set(spec.categories.map((c) => c.id));
        const shared = new Map(SHARED_ITEMS.map((s) => [s.id, s.name]));
        for (const item of spec.items) {
          if (!item.name.trim()) fail(`${item.id}: Name fehlt`);
          if (!cats.has(item.category)) fail(`${item.id}: Kategorie „${item.category}“ fehlt in categories`);
          if (!item.icon) fail(`${item.id}: Symbol fehlt`);
          if (!Number.isInteger(item.maxStack) || item.maxStack < 1) fail(`${item.id}: maxStack ${item.maxStack}`);
          if (item.use && !spec.actions.some((a) => a.id === item.use)) fail(`${item.id}: Aktion „${item.use}“ fehlt`);
          if (shared.has(item.id) && shared.get(item.id) !== item.name) fail(`${item.id}: gemeinsame Kennung heißt „${shared.get(item.id)}“, nicht „${item.name}“`);
          for (const [k, t] of [['name', item.name], ['plural', item.plural], ['text', item.text]] as const) checkText(`${item.id}.${k}`, t);
        }
        for (const c of spec.categories) checkText(`Kategorie ${c.id}`, c.label);
        for (const c of spec.containers) checkText(`Behälter ${c.id}`, c.label);
        for (const h of spec.hotbars) checkText(`Leiste ${h.id}`, h.label);
        for (const a of spec.actions) {
          checkText(`Aktion ${a.id}`, a.label);
          checkText(`Aktion ${a.id}.verb`, a.verb);
          if (!a.label.trim() || !a.verb.trim()) fail(`Aktion ${a.id}: Name oder Verb fehlt`);
          if (a.verb.length > 12) fail(`Aktion ${a.id}: Verb „${a.verb}“ länger als 12 Zeichen`);
        }
        for (const m of spec.modes) checkText(`Modus ${m.id}`, m.label);
        for (const r of spec.recipes ?? []) checkText(`Rezept ${r.id}`, r.name);
      },
    },
    {
      name: 'HUD 3: Rezepte nennen nur Bekanntes und vermehren nichts aus dem Nichts',
      run: () => {
        const items = new Set(spec.items.map((i) => i.id));
        const recipes = spec.recipes ?? [];
        for (const r of recipes) {
          if (r.needs.length === 0 || r.makes.length === 0) fail(`Rezept ${r.id}: braucht Zutaten und Ergebnis`);
          for (const x of [...r.needs, ...r.makes]) {
            if (!items.has(x.item)) fail(`Rezept ${r.id}: unbekannter Gegenstand ${x.item}`);
            if (!Number.isInteger(x.count) || x.count < 1) fail(`Rezept ${r.id}: Anzahl ${x.count}`);
          }
        }
        // Kreis-Prüfung: Kante Zutat → Ergebnis mit Faktor Ergebnis/Zutat; ein Kreis mit Produkt > 1 vermehrt Dinge
        // (Bellman-Ford über −log, vorsichtig: mehrere Zutaten zählen einzeln, kann also strenger sein als nötig).
        const edges: [string, string, number][] = [];
        for (const r of recipes) for (const n of r.needs) for (const m of r.makes) edges.push([n.item, m.item, -Math.log(m.count / n.count)]);
        const nodes = [...items];
        const dist = new Map(nodes.map((n) => [n, 0]));
        for (let i = 0; i < nodes.length; i += 1) {
          for (const [a, b, w] of edges) if (dist.get(a)! + w < dist.get(b)! - 1e-9) dist.set(b, dist.get(a)! + w);
        }
        for (const [a, b, w] of edges) if (dist.get(a)! + w < dist.get(b)! - 1e-9) fail(`Rezeptkreis über ${a} → ${b} vermehrt Gegenstände`);
      },
    },
    {
      name: 'HUD 4: Leisten mit 1–9 Plätzen, Verweise und Schnellverschieben stimmig',
      run: () => {
        const items = new Set(spec.items.map((i) => i.id));
        const containers = new Map(spec.containers.map((c) => [c.id, c]));
        const actions = new Set(spec.actions.map((a) => a.id));
        for (const h of spec.hotbars) {
          if (h.slots.length < 1 || h.slots.length > MAX_HOTBAR_SLOTS) fail(`Leiste ${h.id}: ${h.slots.length} Plätze`);
          for (const id of h.counts ?? []) if (!containers.has(id)) fail(`Leiste ${h.id}: unbekannter Behälter ${id}`);
          for (const s of h.slots) {
            if (!s) continue;
            if (s.kind === 'item') {
              if (!items.has(s.item)) fail(`Leiste ${h.id}: unbekannter Gegenstand ${s.item}`);
              if (!h.counts || h.counts.length === 0) fail(`Leiste ${h.id}: item-Platz ohne counts`);
            }
            if (s.kind === 'action' && !actions.has(s.action)) fail(`Leiste ${h.id}: unbekannte Aktion ${s.action}`);
            if (s.kind === 'real') {
              const c = containers.get(s.ref.container);
              if (!c) fail(`Leiste ${h.id}: unbekannter Behälter ${s.ref.container}`);
              if (c.form !== 'grid' || !Number.isInteger(s.ref.index) || s.ref.index < 0 || s.ref.index >= c.size) fail(`Leiste ${h.id}: Platz ${s.ref.index} gibt es in ${c.id} nicht`);
            }
          }
        }
        for (const m of spec.modes) {
          if (m.hotbar && !spec.hotbars.some((h) => h.id === m.hotbar)) fail(`Modus ${m.id}: unbekannte Leiste ${m.hotbar}`);
          for (const a of m.touchActions) if (!actions.has(a)) fail(`Modus ${m.id}: unbekannte Aktion ${a}`);
        }
        for (const rule of spec.transfer) {
          if (rule.from !== '*' && !containers.has(rule.from)) fail(`transfer: unbekannter Behälter ${rule.from}`);
          for (const to of rule.to) {
            if (!containers.has(to)) fail(`transfer: unbekannter Behälter ${to}`);
            if (to === rule.from) fail(`transfer: ${to} führt auf sich selbst`);
          }
        }
        for (const b of spec.bindings) if (!actions.has(b.action)) fail(`Bindung ${b.input}: unbekannte Aktion ${b.action}`);
      },
    },
    {
      name: 'HUD 5: jede Aktion auf jedem Gerät erreichbar, zu jedem Kurzbefehl ein sichtbarer Knopf',
      run: () => {
        for (const a of spec.actions) {
          const visible = visiblePlace(spec, a);
          const inHotbar = visible === 'hotbar';
          for (const device of INPUT_DEVICES) {
            // Maus und Tastatur sind am Desktop eine Bedienung (Abschnitt 4.2); mit VR-Händen ersetzt Teleport Springen, Sprinten
            // und den Hecht (am VR-Controller liegt der Hecht seit H3 #1806 auf dem Griff rechts).
            const partners: InputDevice[] = device === 'mouse' || device === 'keyboard' ? ['keyboard', 'mouse'] : [device];
            if (device === 'xr-hand' && (a.worldInput === 'jump' || a.worldInput === 'sprint' || a.worldInput === 'action')) continue;
            const bound = spec.modes.some((m) => partners.some((d) => bindingsFor(spec, m.id, d).some((x) => x.action === a.id)));
            // Das Menü öffnen Esc und Start immer (sie gehören der Plattform).
            const reachable = bound || inHotbar || a.group === 'menu' || (visible !== null && POINTER_DEVICES.includes(device));
            if (!reachable) fail(`Aktion ${a.id} ist auf ${device} nicht erreichbar`);
            if (!hintFor(spec, a.id, device).trim()) fail(`Aktion ${a.id}: kein Hinweis für ${device}`);
          }
          const shortcut = spec.modes.some((m) => bindingsFor(spec, m.id, 'keyboard').some((x) => x.action === a.id));
          // Springen hat seinen festen Daumenknopf (`touch:jump`), Benutzen und Sekundär liegen auf Maus und Daumenknöpfen.
          const fixedTouch = spec.modes.some((m) => bindingsFor(spec, m.id, 'touch').some((x) => x.action === a.id));
          if (shortcut && visible === null && !fixedTouch) fail(`Aktion ${a.id} hat einen Kurzbefehl, aber keinen sichtbaren Knopf`);
        }
      },
    },
    {
      name: 'HUD 6: keine doppelt belegte Eingabe je Modus und Gerät, Plattform-Tasten bleiben frei',
      run: () => {
        for (const b of spec.bindings) if (isReservedInput(b.input)) fail(`Bindung ${b.action}: ${b.input} gehört der Plattform`);
        for (const m of spec.modes) {
          for (const device of INPUT_DEVICES) {
            const seen = new Map<string, string>();
            for (const b of bindingsFor(spec, m.id, device)) {
              const key = `${b.input}|${b.gesture ?? 'press'}`;
              const other = seen.get(key);
              if (other !== undefined && other !== b.action) fail(`Modus ${m.id}, ${device}: ${b.input} ist doppelt belegt (${other}, ${b.action})`);
              seen.set(key, b.action);
            }
          }
        }
      },
    },
    {
      name: 'HUD 7: höchstens drei Daumenknöpfe je Modus, nichts Gefährliches im Daumenbereich',
      run: () => {
        for (const m of spec.modes) {
          if (m.touchActions.length > MAX_TOUCH_ACTIONS) fail(`Modus ${m.id}: ${m.touchActions.length} Daumenknöpfe`);
          for (const id of m.touchActions) if (spec.actions.find((a) => a.id === id)?.danger) fail(`Modus ${m.id}: gefährliche Aktion ${id} im Daumenbereich`);
        }
      },
    },
    {
      name: 'HUD 8: Aufstellungen ohne Überlappung, im Sicherheitsrand, Ziele ab 44 px, Daumenzonen (Handy hoch und quer, Desktop, Fernseher; 100 % und 200 % Schrift; klein, mittel, groß; Linkshänder); VR-Tafeln in Reichweite, groß genug, mit Auslösegeste',
      run: () => {
        for (const layout of spec.layouts ?? []) for (const problem of layoutShapeProblems(layout)) fail(problem);
        // VR-Tafeln (H3 #1806): Abstände, Winkelgrößen, Auslösegeste, Zeichenaufrufe je Auge – Ego/Verfolger und Diorama.
        for (const view of ['ego', 'diorama'] as const) {
          const problems = xrPanelProblems(spec, view);
          if (problems.length > 0) fail(problems[0]!);
        }
        const wanted = spec.widgets.filter((w) => !TOUCH_RESERVED.includes(w));
        const slots = Math.max(1, ...spec.hotbars.map((h) => h.slots.length));
        const touchButtons = Math.max(1, ...spec.modes.map((m) => m.touchActions.length));
        const thumbs = spec.widgets.includes('touchActions') || spec.widgets.includes('touchMove');
        for (const probe of LAYOUT_PROBES) {
          for (const fontScale of probe.fonts ?? [1, 2]) {
            for (const prefs of HUD_PREF_VARIANTS) {
              const result = placeWidgets(layoutFor(spec, probe.form), probe.width, probe.height, probe.safe, fontScale, {
                widgets: spec.widgets,
                hotbarSlots: slots,
                touch: probe.touch,
                prefs,
                touchButtons,
                lookStick: spec.widgets.includes('touchLook'),
              });
              const problems = layoutProblems(result, probe.width, probe.height, probe.safe, wanted);
              if (probe.touch && thumbs) problems.push(...thumbProblems(result, probe.width, probe.height, probe.safe, touchButtons));
              if (problems.length > 0) fail(`${problems[0]} (Schrift ${fontScale * 100} %, Größe ${prefs.size}${prefs.leftHanded ? ', Linkshänder' : ''})`);
            }
          }
        }
      },
    },
    {
      name: 'HUD 9: Erhaltung, Ablehnung ohne Wirkung und Gleichstand bei Gast und Raumleitung',
      run: () => {
        if (spec.containers.length === 0) return;
        const rng = Rng.fromSeed(seed, 'hud');
        const items = spec.items.map((i) => i.id);
        let containers: Containers = initialContainers(spec);
        const envelopes: IntentEnvelope[] = [];
        for (let step = 0; step < steps; step += 1) {
          const intent = randomIntent(rng, spec, containers);
          const envelope: IntentEnvelope = { seq: step + 1, by: 'p0', base: baseOf(containers), intent };
          envelopes.push(envelope);
          const before = JSON.stringify(containers);
          const sums = totals(containers, items);
          const result = applyIntent(containers, spec.items, spec, envelope);
          if (!result.ok) {
            if (JSON.stringify(containers) !== before) fail(`Schritt ${step}: Ablehnung ${result.reason} hat den Zustand verändert`);
            continue;
          }
          const delta = expectedDelta(spec, intent, result.events);
          const after = totals(result.containers, items);
          for (const item of items) {
            if (after[item] !== sums[item]! + (delta[item] ?? 0)) fail(`Schritt ${step} (${intent.type}): ${item} ${sums[item]} → ${after[item]}, erwartet ${sums[item]! + (delta[item] ?? 0)}`);
          }
          checkShape(spec, result.containers, step);
          containers = result.containers;
        }
        // Gleichstand: Raumleitung bekommt jeden Umschlag, der Gast zusätzlich doppelte; beide enden gleich.
        let host = createIntentSession(initialContainers(spec));
        let guest = createIntentSession(initialContainers(spec));
        for (const env of envelopes) {
          host = applyEnvelope(host, spec.items, spec, env).session;
          guest = applyEnvelope(guest, spec.items, spec, env).session;
          const again = applyEnvelope(guest, spec.items, spec, env);
          if (again.result.ok || again.session.containers !== guest.containers) fail(`Umschlag ${env.seq} wirkte doppelt`);
        }
        if (JSON.stringify(host.containers) !== JSON.stringify(guest.containers)) fail('Gast und Raumleitung sind auseinandergelaufen');
        if (JSON.stringify(host.containers) !== JSON.stringify(containers)) fail('Sitzung und Einzelanwendung sind auseinandergelaufen');
      },
    },
    {
      name: 'HUD 10: Vorleser-Text je Platz nicht leer und je Leiste eindeutig',
      run: () => {
        const containers = initialContainers(spec);
        for (const h of spec.hotbars) {
          const speech = resolveHotbar(h, containers, spec.items, spec.actions).map((s) => s.speech);
          if (speech.some((s) => !s.trim())) fail(`Leiste ${h.id}: leerer Vorleser-Text`);
          if (new Set(speech).size !== speech.length) fail(`Leiste ${h.id}: Vorleser-Texte doppelt`);
          for (const s of speech) checkText(`Leiste ${h.id}`, s);
        }
      },
    },
  ];
}
