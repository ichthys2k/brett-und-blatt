import { useFrame } from '@react-three/fiber';
import { memo, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

import { BODEN_KACHEL_GLSL, bodenKachel, useDetailStufe, useSchlichterBoden, type DetailStufe } from '@brett-und-blatt/welt3d/boden';
import { GLSL_SCHNEE, mitSchattenKarte, type SchattenKarte } from '@brett-und-blatt/welt3d/stoffe';
import { BODEN_TOENE, GRID, SICHT, TILE_SIZES, TILE_VERTICES, buildTile, chooseTiles, rootTiles, tileIndex, tileName, tileOutline, woodAround, type TileKey, type TileMesh } from '../gelaende';
import { heightAt, type MapSpec, type Tree } from '../map';
import { MUTSCHELBACH_ID } from '../karten/mutschelbach';
import type { ClientStore } from './store';

/*
 * Zeichnet das Gelände aus `gelaende.ts`: Die Wurzelkacheln stehen gleich bereit (Übersicht für Flug und Ferne), feinere entstehen
 * beim Näherkommen, je Bild höchstens ein paar Millisekunden lang. Alle Kacheln zusammen sind ein Zeichenaufruf (`TileSheet`).
 * Dazu die Bäume als ein Satz gleicher Kegel um die Kamera.
 */

const BUILD_MS = 4;
const KEEP = 420;
/** Plätze für Kacheln im Speicher: `KEEP` und Luft für das, was dazukommt, bevor aufgeräumt wird. */
const SLOTS = KEEP + 60;
const TREES = 1100;

const linear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/** Bildpunkte je Eckpunkt: schlicht (Höhe, Normale) und (Farbe, 1), scharf (Höhe, Normale x und z, Wegrand) und (Schneefarbe, Bodenarten). */
const TEXELS = 2;
const ROW = TILE_VERTICES * TEXELS * 4;

const tone = (c: readonly number[]): THREE.Color => new THREE.Color().setRGB(c[0]!, c[1]!, c[2]!, THREE.SRGBColorSpace);

/** Was zum Schnee dazukommt: Glitzern und Buckel je nach Gerät, in der Arena die Schattenkarte. */
export interface Schneeschmuck {
  stufe: DetailStufe;
  karte?: SchattenKarte | null;
}

/** Nur auf hellem Schnee, nicht auf Fels, Wald und Weg. */
const AUF_SCHNEE = 'smoothstep(0.45, 0.68, diffuseColor.r)';

/** Glitzerkristalle aus dem geteilten Schnee-Baustein (`welt3d/stoffe`), am Rechner zwei Lagen. */
const funken = (lagen: number): string => `#include <emissivemap_fragment>
{
  float fuss = length(fwidth(sngOrt.xz));
  vec3 auge = normalize(cameraPosition - sngOrt);
  float f = sFunkeln(sngOrt.xz, 9.0, 0.0, auge, fuss)${lagen > 1 ? ' + sFunkeln(sngOrt.xz, 4.5, 37.0, auge, fuss)' : ''};
  totalEmissiveRadiance += vec3(1.2, 1.35, 1.7) * f * ${AUF_SCHNEE};
}`;

/** Am Rechner: verwehte Buckel und Körner als verbogene Normale. */
const BUCKEL = `#include <normal_fragment_maps>
{
  float fuss = length(fwidth(sngOrt.xz));
  float h = (sRausch(sngOrt.xz * vec2(0.55, 1.1)) - 0.5) * 0.12 * sDa(fuss, 1.1) + (sRausch(sngOrt.xz * 3.5) - 0.5) * 0.025 * sDa(fuss, 3.5);
  normal = sBuckel(normal, -vViewPosition, h * ${AUF_SCHNEE});
}`;

function schmuecke(material: THREE.MeshLambertMaterial, sharp: boolean, { stufe, karte }: Schneeschmuck): void {
  if (stufe !== 'schlicht') {
    const vorher = material.onBeforeCompile;
    const schluessel = material.customProgramCacheKey();
    material.onBeforeCompile = (shader, renderer) => {
      vorher.call(material, shader, renderer);
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_pars_fragment>', `#include <map_pars_fragment>\n${GLSL_SCHNEE}`).replace('#include <emissivemap_fragment>', funken(stufe === 'voll' ? 2 : 1));
      if (stufe === 'voll' && sharp) shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', BUCKEL);
    };
    material.customProgramCacheKey = () => `${schluessel}+funken-${stufe}`;
  }
  if (karte) mitSchattenKarte(material, karte);
}

const SHARP_HEAD = /* glsl */ `#include <common>
varying vec3 sngOrt;
varying vec3 sngNormal;
varying vec3 sngArt;
varying float sngSaum;
uniform vec3 uWald;
uniform vec3 uFels;
uniform vec3 uWeg;
${BODEN_KACHEL_GLSL}`;

/**
 * Scharfer Boden: Wald, Fels und Weg haben je Bildpunkt eine ausgefranste Kante statt des Verlaufs über 2,5 m Gitterweite. Die
 * Struktur kommt aus der gemeinsamen Kachel und läuft in der Ferne über die Mipmaps von selbst in den Grundton aus.
 */
const SHARP_GROUND = /* glsl */ `#include <color_fragment>
{
  // Haarfeine Splitter des Saums an der Kachelkante weglassen: Sie wären als dunkler Strich zu sehen.
  if (sngSaum != 0.0 && sngSaum < clamp(fwidth(sngSaum) * 1.5, 0.006, 0.05)) discard;
  vec2 ort = sngOrt.xz;
  vec4 fein = kachelFein(ort);
  vec4 grob = kachelGrob(ort);
  vec4 weit = kachelWeit(ort);
  float franse = fein.a - 0.5;
  float flecken = grob.a - 0.5;

  // Schnee: feste, vom Wind geschliffene Platten mit scharfer Kante (oben Licht, darunter blauer Schatten), dazwischen Rippeln.
  vec4 krume = kachelFein(vec2(ort.y, -ort.x) * 4.3);
  float wehe = flecken + (weit.a - 0.5) * 0.7 + franse * 0.24 + (krume.a - 0.5) * 0.05;
  vec2 lagen = vec2(wehe + 0.1, wehe - 0.09);
  vec2 oben = vec2(kante(lagen.x), kante(lagen.y));
  vec2 fuss = smoothstep(vec2(-0.045), vec2(0.0), lagen) * (1.0 - oben);
  vec2 grat = oben * (1.0 - smoothstep(vec2(0.0), vec2(0.03), lagen));
  vec3 c = diffuseColor.rgb * mix(vec3(0.86, 0.91, 1.0), vec3(1.03, 1.02, 1.0), (oben.x + oben.y) * 0.5);
  c *= 1.0 - vec3(0.2, 0.15, 0.08) * (fuss.x + fuss.y) + 0.08 * (grat.x + grat.y);
  c *= 1.0 + (fein.b - 0.5) * mix(0.62, 0.3, oben.x) + (fein.a - kachelFein(ort + vec2(0.09, 0.08)).a) * 0.7 + (krume.b - 0.5) * 0.34 + (krume.a - kachelFein(vec2(ort.y - 0.02, -ort.x - 0.02) * 4.3).a) * 0.35;
  // Dürre Halme ragen an wenigen Stellen heraus.
  c = mix(c, vec3(0.42, 0.34, 0.22), 0.75 * kante(fein.r - 0.7) * smoothstep(0.1, 0.16, grob.g - 0.5 + flecken * 0.6));

  // Waldboden: Nadeln und Zweige, dazwischen bleibt Schnee liegen.
  float wald = smoothstep(0.25, 0.6, sngArt.y + flecken * 0.9 + franse * 0.7);
  vec3 nadeln = mix(c, uWald, 0.78) * (1.0 + (fein.r - 0.5) * 1.1 + (grob.r - 0.5) * 0.5);
  c = mix(c, mix(nadeln, c, 0.6 * kante(franse * 0.7 + flecken * 1.1 + (weit.a - 0.5) * 0.6 - 0.15)), wald);

  // Fels mit Schichten quer zum Hang; auf Vorsprüngen bleibt Schnee.
  float fels = (sngArt.x - 0.5) * 3.2 + flecken * 0.55 + franse * 0.45;
  if (fels > -0.2) {
    vec3 n = abs(sngNormal);
    vec2 wand = vec2(n.x > n.z ? sngOrt.z : sngOrt.x, sngOrt.y);
    vec4 korn = kachelFein(wand);
    float schicht = kachelGrob(vec2(wand.x * 0.35, sngOrt.y * 3.0)).a - 0.5;
    vec3 stein = uFels * (1.0 + (korn.g - 0.5) * 0.8 + schicht * 0.9 + (korn.a - 0.5) * 0.4);
    stein = mix(stein, c, kante(schicht * 0.7 + flecken * 0.5 - 0.13));
    c = mix(c * (1.0 - 0.18 * smoothstep(-0.14, 0.0, fels)), stein, kante(fels));
  }

  // Weg: festgetretene Erde mit Kieseln und Schneeresten, am Rand ein kleiner Schneewall.
  float rand = sngArt.z + franse * 1.8 + flecken * 1.2 + (fein.b - 0.5) * 0.3;
  vec3 erde = uWeg * (0.96 + (fein.g - 0.5) * 0.8 + flecken * 0.35) * (0.86 + 0.14 * smoothstep(0.0, 0.5, rand));
  erde = mix(erde, c, 0.7 * kante(franse * 1.1 + flecken * 0.8 - 0.24 - 0.05 * min(rand, 3.0)));
  c *= 1.0 + 0.1 * smoothstep(-0.7, -0.25, rand) * (1.0 - smoothstep(-0.25, -0.05, rand));
  c = mix(c, erde, kante(rand));
  diffuseColor.rgb = c;
}`;

/**
 * Alle Kacheln als Instanzen eines Grundrisses: Höhe, Normale und Farbe je Eckpunkt stehen in einer Textur, eine Zeile je Kachel.
 * Eine neue Kachel lädt nur ihre Zeile hoch; welche zu sehen sind, steht je Bild in `spots` (x0, z0, Kantenlänge, Zeile).
 */
export class TileSheet {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.MeshLambertMaterial>;
  private readonly texture: THREE.DataTexture;
  private readonly spots = new THREE.InstancedBufferAttribute(new Float32Array(SLOTS * 4), 4);
  private readonly free = Array.from({ length: SLOTS }, (_, i) => SLOTS - 1 - i);

  constructor(private readonly sharp = false, schmuck?: Schneeschmuck) {
    this.texture = new THREE.DataTexture(new Float32Array(ROW * SLOTS), TILE_VERTICES * TEXELS, SLOTS, THREE.RGBAFormat, THREE.FloatType);
    this.texture.needsUpdate = true;
    const g = new THREE.InstancedBufferGeometry();
    g.setIndex(new THREE.BufferAttribute(tileIndex(), 1));
    g.setAttribute('position', new THREE.BufferAttribute(tileOutline(), 3));
    this.spots.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('sngTile', this.spots);
    g.instanceCount = 0;
    const material = new THREE.MeshLambertMaterial({ vertexColors: true });
    if (sharp) {
      const own = { sngSheet: { value: this.texture }, uKachel: { value: bodenKachel() }, uWald: { value: tone(BODEN_TOENE.wald) }, uFels: { value: tone(BODEN_TOENE.fels) }, uWeg: { value: tone(BODEN_TOENE.weg) } };
      material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, own);
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', SHARP_HEAD).replace('#include <color_fragment>', SHARP_GROUND);
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', `#include <common>\nvarying vec3 sngOrt;\nvarying vec3 sngNormal;\nvarying vec3 sngArt;\nvarying float sngSaum;\nattribute vec4 sngTile;\nuniform highp sampler2D sngSheet;\nvec4 sngTexel(int k) { return texelFetch(sngSheet, ivec2(gl_VertexID * ${TEXELS} + k, int(sngTile.w + 0.5)), 0); }`)
          .replace('#include <color_vertex>', 'vec4 sngGround = sngTexel(0);\nvec4 sngFarbe = sngTexel(1);\nvColor = vec4(sngFarbe.rgb, 1.0);\nsngArt = vec3(floor(sngFarbe.a) / 64.0, fract(sngFarbe.a), sngGround.w);')
          .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(sngGround.y, sqrt(max(0.0, 1.0 - dot(sngGround.yz, sngGround.yz))), sngGround.z);\nsngNormal = objectNormal;')
          // Der Saum neigt sich unter die eigene Kachel und tritt in der Tiefe zurück, damit er von oben nicht zu sehen ist.
          .replace('#include <begin_vertex>', `vec2 sngEck = mix(position.xz, vec2(0.5), gl_VertexID >= ${(GRID + 1) ** 2} ? 0.02 : 0.0);\nvec3 transformed = vec3(sngTile.x + sngEck.x * sngTile.z, sngGround.x, sngTile.y + sngEck.y * sngTile.z); sngOrt = transformed;\nsngSaum = gl_VertexID >= ${(GRID + 1) ** 2} ? 1.0 : 0.0;`)
          .replace('#include <project_vertex>', `#include <project_vertex>\nif (gl_VertexID >= ${(GRID + 1) ** 2}) gl_Position.z = mix(gl_Position.z, gl_Position.w, 0.3);`);
      };
    } else material.onBeforeCompile = (shader) => {
      shader.uniforms.sngSheet = { value: this.texture };
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
varying vec3 sngOrt;
float sngH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float sngN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(sngH(i), sngH(i + vec2(1.0, 0.0)), f.x), mix(sngH(i + vec2(0.0, 1.0)), sngH(i + 1.0), f.x), f.y); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
{ float nah = 1.0 - smoothstep(25.0, 90.0, length(cameraPosition - sngOrt));
  float wehe = sngN(sngOrt.xz * vec2(0.09, 0.22));
  float korn = sngN(sngOrt.xz * 2.2) * 0.6 + sngN(sngOrt.xz * 7.0) * 0.4;
  // Flache Mulden und Buckel: von der Sonne abgewandte Flanken liegen blau im Schatten.
  vec2 m = sngOrt.xz * 0.8;
  float relief = sngN(m) - sngN(m + vec2(0.35, 0.23));
  diffuseColor.rgb *= 1.0 + vec3(0.42, 0.36, 0.26) * relief * nah;
  diffuseColor.rgb *= mix(vec3(0.82, 0.88, 1.0), vec3(1.04, 1.02, 1.0), smoothstep(0.3, 0.7, wehe));
  diffuseColor.rgb *= 1.0 + (korn - 0.5) * 0.36 * nah;
  // Harte Sprenkel (Steinchen dunkel, Kristalle hell) geben dem Boden nah an der Figur eine scharfe Körnung.
  float dicht = 1.0 - smoothstep(10.0, 40.0, length(cameraPosition - sngOrt));
  diffuseColor.rgb *= 1.0 + (0.12 * smoothstep(0.78, 0.82, sngN(sngOrt.xz * 13.0 + 7.0)) - 0.18 * smoothstep(0.78, 0.82, sngN(sngOrt.xz * 9.0))) * dicht; }`);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nvarying vec3 sngOrt;\nattribute vec4 sngTile;\nuniform highp sampler2D sngSheet;\nvec4 sngTexel(int k) { return texelFetch(sngSheet, ivec2(gl_VertexID * ${TEXELS} + k, int(sngTile.w + 0.5)), 0); }`)
        .replace('#include <color_vertex>', 'vColor = sngTexel(1);')
        .replace('#include <beginnormal_vertex>', 'vec4 sngGround = sngTexel(0);\nvec3 objectNormal = sngGround.yzw;')
        .replace('#include <begin_vertex>', 'vec3 transformed = vec3(sngTile.x + position.x * sngTile.z, sngGround.x, sngTile.y + position.z * sngTile.z); sngOrt = transformed;');
    };
    material.customProgramCacheKey = () => (sharp ? 'sng-boden-scharf' : 'sng-boden');
    if (schmuck) schmuecke(material, sharp, schmuck);
    this.mesh = new THREE.Mesh(g, material);
    // Ausgewählt wird je Kachel (`show`), nicht das Netz als Ganzes.
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
  }

  /** Legt eine Kachel ab und gibt ihre Zeile zurück; `null`, wenn kein Platz frei ist. */
  add(tile: TileMesh): number | null {
    const slot = this.free.pop();
    if (slot === undefined) return null;
    const data = this.texture.image.data as Float32Array;
    const at = slot * ROW;
    for (let v = 0; v < TILE_VERTICES; v += 1) {
      const [i, k] = [at + v * TEXELS * 4, v * 3];
      data[i] = tile.positions[k + 1]!;
      for (let n = 0; n < 3; n += 1) {
        data[i + 1 + n] = tile.normals[k + n]!;
        data[i + 4 + n] = linear(tile.colors[k + n]!);
      }
      data[i + 7] = 1;
      if (this.sharp && tile.layers) {
        data[i + 2] = tile.normals[k + 2]!;
        data[i + 3] = tile.layers[v * 2 + 1]!;
        data[i + 7] = tile.layers[v * 2]!;
      }
    }
    this.texture.addUpdateRange(at, ROW);
    this.texture.needsUpdate = true;
    return slot;
  }

  remove(slot: number): void {
    this.free.push(slot);
  }

  show(list: readonly { t: TileKey; size: number; slot: number }[]): void {
    list.forEach(({ t, size, slot }, i) => this.spots.setXYZW(i, t.x0, t.z0, size, slot));
    this.spots.needsUpdate = true;
    this.mesh.geometry.instanceCount = list.length;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.texture.dispose();
  }
}

