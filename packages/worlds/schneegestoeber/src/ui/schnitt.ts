import * as THREE from 'three';

/*
 * Aufgeschnittene Bauten: Steht zwischen Kamera und Figur eine Wand oder ein Dach, blendet der Schattierer der Bauten alles aus, was
 * auf der Kameraseite der Figur und höher als ihre Füße liegt. Nur fürs Bild; Würfe, Sicht und Laufen rechnen weiter mit den Wänden.
 * Das kostet keinen Zeichenaufruf und kein zweites Netz.
 */

/** So weit vor der Figur (m, zur Kamera hin) beginnt der Schnitt; so bleibt eine Wand direkt an ihrem Rücken stehen, bis sie stört. */
const BEFORE = 0.45;
/** Halbe Breite und Tiefe des Schnitts: Nachbarhäuser an der Straße bleiben ganz. */
const WIDE = 7;
const DEEP = 9;
/** Was so niedrig über den Füßen liegt (Fußboden, Stufen), bleibt. */
const FOOT = 0.3;

export interface Cut {
  /** Ort der Figur und Blickrichtung (waagrecht); `amount` 0 = ganz, 1 = aufgeschnitten; ab der Höhe `top` (Decke) bleibt alles stehen. */
  muster: (an: boolean) => void;
  set: (x: number, y: number, z: number, dirX: number, dirZ: number, amount: number, top: number) => void;
  material: THREE.MeshLambertMaterial;
}

export function cutMaterial(): Cut {
  const at = { value: new THREE.Vector4(0, 0, 0, 0) };
  const upTo = { value: 1e6 };
  const dir = { value: new THREE.Vector2(0, -1) };
  const muster = { value: 1 };
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.sngAt = at;
    shader.uniforms.sngDir = dir;
    shader.uniforms.sngTop = upTo;
    shader.uniforms.sngMuster = muster;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSng;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSng = (modelMatrix * vec4(position, 1.0)).xyz;')
      // Rückseiten liegen oft genau auf der Vorderseite des Nachbarteils: einen Hauch nach hinten, damit nichts flimmert.
      .replace('#include <project_vertex>', '#include <project_vertex>\nif (dot(normal, cameraPosition - vSng) < 0.0) gl_Position.z += 0.0004 * gl_Position.w;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSng;\nuniform vec4 sngAt;\nuniform vec2 sngDir;\nuniform float sngTop;\nuniform float sngMuster;\nfloat sngH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // Fugen und wechselnde Steine an senkrechten Wänden, Körnung überall; in der Ferne blendet beides aus (kein Flimmern).
        float nah = sngMuster * (1.0 - smoothstep(18.0, 55.0, length(cameraPosition - vSng)));
        if (nah > 0.0) {
          vec3 flaeche = normalize(cross(dFdx(vSng), dFdy(vSng)));
          if (abs(flaeche.y) < 0.3) {
            vec2 uv = vec2(abs(flaeche.x) > abs(flaeche.z) ? vSng.z : vSng.x, vSng.y) / vec2(0.8, 0.4);
            uv.x += 0.5 * mod(floor(uv.y), 2.0);
            vec2 im = fract(uv);
            float fuge = max(step(im.x, 0.04), step(im.y, 0.08));
            diffuseColor.rgb *= 1.0 + nah * (-0.22 * fuge + (sngH(floor(uv)) - 0.5) * 0.16);
          }
          diffuseColor.rgb *= 1.0 + nah * (sngH(floor(vSng.xz * 14.0) + floor(vSng.y * 14.0)) - 0.5) * 0.1;
        }
        if (sngAt.w > 0.0 && vSng.y > sngAt.y + ${FOOT.toFixed(2)} && vSng.y < sngTop) {
          vec2 r = vSng.xz - sngAt.xz;
          float ahead = dot(r, sngDir);
          float off = abs(r.x * sngDir.y - r.y * sngDir.x);
          if (ahead < -${BEFORE.toFixed(2)} && ahead > -${DEEP.toFixed(1)} && off < ${WIDE.toFixed(1)}) {
            // Weicher Übergang über ein festes Punktraster statt über Durchsichtigkeit.
            float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
            if (grain < sngAt.w) discard;
          }
        }
        // Rückseiten sieht man nur an der Schnittkante: dunkel, wie das Innere der Wand.
        if (!gl_FrontFacing) diffuseColor.rgb *= 0.3;`,
      );
  };
  return {
    material,
    /** Mauermuster an (Bauten) oder aus (Arena aus dem Kenney-Baukasten). */
    muster: (an) => {
      muster.value = an ? 1 : 0;
    },
    set: (x, y, z, dirX, dirZ, amount, top) => {
      upTo.value = top;
      at.value.set(x, y, z, amount);
      dir.value.set(dirX, dirZ);
    },
  };
}
