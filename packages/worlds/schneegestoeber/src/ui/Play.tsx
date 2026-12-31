import { FIGURE_COLORS, FIGURE_SKIN, type FigureSpec } from '@brett-und-blatt/engine';
import {
  EventFeed, Hotbar, HudActionButton, HudRoot, KeyLegend, PeopleBand, RadialMenu, ResultCard, TouchCluster, WorldMenu, useEventFeed, useHudKeys, useHudPad, useInputDevice,
  type HudPlacement, type PeopleBandProps, type WorldMenuItem, type WorldMenuSection,
} from '@brett-und-blatt/hud';
import { KEY_LEGEND_MAX, createContainer, legendEntries, resolveHotbar, type ActionDef, type ActionId } from '@brett-und-blatt/hud/light';
import { KnsButton, KnsDialog, type SoundName } from '@brett-und-blatt/ui';
import { WorldTouchControls, WorldVrButton, exitWorldVr, useVrLocomotionSettings, useWorldVrPresenting, useWorldVrSupported, type WorldVrStore } from '@brett-und-blatt/welt3d';
import { vrArmLook, vrLocomotionToggles } from '@brett-und-blatt/welt3d/light';
import { immersionMenuItems, useVollbildMaus } from '@brett-und-blatt/welt3d/immersion';
import { useGrafikMenue } from '@brett-und-blatt/welt3d/grafik';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from 'react';

import type { ArenaBoardRow } from '../arena';
import { HUD_ACTIONS, ITEM_COLORS, SNOW_HUD } from '../hud';
import { ITEMS, RARITY_NAMES } from '../items';
import type { MapSpec } from '../map';
import type { RosterEntry } from '../net';
import { SLEDS } from '../schlitten';
import { VB_BALLS, VORRAT_BALLS, isOuter, isSeries } from '../modi';
import * as T from '../tuning';
import { PHRASES, type Figure } from '../types';
import type { SquadView } from '../view';
import { ROUND_SOUNDS } from './ambience';
import type { Controller } from './controller';
import { BigMap } from './BigMap';
import { MapCanvas } from './MapCanvas';
import { ringOf } from './progress';
import type { SnowXrHud } from './Brille';
import { Scene, loadBrille } from './Scene';
import type { ClientStore } from './store';

/* Laufende Runde: Szene, HUD als Daten (`SNOW_HUD`), Fenster (Karte, Beutel, Sätze) und Ergebniskarte. */

const STATE_TEXT: Record<Figure['state'], string> = { ship: 'an Bord', gliding: 'im Gleitflug', up: 'unterwegs', snowed: 'eingeschneit', out: 'ausgeschieden' };
const clock = (s: number): string => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;

/** Reihenfolge der Tastenhilfe am Boden. */
const LEGEND: readonly ActionId[] = [HUD_ACTIONS.throw, HUD_ACTIONS.jump, HUD_ACTIONS.sprint, HUD_ACTIONS.catch, HUD_ACTIONS.use, HUD_ACTIONS.drop, HUD_ACTIONS.slot, HUD_ACTIONS.pack];
/** Controller-Taste je Hinweisknopf; alles Übrige liegt auf der Kontexttaste LT. */
const PROMPT_KEY: Readonly<Record<string, string>> = { Absprung: 'Leertaste', Karte: 'M', Fertig: 'R' };
const PROMPT_PAD: Readonly<Record<string, string>> = { Absprung: 'A', Karte: 'Select', Fertig: 'Kreuz hoch' };
/** Dasselbe mit der Brille. */
const PROMPT_VR: Readonly<Record<string, string>> = { Absprung: 'A', Fertig: 'X' };
/** Kurzanleitung auf der Tafel: an Bord und so lange (ms) nach dem Aufsetzen der Brille. */
const VR_HELP_MS = 14_000;
const VR_HELP = ['Rechts halten: Ball nehmen', 'Schwingen, loslassen: Wurf', 'Links Abzug benutzt, X formt', 'B fängt, Y öffnet den Beutel'];
/** Beim Lenken: absteigen und zeigen. */
const LEGEND_DRIVE: readonly ActionId[] = [HUD_ACTIONS.use, HUD_ACTIONS.ping, HUD_ACTIONS.map];
/** Eingeschneit oder als Eule geht nur noch das: wechseln und zeigen. */
const LEGEND_IDLE: readonly ActionId[] = [HUD_ACTIONS.ping, HUD_ACTIONS.radial];

export interface PlayProps {
  /** Nummer der Runde: Mit der Brille bleibt die Szene über Runden hinweg stehen. */
  round: number;
  vr: WorldVrStore;
  map: MapSpec;
  store: ClientStore;
  controller: Controller;
  shell: RefObject<HTMLDivElement | null>;
  roster: readonly RosterEntry[];
  seed: string;
  figure: FigureSpec;
  isHost: boolean;
  onAgain: () => void;
  onLobby: () => void;
  onBack: () => void;
  onPause: (on: boolean) => void;
  roomItems: readonly WorldMenuItem[];
  menuExtra: readonly WorldMenuItem[];
  people: PeopleBandProps | undefined;
  overlayOpen: boolean;
  onSound: ((name: SoundName, opts?: { volume?: number }) => void) | undefined;
  onSoundLoop: ((name: SoundName, volume: number) => void) | undefined;
  onSoundPreload: ((names: readonly SoundName[]) => void) | undefined;
}

