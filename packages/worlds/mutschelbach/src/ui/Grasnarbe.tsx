/*
 * Zeichnet die Grasbüschel aus `grasImFeld`: Felder um die Figur, je Bild höchstens eines neu, am Rand der Sicht
 * schrumpfen sie weg statt aufzuspringen.
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Group, InstancedMesh, MeshLambertMaterial, Object3D, OctahedronGeometry, Vector2 } from 'three';
import { KENNEY_WIND } from '@brett-und-blatt/kenney3d';
import { BODEN_WETTER } from '@brett-und-blatt/welt3d/atmosphaere';
import { KACHEL } from '../gelaende';
import { GRASFELD, feldPruefzahl, grasImFeld, type Belegung } from '../grasnarbe';
import type { Relief } from '../relief';

/**
 * Ein Büschel: sechs Halme, unten dunkel und oben hell (sonst verschwindet es im Boden), mit nach oben zeigenden
 * Normalen, damit das Licht wie auf der Wiese fällt.
 */
function bueschel(): BufferGeometry {
  const p: number[] = [];
  const f: number[] = [];
  for (let k = 0; k < 6; k += 1) {
    const w = (k / 6) * Math.PI * 2;
    const [c, s] = [Math.cos(w), Math.sin(w)];
    const [x, z] = [c * 0.13, s * 0.13];
    p.push(x - s * 0.05, 0, z + c * 0.05, x + s * 0.05, 0, z - c * 0.05, x + c * 0.12, 0.22 + (k % 3) * 0.06, z + s * 0.12);
    f.push(0.88, 0.88, 0.88, 0.88, 0.88, 0.88, 1.35, 1.35, 1.15);
  }
  return mitFarben(p, f);
}

function mitFarben(p: readonly number[], f: readonly number[]): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(p.map((_, i) => (i % 3 === 1 ? 1 : 0))), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(f), 3));
  return g;
}

/** Eine Blüte: ein kleiner Kopf, dessen Farbe allein die Instanz bestimmt. */
function bluetenKopf(): BufferGeometry {
  const g = new OctahedronGeometry(0.08);
  g.scale(1, 0.45, 1);
  g.setAttribute('color', new BufferAttribute(new Float32Array(g.getAttribute('position').count * 3).fill(1), 3));
  return g;
}

/**
 * Stoff, dessen Instanzen ab 70 % der Sichtweite um die Figur schrumpfen. Eigene Uniform: `cameraPosition` füllt three
 * bei Lambert nicht.
 */
function stoff(weite: number, mitte: { value: Vector2 }): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ side: DoubleSide, vertexColors: true });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uMitte = mitte;
    // Derselbe Wind, der Bäume und Fahnen bewegt: die Halmspitzen wiegen sich mit.
    Object.assign(shader.uniforms, KENNEY_WIND);
    shader.vertexShader = `uniform vec2 uMitte;\nuniform vec2 uWind;\nuniform float uWindZeit;\n${shader.vertexShader}`;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `vec2 ort = (modelMatrix * instanceMatrix[3]).xz;
float welle = 0.7 + 0.45 * sin(uWindZeit * 2.1 - dot(ort, vec2(0.31, 0.23)));
// Die Instanz ist gedreht: Wind aus der Welt in ihre Achsen zurückrechnen.
transformed.xz += (vec3(uWind.x, 0.0, uWind.y) * mat3(instanceMatrix)).xz * welle * 0.45 * transformed.y / max(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), 0.01);
transformed *= 1.0 - smoothstep(${(weite * 0.7).toFixed(1)}, ${weite.toFixed(1)}, distance(ort, uMitte));
#include <project_vertex>`,
    );
  };
  m.customProgramCacheKey = () => `gras-${weite}`;
  return m;
}