interface Tile {
  t: TileKey;
  size: number;
  slot: number;
  box: THREE.Box3;
}

/** So nahe (m) Kacheln bleiben mit der Brille auch neben und hinter dem Blick gezeichnet. */
const VR_KEEP = 60;

const frustum = new THREE.Frustum();
const seen = new THREE.Matrix4();

export const Terrain = memo(function Terrain({ map, store, vr = false, karte = null, schmuck = true }: { map: MapSpec; store: ClientStore; vr?: boolean; karte?: SchattenKarte | null; schmuck?: boolean }) {
  const group = useRef<THREE.Group>(null);
  const roots = useMemo(() => rootTiles(map), [map]);
  const tiles = useRef(new Map<string, Tile>());
  const sheet = useRef<TileSheet | null>(null);
  const sharp = !useSchlichterBoden(vr);
  const stufe = useDetailStufe(vr);

  // Im Effekt statt in `useMemo`: Beim doppelten Einhängen im Entwicklungsmodus entsteht so ein frischer Satz.
  useEffect(() => {
    const own = new TileSheet(sharp, schmuck ? { stufe, karte } : undefined);
    sheet.current = own;
    group.current!.add(own.mesh);
    return () => {
      own.mesh.removeFromParent();
      own.dispose();
      sheet.current = null;
      tiles.current.clear();
    };
  }, [map, sharp, stufe, karte, schmuck]);

  useFrame(({ camera, gl }) => {
    const [all, own] = [tiles.current, sheet.current];
    if (!own) return;
    const build = (t: TileKey): boolean => {
      const size = TILE_SIZES[t.level]!;
      const data = buildTile(map, t.x0, t.z0, size, sharp);
      const slot = own.add(data);
      if (slot === null) return false;
      all.set(tileName(t), { t, size, slot, box: new THREE.Box3(new THREE.Vector3(t.x0, data.minY, t.z0), new THREE.Vector3(t.x0 + size, data.maxY, t.z0 + size)) });
      return true;
    };
    if (all.size === 0) roots.forEach(build);
    const flying = store.view?.phase === 'flight';
    const far = (flying ? SICHT.flug : SICHT.boden).nebel[1];
    const { x, z } = camera.position;
    const { show, missing } = chooseTiles(roots, camera.position, heightAt(map, x, z), far, (t) => all.has(tileName(t)));
    const shown = new Set<string>();
    const list: Tile[] = [];
    // Die Kamera hat sich in diesem Bild schon bewegt (`Camera` läuft vorher).
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const t of show) {
      const name = tileName(t);
      const tile = all.get(name)!;
      shown.add(name);
      // Mit der Brille dreht sich der Kopf schneller, als gezeichnet wird: Was nah ist, bleibt immer liegen, sonst reißt am Rand ein Loch auf.
      if (frustum.intersectsBox(tile.box) || (gl.xr.isPresenting && tile.box.distanceToPoint(camera.position) < VR_KEEP)) list.push(tile);
      if (all.size > KEEP) {
        // Zuletzt Gezeigtes ans Ende: vorn stehen dann die Kacheln, die weg dürfen.
        all.delete(name);
        all.set(name, tile);
      }
    }
    own.show(list);
    const start = performance.now();
    for (const t of missing) {
      if (performance.now() - start > BUILD_MS || !build(t)) break;
    }
    if (all.size > KEEP) {
      for (const [name, tile] of all) {
        if (all.size <= KEEP - 60) break;
        if (shown.has(name) || tile.t.level === 0) continue;
        own.remove(tile.slot);
        all.delete(name);
      }
    }
  });
  return (
    <>
      <group ref={group} />
      {/* In der Arena stehen Bäume aus dem Kenney-Baukasten (`Arena.tsx`). */}
      {map.relief && !map.arena && map.id !== MUTSCHELBACH_ID && <Wood map={map} store={store} />}
      {map.orchards && <Wood map={map} store={store} fruit />}
    </>
  );
});

