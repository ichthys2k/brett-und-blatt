import type { FigureSpec } from '@brett-und-blatt/engine';
import {
  EventFeed, Hotbar, HudActionButton, HudRoot, KeyLegend, PeopleBand, RadialMenu, ResultCard, TouchCluster, WorldMenu, useEventFeed, useHudKeys, useHudPad, useInputDevice,
  type HudPlacement, type PeopleBandProps, type WorldMenuItem, type WorldMenuSection,
} from '@brett-und-blatt/hud';
import { createContainer, legendEntries, resolveHotbar, type ActionDef, type ActionId } from '@brett-und-blatt/hud/light';
import { KnsButton, KnsDialog, type SoundName } from '@brett-und-blatt/ui';
import { WorldTouchControls } from '@brett-und-blatt/welt3d';
import { immersionMenuItems, useVollbildMaus } from '@brett-und-blatt/welt3d/immersion';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from 'react';

import { HUD_ACTIONS, SNOW_HUD } from '../hud';
import { ITEMS, RARITY_NAMES } from '../items';
import type { MapSpec } from '../map';
import type { RosterEntry } from '../net';
import * as T from '../tuning';
import { PHRASES, type Figure } from '../types';
import type { SquadView } from '../view';
import type { Controller } from './controller';
import { MapCanvas } from './MapCanvas';
import { Scene } from './Scene';
import type { ClientStore } from './store';

/* Laufende Runde: Szene, HUD als Daten (`SNOW_HUD`), Fenster (Karte, Beutel, Sätze) und Ergebniskarte. */

const STATE_TEXT: Record<Figure['state'], string> = { ship: 'an Bord', gliding: 'im Gleitflug', up: 'unterwegs', snowed: 'eingeschneit', out: 'ausgeschieden' };
const clock = (s: number): string => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;

export interface PlayProps {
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
}

