/*
 * Statuslampen über den Häusern: läuft, wartet oder steht, an Farbe und Form zu unterscheiden. Was ein Haus gerade hat, sagt
 * `trouble` in `hill.ts`; hier stehen nur die Zuordnung und das Aussehen. Gezeichnet werden alle Lampen eines Bauplatzes auf einmal
 * (`LampLayer` in `scene.ts`).
 */
import { BUILDING, type BuildingNode } from '@brett-und-blatt/fabrik';
import { isWheel, type Hill, type Trouble } from '@brett-und-blatt/fabrik-gelaende/hill';
import { Color, InstancedBufferAttribute, InstancedBufferGeometry, MeshBasicMaterial, PlaneGeometry } from 'three';

/** Läuft: grüner Kreis. Wartet: gelbes Dreieck mit Ausrufezeichen. Steht: rotes Quadrat mit Querbalken. */
export const LAMP = { runs: 0, waits: 1, stands: 2 } as const;
export type Lamp = (typeof LAMP)[keyof typeof LAMP];

const LAMP_OF: Record<Trouble, Lamp> = {
  starved: LAMP.waits,
  dry: LAMP.waits,
  blocked: LAMP.stands,
  full: LAMP.stands,
  missing: LAMP.stands,
  empty: LAMP.stands,
  noheap: LAMP.stands,
};

/** Lampe eines Hauses. Grün gibt es nur, wo „läuft“ stimmt: Über Lagern, Bahnteilen, Kippen und Erdladern bleibt es sonst leer. */
export function lampOf(hill: Pick<Hill, 'trouble'>, b: BuildingNode): Lamp | null {
  const trouble = hill.trouble(b);
  if (trouble) return LAMP_OF[trouble];
  return b.type.kind === 'machine' || isWheel(b) ? LAMP.runs : null;
}

const TALL: ReadonlySet<number> = new Set([BUILDING.quarry, BUILDING.kiln]);
/** So hoch über dem Grund des Hauses beginnt die Lampe (Meter): über dem Dach und über den gelben Marken der Träger. */
export const lampHeight = (type: number): number => (TALL.has(type) ? 3.7 : 3.3);

/** Kantenlänge in Metern und wie klein sie auf dem Bildschirm höchstens wird (CSS-Pixel), bis sie `most` Meter misst. */
const SIZE = { calm: { metres: 0.8, pixels: 12, most: 1.6 }, loud: { metres: 1.1, pixels: 19, most: 3 } } as const;

/**
 * Ein Viereck, dessen Unterkante auf dem Haus steht; je Exemplar Ort und Lampe. Die Form schneidet der Shader aus: Echte Formen
 * brauchen zwölfmal so viele Dreiecke und waren in der Messung nicht schneller.
 */
export function lampGeometry(most: number): { geometry: InstancedBufferGeometry; lamps: InstancedBufferAttribute } {
  const plane = new PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const geometry = new InstancedBufferGeometry();
  geometry.setIndex(plane.index);
  geometry.setAttribute('position', plane.getAttribute('position'));
  const lamps = new InstancedBufferAttribute(new Float32Array(most * 4), 4);
  geometry.setAttribute('aLamp', lamps);
  geometry.instanceCount = 0;
  return { geometry, lamps };
}

const glsl = (color: string): string => `vec3(${new Color(color).toArray().map((v) => v.toFixed(4)).join(', ')})`;
const sized = ({ metres, pixels, most }: (typeof SIZE)[keyof typeof SIZE]): string => `clamp(${pixels.toFixed(1)} / perMetre, ${metres.toFixed(1)}, ${most.toFixed(1)})`;

/** `height`: Höhe des Bilds in CSS-Pixeln. `bob`: Gelb und Rot wippen um so viele Meter, Grün ruht. */
export function lampMaterial(height: { value: number }, bob: { value: number }): MeshBasicMaterial {
  // Überblendet, damit die Kanten auch ohne Kantenglättung (einfache Geräte) sauber sind.
  const material = new MeshBasicMaterial({ transparent: true });
  material.customProgramCacheKey = () => 'hill-lamps';
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uHeight: height, uBob: bob });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aLamp;\nuniform float uHeight, uBob;\nvarying vec2 vAt;\nvarying float vLamp;')
      .replace('#include <project_vertex>', /* glsl */ `
        bool loud = aLamp.w > 0.5;
        vec4 mvPosition = modelViewMatrix * vec4(aLamp.xyz + vec3(0.0, loud ? uBob : 0.0, 0.0), 1.0);
        float perMetre = projectionMatrix[1][1] * uHeight * 0.5 / max(0.1, -mvPosition.z);
        // Das Viereck schaut immer zur Kamera.
        mvPosition.xy += position.xy * (loud ? ${sized(SIZE.loud)} : ${sized(SIZE.calm)});
        gl_Position = projectionMatrix * mvPosition;
        vAt = vec2(position.x, position.y - 0.5) * 2.0;
        vLamp = aLamp.w;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vAt;\nvarying float vLamp;')
      .replace('#include <color_fragment>', /* glsl */ `
        // Abstand zum Rand der Form, innen negativ; dazu das Zeichen darin.
        float edge, mark;
        vec3 paint, ink;
        if (vLamp < 0.5) {
          edge = length(vAt) - 0.94;
          mark = 1.0;
          paint = ${glsl('#25c45a')};
          ink = paint;
        } else if (vLamp < 1.5) {
          edge = max(-vAt.y - 0.86, abs(vAt.x) * 0.8742 + vAt.y * 0.4856 - 0.44);
          mark = min(max(abs(vAt.x) - 0.11, abs(vAt.y + 0.02) - 0.3), length(vAt - vec2(0.0, -0.56)) - 0.13);
          paint = ${glsl('#ffc81f')};
          ink = ${glsl('#2b2233')};
        } else {
          edge = max(abs(vAt.x), abs(vAt.y)) - 0.86;
          mark = max(abs(vAt.x) - 0.52, abs(vAt.y) - 0.17);
          paint = ${glsl('#e2281c')};
          ink = ${glsl('#ffffff')};
        }
        float soft = fwidth(vAt.y);
        diffuseColor.a = 1.0 - smoothstep(-soft, soft, edge);
        if (diffuseColor.a < 0.03) discard;
        diffuseColor.rgb = mix(ink, paint, smoothstep(-soft, soft, mark));
        // Dunkler Rand, damit sich die Lampe von Wiese, Dach und Himmel abhebt.
        diffuseColor.rgb = mix(diffuseColor.rgb, ${glsl('#2b2233')}, smoothstep(-0.16 - soft, -0.16 + soft, edge));`);
  };
  return material;
}