export function Grasnarbe({ relief, focusRef, belegt, weite }: { relief: Relief; focusRef: { current: { pos: readonly number[] } }; belegt: Belegung; weite: number }) {
  const gruppe = useRef<Group>(null);
  const felder = useRef(new Map<string, InstancedMesh[]>());
  // Nur in offenen Abbaugebieten: Stand der Kachel und Prüfzahl des Felds beim Säen.
  const gesaet = useRef(new Map<string, { stand: number; pruefzahl: number }>());
  const [halme, bluete] = useMemo(() => [bueschel(), bluetenKopf()], []);
  const mitte = useMemo(() => ({ value: new Vector2() }), []);
  const material = useMemo(() => stoff(weite, mitte), [weite, mitte]);

  const raeume = (key: string) => {
    for (const netz of felder.current.get(key) ?? []) {
      netz.removeFromParent();
      netz.dispose();
    }
    felder.current.delete(key);
    gesaet.current.delete(key);
  };

  // Neue Bausteine oder anderes Gelände: alles neu säen.
  useEffect(() => () => {
    for (const key of [...felder.current.keys()]) raeume(key);
  }, [relief, belegt, material, relief.version]);

  useEffect(() => () => {
    halme.dispose();
    bluete.dispose();
  }, [halme, bluete]);
  useEffect(() => () => material.dispose(), [material]);

  useFrame(() => {
    const g = gruppe.current;
    if (!g) return;
    // Auf verschneitem Boden kein grünes Gras.
    g.visible = BODEN_WETTER.uSchneeDecke.value < 0.3;
    const fx = focusRef.current.pos[0] ?? 0;
    const fz = focusRef.current.pos[2] ?? 0;
    mitte.value.set(fx, fz);
    const rad = weite + GRASFELD / 2;
    for (const key of felder.current.keys()) {
      const [cx, cz] = key.split(',').map(Number) as [number, number];
      if (Math.hypot((cx + 0.5) * GRASFELD - fx, (cz + 0.5) * GRASFELD - fz) > rad + GRASFELD) raeume(key);
      else if (relief.abbau) {
        const stand = relief.abbau.stand(Math.floor((cx * GRASFELD) / KACHEL), Math.floor((cz * GRASFELD) / KACHEL));
        const alt = gesaet.current.get(key);
        if (stand === (alt?.stand ?? 0)) continue;
        const pruefzahl = feldPruefzahl(relief, cx, cz);
        if (pruefzahl === alt?.pruefzahl) alt.stand = stand;
        else raeume(key);
      }
    }
    let bester: [number, number] | null = null;
    let nah = rad;
    for (let cx = Math.floor((fx - rad) / GRASFELD); cx <= Math.floor((fx + rad) / GRASFELD); cx += 1) {
      for (let cz = Math.floor((fz - rad) / GRASFELD); cz <= Math.floor((fz + rad) / GRASFELD); cz += 1) {
        const d = Math.hypot((cx + 0.5) * GRASFELD - fx, (cz + 0.5) * GRASFELD - fz);
        if (d < nah && !felder.current.has(`${cx},${cz}`)) [bester, nah] = [[cx, cz], d];
      }
    }
    if (!bester) return;
    const [cx, cz] = bester;
    const saat = grasImFeld(relief, belegt, cx, cz);
    const ort = new Object3D();
    const farbe = new Color();
    const blueten = saat.filter((h) => h.bluete);
    const netze: InstancedMesh[] = [];
    for (const [form, liste, istBluete] of [[halme, saat, false], [bluete, blueten, true]] as const) {
      if (liste.length === 0) continue;
      const netz = new InstancedMesh(form, material, liste.length);
      liste.forEach((h, i) => {
        ort.position.set(h.x, h.y - 0.03 + (istBluete ? 0.3 * h.groesse : 0), h.z);
        ort.rotation.y = h.drehung;
        ort.scale.setScalar(h.groesse);
        ort.updateMatrix();
        netz.setMatrixAt(i, ort.matrix);
        if (istBluete) farbe.set(i % 3 === 0 ? '#f4f1ff' : '#ffe27a');
        else farbe.setRGB(h.farbe[0] / 255, h.farbe[1] / 255, h.farbe[2] / 255, 'srgb');
        netz.setColorAt(i, farbe);
      });
      netz.computeBoundingSphere();
      netz.userData.keinSchattenwurf = true;
      netze.push(netz);
      g.add(netz);
    }
    felder.current.set(`${cx},${cz}`, netze);
    const stand = relief.abbau?.stand(Math.floor((cx * GRASFELD) / KACHEL), Math.floor((cz * GRASFELD) / KACHEL)) ?? 0;
    if (stand !== 0) gesaet.current.set(`${cx},${cz}`, { stand, pruefzahl: feldPruefzahl(relief, cx, cz) });
  });

  return <group ref={gruppe} />;
}
