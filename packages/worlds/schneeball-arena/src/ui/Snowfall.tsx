import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { BufferAttribute, BufferGeometry, Points, ShaderMaterial } from 'three';

import type { ArenaSession } from './session';

const COUNT = 260;
const BOX = 34;

/** Leichter Schneefall rund um den Blickpunkt (ein Zeichenaufruf); ruht bei „weniger Bewegung“. */
export function Snowfall({ session }: { session: ArenaSession }) {
  const calm = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const points = useMemo(() => {
    const geo = new BufferGeometry();
    const pos = new Float32Array(COUNT * 3);
    for (let i = 0; i < pos.length; i += 1) pos[i] = ((Math.sin(i * 91.7) * 43758.5) % 1 + 1) % 1;
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    const material = new ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uAt: { value: [0, 0] }, uPx: { value: 1 } },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        uniform float uTime; uniform vec2 uAt; uniform float uPx;
        void main() {
          vec3 p = position;
          float s = 0.7 + 0.6 * fract(p.x * 17.0 + p.z * 5.0);
          vec3 w;
          w.y = fract(p.y - uTime * 0.075 * s) * 15.0;
          w.x = (fract(p.x + sin(uTime * 0.35 + p.z * 30.0) * 0.012 - uAt.x / ${BOX}.0) - 0.5) * ${BOX}.0 + uAt.x;
          w.z = (fract(p.z - uAt.y / ${BOX}.0) - 0.5) * ${BOX}.0 + uAt.y;
          vec4 v = viewMatrix * vec4(w, 1.0);
          gl_Position = projectionMatrix * v;
          gl_PointSize = uPx * (1.4 + 1.8 * s) * 26.0 / -v.z;
        }`,
      fragmentShader: /* glsl */ `
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          gl_FragColor = vec4(1.0, 1.0, 1.0, 0.75 * smoothstep(1.0, 0.35, r));
        }`,
    });
    const mesh = new Points(geo, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 9;
    return mesh;
  }, []);
  useEffect(
    () => () => {
      points.geometry.dispose();
      (points.material as ShaderMaterial).dispose();
    },
    [points],
  );
  useFrame(({ gl, clock }) => {
    const u = (points.material as ShaderMaterial).uniforms;
    const at = session.apiRef.current?.camera();
    u.uTime!.value = calm ? 0 : clock.elapsedTime;
    if (at) u.uAt!.value = [at.x, at.z];
    u.uPx!.value = gl.getPixelRatio();
  });
  return calm ? null : <primitive object={points} />;
}
