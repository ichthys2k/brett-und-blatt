import { Rng } from '@brett-und-blatt/engine';
import { INPUT_DEVICES, MAX_HOTBAR_SLOTS, MAX_TOUCH_ACTIONS, bindingsFor, hintFor, PAD_EXCEPTIONS, isReservedInput, padCoreProblems, padKeyRows, resolveHotbar, type ActionDef, type InputDevice, type PadException } from './actions';
import { countOf, createContainer } from './containers';
import { applyEnvelope, applyIntent, baseOf, createIntentSession, runCraftQueue, type HudIntent, type IntentEnvelope } from './intents';
import { MAX_CARD_COMMANDS } from './layout';
import { MAX_CONTROL_GROUPS } from './select';
import { deckProblems } from './deck';
import { hotgridSlot } from './hotgrid';
import { MAX_RECIPE_SECONDS, createCraftQueue, recipeSeconds, type CraftQueue } from './recipes';
import { createSharedClient, createSharedState, hostContainerIds, hostReceive, predictShared, preparePeerIntent, receiveGive, receiveShared, submitShared, type SharedClient } from './shared';
import { CONTAINER_ID_PATTERN, ID_PATTERN, POUCH_MAX, stackLimit, defOf, type Container, type ContainerId, type Containers, type ItemId } from './items';
import type { HudSpec } from './layout';
import { SHARED_ITEMS } from './pass';
import { LAYOUT_PROBES, TOUCH_RESERVED, layoutFor, layoutProblems, layoutShapeProblems, placeWidgets, thumbProblems } from './place';
import { HUD_PREF_VARIANTS } from './prefs';
import { xrPanelProblems } from './panels';
import { worldMenuProblems } from './worldMenu';

/*
 * Vertragsprüfung je Welt (Abschnitt 2.8): `for (const check of hudContractChecks(hudSpec)) it(check.name, check.run)`.
 * Punkte 1–10; Punkt 8 prüft die Bildschirm-Aufstellungen (H1) mit allen Größen, Linkshänder und Daumenzonen (H2);
 * den VR-Teil (Tafeln, Winkelgrößen, Auslösegeste, Zeichenaufrufe) H3.
 */

/** Wörter, die Druck machen (gleiche Liste wie `PRESSURE_WORDS` in `packages/quests`, der Test hält beide gleich). */
export const HUD_PRESSURE_WORDS = ['nur noch', 'verlierst', 'verpasst', 'letzte chance', 'beeil', 'verfällt', 'verfaellt', 'countdown', 'zeit läuft', 'tickt', 'abgelaufen', 'game over', 'versagt'] as const;

/**
 * Wörter, die Gewalt meinen (Leitplanke 5, H5 #1808): „Strategie“ heißt hier Helfer schicken (sammeln, bringen, hingehen),
 * „Zielspiel“ Wasserspritze und Farbkleckse; HUD-Texte nennen weder Kampf noch Waffen.
 */
export const HUD_VIOLENCE_WORDS = ['töte', 'töten', 'waffe', 'schieß', 'schiess', 'erschie', 'munition', 'kampf', 'kämpf', 'angriff', 'angreif', 'blut', 'feind', 'zerstör'] as const;

const EMOJI = /\p{Extended_Pictographic}/u;

export interface HudCheckOptions {
  /** Erwartete Welt-id (Ordnername); fehlt sie, wird nur das Muster geprüft. */
  world?: string;
  /** Startwert der Zufallsfolge für Punkt 9. */
  seed?: string;
  /** Anzahl zufälliger Zugvorschläge (Standard 500). */
  steps?: number;
  /** Zusätzliche Abweichungen von der Controller-Grundbelegung (Punkt 12), z. B. für Genre-Profile der Tests; Welten tragen sie in `PAD_EXCEPTIONS` ein. */
  padExceptions?: readonly PadException[];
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
  const violent = HUD_VIOLENCE_WORDS.filter((w) => t.includes(w));
  if (violent.length > 0) fail(`${where}: Gewaltwort ${violent.join(', ')} in „${text}“ (Leitplanke 5)`);
}

