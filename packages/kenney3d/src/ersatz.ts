/*
 * Eigene Formen statt eines Kenney-Modells in `KenneyMerged` (Comic-Bäume): Standort, Gefälltes und Sieb bleiben wie beim
 * Modell, nur die Ecken sind andere. Mit `loch` lässt das Netz die Ersatzteile im Kreis um die Kamera aus; dort zeichnet
 * sie jemand anderes feiner (er erfährt mit `gebaut`, welche Netze es gibt, und liest `geometry.userData.ersatz`).
 */
import type { Group, Material, Vector2 } from 'three';
import type { KenneyPlacement } from './light';

export interface KenneyErsatzTeil {
  /** Im Modellraum des ersetzten Modells; die Lage der Platzierung kommt wie gewohnt dazu. */
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
  /** Steht dann in `geometry.userData.ersatz`; nur solche Teile fallen ins Loch. */
  merke?: unknown;
}

export interface KenneyLoch {
  uLochMitte: { value: Vector2 };
  uLochWeit: { value: number };
}

export interface KenneyErsatz {
  /** Ändert er sich, werden die Netze neu gebaut. */
  id: string;
  /** `dreiecke`: so viele hat das Modell. `null` = das Modell zeichnen. */
  teil(p: KenneyPlacement, dreiecke: number): KenneyErsatzTeil | null;
  loch?: KenneyLoch;
  gebaut?(group: Group): () => void;
}

/** Hängt das Loch an einen Netz-Stoff (als letzte Anpassung, damit auch der Wind nichts mehr verschiebt). */
export function mitLoch<M extends Material>(material: M, loch: KenneyLoch): M {
  const vorher = material.onBeforeCompile.bind(material);
  const schluessel = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    vorher(shader, renderer);
    Object.assign(shader.uniforms, loch);
    shader.vertexShader = `attribute vec3 aLoch;\nuniform vec2 uLochMitte;\nuniform float uLochWeit;\n${shader.vertexShader}`.replace(
      '#include <project_vertex>',
      'if (aLoch.z > 0.5 && distance(uLochMitte, aLoch.xy) < uLochWeit) transformed = vec3(aLoch.x, 0.0, aLoch.y);\n#include <project_vertex>',
    );
  };
  material.customProgramCacheKey = () => `${schluessel()}|loch`;
  return material;
}
