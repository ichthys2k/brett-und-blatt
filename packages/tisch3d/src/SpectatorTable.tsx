/**
 * Zuschauertisch in einer fremden Welt (Mutschelbach): zeichnet eine Tischbeschreibung mit `TableView`, passend auf
 * die Kantenlänge `size`. Ohne Kulisse, ohne Lichter, ohne Eingaben; Züge werden wie am Spieltisch bewegt.
 * Braucht nur einen umgebenden R3F-Canvas.
 */
import type { TableSpec } from '@brett-und-blatt/engine';
import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import type { Group, Object3D } from 'three';
import { fitExtent, spectatorExtent, unionExtent, type Extent } from './spectatorExtent';
import { TableHostProvider, TableView, type TableHost } from './TableView';

export interface SpectatorTableProps {
  /** Tisch aus der Zuschauersicht (`table(view, [], null)`). */
  spec: TableSpec;
  /** Kantenlänge (in Welteinheiten), in die alles passen muss. */
  size: number;
}

const HOST: TableHost = {
  useGrab: () => ({ held: null, begin: () => {}, layer: null }),
  Knock: ({ children }) => <>{children}</>,
  Button: () => null,
  Bowl: () => null,
  // Grundkörper statt geladener 3D-Figuren: kein Nachladen, weniger Dreiecke.
  figureSet: 'classic',
};

const noRaycast = () => {};

/** Keine Treffer für Zeiger und Strahlen; die Welt klickt durch den Tischinhalt hindurch. */
function disableRaycast(root: Object3D) {
  root.traverse((o) => {
    o.raycast = noRaycast;
  });
}

export function SpectatorTable({ spec, size }: SpectatorTableProps) {
  const group = useRef<Group>(null);
  const passive = useMemo<TableSpec>(() => ({ ...spec, actions: [] }), [spec]);
  // Der Ausschnitt wächst nur, damit der Tisch nicht bei jedem Zug springt.
  const seen = useRef<Extent | null>(null);
  const extent = useMemo(() => {
    const now = spectatorExtent(passive);
    seen.current = seen.current ? unionExtent(seen.current, now) : now;
    return seen.current;
  }, [passive]);
  const fit = fitExtent(extent, size);

  useLayoutEffect(() => {
    if (group.current) disableRaycast(group.current);
  });
  // Später dazukommende Netze (Animationen, nachgeladene Modelle) ebenfalls stumm schalten.
  const frame = useRef(0);
  useFrame(() => {
    if (++frame.current % 20 === 0 && group.current) disableRaycast(group.current);
  });

  return (
    <group ref={group} position={[fit.x, 0, fit.z]} scale={fit.scale}>
      <TableHostProvider value={HOST}>
        <TableView spec={passive} onMove={() => {}} floatingButtons={false} passive />
      </TableHostProvider>
    </group>
  );
}
