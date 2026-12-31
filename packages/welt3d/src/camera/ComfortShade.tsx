/*
 * Komfort-Abdunklung in VR: dunkle Ränder beim Gleiten, Drehen und Versetzen. Liegt um den Kopf, nur in der Sitzung und nur, solange
 * `levelRef` etwas verlangt. `WorldCameraRig` bringt sie mit; Welten mit eigener Kamera hängen sie selbst hinter ihre Kamera.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { BackSide, Mesh, ShaderMaterial, SphereGeometry } from 'three';

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  // Die Kamera fragt jedes Bild: Die Abfrage nur einmal anlegen, `matches` bleibt von selbst aktuell.
  if (frage?.fenster !== window || frage.stelle !== window.matchMedia) frage = { fenster: window, stelle: window.matchMedia, liste: window.matchMedia('(prefers-reduced-motion: reduce)') };
  return frage.liste.matches === true;
}

let frage: { fenster: Window; stelle: Window['matchMedia']; liste: MediaQueryList } | null = null;

const VIGNETTE_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const VIGNETTE_FRAG = /* glsl */ `
uniform float uVignette;
varying vec3 vDir;
void main() {
  float forward = -vDir.z;
  float edge = 1.0 - smoothstep(0.55, 0.92, forward);
  gl_FragColor = vec4(0.0, 0.0, 0.0, edge * uVignette * 0.9);
}`;

/** `levelRef`: gewünschte Stärke 0..1, weich nachgeführt. */
export function ComfortShade({ levelRef, reducedMotion }: { levelRef?: RefObject<number | null>; reducedMotion?: boolean }) {
  const { camera, gl } = useThree();
  const smooth = useRef(0);
  const shade = useMemo(() => {
    const mat = new ShaderMaterial({
      uniforms: { uVignette: { value: 0 } },
      vertexShader: VIGNETTE_VERT,
      fragmentShader: VIGNETTE_FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: BackSide,
    });
    const mesh = new Mesh(new SphereGeometry(0.32, 24, 16), mat);
    mesh.renderOrder = 100;
    mesh.frustumCulled = false;
    mesh.visible = false;
    return mesh;
  }, []);
  useEffect(
    () => () => {
      shade.geometry.dispose();
      shade.material.dispose();
    },
    [shade],
  );
  useFrame((_, dt) => {
    const wanted = (reducedMotion ?? prefersReducedMotion()) ? 0 : Math.max(0, Math.min(1, levelRef?.current ?? 0));
    smooth.current += (wanted - smooth.current) * Math.min(1, dt * 8);
    shade.material.uniforms.uVignette!.value = smooth.current;
    shade.visible = gl.xr.isPresenting && smooth.current > 0.01;
    if (shade.visible) {
      camera.getWorldPosition(shade.position);
      camera.getWorldQuaternion(shade.quaternion);
    }
  });
  return <primitive object={shade} />;
}
