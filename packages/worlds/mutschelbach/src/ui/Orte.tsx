import { TISCH_SPIELE } from '@brett-und-blatt/world-dorf/tische';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ORTE, tischSpiel, type Ort } from '../orte';
import type { Relief } from '../relief';

/*
 * Zeichnung der Orte (Lobby-Umbau, #2161): leuchtende, leicht bewegte Flächen in den Portalen und Namensschilder über
 * Portalen und Tischen. Je Portal ein Plane-Mesh, je Schild ein Sprite mit Canvas-Textur; sonst nichts, damit die
 * Zeichenaufrufe sparsam bleiben. Keine Minecraft-Texturen: das Klötzchenland-Portal wabert über einen kleinen Shader.
 */

const STIL_FARBEN: Record<string, string> = {
  nether: '#9a3cff',
  schnee: '#c7ecff',
  gruen: '#4cd964',
  erde: '#c68a4a',
  gold: '#ffcf33',
  himmel: '#5ab8ff',
  labor: '#3fe0d0',
  buch: '#e8c27a',
};

const VERTEX = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const FRAGMENT = `
uniform vec3 uColor; uniform float uTime; uniform float uWild; varying vec2 vUv;
void main(){
  float w = sin(vUv.x*9.0+uTime*1.4) + sin(vUv.y*13.0-uTime*1.9) + sin((vUv.x+vUv.y)*7.0+uTime*1.1) * (0.6+uWild);
  w = w / 3.0;
  vec2 d = abs(vUv-0.5)*2.0;
  float rand = max(d.x, d.y);
  vec3 c = mix(uColor*0.55, uColor*1.35, 0.5 + 0.5*w);
  float a = (0.72 + 0.18*w) * (1.0 - smoothstep(0.82, 1.0, rand)*0.5);
  gl_FragColor = vec4(c, a);
}`;

function schildTextur(text: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 112;
  const g = canvas.getContext('2d')!;
  g.fillStyle = 'rgba(40,28,18,0.88)';
  g.beginPath();
  g.roundRect(4, 4, 504, 104, 22);
  g.fill();
  g.strokeStyle = '#e8c27a';
  g.lineWidth = 6;
  g.stroke();
  g.fillStyle = '#fff4d8';
  g.font = '700 46px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let size = 46;
  while (g.measureText(text).width > 470 && size > 20) {
    size -= 2;
    g.font = `700 ${size}px system-ui, sans-serif`;
  }
  g.fillText(text, 256, 58);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function Schild({ text, position, breite }: { text: string; position: [number, number, number]; breite: number }) {
  const tex = useMemo(() => schildTextur(text), [text]);
  return (
    <sprite position={position} scale={[breite, breite * (112 / 512), 1]}>
      <spriteMaterial map={tex} transparent depthWrite={false} />
    </sprite>
  );
}

function Portal({ ort, y }: { ort: Ort & { art: 'portal' }; y: number }) {
  const mat = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({ uColor: { value: new THREE.Color(STIL_FARBEN[ort.stil] ?? '#ffffff') }, uTime: { value: 0 }, uWild: { value: ort.stil === 'nether' ? 1.2 : 0 } }),
    [ort.stil],
  );
  useFrame((s) => {
    if (mat.current) mat.current.uniforms.uTime!.value = s.clock.elapsedTime;
  });
  const [w, h] = ort.flaeche;
  return (
    <>
      <mesh position={[ort.x, y + 0.1 + h / 2, ort.z]} rotation={[0, (ort.drehung * Math.PI) / 180, 0]}>
        <planeGeometry args={[w, h]} />
        <shaderMaterial ref={mat} uniforms={uniforms} vertexShader={VERTEX} fragmentShader={FRAGMENT} transparent depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <Schild text={ort.name} position={[ort.x, y + (ort.stil === 'nether' ? 6.9 : ort.stil === 'labor' ? 5.9 : 6.1), ort.z]} breite={4.6} />
    </>
  );
}

function spielName(gameId: string): string {
  return TISCH_SPIELE.find((s) => s.id === gameId)?.name ?? gameId;
}

/** Portale, Portal- und Tischschilder. `tag` ändert sich täglich, damit die Tischschilder das neue Spiel zeigen. */
export function OrteZeichnung({ relief, tag }: { relief: Relief; tag: number }) {
  const tische = useMemo(() => ORTE.filter((o): o is Ort & { art: 'tisch' } => o.art === 'tisch').map((o) => ({ o, name: spielName(tischSpiel(o, tag * 86_400_000)) })), [tag]);
  return (
    <>
      {ORTE.filter((o): o is Ort & { art: 'portal' } => o.art === 'portal').map((o) => (
        <Portal key={o.id} ort={o} y={relief.y(o.x, o.z)} />
      ))}
      {tische.map(({ o, name }) => (
        <Schild key={o.id} text={name} position={[o.x, relief.y(o.x, o.z) + 2.1, o.z]} breite={2.6} />
      ))}
    </>
  );
}
