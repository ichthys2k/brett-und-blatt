import { boxFromDrag, unitsInLasso, unitsInRect, type ScreenPoint, type SelectableUnit } from '@brett-und-blatt/hud/light';
import { useEffect, useRef, useState } from 'react';
import type { ActorBook, ActorView } from '../light';
import type { StageApi, StageLive } from '../stage/types';

/*
 * Zeiger und Finger über der Bühne, gemeinsam für die von oben gelenkten Spiele. Maus: links ziehen = Rahmen, Klick = wählen, Doppelklick = alle der Art, rechts =
 * naheliegender Befehl, Mitte ziehen = Kamera, Rad = Zoom. Finger: ziehen = Kamera, tippen = wählen oder losschicken,
 * lange drücken und ziehen (oder „Auswählen“) = umkreisen, zwei Finger = zoomen.
 */

const DRAG_PX = 8;
const TOUCH_DRAG_PX = 12;
const HOLD_MS = 380;
const DOUBLE_MS = 340;

/** Was Zeiger und Controller vom Stand der Ansicht brauchen. */
export interface StratInputSession {
  api: { current: StageApi | null };
  readonly book: ActorBook;
  readonly live: StageLive;
  readonly team: 1 | 2;
  /** Der nächste Klick gehört diesem Befehl; `build` zieht am Finger ein Geisterbild. */
  readonly targeting: { mode: string } | null;
  ghost?: { x: number; z: number } | null;
  pointer: { x: number; y: number; touch: boolean } | null;
  isOwnUnit: (id: number) => boolean;
  isOwnBuilding: (id: number) => boolean;
  selectedUnits(): ActorView[];
  ownUnits(): ActorView[];
}
/** Handlungen, die Maus, Finger und Controller gemeinsam auslösen. */
export interface StratInputActions {
  readonly s: StratInputSession;
  shift: boolean;
  select(ids: readonly number[], add?: boolean): void;
  selectArea(ids: readonly number[], add: boolean): void;
  selectKindOnScreen(id: number, add: boolean): void;
  selectFighters(): void;
  clear(): void;
  /** Antippen mit Auswahl: Soll dieses Ziel gewählt statt bearbeitet werden? */
  tapSelects(target: ActorView): boolean;
  context(targetId: number | null, x: number, z: number, q?: boolean): boolean;
  target(x: number, z: number, targetId: number | null, keep?: boolean): void;
  advanceTo(x: number, z: number, targetId: number | null): void;
  /** Zeichen fürs Team (Alt-Klick); fehlt im Einzelspiel. */
  ping?(kind: 'hierhin', at: { x: number; z: number }): void;
  escape(): boolean;
  nextIdle(): void;
  nextGroup(): void;
}

export interface InputLayerProps {
  /** Präfix der CSS-Klassen des Spiels, z. B. `fbl`. */
  prefix: string;
  actions: StratInputActions;
  /** Finger wählt mit einem Zug aus statt die Kamera zu schieben. */
  lasso: boolean;
  onLassoDone: () => void;
  /** Lage des Zeigers für den Namen unter der Maus; `null` = keiner. */
  onHover: (at: { x: number; y: number; id: number } | null) => void;
}

type Mode = 'press' | 'rect' | 'lasso' | 'pan' | 'ghost';
interface Press {
  id: number;
  mouse: boolean;
  start: ScreenPoint;
  last: ScreenPoint;
  points: ScreenPoint[];
  mode: Mode;
  add: boolean;
  held: boolean;
  timer: ReturnType<typeof setTimeout> | null;
}