/** Farbton je Baum, auf allen Geräten gleich. */
const hueOf = (t: Tree): number => (Math.abs(t.x * 7.31 + t.z * 3.17) % 1);

/**
 * Die Bäume aus den Regeln (`treesOf`) rund um die Kamera, als ein Satz gleicher Tannen. Der untere Kegel ist etwa so breit wie
 * die Deckung in Augenhöhe.
 */
const CROWN = 1.25;

/** Tanne: zwei Kegel übereinander, unten offen: 12 Dreiecke. Höhe 1, Radius 1. */
function firParts(): THREE.BufferGeometry[] {
  return [new THREE.ConeGeometry(1, 0.68, 6, 1, true).translate(0, 0.42, 0), new THREE.ConeGeometry(0.68, 0.55, 6, 1, true).translate(0, 0.73, 0)];
}

/** Obstbaum im Winter: kurzer Stamm, runde kahle Krone mit Schnee obenauf: 26 Dreiecke. */
function fruitParts(): THREE.BufferGeometry[] {
  return [new THREE.CylinderGeometry(0.16, 0.2, 0.5, 3, 1, true).translate(0, 0.25, 0), new THREE.IcosahedronGeometry(1, 0).scale(1, 0.36, 1).translate(0, 0.62, 0)];
}

