/*
 * Die Nachbearbeitung selbst (nur nachgeladen, siehe `Leuchten.tsx`): Szene mit Kantenglättung in ein Bild mit hohem
 * Umfang, Schein um alles, was heller als Weiß ist, dann die übliche Farbkurve und zuletzt die Tönung.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Color, DepthTexture, HalfFloatType, Vector2, WebGLRenderTarget, type Material, type Object3D } from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { TAGESLICHT } from '../atmosphaere/tageslicht';
import { strahlenGewaehlt } from './strahlen';
import { StrahlenPass } from './StrahlenPass';

/** Erst was so weit über Weiß liegt, strahlt: besonnter Schnee und helle Wände bleiben darunter. */
const SCHWELLE = 1.35;

const STIMMUNG = {
  uniforms: { tDiffuse: { value: null }, uTon: { value: new Color(1, 1, 1) }, uSatt: { value: 1 } },
  vertexShader: /* glsl */ `varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
  fragmentShader: /* glsl */ `uniform sampler2D tDiffuse;
uniform vec3 uTon;
uniform float uSatt;
varying vec2 vUv;
void main() {
  vec4 c = texture2D(tDiffuse, vUv);
  vec3 f = mix(vec3(dot(c.rgb, vec3(0.2126, 0.7152, 0.0722))), c.rgb, uSatt);
  /* Die Tönung greift in den Mitten; Schwarz (Tusche) und Weiß bleiben. */
  f += (uTon - 1.0) * f * (1.0 - f) * 2.0;
  gl_FragColor = vec4(f, c.a);
}`,
};

const TAG = new Color(1, 1, 1);
const ABEND = new Color(1.08, 1.0, 0.9);
const NACHT = new Color(0.9, 0.96, 1.14);

/** Heller als das ist in keiner Welt etwas mit Absicht; ein solcher Bildpunkt ist ein Rechenfehler des Grafikchips. */
const UNSINN = 64;
/** Mehr als so viel trägt ein einzelner Bildpunkt nicht zum Schein bei. */
const HELLSTE = 8;

/**
 * Nimmt dem Schein kaputte Bildpunkte: Ein einzelner mit ungültigem oder riesigem Wert (etwa aus einer entarteten Fläche)
 * bliese sich sonst zu einem hellen Fleck über den halben Bildschirm auf, der beim Laufen aufflackert (#2945).
 * Wählt außerdem nach dem hellsten Farbkanal statt nach der Helligkeit, sonst strahlen Violett und Rot nie.
 */
export function zaehmeSchein(filter: string): string {
  return filter
    .replace(
      /vec4 texel = [^;]*texture2D\( tDiffuse, vUv \)[^;]*;/,
      `vec4 texel = texture2D( tDiffuse, vUv );
      float staerkstes = max( texel.r, max( texel.g, texel.b ) );
      if ( any( isnan( texel.rgb ) ) || !( staerkstes < ${UNSINN.toFixed(1)} ) ) texel = vec4( 0.0, 0.0, 0.0, 1.0 );
      texel.rgb = clamp( texel.rgb, 0.0, ${HELLSTE.toFixed(1)} );`,
    )
    .replace('luminance( texel.xyz )', 'max( texel.r, max( texel.g, texel.b ) )');
}

type Leuchtstoff = Material & { color?: Color; emissive?: Color; emissiveIntensity?: number; isShaderMaterial?: boolean; isRawShaderMaterial?: boolean; fragmentShader?: string };

/*
 * Eigene Shader ohne `colorspace_fragment` schreiben Bildschirmfarben. Auf dem Bildschirm stimmt das; im Zwischenbild gälten
 * sie als lineares Licht und würden durch die Ausgabe blass. Darum rechnet dieser Zusatz sie zurück, hier samt `glut`.
 */
const mitRueckrechnung = (fragment: string, glut: number): string =>
  `${fragment.replace(/void\s+main\s*\(\s*(?:void)?\s*\)/, 'void stBild()')}
void main() {
  stBild();
  gl_FragColor.rgb = pow(max(gl_FragColor.rgb, 0.0), vec3(2.2)) * ${glut.toFixed(3)};
}`;

/**
 * Richtet die Stoffe der Szene für das Zwischenbild her und hebt die mit `userData.glut` über Weiß; `zurueck` merkt sich,
 * wie es vorher war.
 */
export function anzuenden(szene: Object3D, zurueck: Map<Material, () => void>): void {
  szene.traverse((obj) => {
    const stoffe = (obj as Object3D & { material?: Material | Material[] }).material;
    for (const stoff of Array.isArray(stoffe) ? stoffe : stoffe ? [stoffe] : []) {
      if (zurueck.has(stoff)) continue;
      const s = stoff as Leuchtstoff;
      const glut: unknown = s.userData.glut;
      const faktor = typeof glut === 'number' ? glut : 1;
      const eigen = s.fragmentShader;
      if (s.isShaderMaterial && !s.isRawShaderMaterial && eigen !== undefined && !eigen.includes('colorspace_fragment')) {
        s.fragmentShader = mitRueckrechnung(eigen, faktor);
        s.needsUpdate = true;
        zurueck.set(s, () => {
          s.fragmentShader = eigen;
          s.needsUpdate = true;
        });
      } else if (faktor !== 1 && s.emissive && s.emissiveIntensity !== undefined && s.emissive.getHex() !== 0) {
        const vorher = s.emissiveIntensity;
        s.emissiveIntensity = vorher * faktor;
        zurueck.set(s, () => void (s.emissiveIntensity = vorher));
      } else if (faktor !== 1 && s.color) {
        const vorher = s.color.clone();
        s.color.multiplyScalar(faktor);
        zurueck.set(s, () => void s.color!.copy(vorher));
      }
    }
  });
}

export default function LeuchtenBild() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);

  const bild = useMemo(() => {
    const ziel = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: Math.min(4, gl.capabilities.maxSamples) });
    const composer = new EffectComposer(gl, ziel);
    const stufe = strahlenGewaehlt();
    // Die Strahlen lesen die Tiefe der Szene; jedes der beiden Zwischenbilder braucht seine eigene.
    if (stufe) for (const t of [composer.renderTarget1, composer.renderTarget2]) t.depthTexture = new DepthTexture(1, 1);
    const strahlen = stufe ? new StrahlenPass(scene, camera, stufe) : null;
    const szene = new RenderPass(scene, camera);
    // Jeder Durchgang setzt `gl.info.render` neu; Messungen sollen weiter die Szene sehen, nicht das letzte Vollbild.
    const gemessen = { calls: 0, triangles: 0 };
    const zeichne = szene.render.bind(szene);
    szene.render = (...angaben) => {
      zeichne(...angaben);
      gemessen.calls = gl.info.render.calls;
      gemessen.triangles = gl.info.render.triangles;
    };
    const schein = new UnrealBloomPass(new Vector2(256, 256), 0.55, 0.35, SCHWELLE);
    const filter = schein.materialHighPassFilter;
    filter.fragmentShader = zaehmeSchein(filter.fragmentShader);
    filter.needsUpdate = true;
    const ausgabe = new OutputPass();
    const stimmung = new ShaderPass(STIMMUNG);
    for (const pass of [szene, ...(strahlen ? [strahlen] : []), schein, ausgabe, stimmung]) composer.addPass(pass);
    return { composer, gemessen, stimmung, paesse: [schein, ausgabe, stimmung, ...(strahlen ? [strahlen] : [])] };
  }, [gl, scene, camera]);

  useEffect(
    () => () => {
      for (const pass of bild.paesse) pass.dispose();
      bild.composer.dispose();
    },
    [bild],
  );
  useEffect(() => {
    bild.composer.setPixelRatio(dpr);
    bild.composer.setSize(size.width, size.height);
  }, [bild, size.width, size.height, dpr]);

  const zurueck = useRef(new Map<Material, () => void>());
  useEffect(() => {
    const merke = zurueck.current;
    return () => {
      for (const loeschen of merke.values()) loeschen();
      merke.clear();
    };
  }, []);
  const suche = useRef(0);

  // Vorrang 1: R3F zeichnet dann nicht mehr selbst.
  useFrame((_, dt) => {
    if (gl.xr.isPresenting) {
      gl.render(scene, camera);
      return;
    }
    suche.current -= dt;
    if (suche.current <= 0) {
      suche.current = 0.5;
      anzuenden(scene, zurueck.current);
    }
    const u = bild.stimmung.uniforms as unknown as typeof STIMMUNG.uniforms;
    u.uTon.value.copy(TAG).lerp(ABEND, TAGESLICHT.daemmer).lerp(NACHT, TAGESLICHT.nacht);
    u.uSatt.value = 1.06 - 0.1 * TAGESLICHT.nacht;
    bild.composer.render(dt);
    Object.assign(gl.info.render, bild.gemessen);
  }, 1);

  return null;
}