export function InputLayer({ prefix, actions, lasso, onLassoDone, onHover }: InputLayerProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [shape, setShape] = useState<{ mode: Mode; points: ScreenPoint[] } | null>(null);
  const [grab, setGrab] = useState(false);
  const latest = useRef({ actions, lasso, onLassoDone, onHover });
  latest.current = { actions, lasso, onLassoDone, onHover };

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let press: Press | null = null;
    const fingers = new Map<number, ScreenPoint>();
    let pinch: { dist: number; mid: ScreenPoint } | null = null;
    let lastClick: { at: number; id: number | null } = { at: 0, id: null };
    let hoverAt = 0;

    const pointOf = (e: PointerEvent | WheelEvent): ScreenPoint => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const api = () => latest.current.actions.s.api.current;
    const units = (): SelectableUnit[] => {
      const { s } = latest.current.actions;
      const stage = api();
      if (!stage) return [];
      return s.book.list
        .filter((v) => s.isOwnUnit(v.id) || s.isOwnBuilding(v.id))
        .map((v) => {
          const p = stage.toScreen(v.x, 0.6, v.z);
          return { id: String(v.id), name: '', x: p?.x ?? null, y: p?.y ?? null };
        });
    };
    const pickAt = (p: ScreenPoint, slack: number): number | null => {
      const { s } = latest.current.actions;
      const stage = api();
      if (!stage) return null;
      return stage.actorAt(p.x, p.y, s.isOwnUnit, slack) ?? stage.actorAt(p.x, p.y, undefined, slack);
    };
    const orderPick = (p: ScreenPoint, slack: number): number | null => {
      const stage = api();
      const { s } = latest.current.actions;
      // Die Gewählten selbst sind nie ihr Ziel.
      return stage?.actorAt(p.x, p.y, (id) => !s.live.selected.has(id), slack) ?? null;
    };
    const panBy = (from: ScreenPoint, to: ScreenPoint) => {
      const stage = api();
      const a = stage?.groundAt(from.x, from.y);
      const b = stage?.groundAt(to.x, to.y);
      if (stage && a && b) stage.pan(a[0] - b[0], a[1] - b[1]);
    };
    const end = () => {
      if (press?.timer) clearTimeout(press.timer);
      press = null;
      setShape(null);
      setGrab(false);
    };
    const select = (mode: 'rect' | 'lasso', points: ScreenPoint[], add: boolean) => {
      const list = units();
      const ids = mode === 'rect' ? unitsInRect(list, boxFromDrag(points[0]!, points[points.length - 1]!)) : unitsInLasso(list, points);
      latest.current.actions.selectArea(ids.map(Number), add);
    };
    const ghostTo = (p: ScreenPoint) => {
      const g = api()?.groundAt(p.x, p.y);
      if (g) latest.current.actions.s.ghost = { x: g[0], z: g[1] };
    };

    const click = (p: ScreenPoint, add: boolean, alt: boolean) => {
      const { actions: a } = latest.current;
      const g = api()?.groundAt(p.x, p.y);
      if (!g) return;
      if (a.s.targeting) return a.target(g[0], g[1], orderPick(p, 3), add);
      if (alt && a.ping) return a.ping('hierhin', { x: g[0], z: g[1] });
      const id = pickAt(p, 4);
      const now = performance.now();
      if (id !== null && lastClick.id === id && now - lastClick.at < DOUBLE_MS) {
        lastClick = { at: 0, id: null };
        return a.selectKindOnScreen(id, add);
      }
      lastClick = { at: now, id };
      if (id !== null) a.select([id], add);
      else if (!add) a.clear();
    };

    const tap = (p: ScreenPoint) => {
      const { actions: a } = latest.current;
      const s = a.s;
      const g = api()?.groundAt(p.x, p.y);
      if (!g) return;
      if (s.targeting?.mode === 'build') return ghostTo(p);
      if (s.targeting) return a.target(g[0], g[1], orderPick(p, 16), false);
      const id = pickAt(p, 16);
      const now = performance.now();
      if (id !== null && lastClick.id === id && now - lastClick.at < DOUBLE_MS && s.isOwnUnit(id)) {
        lastClick = { at: 0, id: null };
        return a.selectKindOnScreen(id, false);
      }
      lastClick = { at: now, id };
      const units = s.selectedUnits();
      // Eine eigene Figur oder ein fertiges eigenes Gebäude wird gewählt, alles andere ist mit einer Auswahl das Ziel.
      if (id !== null && s.isOwnUnit(id)) return a.select([id]);
      if (units.length > 0) {
        const v = id === null ? undefined : s.book.byId.get(id);
        if (!v) a.context(null, g[0], g[1]);
        else if (a.tapSelects(v)) a.select([v.id]);
        else if (!a.context(v.id, g[0], g[1]) && v.team === s.team) a.select([v.id]);
        return;
      }
      if (id !== null) return a.select([id]);
      a.clear();
    };

    const down = (e: PointerEvent) => {
      const p = pointOf(e);
      const { actions: a } = latest.current;
      a.s.pointer = { ...p, touch: e.pointerType !== 'mouse' };
      (document.activeElement as HTMLElement | null)?.blur?.();
      if (e.pointerType === 'mouse') {
        e.preventDefault();
        if (e.button === 2) {
          if (a.s.targeting) return void a.escape();
          const g = api()?.groundAt(p.x, p.y);
          if (g) a.context(orderPick(p, 3), g[0], g[1], e.shiftKey);
          return;
        }
        if (e.button !== 0 && e.button !== 1) return;
        el.setPointerCapture?.(e.pointerId);
        press = { id: e.pointerId, mouse: true, start: p, last: p, points: [p], mode: e.button === 1 ? 'pan' : 'press', add: e.shiftKey, held: false, timer: null };
        if (e.button === 1) setGrab(true);
        return;
      }
      fingers.set(e.pointerId, p);
      el.setPointerCapture?.(e.pointerId);
      if (fingers.size === 2) {
        end();
        const [f, g] = [...fingers.values()] as [ScreenPoint, ScreenPoint];
        pinch = { dist: Math.hypot(f.x - g.x, f.y - g.y), mid: { x: (f.x + g.x) / 2, y: (f.y + g.y) / 2 } };
        return;
      }
      if (fingers.size > 2 || pinch) return;
      const next: Press = { id: e.pointerId, mouse: false, start: p, last: p, points: [p], mode: 'press', add: false, held: false, timer: null };
      next.timer = setTimeout(() => {
        if (press !== next || next.mode !== 'press' || latest.current.actions.s.targeting) return;
        next.held = true;
        setShape({ mode: 'lasso', points: [p] });
        navigator.vibrate?.(15);
      }, HOLD_MS);
      press = next;
    };

    const move = (e: PointerEvent) => {
      const p = pointOf(e);
      const { actions: a, lasso: wantLasso } = latest.current;
      if (e.pointerType === 'mouse') a.s.pointer = { ...p, touch: false };
      if (fingers.has(e.pointerId)) fingers.set(e.pointerId, p);
      if (pinch && fingers.size >= 2) {
        const [f, g] = [...fingers.values()] as [ScreenPoint, ScreenPoint];
        const dist = Math.max(20, Math.hypot(f.x - g.x, f.y - g.y));
        const mid = { x: (f.x + g.x) / 2, y: (f.y + g.y) / 2 };
        api()?.zoom(pinch.dist / dist, mid.x, mid.y);
        panBy(pinch.mid, mid);
        pinch = { dist, mid };
        return;
      }
      if (!press || press.id !== e.pointerId) {
        if (e.pointerType !== 'mouse') return;
        const now = performance.now();
        if (now - hoverAt < 60) return;
        hoverAt = now;
        const id = pickAt(p, 3);
        a.s.live.hovered = id;
        latest.current.onHover(id === null ? null : { x: p.x, y: p.y, id });
        return;
      }
      const far = Math.hypot(p.x - press.start.x, p.y - press.start.y);
      if (press.mode === 'press' && far >= (press.mouse ? DRAG_PX : TOUCH_DRAG_PX)) {
        if (press.timer) clearTimeout(press.timer);
        const building = a.s.targeting?.mode === 'build';
        if (press.mouse) press.mode = a.s.targeting ? 'press' : 'rect';
        else press.mode = building ? 'ghost' : press.held || wantLasso ? 'lasso' : 'pan';
        if (press.mode !== 'press') latest.current.onHover(null);
      }
      if (press.mode === 'pan') panBy(press.last, p);
      else if (press.mode === 'ghost') ghostTo({ x: p.x, y: p.y - 40 });
      else if (press.mode === 'rect') setShape({ mode: 'rect', points: [press.start, p] });
      else if (press.mode === 'lasso') {
        press.points.push(p);
        setShape({ mode: 'lasso', points: [...press.points] });
      }
      press.last = p;
    };

    const up = (e: PointerEvent) => {
      fingers.delete(e.pointerId);
      if (pinch) {
        if (fingers.size === 0) pinch = null;
        return;
      }
      if (!press || press.id !== e.pointerId) return;
      const done = press;
      const p = pointOf(e);
      end();
      if (done.mode === 'rect') select('rect', [done.start, p], done.add || e.shiftKey);
      else if (done.mode === 'lasso') {
        select('lasso', done.points, false);
        latest.current.onLassoDone();
      } else if (done.mode === 'press') {
        if (done.mouse) click(p, done.add || e.shiftKey, e.altKey);
        else tap(p);
      }
    };
    const cancel = (e: PointerEvent) => {
      fingers.delete(e.pointerId);
      if (fingers.size === 0) pinch = null;
      if (press?.id === e.pointerId) end();
    };
    const leave = () => {
      latest.current.actions.s.live.hovered = null;
      latest.current.actions.s.pointer = null;
      latest.current.onHover(null);
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = pointOf(e);
      const px = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY;
      api()?.zoom(Math.exp(Math.max(-160, Math.min(160, px)) * 0.0016), p.x, p.y);
    };
    const stop = (e: Event) => e.preventDefault();
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', cancel);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('wheel', wheel, { passive: false });
    el.addEventListener('contextmenu', stop);
    el.addEventListener('auxclick', stop);
    return () => {
      if (press?.timer) clearTimeout(press.timer);
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', cancel);
      el.removeEventListener('pointerleave', leave);
      el.removeEventListener('wheel', wheel);
      el.removeEventListener('contextmenu', stop);
      el.removeEventListener('auxclick', stop);
    };
  }, []);

  const box = shape?.mode === 'rect' ? boxFromDrag(shape.points[0]!, shape.points[1]!) : null;
  const aiming = actions.s.targeting !== null;
  return (
    <div ref={ref} className={`${prefix}-input${aiming ? ` ${prefix}-input-aim` : ''}${grab ? ` ${prefix}-input-grab` : ''}`} role="application" aria-label="Spielfeld" {...{ [`data-${prefix}-input`]: '' }}>
      {shape && (
        <svg className={`${prefix}-shape`} aria-hidden="true">
          {box ? (
            <rect x={box.x} y={box.y} width={box.width} height={box.height} />
          ) : shape.points.length < 2 ? (
            <circle cx={shape.points[0]!.x} cy={shape.points[0]!.y} r={34} />
          ) : (
            <polygon points={shape.points.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`).join(' ')} />
          )}
        </svg>
      )}
    </div>
  );
}
