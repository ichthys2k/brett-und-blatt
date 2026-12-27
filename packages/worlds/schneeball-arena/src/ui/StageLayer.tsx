import { FLAG_WET, type PingKind } from '@brett-und-blatt/strategie/light';
import { StratStage } from '@brett-und-blatt/strategie/stage';
import { memo, useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';

import { MAPS, type MapId } from '../maps';
import { ARENA_ACTOR_KINDS } from '../view';
import { Ball } from './Ball';
import { BakeryProps, BellProps, GiantProps } from './Mechanics';
import { lookOf } from './scenery';
import type { ArenaSession } from './session';
import { Snowfall } from './Snowfall';
import { KIND, isThingKind } from './targets';

/* Bühne mit Zeiger und Fingern: laufen, Ziel wählen, Zeichen setzen, zoomen. */

const START = { x: -30, z: 0, dist: 19 };

const Stage = memo(function Stage({ session, team, mapId }: { session: ArenaSession; team: 1 | 2; mapId: MapId }) {
  const { layout } = MAPS[mapId];
  const look = lookOf(mapId);
  return (
    <StratStage
      size={layout.size}
      cell={1}
      kinds={ARENA_ACTOR_KINDS}
      book={session.book}
      ground={session.ground}
      live={session.live}
      myTeam={team}
      theme="schnee"
      scenery={look.scenery}
      glows={look.glows}
      water={layout.water}
      floor={layout.floor}
      start={START}
      minDist={12}
      maxDist={30}
      follow={session.follow}
      apiRef={session.apiRef}
      onTick={session.tick}
    >
      <Snowfall session={session} />
      {MAPS[mapId].event?.kind === 'kugel' && <Ball session={session} />}
      {MAPS[mapId].event?.kind === 'glocken' && <BellProps session={session} />}
      {MAPS[mapId].event?.kind === 'riese' && <GiantProps session={session} />}
      {MAPS[mapId].bakery && <BakeryProps session={session} team={team} />}
    </StratStage>
  );
});

export interface StageLayerProps {
  session: ArenaSession;
  team: 1 | 2;
  mapId: MapId;
  /** Nächster Klick setzt dieses Zeichen. */
  pingArm: PingKind | null;
  onPinged: () => void;
  advance: boolean;
  onAdvanced: () => void;
  onStall: () => void;
  onDevice: (d: 'maus' | 'finger') => void;
}

export function StageLayer({ session, team, mapId, pingArm, onPinged, advance, onAdvanced, onStall, onDevice }: StageLayerProps) {
  const root = useRef<HTMLDivElement>(null);
  const right = useRef<number | null>(null);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef(0);
  const tap = useRef<{ id: number; x: number; y: number; at: number } | null>(null);

  const local = (e: { clientX: number; clientY: number }) => {
    const r = root.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  // Mausrad ohne `passive`, damit die Seite nicht mitrollt.
  useEffect(() => {
    const el = root.current;
    if (!el) return undefined;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = local(e);
      session.apiRef.current?.zoom(e.deltaY > 0 ? 1.12 : 1 / 1.12, p.x, p.y);
    };
    const leave = () => {
      session.pointer = null;
    };
    el.addEventListener('wheel', wheel, { passive: false });
    document.addEventListener('mouseleave', leave);
    return () => {
      el.removeEventListener('wheel', wheel);
      document.removeEventListener('mouseleave', leave);
    };
  }, [session]);

  // Rechte Taste gehalten: Die Figur folgt dem Zeiger.
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (right.current === null || !session.pointer) return;
      const g = session.pointerGround();
      if (g) session.moveTo(g[0], g[1], true);
    }, 220);
    const release = (e: PointerEvent) => {
      if (e.button === 2) right.current = null;
    };
    window.addEventListener('pointerup', release);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('pointerup', release);
    };
  }, [session]);

  const foeAt = (x: number, y: number, slack: number): number | null => {
    const api = session.apiRef.current;
    const f = session.frame;
    if (!api || !f) return null;
    return api.actorAt(x, y, (id) => {
      const v = session.book.byId.get(id)!;
      return v.team !== f.team && v.kind !== KIND.stall && !isThingKind(v.kind) && v.dry > 0 && !(v.flags & FLAG_WET);
    }, slack);
  };
  const stallAt = (x: number, y: number): boolean => {
    const f = session.frame;
    return Boolean(f && session.apiRef.current?.actorAt(x, y, (id) => session.book.byId.get(id)!.kind === KIND.stall && session.book.byId.get(id)!.team === f.team, 4) != null);
  };
  /** Weltpunkt unter dem Zeiger als Zeichen oder Vorrücken; `true`, wenn der Klick damit verbraucht ist. */
  const special = (p: { x: number; y: number }, alt: boolean): boolean => {
    const g = session.apiRef.current?.groundAt(p.x, p.y);
    if (!g) return true;
    if (pingArm || alt) {
      session.ping(pingArm ?? 'hierhin', g[0], g[1]);
      onPinged();
      return true;
    }
    if (advance) {
      session.advanceTo(g[0], g[1]);
      onAdvanced();
      return true;
    }
    return false;
  };

  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    const p = local(e);
    if (e.pointerType !== 'mouse') {
      onDevice('finger');
      fingers.current.set(e.pointerId, p);
      tap.current = fingers.current.size === 1 ? { id: e.pointerId, ...p, at: performance.now() } : null;
      pinch.current = 0;
      return;
    }
    onDevice('maus');
    session.pointer = p;
    if (e.button === 2) {
      if (session.aiming) return session.cancelAim();
      if (pingArm || advance) {
        onPinged();
        onAdvanced();
      }
      const id = foeAt(p.x, p.y, 8);
      if (id !== null) return session.target(id);
      const g = session.apiRef.current?.groundAt(p.x, p.y);
      if (g) {
        session.moveTo(g[0], g[1]);
        right.current = e.pointerId;
      }
      return;
    }
    if (e.button !== 0 || special(p, e.altKey)) return;
    if (session.aiming) return session.release();
    if (stallAt(p.x, p.y)) return onStall();
    const id = session.apiRef.current?.actorAt(p.x, p.y, undefined, 6) ?? null;
    session.live.selected.clear();
    if (id !== null) session.live.selected.add(id);
  };
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    const p = local(e);
    if (e.pointerType === 'mouse') {
      session.pointer = p;
      return;
    }
    if (!fingers.current.has(e.pointerId)) return;
    fingers.current.set(e.pointerId, p);
    if (tap.current && Math.hypot(p.x - tap.current.x, p.y - tap.current.y) > 14) tap.current = null;
    if (fingers.current.size === 2) {
      const [a, b] = [...fingers.current.values()];
      const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      if (pinch.current > 0 && d > 10) session.apiRef.current?.zoom(pinch.current / d);
      pinch.current = d;
    }
  };
  const up = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse') return;
    fingers.current.delete(e.pointerId);
    const t = tap.current;
    if (!t || t.id !== e.pointerId || performance.now() - t.at > 600) return;
    tap.current = null;
    if (special(t, false)) return;
    const id = foeAt(t.x, t.y, 16);
    if (id !== null) return session.target(id);
    if (stallAt(t.x, t.y)) return onStall();
    const g = session.apiRef.current?.groundAt(t.x, t.y);
    if (g) session.moveTo(g[0], g[1]);
  };
  const drop = (e: ReactPointerEvent<HTMLDivElement>) => {
    fingers.current.delete(e.pointerId);
    tap.current = null;
  };

  return (
    <div
      ref={root}
      className={`sba-stage${pingArm || advance ? ' sba-stage-aim' : ''}`}
      data-arena-stage=""
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={drop}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse' && !session.settings.follow) return;
        if (e.pointerType === 'mouse') session.pointer = null;
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Stage session={session} team={team} mapId={mapId} />
    </div>
  );
}