function Wood({ map, store, fruit = false }: { map: MapSpec; store: ClientStore; fruit?: boolean }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const at = useRef<{ x: number; z: number; reach: number } | null>(null);
  const geometry = useMemo(() => {
    const parts = (fruit ? fruitParts() : firParts()).map((g) => (g.index ? g.toNonIndexed() : g));
    const g = new THREE.BufferGeometry();
    for (const name of ['position', 'normal'] as const) {
      const data = parts.flatMap((p) => [...p.attributes[name]!.array]);
      g.setAttribute(name, new THREE.Float32BufferAttribute(data, 3));
    }
    if (fruit) {
      // Was nach oben zeigt, ist verschneit, der Rest Holz.
      const normal = g.attributes.normal!;
      const c = new THREE.Color();
      const colors: number[] = [];
      for (let i = 0; i < normal.count; i += 1) c.set(normal.getY(i) > 0.75 ? '#f4f8fd' : normal.getY(i) > 0 ? '#a08a78' : '#6b5444').toArray(colors, i * 3);
      g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    }
    return g;
  }, [fruit]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame(({ camera }) => {
    const m = mesh.current;
    if (!m) return;
    const reach = (store.view?.phase === 'flight' ? SICHT.flug : SICHT.boden).wald;
    const { x, z } = camera.position;
    if (at.current && at.current.reach === reach && Math.hypot(at.current.x - x, at.current.z - z) < 30) return;
    at.current = { x, z, reach };
    const found = woodAround(map, x, z, reach, TREES, fruit);
    const o = new THREE.Object3D();
    const c = new THREE.Color();
    for (let k = 0; k < found.length; k += 1) {
      const t = found[k]!;
      const hue = hueOf(t);
      o.position.set(t.x, heightAt(map, t.x, t.z) - 0.4, t.z);
      o.scale.set(t.r * CROWN, t.h, t.r * CROWN);
      o.rotation.y = hue * 6;
      o.updateMatrix();
      m.setMatrixAt(k, o.matrix);
      m.setColorAt(k, fruit ? c.setScalar(0.85 + hue * 0.15) : c.setHSL(0.42 + hue * 0.05, 0.22, 0.24 + hue * 0.16));
    }
    m.count = found.length;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[geometry, undefined, TREES]} frustumCulled={false}>
      <meshLambertMaterial vertexColors={fruit} />
    </instancedMesh>
  );
}
