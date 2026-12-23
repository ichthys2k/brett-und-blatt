import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  EMPTY_WAYPOINTS,
  WAYPOINTS_KEY,
  activateWaypoint,
  addWaypoint,
  parseWaypointBook,
  removeWaypoint,
  updateWaypoint,
  withWaypointWorld,
  type Waypoint,
  type WaypointSet,
} from './light/fullMap';

/* Wegpunkte einer Welt, dauerhaft nur auf diesem Gerät (die Web-App führt den Schlüssel je Spielerpass). */

function load(world: string | null): WaypointSet {
  if (!world) return EMPTY_WAYPOINTS;
  try {
    return parseWaypointBook(window.localStorage.getItem(WAYPOINTS_KEY))[world] ?? EMPTY_WAYPOINTS;
  } catch {
    return EMPTY_WAYPOINTS;
  }
}

function save(world: string, set: WaypointSet): void {
  try {
    const book = parseWaypointBook(window.localStorage.getItem(WAYPOINTS_KEY));
    window.localStorage.setItem(WAYPOINTS_KEY, JSON.stringify(withWaypointWorld(book, world, set)));
  } catch {
    // Speicher gesperrt oder voll: gilt bis zum Neuladen.
  }
}

export interface Waypoints extends WaypointSet {
  /** Neuer aktiver Wegpunkt; `null`, wenn die Liste voll ist. */
  add: (x: number, z: number, y?: number) => Waypoint | null;
  change: (id: string, patch: Partial<Pick<Waypoint, 'name' | 'symbol' | 'color'>>) => void;
  remove: (id: string) => void;
  activate: (id: string | null) => void;
}

export function useWaypoints(world: string | null): Waypoints {
  const [state, setState] = useState(() => ({ world, set: load(world) }));
  // Beim Weltwechsel sofort die neue Liste, ohne Zwischenbild mit der alten.
  const set = state.world === world ? state.set : load(world);
  useEffect(() => {
    setState({ world, set: load(world) });
  }, [world]);
  const apply = useCallback(
    (change: (prev: WaypointSet) => WaypointSet) => {
      if (!world) return;
      const next = change(load(world));
      save(world, next);
      setState({ world, set: next });
    },
    [world],
  );
  const add = useCallback(
    (x: number, z: number, y?: number) => {
      if (!world) return null;
      const id = `w${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
      const made = addWaypoint(load(world), x, z, id, y);
      if (!made) return null;
      apply(() => made.set);
      return made.point;
    },
    [world, apply],
  );
  const change = useCallback((id: string, patch: Parameters<Waypoints['change']>[1]) => apply((s) => updateWaypoint(s, id, patch)), [apply]);
  const remove = useCallback((id: string) => apply((s) => removeWaypoint(s, id)), [apply]);
  const activate = useCallback((id: string | null) => apply((s) => activateWaypoint(s, id)), [apply]);
  return useMemo(() => ({ points: set.points, active: set.active, add, change, remove, activate }), [set, add, change, remove, activate]);
}
