/*
 * HUD einer Welt in VR (HUD H3 #1806): setzt die Tafeln der `HudSpec` nach `panelsFor(spec, view)` in den Raum –
 * Leiste als Handfächer (`HandBar`), Anzeige-Tafel (Ziel, Status, Ereignisband), Fenster-Tafel (Beutel, Reaktionen) –,
 * liest die HUD-Tasten der VR-Controller aus der Belegung (`bindingsFor(spec, mode, 'xr-controller')`) und zeichnet die
 * Strahlen. Nur in einer laufenden XR-Sitzung einhängen (am besten über `React.lazy`, Leitplanke 10). Meldet seinen
 * Anteil je Auge (Zeichenaufrufe, Dreiecke) unter `window.__hudXr` für die Messung `scripts/welt-vr-messung.mjs`.
 */
import { createPortal, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from 'react';
import { BufferGeometry, Float32BufferAttribute, Line, LineBasicMaterial, type Group, type Mesh, type Object3D, type Scene, type Sprite, type WebGLRenderer } from 'three';
import { subscribeXrKnocks, xrKnocks } from '../knocks';
import { xrKeyLines, xrMenuTafel, xrResultTafel, xrOthers, XR_PEOPLE_PER_PAGE, type XrMenuPage } from '../light/xrMenu';
import { xrComfortSlot, xrPeopleSlot, xrResultSlot } from '../xrMenuStore';
import { MenuKnob } from './MenuKnob';
import { bindingsFor, type ResolvedSlot } from '../light/actions';
import type { ForearmAnchor } from '../light/handFan';
import type { HudPanel3D as HudPanel3DSpec, HudSpec, XrView } from '../light/layout';
import { XR_HUD_BUDGET, XR_KNOCK_PANEL, panelsFor } from '../light/panels';
import { HandBar, type HandBarButton } from './HandBar';
import { MapPanel3D, type XrMapData } from './MapPanel3D';
import { XrCarrierContext, XrHudContext, type XrCarrier } from './HudPanel3D';
import { OrtTafel3D, type OrtTafelProps } from './OrtTafel3D';
import { InfoPanel3D, KnockPanel3D, WindowPanel3D, type XrInfo, type XrTile } from './panels';
import { XrPointerHub, xrPulse, type XrHand } from './pointer';
import { TargetMarker } from './TargetMarker';

/** Tasten der VR-Controller (WebXR „xr-standard“) als Eingabe-Namen der Bindungen: Hand und Tastennummer. */
export const XR_BUTTONS: Readonly<Record<string, [XrHand, number]>> = {
  'xr:right-trigger': ['right', 0],
  'xr:left-trigger': ['left', 0],
  'xr:right-grip': ['right', 1],
  'xr:left-grip': ['left', 1],
  'xr:right-stick-press': ['right', 3],
  'xr:left-stick-press': ['left', 3],
  'xr:a': ['right', 4],
  'xr:b': ['right', 5],
  'xr:x': ['left', 4],
  'xr:y': ['left', 5],
};

export type XrWindow = 'bag' | 'radial' | null;

export interface XrHudProps {
  spec: HudSpec;
  mode: string;
  view: XrView;
  hotbar?: {
    slots: readonly ResolvedSlot[];
    selected: number;
    onSelect: (index: number) => void;
    colorOf?: (slot: ResolvedSlot) => string | null;
    hideCounts?: boolean;
  } | null;
  info: XrInfo;
  /** Geländekarte auf der Tafel des Bausteins `minimap`. */
  map?: XrMapData | null;
  /** Eigene Karte der Welt auf derselben Tafel (statt `map`); eine `HudPanel3D` je Aufruf. */
  mapPanel?: ((panel: HudPanel3DSpec) => ReactNode) | null;
  /** Fußpunkt des Bezugsraums, mit dem die Tafeln mitfahren (schnelle Fortbewegung). */
  carrier?: XrCarrier | null;
  bag?: { title: string; hint?: string; tiles: readonly XrTile[]; onPick: (id: string) => void } | null;
  /** `label` benennt Knopf und Fenster (Standard „Reaktionen“). */
  reactions?: { tiles: readonly XrTile[]; onPick: (id: string) => void; label?: string } | null;
  /** Offenes Fenster (gemeinsam mit der Bildschirm-Oberfläche: Beutel, Reaktionen). */
  open: XrWindow;
  onOpen: (next: XrWindow) => void;
  /** HUD-Aktion ohne Welt-Eingabe (Modus, Drehen, Tisch …) von einer VR-Taste oder einem Knopf am Fächer. */
  onAction: (id: string) => void;
  /** Stick rechts hoch/runter blättert in der Leiste. */
  onToolStep?: (dir: -1 | 1) => void;
  /** Strahl einer Hand liegt auf einer Tafel: ihr Abzug soll in der Welt nicht wirken. */
  onCapture?: (hand: XrHand, captured: boolean) => void;
  /** Ton der Welt beim Wählen bzw. bei Ablehnung. */
  onFeedback?: (kind: 'select' | 'error') => void;
  /** Zielrahmen in der Welt (in `parent`, z. B. der Diorama-Gruppe); die Welt setzt Lage und Sichtbarkeit über `ref`. */
  marker?: { parent: Object3D | null; ref: RefObject<Group | null>; label: string | null; size?: number } | null;
  /** Linkshänder: Fächer an der rechten Hand. */
  leftHanded?: boolean;
  /** Ort-Tafel (Zahlenschloss, Kasse; Refs #1770, #1769): raumfest in Richtung des Ortes; `null` = keine. */
  tafel?: OrtTafelProps | null;
  /** Unterarm je Hand, wenn die Welt eigene Arme zeigt (sie schreibt jedes Bild hinein): die Leiste hängt dann am Unterarm. */
  forearms?: { current: { left?: ForearmAnchor | null; right?: ForearmAnchor | null } } | null;
}

/** HUD-Anteil je Auge aus dem Szenengraphen: je sichtbares Netz, Linie und Schild ein Zeichenaufruf. */
export function measureHud(scene: Scene): { calls: number; triangles: number; lights: number; objects: string[] } {
  let calls = 0;
  let triangles = 0;
  let lights = 0;
  const objects: string[] = [];
  const visit = (o: Object3D, inHud: boolean, shown: boolean) => {
    const show = shown && o.visible;
    const hud = inHud || o.userData.hud === 'root';
    if (hud && show) {
      if ((o as { isLight?: boolean }).isLight) lights += 1;
      if ((o as Mesh).isMesh || (o as Line).isLine || (o as Sprite).isSprite) {
        calls += 1;
        const g = (o as Mesh).geometry as BufferGeometry | undefined;
        if ((o as Sprite).isSprite) triangles += 2;
        else if ((o as Mesh).isMesh && g) triangles += (g.index ? g.index.count : (g.attributes.position?.count ?? 0)) / 3;
        objects.push(o.name || o.type);
      }
    }
    for (const c of o.children) visit(c, hud, show);
  };
  visit(scene, false, true);
  return { calls, triangles, lights, objects };
}

function Rays({ hub }: { hub: XrPointerHub }) {
  const lines = useMemo(
    () =>
      hub.controllers.map(() => {
        const g = new BufferGeometry();
        g.setAttribute('position', new Float32BufferAttribute([0, 0, 0, 0, 0, -1], 3));
        const line = new Line(g, new LineBasicMaterial({ color: '#f6eedf', transparent: true, opacity: 0.7, depthTest: false }));
        line.renderOrder = 22;
        line.userData.hud = 'root';
        line.name = 'strahl';
        line.frustumCulled = false;
        return line;
      }),
    [hub],
  );
  useEffect(
    () => () =>
      lines.forEach((l) => {
        l.geometry.dispose();
        (l.material as LineBasicMaterial).dispose();
      }),
    [lines],
  );
  // Dieser Baustein hängt als erster ein: sein Bild-Schritt läuft vor dem der Tafeln, die Lage der Hände ist frisch.
  useFrame((_, __, frame) => {
    hub.update(frame as XRFrame | undefined);
    lines.forEach((line, i) => {
      line.scale.z = hub.rayLength(i);
      (line.material as LineBasicMaterial).color.set(hub.isHovering(i) ? '#f0b54a' : '#f6eedf');
    });
  });
  return (
    <>
      {hub.controllers.map((controller, i) => (
        <primitive key={i} object={controller}>
          <primitive object={lines[i]!} />
        </primitive>
      ))}
    </>
  );
}

/** HUD-Tasten der Controller: Kanten erkennen, Aktionen ohne Welt-Eingabe auslösen. */
function useXrButtons(gl: WebGLRenderer, spec: HudSpec, mode: string, handle: (action: string) => void, onToolStep?: (dir: -1 | 1) => void): void {
  const prev = useRef(new Map<string, boolean>());
  const stick = useRef(0);
  const bindings = useMemo(() => {
    const worldInputs = new Set(spec.actions.filter((a) => a.worldInput).map((a) => a.id));
    return bindingsFor(spec, mode, 'xr-controller').filter((b) => !worldInputs.has(b.action) && XR_BUTTONS[b.input]);
  }, [spec, mode]);
  useFrame(() => {
    const session = gl.xr.getSession();
    if (!session) return;
    const sources = [...session.inputSources];
    for (const b of bindings) {
      const [hand, index] = XR_BUTTONS[b.input]!;
      const btn = sources.find((s) => s.handedness === hand)?.gamepad?.buttons[index];
      const down = Boolean(btn && (btn.pressed || btn.value > 0.5));
      const was = prev.current.get(b.input) ?? false;
      prev.current.set(b.input, down);
      if (down && !was) handle(b.action);
    }
    if (onToolStep) {
      const y = sources.find((s) => s.handedness === 'right')?.gamepad?.axes[3] ?? 0;
      const dir = y < -0.7 ? -1 : y > 0.7 ? 1 : 0;
      if (dir !== 0 && stick.current === 0) onToolStep(dir as -1 | 1);
      stick.current = dir;
    }
  });
}

const MAP_STORE = 'brett-und-blatt:vr-karte';

function readMapShown(): boolean {
  try {
    return globalThis.localStorage?.getItem(MAP_STORE) !== 'aus';
  } catch {
    return true;
  }
}

/**
 * Gemeinsames VR-Menü (alle Welten): Zustand und Tafeln. Die Inhalte melden Weltmenü, Leuteband und Ergebniskarte über
 * `xrMenuStore`; die Welten verdrahten nichts.
 */
function useXrMenu(gl: WebGLRenderer, spec: HudSpec, mode: string, view: XrView, hasMap: boolean) {
  const comfort = useSyncExternalStore(xrComfortSlot.subscribe, xrComfortSlot.get, xrComfortSlot.get);
  const people = useSyncExternalStore(xrPeopleSlot.subscribe, xrPeopleSlot.get, xrPeopleSlot.get);
  const result = useSyncExternalStore(xrResultSlot.subscribe, xrResultSlot.get, xrResultSlot.get);
  const [at, setAt] = useState<XrMenuPage | null>(null);
  const [mapShown, setMapShown] = useState(readMapShown);
  const [dismissed, setDismissed] = useState(0);
  const offsetOf = (p: XrMenuPage | null) => (p && 'offset' in p ? p.offset : 0);

  const press = (id: string) => {
    const colon = id.indexOf(':');
    const [kind, arg] = [id.slice(0, colon), id.slice(colon + 1)];
    const who = people?.value;
    const person = who?.people.find((p) => p.id === arg);
    if (id === 'menu:close') setAt(null);
    else if (id === 'menu:main') setAt({ page: 'main' });
    else if (id === 'menu:keys') setAt({ page: 'keys' });
    else if (id === 'menu:people') setAt({ page: 'people', offset: offsetOf(at) });
    else if (id === 'menu:leave') void gl.xr.getSession()?.end();
    else if (id === 'menu:map') {
      setMapShown(!mapShown);
      try {
        globalThis.localStorage?.setItem(MAP_STORE, mapShown ? 'aus' : 'an');
      } catch {
        // Speicher gesperrt: gilt nur für diese Sitzung.
      }
    } else if (id === 'people:prev') setAt({ page: 'people', offset: Math.max(0, offsetOf(at) - 1) });
    else if (id === 'people:next') {
      const pages = Math.ceil(xrOthers(who?.people ?? []).length / XR_PEOPLE_PER_PAGE);
      setAt({ page: 'people', offset: Math.min(Math.max(0, pages - 1), offsetOf(at) + 1) });
    } else if (id === 'report:yes' && at?.page === 'report') {
      who?.report?.(at.id);
      setAt({ page: 'people', offset: at.offset });
    } else if (kind === 'set') comfort?.value.find((c) => c.id === arg)?.toggle();
    else if (kind === 'mute' && person) who?.mute?.(arg, !person.muted);
    else if (kind === 'hide' && person) who?.hide?.(arg, !person.hidden);
    else if (kind === 'report') setAt({ page: 'report', id: arg, offset: offsetOf(at) });
    else if (kind === 'result' && result) {
      setDismissed(result.serial);
      result.value.actions.find((a) => a.id === arg)?.run();
    }
  };

  let tafel: OrtTafelProps | null = null;
  if (at) {
    const who = people?.value;
    tafel = {
      model: xrMenuTafel(at, {
        comfort: comfort?.value ?? [],
        people: who?.people ?? null,
        can: { mute: Boolean(who?.mute), hide: Boolean(who?.hide), report: Boolean(who?.report) },
        map: hasMap ? mapShown : null,
        keys: xrKeyLines(bindingsFor(spec, mode, 'xr-controller'), spec.actions, view === 'ego'),
      }),
      onPress: press,
    };
  } else if (result && result.serial !== dismissed) {
    tafel = { model: xrResultTafel(result.value), onPress: press };
  }
  return { tafel, menuOpen: at !== null, mapShown, openMenu: () => setAt({ page: 'main' }) };
}

/** HUD einer Welt in VR. */
export function XrHud(props: XrHudProps) {
  const { spec, mode, view, hotbar, info, map, mapPanel, carrier = null, bag, reactions, open, onOpen, onAction, onToolStep, onCapture, onFeedback, marker, leftHanded, tafel, forearms } = props;
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const hub = useMemo(() => new XrPointerHub(gl), [gl]);
  useEffect(() => () => hub.dispose(), [hub]);
  hub.onCapture = onCapture ?? null;
  hub.onFeedback = onFeedback ?? null;
  // Erst nach ein paar Bildern legen: vorher trägt die Kamera noch die Lage vom Bildschirm.
  const [ready, setReady] = useState(false);
  const frames = useRef(0);
  const panels = useMemo(() => panelsFor(spec, view), [spec, view]);
  const panelOf = (widget: string, mount?: string) => panels.find((p) => p.widget === widget && (!mount || p.mount === mount)) ?? null;
  const has = (id: string) => spec.actions.some((a) => a.id === id);

  const handle = (action: string) => {
    if (action === 'bag') onOpen(open === 'bag' ? null : bag ? 'bag' : null);
    else if (action === 'radial') onOpen(open === 'radial' ? null : reactions ? 'radial' : null);
    else onAction(action);
  };
  // Anklopfende (#2467): nur die Raumleitung bekommt welche gemeldet. Neue melden sich mit Vibration und Ton.
  const knocking = useSyncExternalStore(subscribeXrKnocks, xrKnocks, xrKnocks);
  const knocker = knocking?.knocks[0] ?? null;
  const knockerId = knocker?.id ?? null;
  useEffect(() => {
    if (!knockerId) return;
    xrPulse(gl.xr.getSession(), null, 'select');
    hub.onFeedback?.('select');
  }, [knockerId, gl, hub]);
  const handleRef = useRef(handle);
  handleRef.current = handle;
  useXrButtons(gl, spec, mode, (a) => handleRef.current(a), onToolStep);

  const statsAt = useRef(0);
  useFrame(() => {
    if (!ready) {
      frames.current += 1;
      if (frames.current > 3) setReady(true);
    }
    const now = performance.now();
    if (now - statsAt.current < 250) return;
    statsAt.current = now;
    const views = gl.xr.isPresenting ? 2 : 1;
    const hud = measureHud(scene);
    (window as unknown as { __hudXr?: unknown }).__hudXr = {
      presenting: gl.xr.isPresenting,
      view,
      views,
      hud,
      budget: XR_HUD_BUDGET,
      perEye: { calls: Math.round(gl.info.render.calls / views), triangles: Math.round(gl.info.render.triangles / views) },
      open,
      knock: xrKnocks()?.knocks[0]?.id ?? null,
      handBar: (scene.getObjectByName('faecher')?.parent?.userData.hudMount as string | undefined) ?? null,
      hover: hub.controllers.map((_, i) => ({ hand: hub.handOf(i), region: hub.hoveredRegion(i) })),
    };
  });

  const hotbarHand = panelOf('hotbar', 'hand');
  const hotbarEdge = panelOf('hotbar', 'diorama-edge');
  const infoPanel = panelOf('goal') ?? panelOf('status') ?? panelOf('feed');
  const windowPanel = panelOf('containerWindow');
  const mapSpec = panelOf('minimap');
  // Die Klopf-Tafel nimmt den Platz der Karte (ohne Karte den der Anzeige-Tafel), damit das HUD im Budget bleibt.
  const menu = useXrMenu(gl, spec, mode, view, Boolean(mapSpec && (map || mapPanel)));
  // Menü und Ergebnis liegen allein vor dem Körper (Budget); Anklopfen bleibt sichtbar.
  const covered = menu.tafel !== null;
  const mapOn = menu.mapShown && !covered;
  const knockOverMap = Boolean(knocker && mapSpec && (map || mapPanel) && mapOn);
  const knockOverInfo = Boolean(knocker && !knockOverMap);
  const buttons: HandBarButton[] = [];
  if (bag && has('bag')) buttons.push({ id: 'bag', label: 'Beutel', active: open === 'bag' });
  if (has('mode')) buttons.push({ id: 'mode', label: 'Modus' });
  if (reactions && has('radial')) buttons.push({ id: 'radial', label: reactions.label ?? 'Reaktionen', active: open === 'radial' });

  return (
    <XrHudContext.Provider value={hub}>
    <XrCarrierContext.Provider value={carrier}>
      <Rays hub={hub} />
      {ready && (
        <group userData={{ hud: 'root' }}>
          {hotbar && hotbarHand && !covered && (
            <HandBar
              slots={hotbar.slots}
              selected={hotbar.selected}
              onSelect={hotbar.onSelect}
              buttons={buttons}
              onButton={(id) => handleRef.current(id)}
              handPanel={hotbarHand}
              edgePanel={hotbarEdge}
              holdHand={leftHanded ? 'right' : 'left'}
              forearm={forearms ? () => forearms.current[leftHanded ? 'right' : 'left'] ?? null : null}
              {...(hotbar.colorOf ? { colorOf: hotbar.colorOf } : {})}
              {...(hotbar.hideCounts ? { hideCounts: true } : {})}
            />
          )}
          {infoPanel && !tafel && !knockOverInfo && !covered && (
            <InfoPanel3D
              panel={infoPanel}
              info={{
                ...info,
                // Ohne Leiste trägt die Anzeige-Tafel die Knöpfe (Reaktionen) selbst.
                feed: !hotbar && reactions && has('radial') ? [...(info.feed ?? []), { id: 'xr-reaktionen', text: reactions.label ?? 'Reaktionen', actions: [{ label: open === 'radial' ? 'Schließen' : (reactions.label ?? 'Reaktionen'), onPress: () => handleRef.current('radial') }] }] : info.feed,
              }}
            />
          )}
          {windowPanel && open === 'bag' && bag && !covered && <WindowPanel3D panel={windowPanel} title={bag.title} {...(bag.hint ? { hint: bag.hint } : {})} tiles={bag.tiles} onPick={bag.onPick} onClose={() => onOpen(null)} />}
          {map && mapSpec && !tafel && !knockOverMap && mapOn && <MapPanel3D panel={mapSpec} map={map} />}
          {mapPanel && !map && mapSpec && !tafel && !knockOverMap && mapOn && mapPanel(mapSpec)}
          {tafel && !covered && <OrtTafel3D {...tafel} />}
          {menu.tafel && <OrtTafel3D key={menu.tafel.model.id} {...menu.tafel} />}
          {/* Mit Zielrahmen und offenem Fenster wäre das Budget voll: dann erst das Fenster schließen. */}
          {!menu.menuOpen && !(open !== null && marker?.parent) && <MenuKnob holdHand={leftHanded ? 'right' : 'left'} onPress={menu.openMenu} />}
          {knocking && knocker && <KnockPanel3D panel={XR_KNOCK_PANEL} knocker={knocker} more={knocking.knocks.length - 1} onAnswer={knocking.answer} />}
          {windowPanel && open === 'radial' && reactions && !covered && <WindowPanel3D panel={windowPanel} title={reactions.label ?? 'Reaktionen'} tiles={reactions.tiles} onPick={reactions.onPick} onClose={() => onOpen(null)} />}
        </group>
      )}
      {marker?.parent && createPortal(<TargetMarker ref={marker.ref} label={marker.label} size={marker.size ?? 1} />, marker.parent)}
    </XrCarrierContext.Provider>
    </XrHudContext.Provider>
  );
}
