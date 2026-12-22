/**
 * Kulisse eines laufenden Spiels (#1498): Tischart und Grundfläche bestimmt die erste Tischbeschreibung
 * des Spiels, damit später auftauchende Vorräte (geschlagene Steine) die Umgebung nicht verschieben.
 */
import { baseGameId, type TableSpec } from '@brett-und-blatt/engine';
import { useMemo, useRef } from 'react';
import { backdropFor, type BackdropChoice } from './registry';
import { tableFootprint, tableKindOf } from './tischart';
import type { BackdropCamera, Footprint, TableKind } from './types';

export interface StagedBackdrop extends BackdropChoice {
  kind: TableKind;
  footprint: Footprint;
  /** Blick der Kulisse für diese Grundfläche (falls sie einen eigenen hat). */
  camera?: BackdropCamera;
}

export function useBackdrop(gameId: string, spec: TableSpec | null, opts: { vr?: boolean; choice?: string | null } = {}): StagedBackdrop | null {
  const stage = useRef<{ gameId: string; kind: TableKind; footprint: Footprint } | null>(null);
  if (spec && stage.current?.gameId !== gameId) stage.current = { gameId, kind: tableKindOf(spec), footprint: tableFootprint(spec) };
  const staged = stage.current?.gameId === gameId ? stage.current : null;
  const { vr, choice } = opts;
  return useMemo(() => {
    if (!staged) return null;
    const pick = backdropFor({ gameId: baseGameId(gameId), kind: staged.kind, footprint: staged.footprint, vr, choice });
    return { ...pick, kind: staged.kind, footprint: staged.footprint, camera: vr ? undefined : pick.backdrop.camera?.(staged.footprint) };
  }, [gameId, staged, vr, choice]);
}
