import { boxCenterSize, mergeBoxesAlongX, placementBox, type KenneyPlacement } from '@brett-und-blatt/kenney3d/light';
import type { GipfelStaticBlock } from './courses';

/*
 * Kurse aus Kenney-Teilen (#1851): Ein Kurs beschreibt seine Strecke als Liste von Platzierungen (`GipfelCourseSpec.kenney`).
 * Tragende Teile (`solid`) ergeben über die Manifest-Boxen des Kenney-Baukastens unsichtbare Kollisionsblöcke; gezeichnet
 * wird alles vom Kenney-Renderer statt der Voxel-Podeste. Rein, ohne three, React oder Rapier.
 */

/** Ein Kenney-Teil eines Kurses; `solid` macht es tragend (Kollision aus der Manifest-Box), sonst ist es Deko. */
export interface GipfelKenneyPart extends KenneyPlacement {
  solid?: boolean;
}

/**
 * Kollisionsblöcke aus den tragenden Teilen: Weltboxen, gleich hohe Reihen entlang x zusammengefasst (keine inneren
 * Kanten), als `hidden`-Blöcke, damit die Voxel-Darstellung sie auslässt.
 */
export function kenneySolidBlocks(parts: readonly GipfelKenneyPart[], prefix: string): GipfelStaticBlock[] {
  const boxes = mergeBoxesAlongX(parts.filter((p) => p.solid).map((p) => placementBox(p)));
  return boxes.map((b, i) => {
    const { center, size } = boxCenterSize(b);
    return { id: `${prefix}-${i + 1}`, center, size, theme: 'wiese', hidden: true };
  });
}
