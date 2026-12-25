import { forwardRef, useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';

import { STICKER_BOX, STICKER_IDS, stickerLayers, type StickerId } from '../sticker';

/*
 * Liegende Funde als dicke, drehende Aufkleber: ein Stapel dünner Scheiben hintereinander, die der Stanzrand des Bildes
 * ausschneidet (vorn und hinten das Bild, dazwischen die weiße Schnittkante). Alle Funde teilen sich ein Netz und ein Bildblatt,
 * das bleibt ein einziger Zeichenaufruf.
 */

/** Kantenlänge und Dicke eines Aufklebers in Metern. */
export const STICKER_SIZE = 1.3;
export const STICKER_DEPTH = 0.16;
/** Scheiben von der Vorder- bis zur Rückseite; dicht genug, dass die Kante auch von der Seite geschlossen wirkt. */
export const STICKER_SLICES = 9;

const COLUMNS = 5;
const ROWS = Math.ceil(STICKER_IDS.length / COLUMNS);
const CELL = 192;

/** Platz eines Aufklebers im Bildblatt. */
export const stickerCell = (id: StickerId): number => STICKER_IDS.indexOf(id);

/** Die Scheiben eines Aufklebers; `face` ist 1 für Vorder- und Rückseite, 0 für die Kante dazwischen. */
export function sliceGeometry(): THREE.BufferGeometry {
  const position: number[] = [];
  const uv: number[] = [];
  const face: number[] = [];
  const index: number[] = [];
  const h = STICKER_SIZE / 2;
  for (let s = 0; s < STICKER_SLICES; s += 1) {
    const z = (s / (STICKER_SLICES - 1) - 0.5) * STICKER_DEPTH;
    const outer = s === 0 || s === STICKER_SLICES - 1 ? 1 : 0;
    const at = s * 4;
    position.push(-h, -h, z, h, -h, z, h, h, z, -h, h, z);
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    face.push(outer, outer, outer, outer);
    index.push(at, at + 1, at + 2, at, at + 2, at + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('face', new THREE.Float32BufferAttribute(face, 1));
  g.setIndex(index);
  return g;
}

/** Alle Aufkleber auf einem Blatt, direkt aus den Pfaden gezeichnet (nichts zu laden). */
function paintSheet(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = COLUMNS * CELL;
  canvas.height = ROWS * CELL;
  const g = canvas.getContext('2d');
  if (!g) return canvas;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  STICKER_IDS.forEach((id, i) => {
    g.setTransform(CELL / STICKER_BOX, 0, 0, CELL / STICKER_BOX, (i % COLUMNS) * CELL, Math.floor(i / COLUMNS) * CELL);
    for (const layer of stickerLayers(id)) {
      const path = new Path2D(layer.d);
      if (layer.fill !== 'none') {
        g.fillStyle = layer.fill;
        g.fill(path);
      }
      g.lineWidth = layer.width;
      g.strokeStyle = layer.stroke;
      g.stroke(path);
    }
  });
  return canvas;
}

function stickerMaterial(map: THREE.Texture): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, toneMapped: false });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float face;\nattribute float cell;\nvarying float vFace;')
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>\nvFace = face;\nvMapUv = vec2((uv.x + mod(cell, ${COLUMNS}.0)) / ${COLUMNS}.0, 1.0 - (floor((cell + 0.5) / ${COLUMNS}.0) + 1.0 - uv.y) / ${ROWS}.0);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vFace;')
      // Die Kante nimmt vom Bild nur den Umriss.
      .replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\nif (vFace < 0.5) diffuseColor.rgb = vec3(0.74, 0.72, 0.8);');
  };
  material.customProgramCacheKey = () => 'sng-sticker';
  return material;
}

/** Instanzen je liegendem Fund; der Platz im Bildblatt steht im Attribut `cell`. */
export const Funde = forwardRef<THREE.InstancedMesh, { max: number }>(function Funde({ max }, ref) {
  const [made] = useState(() => {
    const geometry = sliceGeometry();
    geometry.setAttribute('cell', new THREE.InstancedBufferAttribute(new Float32Array(max), 1));
    const map = new THREE.CanvasTexture(paintSheet());
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    return { geometry, map, material: stickerMaterial(map) };
  });
  useEffect(
    () => () => {
      made.geometry.dispose();
      made.material.dispose();
      made.map.dispose();
    },
    [made],
  );
  const args = useMemo(() => [made.geometry, made.material, max] as const, [made, max]);
  return <instancedMesh ref={ref} args={[...args]} frustumCulled={false} />;
});