export function Play(p: PlayProps) {
  const { store, controller } = p;
  useSyncExternalStore(store.subscribe, store.getVersion, store.getVersion);
  const view = store.view;
  const me = view?.own.find((f) => f.id === store.me) ?? null;
  const device = useInputDevice();
  const { lines, push, pin } = useEventFeed();
  const [placement, setPlacement] = useState<HudPlacement | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [bagOpen, setBagOpen] = useState(false);
  const [wheelOpen, setWheelOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [forceTouch, setForceTouch] = useState(false);
  const [hidden, setHidden] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const flying = me?.state === 'ship' || me?.state === 'gliding';
  const mode = flying ? 'flug' : 'boden';
  const showResult = Boolean(view && (view.phase === 'over' || (view.place > 0 && !dismissed)));
  const windowOpen = mapOpen || bagOpen || wheelOpen || menuOpen || p.overlayOpen;
  controller.frozen = windowOpen || showResult;
  // Mit der Ergebniskarte gehen Karte, Beutel und Sätze zu, sonst läge ein Fenster darüber.
  useEffect(() => {
    if (!showResult) return;
    setMapOpen(false);
    setBagOpen(false);
    setWheelOpen(false);
  }, [showResult, mapOpen, bagOpen, wheelOpen]);

  store.hooks.note = (n) => push(n.text, n.tone);
  store.hooks.sound = (name, volume = 0.5) => p.onSound?.(name, { volume });

  useEffect(() => {
    const on = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  const { onPause } = p;
  useEffect(() => onPause(hidden || menuOpen || bagOpen || p.overlayOpen), [hidden, menuOpen, bagOpen, p.overlayOpen, onPause]);
  useEffect(() => (stage.current ? controller.manager.attach(stage.current) : undefined), [controller]);
  useEffect(() => controller.manager.setSuspended(controller.frozen), [controller, controller.frozen]);

  const act = useCallback(
    (action: ActionId) => {
      if (action === HUD_ACTIONS.use) controller.use();
      else if (action === HUD_ACTIONS.pack) controller.togglePack();
      else if (action === HUD_ACTIONS.ping) controller.ping();
      else if (action === HUD_ACTIONS.radial) setWheelOpen((o) => !o);
      else if (action === HUD_ACTIONS.bag) setBagOpen((o) => !o);
      else if (action === HUD_ACTIONS.map) setMapOpen((o) => !o);
    },
    [controller],
  );
  const slot = useCallback((i: number) => (i < T.BAR_SLOTS ? controller.useSlot(i) : i === T.BAR_SLOTS ? controller.togglePack() : controller.ping()), [controller]);
  useHudKeys({ spec: SNOW_HUD, mode, onAction: act, onSlot: slot, enabled: !p.overlayOpen && !showResult });
  useHudPad({ spec: SNOW_HUD, mode, onAction: act, enabled: !windowOpen && !showResult });

  const vm = useVollbildMaus(p.shell, { fangErlaubt: true });
  const fullscreen = immersionMenuItems(vm, 'Blick mit der Maus');

  // Feste Hinweiszeilen mit Knopf, solange der Anlass besteht.
  const mates = view?.own.filter((f) => f.id !== store.me) ?? [];
  const watched = view?.own.find((f) => f.id === store.spectate);
  const snowedNear = me?.state === 'up' && mates.some((m) => m.state === 'snowed' && Math.hypot(m.x - me.x, m.z - me.z) <= T.THAW_REACH);
  const fireNear = me?.state === 'up' && (me.caps.length ?? 0) > 0 && view!.map.campfires.some((c) => Math.hypot(c.x - me.x, c.z - me.z) <= T.REDEEM_REACH);
  const itemNear = me?.state === 'up' ? view!.items.find((i) => Math.hypot(i.x - me.x, i.z - me.z) <= T.PICKUP_REACH) : undefined;
  const prompt = !view || !me ? null
    : me.state === 'ship' ? { text: controller.target ? 'Ziel gewählt.' : 'Ziel auf der Karte wählen.', label: 'Absprung', run: () => controller.jump() }
    : me.state === 'gliding' ? { text: 'Gleitflug: Mit den Lauftasten lenkst du.', label: 'Karte', run: () => setMapOpen(true) }
    : me.state === 'out' && view.place === 0 ? { text: `Du fliegst als Eule mit ${watched ? mateName(watched, p.roster) : 'deinem Squad'}. Du darfst weiter zeigen.`, label: 'Nächstes Mitglied', run: () => controller.nextMate() }
    : controller.thawing ? { text: snowedNear ? 'Du taust auf … stehen bleiben.' : 'Du löst die Mütze ein … stehen bleiben.', label: 'Abbrechen', run: () => controller.use() }
    : controller.packing ? { text: `Du formst Schneebälle (${me.balls}).`, label: 'Fertig', run: () => controller.togglePack() }
    : snowedNear ? { text: 'Ein Mitglied ist eingeschneit.', label: 'Auftauen', run: () => controller.use() }
    : fireNear ? { text: 'Lagerfeuer: Mütze einlösen.', label: 'Einlösen', run: () => controller.use() }
    : itemNear ? { text: itemNear.type === 'cap' ? 'Mütze deines Mitglieds' : `${ITEMS[itemNear.type].name} (${RARITY_NAMES[itemNear.rarity]})`, label: 'Aufheben', run: () => controller.use() }
    : null;
  const promptRun = useRef(prompt?.run);
  promptRun.current = prompt?.run;
  useEffect(() => {
    pin('lage', prompt ? { text: prompt.text, actions: [{ label: prompt.label, onPress: () => promptRun.current?.(), data: { 'sng-prompt': prompt.label } }] } : null);
  }, [prompt?.text, prompt?.label, pin]);

  const bar = useMemo(() => {
    const c = createContainer(SNOW_HUD.containers[0]!, { kind: 'player', id: 'p0' });
    me?.bar.forEach((s, i) => {
      c.slots[i] = s ? { item: s.type, count: s.count } : null;
    });
    return resolveHotbar(SNOW_HUD.hotbars[0]!, { leiste: c }, SNOW_HUD.items, SNOW_HUD.actions);
  }, [me?.bar]);
  const selected = me ? (me.shield >= 0 ? me.shield : me.gear >= 0 ? me.gear : me.ammo >= 0 ? me.ammo : -1) : -1;
  const action = (id: string): ActionDef | undefined => SNOW_HUD.actions.find((a) => a.id === id);
  const thumbs = (SNOW_HUD.modes.find((m) => m.id === mode)?.touchActions ?? []).map(action).filter((a): a is ActionDef => Boolean(a));
  const touch = forceTouch || device === 'touch';

  const sections: WorldMenuSection[] = [
    { id: 'view', title: 'Ansicht', items: [...fullscreen, { id: 'touch', label: 'Touch-Steuerung zeigen', hint: 'Stick und Knöpfe auch mit Maus', checked: forceTouch, onToggle: setForceTouch }, { id: 'map', label: 'Große Karte', onSelect: () => setMapOpen(true) }] },
    { id: 'restart', items: p.isHost ? [{ id: 'restart', label: 'Neue Runde', onSelect: () => { setDismissed(false); p.onAgain(); }, attrs: { 'data-action': 'restart' } }, { id: 'lobby', label: 'Zur Aufstellung', onSelect: p.onLobby, attrs: { 'data-action': 'lobby' } }] : [] },
    { id: 'room', items: [...p.roomItems] },
    { id: 'world', items: [...p.menuExtra] },
  ];

  const storm = view?.storm;
  const stormText = !view || !storm ? '' : view.phase === 'over' ? 'Runde vorbei' : view.phase === 'flight' && me?.state !== 'ship' ? 'Landen und suchen' : view.phase === 'flight' ? `Flug: ${clock(T.FLIGHT_SECONDS - view.phaseT)}` : view.phase === 'lobby' ? 'Gleich geht es los' : storm.stage === 'wait' ? `Sturm in ${clock(storm.t)}` : storm.stage === 'shrink' ? `Sturm zieht zu: ${clock(storm.t)}` : 'Sturm überall';
  const squadWord = view?.squadSize === 1 ? 'Spieler' : 'Squads';

  return (
    <>
      <div className="sng-stage" ref={stage} data-sng-stage="">
        <Scene map={p.map} store={store} controller={controller} roster={p.roster} seed={p.seed} own={p.figure} version={store.version} />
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
          menuButton: <WorldMenu title="Schneegestöber" onBack={p.onBack} sections={sections} onOpenChange={setMenuOpen} />,
          people: <PeopleBand {...(p.people ?? { people: [] })} />,
          run: view && (
            <div className="sng-run bub-game-panel" role="status" aria-label={view.phase === 'over' ? stormText : `${stormText}. Noch ${view.squadsLeft} ${squadWord}.`}>
              <b data-sng-storm="">{stormText}</b>
              {view.phase !== 'over' && <span data-sng-left="">Noch {view.squadsLeft} {squadWord}</span>}
            </div>
          ),
          status: me && <Status me={me} mates={mates} roster={p.roster} />,
          feed: <EventFeed lines={lines} />,
          minimap: (
            <button type="button" className="sng-minimap bub-game-button" aria-label="Karte öffnen" onClick={() => setMapOpen(true)}>
              <MapCanvas map={p.map} store={store} controller={controller} size={200} label="Karte der Umgebung" />
            </button>
          ),
          hotbar: <Hotbar slots={bar} selected={selected} onSelect={slot} label="Leiste" items={SNOW_HUD.items} categories={SNOW_HUD.categories} />,
          crosshair: me?.state === 'up' && <span className="sng-cross" aria-hidden="true" />,
          bagButton: <HudActionButton spec={SNOW_HUD} mode={mode} action={action(HUD_ACTIONS.bag)} onPress={() => setBagOpen(true)}>Beutel</HudActionButton>,
          radialButton: <HudActionButton spec={SNOW_HUD} mode={mode} action={action(HUD_ACTIONS.radial)} onPress={() => setWheelOpen(true)}>Sätze</HudActionButton>,
          // Am Boden springt niemand, in der Luft wird nicht geworfen: die Tastenhilfe zeigt nur, was gerade geht.
          keyLegend: <KeyLegend entries={legendEntries(SNOW_HUD, mode, device).filter((e) => (flying ? e.action === null || e.action === HUD_ACTIONS.jump : e.action !== HUD_ACTIONS.jump))} />,
          result: showResult && view && (
            <Result view={view} me={me} isHost={p.isHost} onAgain={() => { setDismissed(false); p.onAgain(); }} onWatch={() => setDismissed(true)} onLobby={p.onLobby} onBack={p.onBack} />
          ),
        }}
      >
        {mapOpen && view && !showResult && (
          <KnsDialog title={flying ? 'Karte: Ziel antippen' : 'Karte'} onClose={() => setMapOpen(false)} size="l" actions={<>
            {me?.state === 'ship' && <KnsButton variant="primary" onClick={() => { controller.jump(); setMapOpen(false); }}>Absprung</KnsButton>}
            <KnsButton onClick={() => setMapOpen(false)}>Schließen</KnsButton>
          </>}>
            <div className="sng-bigmap">
              <MapCanvas
                map={p.map}
                store={store}
                controller={controller}
                size={640}
                names
                label="Große Karte"
                onPick={(at) => {
                  if (flying) {
                    controller.target = at;
                    if (me?.state === 'gliding') controller.jump();
                  } else controller.ping(at);
                }}
              />
            </div>
            <p className="sng-hint">{flying ? 'Tippe dein Ziel an; weiter als die Gleitweite kommst du nicht.' : 'Antippen setzt eine Marke für dein Squad.'} Gestrichelt: der nächste Sturmkreis.</p>
          </KnsDialog>
        )}
        {bagOpen && me && !showResult && (
          <KnsDialog title="Beutel" onClose={() => setBagOpen(false)} actions={<KnsButton onClick={() => setBagOpen(false)}>Schließen</KnsButton>}>
            <p className="sng-hint">Schneebälle: {me.balls} von {T.BAG_MAX}. Kleidung: {me.clothing ? `fängt ${me.clothing} Treffer ab` : 'keine'}. Mützen: {me.caps.length}.</p>
            <ul className="sng-bag">
              {me.bar.map((s, i) => (
                <li key={i}>
                  <button type="button" className="bub-game-button" disabled={!s} onClick={() => { controller.useSlot(i); setBagOpen(false); }}>
                    <b>{i + 1}</b> {s ? `${ITEMS[s.type].name} (${RARITY_NAMES[s.rarity]}) × ${s.count}` : 'leer'}
                  </button>
                </li>
              ))}
            </ul>
          </KnsDialog>
        )}
        {wheelOpen && !showResult && (
          <RadialMenu title="Sätze ans Squad" items={PHRASES.map((label, i) => ({ id: String(i), label }))} onPick={(id) => { controller.say(Number(id)); setWheelOpen(false); }} onClose={() => setWheelOpen(false)} />
        )}
      </HudRoot>
    </>
  );
}

const mateName = (f: Figure, roster: readonly RosterEntry[]): string => roster.find((r) => r.id === f.by)?.name ?? `Bot ${f.id + 1}`;

function Status({ me, mates, roster }: { me: Figure; mates: readonly Figure[]; roster: readonly RosterEntry[] }) {
  const pips = (n: number) => '●'.repeat(Math.max(0, n)) + '○'.repeat(Math.max(0, T.MAX_WARMTH - n));
  return (
    <div className="sng-status bub-game-panel" role="group" aria-label="Dein Zustand und dein Squad">
      <p data-sng-warmth={me.warmth} aria-label={`Wärme ${me.warmth} von ${T.MAX_WARMTH}, Kleidung fängt ${me.clothing} ab, ${me.balls} Schneebälle`}>
        <span>{me.clothing === 0 && <span className="sng-word">Wärme </span>}<b className="sng-pips">{pips(me.warmth)}</b>{me.clothing > 0 && <span className="sng-cloth"> +{me.clothing}</span>}</span>
        <span>Bälle <b data-sng-balls="">{me.balls}</b></span>
      </p>
      {mates.length > 0 && (
        <ul>
          {mates.map((m) => (
            <li key={m.id} data-sng-mate={m.state}>
              <span>{mateName(m, roster)}</span>
              <span aria-label={`Wärme ${m.warmth}, ${STATE_TEXT[m.state]}`}>{m.state === 'up' ? pips(m.warmth) : STATE_TEXT[m.state]}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Result({ view, me, isHost, onAgain, onWatch, onLobby, onBack }: { view: SquadView; me: Figure | null; isHost: boolean; onAgain: () => void; onWatch: () => void; onLobby: () => void; onBack: () => void }) {
  const over = view.phase === 'over';
  const place = view.place || 1;
  const team = view.own.length > 1;
  return (
    <ResultCard
      title={place === 1 ? (team ? 'Euer Squad ist am Ende noch warm!' : 'Du bist am Ende noch warm!') : `Platz ${place} von ${view.squadCount}`}
      timeMs={null}
      rows={[
        ...(team || place === 1 ? [{ label: team ? 'Squad-Platz' : 'Platz', value: `${place} von ${view.squadCount}` }] : []),
        { label: 'Deine Treffer', value: String(me?.hits ?? 0) },
        ...(team ? [{ label: 'Du hast aufgetaut', value: String(me?.thawed ?? 0) }] : []),
      ]}
      note={over ? null : 'Die Runde läuft noch ohne dein Squad weiter.'}
      team={null}
      againLabel={isHost ? 'Neue Runde' : team ? 'Zuschauen' : 'Schließen'}
      onAgain={isHost ? onAgain : onWatch}
      backLabel={isHost ? 'Zur Aufstellung' : 'Zurück'}
      onBack={isHost ? onLobby : onBack}
      extra={!over && isHost && team ? [{ id: 'watch', label: 'Zuschauen', onPress: onWatch }] : []}
    />
  );
}