/** Aktion sichtbar auf dem Bildschirm (Leistenplatz, Daumenknopf, Beutel-/Modus-/Menü-/Radialknopf, Befehlskarte, Knopf im Ereignisband)? */
function visiblePlace(spec: HudSpec, action: ActionDef): string | null {
  if (spec.hotbars.some((h) => h.slots.some((s) => s?.kind === 'action' && s.action === action.id))) return 'hotbar';
  if (spec.modes.some((m) => m.touchActions.includes(action.id))) return 'touchActions';
  if (action.id === 'bag' && spec.widgets.includes('bagButton')) return 'bagButton';
  if (action.id === 'mode' && spec.widgets.includes('modeButton')) return 'modeButton';
  if (action.id === 'radial' && spec.widgets.includes('radialButton')) return 'radialButton';
  // Antippen der Minikarte öffnet die große Karte (H5 #1808).
  if (action.id === 'map' && spec.widgets.includes('minimap')) return 'minimap';
  if (action.prompt && spec.widgets.includes('feed')) return 'feed';
  if (action.group === 'menu' && spec.widgets.includes('menuButton')) return 'menuButton';
  if (spec.widgets.includes('commandCard')) {
    // Mit Befehlskarten (H4) zählt nur, was auf einer Seite steht; ohne sie wie bisher die Gruppen Befehl und Bauen.
    if (spec.commandCards?.length) {
      if (spec.commandCards.some((card) => card.pages.some((page) => page.commands.includes(action.id)))) return 'commandCard';
    } else if (action.group === 'command' || action.group === 'build') return 'commandCard';
  }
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

/** Zufälliger Zugvorschlag über die Behälter, Gegenstände und Rezepte der Welt (mit Abbrechen von Aufträgen, H4). */
function randomIntent(rng: Rng, spec: HudSpec, containers: Containers, queue?: CraftQueue): HudIntent {
  const ids = Object.keys(containers);
  const items = spec.items.map((i) => i.id);
  const slotOf = (id: ContainerId) => ({ container: id, index: rng.int(Math.max(1, containers[id]!.slots.length + 1)) });
  const someCount = () => (rng.chance(0.3) ? undefined : 1 + rng.int(rng.chance(0.2) ? 200 : 12));
  switch (rng.int(10)) {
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
    case 8:
      if (queue && queue.next > 1) return { type: 'cancelCraft', job: 1 + rng.int(queue.next) };
      return { type: 'sort', container: rng.pick(ids) };
    default:
      return { type: 'grant', to: [rng.pick(ids)], stacks: [{ item: rng.pick(items), count: 1 + rng.int(rng.chance(0.1) ? POUCH_MAX : 30) }], reason: 'probe' };
  }
}

type Delta = Record<ItemId, number>;

function addDelta(delta: Delta, item: ItemId, n: number): void {
  delta[item] = (delta[item] ?? 0) + n;
}

/** Erwartete Änderung der Summen je Art durch einen angenommenen Vorschlag. */
function expectedDelta(spec: HudSpec, intent: HudIntent, events: readonly { kind: string; item?: string; count?: number }[], queue: CraftQueue): Delta {
  const delta: Delta = {};
  if (intent.type === 'craft') {
    const r = spec.recipes!.find((x) => x.id === intent.recipe)!;
    for (const n of r.needs) addDelta(delta, n.item, -n.count * intent.times);
    // Mit Herstellungszeit kommt das Ergebnis erst über die Warteschlange.
    if (recipeSeconds(r) === 0) for (const m of r.makes) addDelta(delta, m.item, m.count * intent.times);
  } else if (intent.type === 'cancelCraft') {
    const job = queue.jobs.find((j) => j.id === intent.job)!;
    const r = spec.recipes!.find((x) => x.id === job.recipe)!;
    for (const n of r.needs) addDelta(delta, n.item, n.count * job.times);
  } else if (intent.type === 'grant') for (const st of intent.stacks) addDelta(delta, st.item, st.count);
  else if (intent.type === 'consume') addDelta(delta, intent.item, -intent.count);
  else if (intent.type === 'drop') for (const e of events) if (e.kind === 'dropped') addDelta(delta, e.item!, -e.count!);
  return delta;
}

/** Schritt der Folge für den Gleichstand: ein Umschlag oder ein Lauf der Warteschlange. */
type Step = { env: IntentEnvelope } | { run: number };

/** Zwei Gäste und eine Raumleitung über geteilte Behälter (H4): zufällige Vorschläge, verzögerte Zustellung, Gleichstand am Ende. */
function sharedConvergence(spec: HudSpec, seed: string, steps: number): void {
  const shared = hostContainerIds(spec);
  if (shared.length === 0) return;
  const rng = Rng.fromSeed(seed, 'geteilt');
  const items = spec.items.map((i) => i.id);
  const all = initialContainers(spec);
  const hostOnly: Record<ContainerId, Container> = {};
  for (const id of shared) hostOnly[id] = all[id]!;
  const localIds = Object.keys(all).filter((id) => !shared.includes(id));
  // Jeder Gast startet mit einem kleinen Vorrat in seinen eigenen Behältern.
  const guests = ['g1', 'g2'].map((me) => {
    let local: Containers = {};
    for (const id of localIds) local = { ...local, [id]: all[id]! };
    for (const item of items.slice(0, 4)) local = receiveGive(local, spec.items, localIds, [{ item, count: 5 + rng.int(20) }]).local;
    return { me, local, client: createSharedClient(createSharedState(hostOnly)) as SharedClient, inbox: [] as unknown[] };
  });
  let host = createSharedState(hostOnly);
  const toHost: { from: string; msg: unknown }[] = [];
  const sum = (): Record<ItemId, number> => {
    const lists: Container[] = [...Object.values(host.containers), ...guests.flatMap((g) => Object.values(g.local))];
    const out: Record<ItemId, number> = {};
    for (const item of items) out[item] = countOf(lists, item);
    return out;
  };
  const before = sum();
  const deliverHost = () => {
    const next = toHost.shift();
    if (!next) return;
    const r = hostReceive(host, spec.items, spec, next.from, next.msg);
    host = r.state;
    if (r.sync) for (const g of guests) g.inbox.push(r.sync);
  };
  const deliverGuest = (g: (typeof guests)[number]) => {
    const sync = g.inbox.shift();
    if (!sync) return;
    const r = receiveShared(g.client, sync as Parameters<typeof receiveShared>[1], g.me);
    g.client = r.client;
    for (const ack of r.acks) {
      const back = receiveGive(g.local, spec.items, localIds, ack.give);
      if (back.rest.length > 0) fail(`Gast ${g.me}: Rückgabe passt nicht (${JSON.stringify(back.rest)})`);
      g.local = back.local;
    }
  };
  for (let step = 0; step < steps; step += 1) {
    const g = guests[rng.int(guests.length)]!;
    const view: Containers = { ...g.local, ...predictShared(g.client, spec.items, spec).containers };
    const intent = randomIntent(rng, spec, view);
    // Herstellen verändert die Summen absichtlich (eigene Prüfung oben); hier zählt nur Umschlagen.
    if (intent.type !== 'consume' && intent.type !== 'grant' && intent.type !== 'cancelCraft' && intent.type !== 'craft') {
      const prepared = preparePeerIntent(intent, g.local, spec.items, spec);
      if ('intent' in prepared) {
        const sent = submitShared(g.client, spec.items, spec, g.me, prepared.intent, prepared.carry, step);
        if ('msg' in sent) {
          g.client = sent.client;
          g.local = prepared.local;
          toHost.push({ from: g.me, msg: JSON.parse(JSON.stringify(sent.msg)) });
          // Manchmal kommt ein Umschlag doppelt an (Wiederholung).
          if (rng.chance(0.1)) toHost.push({ from: g.me, msg: JSON.parse(JSON.stringify(sent.msg)) });
        }
      }
    }
    // Verzögerte Zustellung in zufälliger Reihenfolge (je Weg geordnet).
    for (let k = rng.int(3); k > 0; k -= 1) {
      if (rng.chance(0.5)) deliverHost();
      else deliverGuest(rng.pick(guests));
    }
  }
  while (toHost.length > 0 || guests.some((g) => g.inbox.length > 0)) {
    deliverHost();
    for (const g of guests) while (g.inbox.length > 0) deliverGuest(g);
  }
  const hostJson = JSON.stringify(host.containers);
  for (const g of guests) {
    if (g.client.pending.length > 0) fail(`Gast ${g.me}: ${g.client.pending.length} Umschläge ohne Bescheid`);
    if (JSON.stringify(predictShared(g.client, spec.items, spec).containers) !== hostJson) fail(`Gast ${g.me} und Raumleitung sind auseinandergelaufen`);
  }
  const after = sum();
  for (const item of items) if (after[item] !== before[item]) fail(`Geteilte Behälter: ${item} ${before[item]} → ${after[item]} (etwas ging verloren oder entstand doppelt)`);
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
        unique('Stationen', (spec.stations ?? []).map((c) => c.id), ID_PATTERN);
        unique('Befehlskarten', (spec.commandCards ?? []).map((c) => c.id), ID_PATTERN);
        for (const card of spec.commandCards ?? []) unique(`Seiten der Befehlskarte ${card.id}`, card.pages.map((p) => p.id), ID_PATTERN);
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
        for (const st of spec.stations ?? []) checkText(`Station ${st.id}`, st.label);
        if (spec.selection) {
          checkText('Auswahl', spec.selection.label);
          checkText('Auswahl.unit', spec.selection.unit);
        }
        for (const card of spec.commandCards ?? []) {
          checkText(`Befehlskarte ${card.id}`, card.label);
          for (const page of card.pages) checkText(`Seite ${card.id}/${page.id}`, page.label);
        }
      },
    },
    {
      name: 'HUD 3: Rezepte nennen nur Bekanntes (Gegenstände, Stationen), haben gültige Zeiten und vermehren nichts aus dem Nichts',
      run: () => {
        const items = new Set(spec.items.map((i) => i.id));
        const recipes = spec.recipes ?? [];
        const stations = new Set((spec.stations ?? []).map((st) => st.id));
        for (const r of recipes) {
          if (r.needs.length === 0 || r.makes.length === 0) fail(`Rezept ${r.id}: braucht Zutaten und Ergebnis`);
          if (r.station !== undefined && !stations.has(r.station)) fail(`Rezept ${r.id}: Station „${r.station}“ fehlt in stations`);
          if (r.seconds !== undefined && !(typeof r.seconds === 'number' && Number.isFinite(r.seconds) && r.seconds >= 0 && r.seconds <= MAX_RECIPE_SECONDS)) fail(`Rezept ${r.id}: Zeit ${r.seconds} s`);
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
        // Befehlskarten (H4): je Seite 1–9 bekannte Befehle, keiner doppelt auf einer Seite; Modi nennen nur vorhandene Karten.
        const cards = new Set((spec.commandCards ?? []).map((c) => c.id));
        for (const card of spec.commandCards ?? []) {
          if (card.pages.length === 0) fail(`Befehlskarte ${card.id}: keine Seite`);
          for (const page of card.pages) {
            if (page.commands.length < 1 || page.commands.length > MAX_CARD_COMMANDS) fail(`Befehlskarte ${card.id}/${page.id}: ${page.commands.length} Befehle`);
            if (new Set(page.commands).size !== page.commands.length) fail(`Befehlskarte ${card.id}/${page.id}: Befehl doppelt`);
            for (const a of page.commands) if (!actions.has(a)) fail(`Befehlskarte ${card.id}/${page.id}: unbekannte Aktion ${a}`);
          }
        }
        for (const m of spec.modes) if (m.commandCard && !cards.has(m.commandCard)) fail(`Modus ${m.id}: unbekannte Befehlskarte ${m.commandCard}`);
        if ((spec.commandCards?.length ?? 0) > 0 && !spec.widgets.includes('commandCard')) fail('Befehlskarten ohne Baustein commandCard');
        if (spec.statusBars !== undefined && !(Number.isInteger(spec.statusBars) && spec.statusBars >= 1 && spec.statusBars <= 3)) fail(`statusBars: ${spec.statusBars} (1–3)`);
        // Auswahl (H5 #1808): nur mit Baustein, 0–9 Kontrollgruppen, Kreis mit gültigem Halbmesser, bekannte Modi.
        const sel = spec.selection;
        if (spec.widgets.includes('selection') && !sel) fail('Baustein selection ohne HudSpec.selection');
        if (sel) {
          if (!spec.widgets.includes('selection')) fail('HudSpec.selection ohne Baustein selection');
          if (!Number.isInteger(sel.groups) || sel.groups < 0 || sel.groups > MAX_CONTROL_GROUPS) fail(`Auswahl: ${sel.groups} Kontrollgruppen`);
          if (!(Number.isFinite(sel.circleRadius) && sel.circleRadius > 0 && sel.circleRadius <= 50)) fail(`Auswahl: Kreis-Halbmesser ${sel.circleRadius}`);
          if (!sel.label.trim() || !sel.unit.trim()) fail('Auswahl: Name oder Einheit fehlt');
          for (const id of sel.modes ?? []) if (!spec.modes.some((m) => m.id === id)) fail(`Auswahl: unbekannter Modus ${id}`);
        }
      },
    },
    {
      name: 'HUD 5: jede Aktion auf jedem Gerät erreichbar, zu jedem Kurzbefehl ein sichtbarer Knopf',
      run: () => {
        for (const a of spec.actions) {
          const visible = visiblePlace(spec, a);
          // Leistenplätze und Befehlskarte (Ziffern 1–9, am Controller LB/RB und Auslösen) zählen auf jedem Gerät.
          const inHotbar = visible === 'hotbar' || visible === 'commandCard';
          for (const device of INPUT_DEVICES) {
            // Maus und Tastatur sind am Desktop eine Bedienung (Abschnitt 4.2); mit VR-Händen ersetzt Teleport Springen, Sprinten
            // und den Hecht (am VR-Controller liegt der Hecht seit H3 #1806 auf dem Griff rechts).
            const partners: InputDevice[] = device === 'mouse' || device === 'keyboard' ? ['keyboard', 'mouse'] : [device];
            if (device === 'xr-hand' && (a.worldInput === 'jump' || a.worldInput === 'sprint' || a.worldInput === 'action')) continue;
            const bound = spec.modes.some((m) => partners.some((d) => bindingsFor(spec, m.id, d).some((x) => x.action === a.id)));
            // Das Menü öffnen Esc und Start immer (sie gehören der Plattform).
            // Anlässe im Ereignisband (Tür, Hinsetzen, Tischspiel …) erreicht der Controller über die Kontexttaste „Benutzen“ (LT, #1964).
            const viaContext = a.prompt === true && a.id !== 'benutzen' && spec.modes.some((m) => bindingsFor(spec, m.id, device).some((x) => x.action === 'benutzen'));
            const reachable = bound || inHotbar || viaContext || a.group === 'menu' || (visible !== null && POINTER_DEVICES.includes(device));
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
        // Kontrollgruppen (H5) belegen die Ziffern 1 … groups in ihren Modi: dort keine Leiste und keine Ziffer-Bindung.
        const sel = spec.selection;
        if (sel && sel.groups > 0) {
          for (const m of spec.modes) {
            if (sel.modes && !sel.modes.includes(m.id)) continue;
            if (m.hotbar) fail(`Modus ${m.id}: Leiste und Kontrollgruppen teilen sich die Ziffern`);
            for (const b of bindingsFor(spec, m.id, 'keyboard')) {
              const digit = /^key:Digit([1-9])$/.exec(b.input);
              if (digit && Number(digit[1]) <= sel.groups) fail(`Modus ${m.id}: ${b.input} gehört der Kontrollgruppe ${digit[1]}`);
            }
          }
        }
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
        const wanted = spec.widgets.filter((w) => !TOUCH_RESERVED.includes(w) && !(spec.softWidgets ?? []).includes(w));
        const slots = Math.max(1, ...spec.hotbars.map((h) => h.slots.length));
        const touchButtons = Math.max(1, ...spec.modes.map((m) => m.touchActions.length));
        const thumbs = spec.widgets.includes('touchActions') || spec.widgets.includes('touchMove');
        const pages = (spec.commandCards ?? []).flatMap((c) => c.pages);
        const commandSlots = Math.max(1, ...pages.map((p) => p.commands.length));
        const commandPages = Math.max(1, ...(spec.commandCards ?? []).map((c) => c.pages.length));
        for (const probe of LAYOUT_PROBES) {
          for (const fontScale of probe.fonts ?? [1, 2]) {
            for (const prefs of HUD_PREF_VARIANTS) {
              const result = placeWidgets(layoutFor(spec, probe.form), probe.width, probe.height, probe.safe, fontScale, {
                widgets: spec.widgets,
                hotbarSlots: slots,
                hotbarWrap: spec.hotbars.some((h) => h.wrap),
                touch: probe.touch,
                prefs,
                touchButtons,
                lookStick: spec.widgets.includes('touchLook'),
                commandSlots,
                commandPages,
                statusBars: spec.statusBars ?? 1,
                ...(spec.minimapCaption ? { minimapCaption: spec.minimapCaption } : {}),
              });
              // Auf der niedrigen Bühne (844 × 300) dürfen das Leuteband und die Laufleiste fehlen: HudRoot legt sie dann über die Zonen (G1 #1966, G3 #1968).
              // Die Infokarte (G4 #1969) ist eine Zusatzanzeige: auf dem Handy quer, der kleinsten Bühne (360 × 640) und bei 200 % Schrift darf sie fehlen, `HudRoot` legt sie dann tief über die Zonen.
              const tight = probe.form === 'phone-landscape' || (probe.width <= 360 && probe.height <= 640) || fontScale >= 2;
              const problems = layoutProblems(result, probe.width, probe.height, probe.safe, probe.height <= 300 ? wanted.filter((w) => w !== 'people' && w !== 'run' && w !== 'info') : tight ? wanted.filter((w) => w !== 'info') : wanted);
              if (probe.touch && thumbs) problems.push(...thumbProblems(result, probe.width, probe.height, probe.safe, touchButtons));
              if (problems.length > 0) fail(`${problems[0]} (Schrift ${fontScale * 100} %, Größe ${prefs.size}${prefs.leftHanded ? ', Linkshänder' : ''})`);
            }
          }
        }
      },
    },
    {
      name: 'HUD 9: Erhaltung, Ablehnung ohne Wirkung, Warteschlange und Gleichstand bei Gast und Raumleitung (auch über geteilte Behälter)',
      run: () => {
        if (spec.containers.length === 0) return;
        const rng = Rng.fromSeed(seed, 'hud');
        const items = spec.items.map((i) => i.id);
        let containers: Containers = initialContainers(spec);
        let queue: CraftQueue = createCraftQueue();
        const seq: Step[] = [];
        const check = (step: number, what: string, sums: Record<ItemId, number>, next: Containers, delta: Delta) => {
          const after = totals(next, items);
          for (const item of items) {
            if (after[item] !== sums[item]! + (delta[item] ?? 0)) fail(`Schritt ${step} (${what}): ${item} ${sums[item]} → ${after[item]}, erwartet ${sums[item]! + (delta[item] ?? 0)}`);
          }
          checkShape(spec, next, step);
        };
        for (let step = 0; step < steps; step += 1) {
          const intent = randomIntent(rng, spec, containers, queue);
          const envelope: IntentEnvelope = { seq: step + 1, by: 'p0', base: baseOf(containers), intent };
          seq.push({ env: envelope });
          const before = JSON.stringify(containers);
          const sums = totals(containers, items);
          const result = applyIntent(containers, spec.items, spec, envelope, { queue });
          if (!result.ok) {
            if (JSON.stringify(containers) !== before) fail(`Schritt ${step}: Ablehnung ${result.reason} hat den Zustand verändert`);
          } else {
            check(step, intent.type, sums, result.containers, expectedDelta(spec, intent, result.events, queue));
            containers = result.containers;
            if (result.queue) queue = result.queue;
          }
          // Warteschlange läuft (H4): fertige Aufträge legen genau ihr Ergebnis ab, volle Behälter halten den Auftrag zurück.
          if (queue.jobs.length > 0 && rng.chance(0.3)) {
            const dt = rng.int(40) / 10;
            seq.push({ run: dt });
            const sumsRun = totals(containers, items);
            const run = runCraftQueue(containers, spec.items, spec, queue, dt);
            const left = new Set(run.queue.jobs.map((j) => j.id));
            const delta: Delta = {};
            for (const job of queue.jobs) {
              if (left.has(job.id)) continue;
              const r = spec.recipes!.find((x) => x.id === job.recipe)!;
              for (const m of r.makes) addDelta(delta, m.item, m.count * job.times);
            }
            check(step, 'Warteschlange', sumsRun, run.containers, delta);
            containers = run.containers;
            queue = run.queue;
          }
        }
        // Gleichstand: Raumleitung bekommt jeden Umschlag, der Gast zusätzlich doppelte; beide enden gleich.
        let host = createIntentSession(initialContainers(spec), createCraftQueue());
        let guest = createIntentSession(initialContainers(spec), createCraftQueue());
        for (const st of seq) {
          if ('run' in st) {
            for (const side of [host, guest]) {
              const run = runCraftQueue(side.containers, spec.items, spec, side.queue!, st.run);
              side.containers = run.containers;
              side.queue = run.queue;
            }
            continue;
          }
          const env = st.env;
          host = applyEnvelope(host, spec.items, spec, env).session;
          guest = applyEnvelope(guest, spec.items, spec, env).session;
          const again = applyEnvelope(guest, spec.items, spec, env);
          if (again.result.ok || again.session.containers !== guest.containers) fail(`Umschlag ${env.seq} wirkte doppelt`);
        }
        if (JSON.stringify(host.containers) !== JSON.stringify(guest.containers)) fail('Gast und Raumleitung sind auseinandergelaufen');
        if (JSON.stringify(host.containers) !== JSON.stringify(containers)) fail('Sitzung und Einzelanwendung sind auseinandergelaufen');
        if (JSON.stringify(host.queue) !== JSON.stringify(queue)) fail('Warteschlangen sind auseinandergelaufen');
        // Geteilte Behälter (`authority: 'host'`, H4): zwei Gäste, Vorhersage, Rücknahme und Gleichstand.
        sharedConvergence(spec, seed, Math.min(steps, 400));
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
    {
      name: 'HUD 11: Weltmenü mit Zurück und Wahl der Knöpfe; Menüknopf oben links, Leuteband oben rechts (G1), Ortsanzeige unter dem Menüknopf (G2), Laufleiste am oberen Rand und Ergebniskarte in der Mitte (G3)',
      run: () => {
        const hasButton = spec.widgets.includes('menuButton');
        if (spec.menu && !hasButton) fail('HudSpec.menu ohne Baustein menuButton');
        if (hasButton) for (const problem of worldMenuProblems(spec.menu)) fail(problem);
        if (spec.widgets.includes('result') && !spec.widgets.includes('run')) fail('Ergebniskarte (result) braucht die Laufleiste (run): keine Ergebnisse ohne Lauf (G3)');
        if (spec.widgets.includes('world') && !hasButton) fail('Ortsanzeige (world) braucht den Menüknopf (menuButton) darüber');
        for (const form of ['phone-portrait', 'phone-landscape', 'desktop', 'tv'] as const) {
          const layout = layoutFor(spec, form);
          const first = (widget: 'menuButton' | 'people' | 'world' | 'run' | 'result') => layout.places.find((p) => p.widget === widget && !p.hidden);
          const menu = first('menuButton');
          if (hasButton && menu && menu.anchor !== 'top-left') fail(`${form}: Weltmenü-Knopf liegt nicht oben links (${menu.anchor})`);
          const people = first('people');
          if (spec.widgets.includes('people') && people && people.anchor !== 'top-right') fail(`${form}: Leuteband liegt nicht oben rechts (${people.anchor})`);
          const run = first('run');
          if (spec.widgets.includes('run') && run && !run.anchor.startsWith('top')) fail(`${form}: Laufleiste liegt nicht am oberen Rand (${run.anchor})`);
          const result = first('result');
          if (spec.widgets.includes('result') && result && result.anchor !== 'center') fail(`${form}: Ergebniskarte liegt nicht in der Mitte (${result.anchor})`);
          const world = first('world');
          if (spec.widgets.includes('world') && world && world.anchor !== 'top-left') fail(`${form}: Ortsanzeige liegt nicht oben links (${world.anchor})`);
        }
      },
    },
    {
      name: 'HUD 12: einheitliche Controller-Belegung – A, B, Y, Select, Steuerkreuz runter bedeuten in jeder Welt dasselbe (Ausnahmen nur in eigenen Modi, mit Begründung)',
      run: () => {
        for (const problem of padCoreProblems(spec, [...PAD_EXCEPTIONS, ...(options.padExceptions ?? [])])) fail(problem);
        // Select öffnet die Karte überall, wo es eine Minikarte gibt; LT ist die Kontexttaste, wo die Welt „Benutzen“ führt.
        if (spec.widgets.includes('minimap')) {
          if (!spec.actions.some((a) => a.id === 'map')) fail('Minikarte ohne Aktion „map“ (Select öffnet die Karte)');
          else if (!spec.modes.some((m) => bindingsFor(spec, m.id, 'gamepad').some((x) => x.action === 'map' && x.input === 'pad:select'))) fail('Select öffnet die Karte in keinem Modus');
        }
        if (spec.actions.some((a) => a.id === 'benutzen') && !spec.modes.some((m) => bindingsFor(spec, m.id, 'gamepad').some((x) => x.action === 'benutzen' && x.input === 'pad:lt'))) fail('LT ist in keinem Modus „Benutzen“');
        for (const m of spec.modes) if (padKeyRows(spec, m.id).length < 6) fail(`Modus ${m.id}: Seite „Tasten“ ist fast leer`);
      },
    },
    {
      name: 'HUD 13: Fußleiste – höchstens neun Plätze je Modus, Name und Grund bei gesperrten Befehlen, keine Gewaltwörter, Raster-Tasten nicht anderweitig belegt',
      run: () => {
        if (!spec.deck) return;
        for (const problem of deckProblems(spec.deck, HUD_VIOLENCE_WORDS)) fail(problem);
        // Die Raster-Tasten gehören der Fußleiste: Eine Belegung derselben Taste in einem Modus der Fußleiste wäre doppelt.
        const modeIds = new Set(spec.deck.modes.map((m) => m.id));
        for (const b of spec.bindings) {
          if (b.input && /^key:/i.test(b.input)) {
            const code = b.input.replace(/^key:/i, '');
            if (hotgridSlot(code) !== null && (!b.modes || b.modes.some((id) => modeIds.has(id)))) fail(`Taste ${code} gehört dem Raster der Fußleiste, belegt aber „${b.action}“`);
          }
        }
      },
    },
  ];
}