export function Play(p: PlayProps) {
  const { store, controller } = p;
  useSyncExternalStore(store.subscribe, store.getVersion, store.getVersion);
  const view = store.view;
  const me = view?.own.find((f) => f.id === store.me) ?? null;
  const device = useInputDevice();
  const pad = device === 'gamepad';
  const { lines, push, pin } = useEventFeed();
  const [placement, setPlacement] = useState<HudPlacement | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [bagOpen, setBagOpen] = useState(false);
  const [wheelOpen, setWheelOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  /** Ergebniskarte am Rundenende geschlossen (Gäste warten auf die nächste Runde). */
  const [closed, setClosed] = useState(false);
  const [forceTouch, setForceTouch] = useState(false);
  const touch = forceTouch || device === 'touch';
  controller.autoSprint = touch;
  const [hidden, setHidden] = useState(false);
  const worn = useWorldVrPresenting(p.vr);
  const vrReady = useWorldVrSupported();
  const [help, setHelp] = useState(false);
  const [vrLoco, setVrLoco] = useVrLocomotionSettings();
  const stage = useRef<HTMLDivElement>(null);
  const flying = me?.state === 'ship' || me?.state === 'gliding';
  const mode = flying ? 'flug' : 'boden';
  const showResult = Boolean(view && !closed && (view.phase === 'over' || (view.place > 0 && !dismissed)));
  // Mit der Brille zählen nur ihre eigenen Tafeln; Menü und Fenster der Seite sieht man dort nicht.
  const windowOpen = worn ? bagOpen : mapOpen || bagOpen || wheelOpen || menuOpen || p.overlayOpen;
  controller.frozen = windowOpen || showResult;
  // Mit der Ergebniskarte gehen Karte, Beutel und Sätze zu, sonst läge ein Fenster darüber.
  useEffect(() => {
    if (!showResult) return;
    setMapOpen(false);
    setBagOpen(false);
    setWheelOpen(false);
  }, [showResult, mapOpen, bagOpen, wheelOpen]);
  useEffect(() => {
    setDismissed(false);
    setClosed(false);
    setBagOpen(false);
    setWheelOpen(false);
  }, [p.round]);

  store.hooks.note = (n) => push(n.text, n.tone);
  store.hooks.sound = (name, volume = 0.5) => p.onSound?.(name, { volume });
  store.hooks.loop = (name, volume) => p.onSoundLoop?.(name, document.hidden && !p.vr.presenting ? 0 : volume);
  const preload = useRef(p.onSoundPreload);
  useEffect(() => {
    preload.current?.(ROUND_SOUNDS);
    // Runde verlassen: Dauerklänge aus, auch falls noch ein Bild nachkommt.
    return () => {
      store.silence();
      store.hooks.loop = () => undefined;
    };
  }, [store]);

  useEffect(() => {
    const session = worn ? p.vr.gl?.xr.getSession() : null;
    const on = () => {
      // Mit der Brille sagt die Sitzung, ob man etwas sieht (Brille abgesetzt, Menü der Brille offen).
      const away = session ? session.visibilityState !== 'visible' : document.hidden;
      setHidden(away);
      // Verborgen läuft die Bildschleife nicht mehr, die sonst nachführt.
      if (away) store.silence();
    };
    on();
    document.addEventListener('visibilitychange', on);
    session?.addEventListener('visibilitychange', on);
    return () => {
      document.removeEventListener('visibilitychange', on);
      session?.removeEventListener('visibilitychange', on);
    };
  }, [store, worn, p.vr]);
  useEffect(() => {
    if (vrReady) void loadBrille().catch(() => undefined);
  }, [vrReady]);
  useEffect(() => {
    if (!worn) return;
    setHelp(true);
    const id = window.setTimeout(() => setHelp(false), VR_HELP_MS);
    return () => window.clearTimeout(id);
  }, [worn]);
  // Zur Aufstellung oder aus der Welt: Die Szene verschwindet, also endet auch die Sitzung.
  useEffect(() => () => exitWorldVr(p.vr), [p.vr]);
  const { onPause } = p;
  useEffect(() => onPause(hidden || bagOpen || (!worn && (menuOpen || p.overlayOpen))), [hidden, worn, menuOpen, bagOpen, p.overlayOpen, onPause]);
  useEffect(() => (stage.current ? controller.manager.attach(stage.current) : undefined), [controller]);
  useEffect(() => controller.manager.setSuspended(controller.frozen), [controller, controller.frozen]);

  const act = useCallback(
    (action: ActionId) => {
      // Am Rechner holt „Benutzen“ (R) neue Schneebälle, wenn vor einem nichts zu tun ist (Cornelius 26.12.2026).
      if (action === HUD_ACTIONS.use) {
        const me = store.view?.own.find((f) => f.id === store.me);
        if ((device === 'keyboard' || device === 'mouse') && me?.state === 'up' && !controller.contextAt(me) && !store.driving()) controller.togglePack();
        else controller.use();
      } else if (action === HUD_ACTIONS.drop) controller.dropSlot();
      else if (action === HUD_ACTIONS.catch) controller.catchBall();
      else if (action === HUD_ACTIONS.pack) controller.togglePack();
      else if (action === HUD_ACTIONS.ping) controller.ping();
      else if (action === HUD_ACTIONS.slot) controller.useSlot(controller.cursor);
      else if (action === HUD_ACTIONS.radial) setWheelOpen((o) => !o);
      else if (action === HUD_ACTIONS.bag) setBagOpen((o) => !o);
      else if (action === HUD_ACTIONS.map) setMapOpen((o) => !o);
    },
    [controller, store, device],
  );
  // Am Finger wirkt ein Tipp sofort; mit Tasten und Maus wird erst genommen, dann angewendet (wie bei Minecraft).
  const slot = useCallback((i: number) => (i < T.BAR_SLOTS ? (device === 'touch' ? controller.useSlot(i) : device === 'gamepad' ? controller.applySlot(i) : controller.pickSlot(i)) : i === T.BAR_SLOTS ? controller.togglePack() : controller.ping()), [controller, device]);
  useHudKeys({ spec: SNOW_HUD, mode, onAction: act, onSlot: slot, enabled: !p.overlayOpen && !showResult });
  useHudPad({ spec: SNOW_HUD, mode, onAction: act, enabled: !windowOpen && !showResult && !worn });

  // Im offenen Beutel: wählen, ablegen und mit E wieder zu (die Welt-Tasten ruhen, solange ein Fenster offen ist).
  useEffect(() => {
    if (!bagOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const digit = /^Digit([1-6])$/.exec(e.code);
      if (e.code === 'KeyE') setBagOpen(false);
      else if (digit) controller.cursor = Number(digit[1]) - 1;
      else if (e.code === 'KeyC') controller.dropSlot();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [bagOpen, controller]);

  const vm = useVollbildMaus(p.shell, { fangErlaubt: true });
  const fullscreen = immersionMenuItems(vm, 'Blick mit der Maus');
  const grafikMenue = useGrafikMenue();

  // Feste Hinweiszeilen mit Knopf, solange der Anlass besteht.
  const mates = view?.own.filter((f) => f.id !== store.me) ?? [];
  const watched = view?.own.find((f) => f.id === store.spectate) ?? view?.friends.find((f) => f.id === store.spectate);
  const here = me ? controller.contextAt(me) : null;
  const driving = store.driving();
  // Kurz halten: Text und Knopf teilen sich auf dem Handy eine Zeile.
  const prompt = !view || !me || showResult ? null
    : me.state === 'ship' ? { text: controller.target ? 'Ziel gewählt.' : 'Ziel auf der Karte wählen.', label: 'Absprung', run: () => controller.jump() }
    : me.state === 'gliding' ? { text: pad || worn ? 'Linker Stick lenkt.' : touch ? 'Der Stick lenkt.' : 'Lauftasten lenken.', label: worn ? '' : 'Karte', run: () => setMapOpen(true) }
    : view.mode === 'voelkerball' && me.state === 'up' && !view.arena?.freeze?.pause && isOuter(me.squad, me.z) ? { text: 'Außen: Triff jemanden, dann darfst du zurück.', label: '', run: () => undefined }
    : me.state === 'snowed' && view.arena && view.mode !== 'frost' ? { text: 'Gleich bist du zurück.', label: '', run: () => undefined }
    : view.arena?.freeze?.pause ? { text: 'Gleich geht der nächste Durchgang los.', label: '', run: () => undefined }
    : me.state === 'snowed' ? { text: me.thaw ? 'Hilfe ist da!' : 'Eingeschneit', label: 'Hilfe zeigen', run: () => controller.ping() }
    : me.state === 'out' && view.place === 0 ? { text: `Eule bei ${watched ? mateName(watched, p.roster) : 'deinem Squad'}`, label: 'Nächstes', run: () => controller.nextMate() }
    : controller.thawing ? { text: 'Bleib stehen …', label: 'Abbrechen', run: () => controller.use() }
    : view.mode === 'vorrat' && me.state === 'up' && me.balls === 0 ? { text: 'Leer! Zum Haufen.', label: '', run: () => undefined }
    : controller.packing ? { text: `Du formst (${me.balls} Bälle)`, label: 'Fertig', run: () => controller.togglePack() }
    : here?.kind === 'off' ? { text: driving ? 'Du lenkst' : 'Du fährst mit', label: 'Absteigen', run: () => controller.use() }
    : here?.kind === 'thaw' ? { text: 'Mitglied helfen', label: 'Auftauen', run: () => controller.use() }
    : here?.kind === 'redeem' ? { text: 'Mütze ans Feuer', label: 'Einlösen', run: () => controller.use() }
    : here?.kind === 'sled' ? { text: here.sled.riders.length ? 'Platz zum Mitfahren' : SLEDS[here.sled.kind].name, label: 'Aufsteigen', run: () => controller.use() }
    : here?.kind === 'item' && here.item.type !== 'cap' ? { text: `${ITEMS[here.item.type].name} (${RARITY_NAMES[here.item.rarity]}) statt ${ITEMS[me.bar[here.slot]!.type].name}`, label: 'Tauschen', run: () => controller.use() }
    : null;
  const promptRun = useRef(prompt?.run);
  promptRun.current = prompt?.run;
  useEffect(() => {
    pin('lage', prompt ? { text: prompt.text, actions: !prompt.label ? [] : [{ label: worn ? `${prompt.label} (${PROMPT_VR[prompt.label] ?? 'Abzug links'})` : pad ? `${prompt.label} (${PROMPT_PAD[prompt.label] ?? 'LT'})` : device === 'keyboard' || device === 'mouse' ? `${prompt.label} (${PROMPT_KEY[prompt.label] ?? 'R'})` : prompt.label, onPress: () => promptRun.current?.(), data: { 'sng-prompt': prompt.label } }] } : null);
  }, [prompt?.text, prompt?.label, pad, worn, device, pin]);

  const bar = useMemo(() => {
    const c = createContainer(SNOW_HUD.containers[0]!, { kind: 'player', id: 'p0' });
    me?.bar.forEach((s, i) => {
      c.slots[i] = s ? { item: s.type, count: s.count } : null;
    });
    // Leere Plätze zeigen keine Null.
    return resolveHotbar(SNOW_HUD.hotbars[0]!, { leiste: c }, SNOW_HUD.items, SNOW_HUD.actions).map((s) => (s.kind === 'real' && !s.item ? { ...s, count: null } : s));
  }, [me?.bar]);
  const selected = me ? (me.shield >= 0 ? me.shield : me.gear >= 0 ? me.gear : me.ammo >= 0 ? me.ammo : -1) : -1;
  // Der Rahmen zeigt den gewählten Platz; was in der Hand ist, steht im Namen.
  const allSlots = bar.map((s, i) => (i === selected && s.kind === 'real' ? { ...s, label: `${s.label}, in der Hand` } : s));
  // Am Finger zeigt die Leiste nur, was gerade etwas tut: belegte Plätze, „Formen“ (solange Bälle fehlen) und „Zeigen“.
  const short = Boolean(me && me.balls < T.BAG_MAX) || controller.packing;
  const shownSlots = allSlots.map((_, i) => i).filter((i) => !(i === T.BAR_SLOTS && view?.mode === 'voelkerball') && (device !== 'touch' || (i < T.BAR_SLOTS ? Boolean(me?.bar[i]) : i === T.BAR_SLOTS ? short && placement?.form !== 'phone-portrait' : mates.length > 0)));
  const slots = shownSlots.map((i) => allSlots[i]!);
  // Allein gespielt gibt es niemanden, dem Gruppe und Sätze gelten.
  const alone = device === 'touch' && mates.length === 0 && (p.people?.people.length ?? 0) === 0;
  const action = (id: string): ActionDef | undefined => SNOW_HUD.actions.find((a) => a.id === id);
  // Eingeschneit oder als Eule bleibt nur der Hilfsknopf (Hilfe zeigen bzw. wechseln).
  const thumbs = (me && ((me.state !== 'up' && !flying) || driving) ? [HUD_ACTIONS.use] : (SNOW_HUD.modes.find((m) => m.id === mode)?.touchActions ?? [])).map(action).filter((a): a is ActionDef => Boolean(a) && !(noPack(view?.mode) && a!.id === HUD_ACTIONS.pack));
  // Die Tastenhilfe zeigt nur, was gerade geht; am Boden steht das Fangen vor den festen Sätzen.
  const legend = legendEntries(SNOW_HUD, mode, device, SNOW_HUD.actions.length + 1)
    .filter((e) => e.action === null || (flying ? e.action === HUD_ACTIONS.jump || e.action === HUD_ACTIONS.map : (driving ? LEGEND_DRIVE : me?.state === 'up' ? LEGEND : LEGEND_IDLE).includes(e.action)))
    .filter((e) => !(noPack(view?.mode) && e.action === HUD_ACTIONS.pack))
    .sort((a, b) => (a.action ? LEGEND.indexOf(a.action) : -1) - (b.action ? LEGEND.indexOf(b.action) : -1))
    .slice(0, KEY_LEGEND_MAX)
    .map((e) => (driving && e.action === null && e.verb === 'Laufen' ? { ...e, verb: 'Lenken' } : e))
    // Am Rechner steht beim Formen R, die Taste zum Nachladen (T geht weiter).
    .map((e) => (e.action === HUD_ACTIONS.pack && (device === 'keyboard' || device === 'mouse') ? { ...e, key: 'R', verb: 'Bälle holen' } : e))
    .map((e) => (e.action === HUD_ACTIONS.slot ? { ...e, key: `LB, ${e.key}` } : e));
  // Der Hechtsprung liegt wie in der Lobby auf X (Tastatur und Controller) und hat keine eigene Aktion im HUD.
  if (!flying && !driving && me?.state === 'up' && (device === 'keyboard' || device === 'mouse' || device === 'gamepad')) legend.splice(2, 0, { action: null, key: 'X', verb: 'Hecht' });

  const sections: WorldMenuSection[] = [
    { id: 'view', title: 'Ansicht', items: [...fullscreen, ...grafikMenue, { id: 'vr-brille', label: 'VR-Brille', content: <WorldVrButton store={p.vr} className="bub-game-button" onError={(m) => push(m, 'warning')} /> }, ...(vrReady ? vrLocomotionToggles(vrLoco, setVrLoco, { noTeleport: true, noView: true }) : []), { id: 'touch', label: 'Touch-Steuerung zeigen', hint: 'Stick und Knöpfe auch mit Maus', checked: forceTouch, onToggle: setForceTouch }, { id: 'map', label: 'Große Karte', onSelect: () => setMapOpen(true) }] },
    { id: 'restart', items: p.isHost ? [{ id: 'restart', label: 'Neue Runde', onSelect: () => { setDismissed(false); p.onAgain(); }, attrs: { 'data-action': 'restart' } }, { id: 'lobby', label: 'Zur Aufstellung', onSelect: p.onLobby, attrs: { 'data-action': 'lobby' } }] : [] },
    { id: 'room', items: [...p.roomItems] },
    { id: 'world', items: [...p.menuExtra] },
  ];

  const storm = view?.storm;
  const stormText = !view || !storm ? '' : view.phase === 'over' ? 'Runde vorbei' : view.arena?.freeze?.pause ? 'Gleich weiter' : view.arena && view.phase === 'play' ? `Noch ${clock(view.arena.left)}` : view.phase === 'flight' && me?.state !== 'ship' ? 'Suchzeit' : view.phase === 'flight' ? `Flug: ${clock(T.modeTune(view.mode).flight - view.phaseT)}` : view.phase === 'lobby' ? 'Gleich geht es los' : storm.stage === 'wait' ? `Sturm in ${clock(storm.t)}` : storm.stage === 'shrink' ? `Sturm zieht zu: ${clock(storm.t)}` : 'Sturm überall';
  const coop = Boolean(view?.allies);
  const left = view?.squadsLeft ?? 0;
  const modeName = T.modeTune(view?.mode).name;
  // Vor dem Absprung steht hier die Spielart, danach zählt, wer noch dabei ist.
  const before = view?.mode !== 'klassisch' && (view?.phase === 'lobby' || me?.state === 'ship');
  const leftText = view?.arena && view.phase !== 'lobby' ? arenaText(view) : before ? modeName : `Noch ${left} ${coop ? (left === 1 ? 'Bot-Squad' : 'Bot-Squads') : view?.squadSize === 1 ? 'Spieler' : 'Squads'}`;

  const watch = () => {
    setDismissed(true);
    if (view?.phase === 'over') setClosed(true);
  };
  const ring = view && me ? ringOf(view, me) : null;
  const xrHud: SnowXrHud = {
    spec: SNOW_HUD,
    mode,
    view: 'ego',
    hotbar: { slots: bar, selected: controller.cursor, onSelect: slot, colorOf: (s) => (s.item ? (ITEM_COLORS[s.item as keyof typeof ITEM_COLORS] ?? null) : null) },
    info: {
      goal: { title: stormText, note: view?.phase === 'over' ? '' : leftText },
      bars: me ? [
        { id: 'waerme', label: 'Wärme', value: me.warmth, max: T.MAX_WARMTH, tone: 'good' },
        { id: 'baelle', label: 'Bälle', value: me.balls, max: view?.mode === 'voelkerball' ? VB_BALLS : T.BAG_MAX },
        ...(ring ? [{ id: 'ring', label: ring.word, value: Math.round(Math.min(1, Math.max(0, ring.share)) * 10), max: 10 }] : []),
      ] : [],
      notes: me?.state === 'ship' || (help && me?.state === 'up') ? VR_HELP : [...(me?.clothing ? [`Kleidung fängt noch ${me.clothing} ab`] : []), ...(view?.arena && !isSeries(view.mode) ? [] : mates).map((m) => `${mateName(m, p.roster)}: ${mateText(m, false, view?.mode)}`)],
      feed: lines,
    },
    bag: me && {
          title: 'Beutel',
          hint: `Schneebälle: ${me.balls} von ${T.BAG_MAX}. Mützen: ${me.caps.length}.`,
          tiles: me.bar.map((s, i) => ({ id: String(i), label: s ? ITEMS[s.type].name : 'leer', count: s?.count ?? null, color: s ? ITEM_COLORS[s.type] : null, disabled: !s, active: i === selected })),
          onPick: (id) => {
            controller.useSlot(Number(id));
            setBagOpen(false);
          },
        },
    reactions: { label: 'Sätze', tiles: PHRASES.map((label, i) => ({ id: String(i), label })), onPick: (id) => { controller.say(Number(id)); setWheelOpen(false); } },
    open: bagOpen ? 'bag' : wheelOpen ? 'radial' : null,
    onOpen: (next) => {
      if (showResult) return watch();
      setBagOpen(next === 'bag');
      setWheelOpen(next === 'radial');
    },
    onAction: act,
    onToolStep: (d) => controller.stepSlot(d),
  };
  const arms = useMemo(
    () => (vrLoco.arms ? { look: vrArmLook(FIGURE_SKIN[p.figure.skin] ?? FIGURE_SKIN[1], p.figure.top.form, FIGURE_COLORS[p.figure.top.color] ?? FIGURE_COLORS[5]), build: p.figure.build } : null),
    [vrLoco.arms, p.figure],
  );

  return (
    <>
      <div className="sng-stage" ref={stage} data-sng-stage="">
        <Scene map={p.map} store={store} controller={controller} roster={p.roster} seed={p.seed} own={p.figure} version={store.version} vr={{ store: p.vr, loco: vrLoco, hud: xrHud, arms }} />
      </div>
      {touch && (
        <WorldTouchControls
          manager={controller.manager}
          showLookStick={false}
          forceShow
          swipeLook
          {...(placement
            ? {
                zones: { ...(placement.rects.touchMove ? { move: placement.rects.touchMove } : {}), ...(placement.rects.touchActions ? { actions: placement.rects.touchActions } : {}) },
                mirrored: placement.mirrored,
                cluster: (
                  <TouchCluster
                    actions={thumbs}
                    mirrored={placement.mirrored}
                    factor={placement.factor}
                    aim={HUD_ACTIONS.throw}
                    onLook={(dx, dy) => controller.manager.dragLook(dx, dy)}
                    onPress={(a, down) => {
                      if (a.worldInput) controller.manager.setTouchButton(a.worldInput, down);
                      else if (down) act(a.id);
                    }}
                  />
                ),
              }
            : {})}
        />
      )}
      <HudRoot
        spec={SNOW_HUD}
        mode={mode}
        touch={touch}
        onPlaced={setPlacement}
        className="sng-hud"
        widgets={{
          menuButton: <WorldMenu title="Schneeball Royale" eKey={false} onBack={p.onBack} sections={sections} onOpenChange={setMenuOpen} />,
          people: alone ? undefined : <PeopleBand {...(p.people ?? { people: [] })} />,
          run: view && (
            <div className="sng-run bub-game-panel" role="status" aria-label={view.phase === 'over' ? stormText : `${stormText}. ${leftText}.`}>
              <b data-sng-storm="">{stormText}</b>
              {view.phase !== 'over' && <span data-sng-left="">{leftText}</span>}
            </div>
          ),
          status: me && <Status mode={view!.mode} me={me} mates={view?.arena && !isSeries(view.mode) ? [] : mates} roster={p.roster} />,
          feed: <EventFeed lines={lines} />,
          minimap: (
            <button type="button" className="sng-minimap bub-game-button" aria-label="Karte öffnen" onClick={() => setMapOpen(true)}>
              <MapCanvas map={p.map} store={store} controller={controller} size={200} label="Karte der Umgebung" />
            </button>
          ),
          hotbar: slots.length > 0 && <Hotbar slots={slots.map((s, i) => ({ ...s, index: i }))} selected={shownSlots.indexOf(controller.cursor)} onSelect={(i) => slot(shownSlots[i]!)} label="Leiste" items={SNOW_HUD.items} categories={SNOW_HUD.categories} />,
          crosshair: (me?.state === 'up' || me?.state === 'snowed') && <Cross store={store} dot={me.state === 'up' && !driving} />,
          bagButton: <HudActionButton spec={SNOW_HUD} mode={mode} action={action(HUD_ACTIONS.bag)} onPress={() => setBagOpen(true)}>Beutel</HudActionButton>,
          modeButton: noPack(view?.mode) || (device === 'touch' && !short) ? undefined : <HudActionButton spec={SNOW_HUD} mode={mode} action={action(HUD_ACTIONS.pack)} pressed={controller.packing} onPress={() => controller.togglePack()}>Formen</HudActionButton>,
          radialButton: alone ? undefined : <HudActionButton spec={SNOW_HUD} mode={mode} action={action(HUD_ACTIONS.radial)} onPress={() => setWheelOpen(true)}>Sätze</HudActionButton>,
          keyLegend: <KeyLegend entries={legend} />,
          result: showResult && view && (
            <Result view={view} me={me} roster={p.roster} isHost={p.isHost} onAgain={() => { setDismissed(false); p.onAgain(); }} onWatch={watch} onLobby={p.onLobby} onBack={p.onBack} />
          ),
        }}
      >
        {mapOpen && view && !showResult && !worn && (
          <BigMap map={p.map} store={store} controller={controller} me={me} pad={pad} onClose={() => setMapOpen(false)} />
        )}
        {bagOpen && me && !showResult && !worn && (
          <KnsDialog title="Beutel" onClose={() => setBagOpen(false)} actions={<KnsButton onClick={() => setBagOpen(false)}>Schließen</KnsButton>}>
            <p className="sng-hint">Schneebälle: {me.balls} von {view?.mode === 'voelkerball' ? VB_BALLS : T.BAG_MAX}. Kleidung: {me.clothing ? `fängt ${me.clothing} Treffer ab` : 'keine'}. Mützen: {me.caps.length}.</p>
            <ul className="sng-bag">
              {me.bar.map((s, i) => (
                <li key={i}>
                  <button type="button" className="bub-game-button" disabled={!s} aria-pressed={controller.cursor === i} onClick={() => { controller.cursor = i; controller.applySlot(i); setBagOpen(false); }}>
                    <b>{i + 1}</b> {s ? `${ITEMS[s.type].name} (${RARITY_NAMES[s.rarity]}) × ${s.count}` : 'leer'}
                  </button>
                  {s && (
                    <button type="button" className="bub-game-button" data-sng-drop={i} onClick={() => controller.dropSlot(i)}>
                      Ablegen<span className="bub-sr-only"> {ITEMS[s.type].name}</span>
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {(device === 'keyboard' || device === 'mouse') && <p className="sng-hint">1 bis 6 wählt, C legt ab, E schließt.</p>}
          </KnsDialog>
        )}
        {wheelOpen && !showResult && !worn && (
          <RadialMenu title="Sätze ans Squad" items={PHRASES.map((label, i) => ({ id: String(i), label }))} onPick={(id) => { controller.say(Number(id)); setWheelOpen(false); }} onClose={() => setWheelOpen(false)} />
        )}
      </HudRoot>
    </>
  );
}

/** Punkt in der Bildmitte mit Ring für alles, was dauert (auftauen, formen, Restzeit), und dem Hinweis zum Fangen; je Bild nachgeführt. */
function Cross({ store, dot }: { store: ClientStore; dot: boolean }) {
  const root = useRef<HTMLSpanElement>(null);
  const word = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let id = 0;
    const draw = () => {
      id = requestAnimationFrame(draw);
      const me = store.view?.own.find((f) => f.id === store.me);
      const ring = me && store.view ? ringOf(store.view, me) : null;
      const el = root.current;
      if (!el || !word.current) return;
      el.dataset.tone = ring?.tone ?? '';
      el.style.setProperty('--sng-share', `${Math.round(Math.min(1, Math.max(0, ring?.share ?? 0)) * 360)}deg`);
      if (word.current.textContent !== (ring?.word ?? '')) word.current.textContent = ring?.word ?? '';
    };
    draw();
    return () => cancelAnimationFrame(id);
  }, [store]);
  return (
    <span className="sng-cross" ref={root} aria-hidden="true">
      <span className="sng-ring" />
      {dot && <span className="sng-dot" />}
      <span className="sng-ring-word" ref={word} />
    </span>
  );
}

/** Arten, in denen niemand Schneebälle formt. */
const noPack = (mode: T.ModeId | undefined): boolean => mode === 'vorrat' || mode === 'voelkerball';

const mateName = (f: Pick<Figure, 'id' | 'by'>, roster: readonly RosterEntry[]): string => roster.find((r) => r.id === f.by)?.name ?? `Bot ${f.id + 1}`;

const pips = (n: number) => '●'.repeat(Math.max(0, n)) + '○'.repeat(Math.max(0, T.MAX_WARMTH - n));

/** Zustand eines Mitglieds in der Squad-Zeile; zu viert (`short`) nur ein Wort. */
function mateText(m: Figure, short: boolean, mode?: T.ModeId): string {
  if (m.state === 'up') return mode === 'voelkerball' ? (isOuter(m.squad, m.z) ? 'außen' : 'im Feld') : pips(m.warmth);
  if (m.state === 'out') return 'Eule';
  if (m.state !== 'snowed') return short ? 'Flug' : STATE_TEXT[m.state];
  if (m.thaw) return short ? 'taut' : 'taut auf';
  // Einfrieren und Auftauen: ohne Frist.
  if (mode === 'frost') return short ? 'Eis' : 'eingeschneit';
  return `${short ? 'Eis' : 'Schnee'} ${Math.ceil(m.snowT)} s`;
}

function Status({ mode, me, mates, roster }: { mode: T.ModeId; me: Figure; mates: readonly Figure[]; roster: readonly RosterEntry[] }) {
  return (
    <div className="sng-status bub-game-panel" role="group" aria-label="Dein Zustand und dein Squad">
      {mode === 'voelkerball' ? (
        <p aria-label={`${isOuter(me.squad, me.z) ? 'Im Außenstreifen' : 'Im Feld'}, ${me.balls} von ${VB_BALLS} Schneebällen`}>
          <span data-sng-outer={isOuter(me.squad, me.z) ? '1' : '0'}>{isOuter(me.squad, me.z) ? 'Außen' : 'Im Feld'}</span>
          <span>Bälle <b data-sng-balls="">{me.balls}</b> von {VB_BALLS}</span>
        </p>
      ) : mode === 'vorrat' ? (
        <p aria-label={`${me.balls} von ${VORRAT_BALLS} Schneebällen`}>
          <span>Bälle <b data-sng-balls="">{me.balls}</b> von {VORRAT_BALLS}</span>
        </p>
      ) : (
        <p data-sng-warmth={me.warmth} aria-label={`Wärme ${me.warmth} von ${T.MAX_WARMTH}, Kleidung fängt ${me.clothing} ab, ${me.balls} Schneebälle`}>
          <span>{me.clothing === 0 && <span className="sng-word">Wärme </span>}<b className="sng-pips">{pips(me.warmth)}</b>{me.clothing > 0 && <span className="sng-cloth"> +{me.clothing}</span>}</span>
          <span>Bälle <b data-sng-balls="">{me.balls}</b></span>
        </p>
      )}
      {mates.length > 0 && (
        <ul data-sng-mates={mates.length}>
          {mates.map((m) => (
            <li key={m.id} data-sng-mate={m.state}>
              <span>{mateName(m, roster)}</span>
              <span aria-label={`Wärme ${m.warmth}, ${STATE_TEXT[m.state]}`}>{mateText(m, mates.length > 1, mode)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Punktestand der Arena für die Laufleiste. */
function arenaText(view: SquadView): string {
  const freeze = view.arena!.freeze;
  if (freeze) {
    const [own, other] = view.squad === 0 ? [0, 1] as const : [1, 0] as const;
    return `Durchgänge ${freeze.wins[own]} : ${freeze.wins[other]} · ${view.mode === 'voelkerball' ? 'im Feld' : 'warm'} ${freeze.warm[own]} : ${freeze.warm[other]}`;
  }
  const board = view.arena!.board;
  const own = board.find((r) => r.squad === view.squad)?.score ?? 0;
  const others = board.filter((r) => r.squad !== view.squad);
  if (view.squadSize > 1) return `Wir ${own} : ${others[0]?.score ?? 0}`;
  return `Punkte ${own} · Platz ${1 + others.filter((r) => r.score > own).length}`;
}

/** Ende einer Arena-Runde: jeder für sich mit den drei Besten, zwei Teams mit beiden Summen. */
function arenaResult(view: SquadView, board: ArenaBoardRow[], me: Figure | null, roster: readonly RosterEntry[]): ReturnType<typeof resultOf> {
  const place = view.place || 1;
  const freeze = view.arena!.freeze;
  if (freeze) {
    const [mine, theirs] = view.squad === 0 ? [0, 1] as const : [1, 0] as const;
    const [a, b] = [freeze.wins[mine], freeze.wins[theirs]];
    return { title: a === b ? 'Gleich viele Durchgänge! Ganz knapp.' : a > b ? 'Euer Team gewinnt!' : 'Diesmal war das andere Team vorn.', rows: [{ label: 'Durchgänge eures Teams', value: String(a) }, { label: 'Durchgänge des anderen Teams', value: String(b) }, { label: 'Deine Treffer', value: String(me?.hits ?? 0) }, ...(view.mode === 'frost' ? [{ label: 'Du hast aufgetaut', value: String(me?.thawed ?? 0) }] : [])], note: null };
  }
  const own = board.find((r) => r.squad === view.squad)?.score ?? 0;
  if (view.squadSize > 1) {
    const other = board.find((r) => r.squad !== view.squad)?.score ?? 0;
    return { title: own === other ? 'Gleich viele Punkte! Ganz knapp.' : place === 1 ? 'Euer Team gewinnt!' : 'Diesmal war das andere Team vorn.', rows: [{ label: 'Euer Team', value: String(own) }, { label: 'Anderes Team', value: String(other) }, { label: 'Deine Punkte', value: String(me?.score ?? 0) }, { label: 'Deine Treffer', value: String(me?.hits ?? 0) }], note: null };
  }
  const name = (r: ArenaBoardRow): string => (r.squad === view.squad ? 'Du' : mateName({ id: r.squad, by: r.by[0] ?? '' }, roster));
  return { title: place === 1 ? 'Gewonnen!' : `Platz ${place} von ${view.squadCount}`, rows: [...board.slice(0, 3).map((r, i) => ({ label: `${i + 1}. ${name(r)}`, value: String(r.score) })), { label: 'Deine Punkte', value: String(own) }], note: null };
}

/** Überschrift, Zeilen und Hinweis am Ende; dieselben Worte am Bildschirm und auf der Tafel in der Brille. */
function resultOf(view: SquadView, me: Figure | null, roster: readonly RosterEntry[]): { title: string; rows: { label: string; value: string }[]; note: string | null } {
  if (view.arena) return arenaResult(view, view.arena.board, me, roster);
  if (view.team) {
    const won = view.winner !== null;
    const foes = view.squadCount - view.allies;
    return {
      title: won ? 'Geschafft! Euer Team ist noch warm.' : 'Diesmal waren die Bots schneller.',
      rows: [
        { label: 'Bot-Squads geschafft', value: `${foes - view.squadsLeft} von ${foes}` },
        { label: 'Treffer im Team', value: String(view.team.hits) },
        { label: 'Aufgetaut im Team', value: String(view.team.thawed) },
      ],
      note: won ? null : 'Vielleicht klappt es beim nächsten Mal!',
    };
  }
  const place = view.place || 1;
  const team = view.own.length > 1;
  return {
    title: place === 1 ? (team ? 'Euer Squad ist am Ende noch warm!' : 'Du bist am Ende noch warm!') : `Platz ${place} von ${view.squadCount}`,
    rows: [
      ...(team || place === 1 ? [{ label: 'Platz', value: `${place} von ${view.squadCount}` }] : []),
      { label: 'Treffer', value: String(me?.hits ?? 0) },
      ...(team ? [{ label: 'Aufgetaut', value: String(me?.thawed ?? 0) }] : []),
    ],
    note: view.phase === 'over' ? null : 'Die Runde läuft noch ohne dein Squad weiter.',
  };
}

function Result({ view, me, roster, isHost, onAgain, onWatch, onLobby, onBack }: { view: SquadView; me: Figure | null; roster: readonly RosterEntry[]; isHost: boolean; onAgain: () => void; onWatch: () => void; onLobby: () => void; onBack: () => void }) {
  const team = view.own.length > 1;
  const again = view.team ? 'Noch einmal' : 'Neue Runde';
  const close = !view.team && !view.arena && team ? 'Zuschauen' : 'Schließen';
  return (
    <ResultCard
      {...resultOf(view, me, roster)}
      timeMs={null}
      team={null}
      againLabel={isHost ? again : close}
      onAgain={isHost ? onAgain : onWatch}
      backLabel={isHost ? 'Zur Aufstellung' : 'Zurück'}
      onBack={isHost ? onLobby : onBack}
      // In der Brille führt das Menü hinaus; „Zurück“ würde die Sitzung mitten im Spiel beenden.
      xrHideBack
      extra={!view.team && view.phase !== 'over' && isHost && team ? [{ id: 'watch', label: 'Zuschauen', onPress: onWatch }] : []}
    />
  );
}
