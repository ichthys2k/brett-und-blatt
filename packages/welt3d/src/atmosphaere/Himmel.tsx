import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { BackSide, Color, ShaderMaterial, Vector3, type Mesh, Vector2 } from 'three';

/*
 * Himmel mit Verlauf, Sonne, Mond, Sternen und ziehenden Wolken: eine Kuppel um die Kamera, ein Zeichenaufruf, keine
 * Textur. Sie wird nach den festen Dingen gezeichnet, damit verdeckte Pixel nichts kosten. Die Farbe am
 * Horizont ist die Nebelfarbe der Welt, damit die Ferne ohne Kante übergeht; Tageszeit und Höhle wirken darüber mit.
 * In VR steht an seiner Stelle ein stark vereinfachter Himmel (Verlauf, Sonne, Mond, Sterne, keine Wolken): ein
 * bildfüllendes Dreieck, also ein Zeichenaufruf und ein Dreieck je Auge, je Bildpunkt nur wenige Rechnungen.
 */

export interface HimmelStand {
  /** Farbe am Horizont (gleich der Nebelfarbe). */
  horizont: Color;
  /** 0 heiter bis 1 bedeckt und dunkel. */
  grau: number;
  /** 0 keine Wolken (Höhle, Nebenwelt) bis 1. */
  wolken: number;
  /** Faktor auf die Wolkenmenge (1 = gewöhnlich). */
  dichte: number;
  /** Faktor auf die Horizontfarbe am Zenit. */
  zenit: Vector3;
  /** Farbe des Sonnenscheins (schwarz = keine Sonne). */
  schein: Color;
  /** 0 keine Sterne (dann auch kein Mond) bis 1; über 1 mehr und hellere (klare Länder). */
  sterne: number;
  sonne: Vector3;
  mond: Vector3;
  /** Räumliche Wolken mit Licht und Schatten (starke Grafikkarten). */
  voll?: boolean;
  /** Höchste Stufe: feinere räumliche Wolken. */
  fein?: boolean;
  /** Regenbogen 0..1 (nach Regen bei tiefer Sonne). */
  bogen?: number;
  /** Sternschnuppen (0 = keine). */
  schnuppen?: number;
  /** Fernes Wetterleuchten: Richtung in x-z und Helligkeit. */
  leuchten?: readonly [number, number, number];
  /** Heranziehende Regenfront: Richtung mal Stärke in x-z. */
  front?: readonly [number, number];
  /** Zurückgelegter Weg des Winds (Stärke mal Sekunden): Die Wolken ziehen mit. */
  zug?: readonly [number, number];
}

const VERTEX = /* glsl */ `
varying vec3 vRichtung;
void main() {
  vRichtung = position;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = p.xyww;
}
`;

const FRAGMENT = /* glsl */ `
uniform vec3 uHorizont;
uniform float uGrau;
uniform float uWolken;
uniform float uZeit;
uniform vec2 uZug;
uniform float uSchnuppen;
uniform float uSchritte;
uniform vec2 uFern;
uniform float uLeuchten;
uniform vec2 uFront;
uniform float uDichte;
uniform vec3 uZenit;
uniform vec3 uSchein;
uniform float uSterne;
uniform vec3 uSonne;
uniform vec3 uMond;
uniform float uVoll;
uniform float uBogen;
varying vec3 vRichtung;

float zufall(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float zufall3(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float rauschen(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(zufall(i), zufall(i + vec2(1.0, 0.0)), f.x), mix(zufall(i + vec2(0.0, 1.0)), zufall(i + 1.0), f.x), f.y);
}

#ifndef SPARSAM
// Räumliche Wolken: eine Schicht wird von unten nach oben abgeschritten, das Licht kommt von der Sonnenseite.
float rauschen3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(zufall3(i), zufall3(i + vec3(1, 0, 0)), f.x), mix(zufall3(i + vec3(0, 1, 0)), zufall3(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(zufall3(i + vec3(0, 0, 1)), zufall3(i + vec3(1, 0, 1)), f.x), mix(zufall3(i + vec3(0, 1, 1)), zufall3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float wolkenDichte(vec3 p, float deckung) {
  float hoehe = (p.y - 1.0) / 0.55;
  vec3 q = p * 1.5 - vec3(uZug.x, 0.0, uZug.y) * 0.065;
  float n = rauschen3(q) * 0.55 + rauschen3(q * 2.3) * 0.27 + rauschen3(q * 5.1) * 0.13 + rauschen3(q * 11.0) * 0.05;
  float form = smoothstep(0.0, 0.18, hoehe) * (1.0 - smoothstep(0.35, 1.0, hoehe));
  return clamp((n - (1.0 - deckung)) * 4.0, 0.0, 1.0) * form;
}
vec3 wolkenRaum(vec3 v, vec3 himmel) {
  if (v.y < 0.015) return himmel;
  float deckung = mix(0.47, 0.7, uGrau) + (uDichte - 1.0) * 0.14 - (1.0 - uWolken) * 0.2;
  float von = 1.0 / (v.y + 0.04), bis = 1.55 / (v.y + 0.04);
  float schritt = (bis - von) / uSchritte;
  float t = von + schritt * zufall(gl_FragCoord.xy);
  vec3 licht = uSonne.y > -0.05 ? uSonne : uMond;
  float hell = dot(uHorizont, vec3(0.3, 0.6, 0.1));
  vec3 schatten = mix(uHorizont * 0.72, vec3(hell * 0.5), uGrau);
  vec3 sonnig = mix(mix(vec3(hell * 1.25), uSchein * 1.15 + 0.12, step(0.01, uSchein.r)), uHorizont * 1.9, min(uSterne, 1.0));
  sonnig = mix(sonnig, vec3(hell * 0.95), uGrau);
  float gegen = pow(max(dot(v, licht), 0.0), 6.0);
  float durch = 1.0;
  vec3 summe = vec3(0.0);
  for (int i = 0; i < 24; i++) {
    if (float(i) >= uSchritte) break;
    vec3 p = v * t;
    float d = wolkenDichte(p, deckung);
    if (d > 0.01) {
      float davor = wolkenDichte(p + licht * 0.12, deckung) + wolkenDichte(p + licht * 0.3, deckung);
      float l = exp(-davor * 1.6);
      // Dünne Ränder leuchten gegen die Sonne.
      vec3 farbe = mix(schatten, sonnig, l) + sonnig * gegen * (1.0 - d) * 0.6 * (1.0 - uGrau);
      float a = 1.0 - exp(-d * schritt * 9.0);
      summe += farbe * a * durch;
      durch *= 1.0 - a;
      if (durch < 0.03) break;
    }
    t += schritt;
  }
  float nah = smoothstep(0.015, 0.16, v.y);
  return mix(himmel, himmel * durch + summe, nah);
}
#endif
void main() {
  vec3 v = normalize(vRichtung);
  float hoch = max(v.y, 0.0);
  vec3 oben = uHorizont * mix(uZenit, vec3(0.55, 0.6, 0.68), uGrau);
  vec3 farbe = mix(uHorizont, oben, min(hoch * 2.2, 1.0));
  // Sonne mit weichem Schein; Regenwolken verdecken sie.
  float s = max(dot(v, uSonne), 0.0);
  float ueber = smoothstep(-0.02, 0.03, v.y);
  farbe += uSchein * (pow(s, 24.0) * 0.28 + pow(s, 400.0) * 0.35) * (1.0 - uGrau);
  farbe = mix(farbe, mix(uSchein, vec3(1.0), 0.6), smoothstep(0.99925, 0.99955, s) * ueber * step(0.01, uSchein.r));
  if (uSterne > 0.0) {
    vec3 gitter = v * 90.0;
    float wurf = zufall3(floor(gitter));
    float stern = step(0.975 - (min(uSterne, 1.6) - 1.0) * 0.02, wurf) * smoothstep(0.24, 0.07, length(fract(gitter) - 0.5));
    farbe += vec3(stern * (0.45 + 0.55 * fract(wurf * 97.0))) * uSterne * smoothstep(0.02, 0.2, v.y);
    float m = dot(v, uMond);
    float scheibe = smoothstep(0.99935, 0.99958, m) * ueber;
    float flecken = 0.86 + 0.14 * rauschen(v.xz * 90.0 + v.y * 40.0);
    farbe += vec3(0.55, 0.65, 0.9) * pow(max(m, 0.0), 220.0) * 0.18 * uSterne;
    farbe = mix(farbe, vec3(0.93, 0.94, 0.88) * flecken, scheibe * min(uSterne * 2.0, 1.0));
  }
  if (uBogen > 0.0 && v.y > 0.0) {
    // Regenbogen: Ring um den Gegenpunkt der Sonne (42 Grad).
    float w = degrees(acos(clamp(dot(v, -uSonne), -1.0, 1.0)));
    float k = (w - 40.0) / 3.2;
    if (k > 0.0 && k < 1.0) {
      vec3 farben = clamp(vec3(1.5 - abs(k * 4.0 - 3.0), 1.5 - abs(k * 4.0 - 2.0), 1.5 - abs(k * 4.0 - 1.0)), 0.0, 1.0);
      farbe = mix(farbe, farben, sin(k * 3.14159) * 0.45 * uBogen * smoothstep(0.0, 0.12, v.y));
    }
  }
#ifndef SPARSAM
  if (uWolken > 0.0 && uVoll > 0.5) farbe = wolkenRaum(v, farbe);
#endif
  // Am Handy (SPARSAM) gibt es keine räumlichen Wolken: dort gelten immer die einfachen, auch auf hoher Stufe.
#ifdef SPARSAM
  if (uWolken > 0.0 && v.y > 0.0) {
#else
  if (uWolken > 0.0 && v.y > 0.0 && uVoll < 0.5) {
#endif
    vec2 p = v.xz / (v.y + 0.18) * 1.7 - uZug * 0.045;
#ifdef SPARSAM
    float c = rauschen(p) * 0.65 + rauschen(p * 2.2) * 0.35;
#else
    float c = rauschen(p) * 0.55 + rauschen(p * 2.2) * 0.3 + rauschen(p * 4.7) * 0.15;
#endif
    float dicht = smoothstep(mix(0.52, 0.3, uGrau), mix(0.74, 0.7, uGrau), c + (uDichte - 1.0) * 0.2) * smoothstep(0.01, 0.14, v.y) * uWolken;
    float hell = dot(uHorizont, vec3(0.3, 0.6, 0.1));
    vec3 wolke = mix(vec3(hell * 1.35), vec3(hell * (0.45 + 0.6 * rauschen(p * 1.3 + 7.0))), uGrau);
    // Licht von der Sonnenseite: wo es zur Sonne hin dünner wird, leuchtet der Rand in ihrer Farbe.
    float zurSonne = c - rauschen(p + uSonne.xz * 0.35) * 0.65 - rauschen((p + uSonne.xz * 0.35) * 2.2) * 0.35;
    wolke *= 1.0 + clamp(zurSonne, -0.3, 0.4) * 0.6 * (1.0 - uGrau);
    wolke = mix(wolke, uSchein * 1.1 + 0.1, clamp(zurSonne * 2.5, 0.0, 0.55) * step(0.01, uSchein.r) * (1.0 - uGrau));
    // Nachts in der Farbe des Himmels, nicht neutral grau.
    wolke = mix(wolke, uHorizont * 1.7, min(uSterne, 1.0));
    farbe = mix(farbe, wolke, dicht);
  }
  float naht = length(uFront);
  if (naht > 0.01 && v.y < 0.4) {
    // Eine Regenfront von der Windseite: dunkle Bank mit Regenschleiern bis zum Horizont.
    vec2 n = normalize(v.xz + 0.0001);
    float da = smoothstep(0.25, 0.9, dot(n, uFront / naht));
    float rand = 0.16 + rauschen(n * 6.0) * 0.12;
    float bank = da * smoothstep(rand + 0.08, rand - 0.05, v.y);
    float streifen = rauschen(vec2(atan(n.y, n.x) * 45.0 + v.y * 14.0, v.y * 3.0 - uZeit * 0.05));
    farbe = mix(farbe, uHorizont * (0.55 + 0.18 * streifen), bank * min(naht * 1.4, 1.0) * 0.85);
  }
  if (uLeuchten > 0.0 && v.y < 0.3) {
    // Wetterleuchten: nur ein weiches Aufhellen tief am Horizont in einer Richtung.
    float da = smoothstep(0.75, 1.0, dot(normalize(v.xz + 0.0001), uFern));
    float wolkig = 0.4 + 0.6 * rauschen(v.xz * 11.0 + v.y * 9.0);
    farbe += vec3(0.55, 0.6, 0.85) * uLeuchten * da * wolkig * smoothstep(0.3, 0.02, v.y) * 0.45;
  }
  if (uSchnuppen > 0.0 && v.y > 0.15) {
    // Alle paar Sekunden vielleicht eine Sternschnuppe: ein kurzer Strich, dessen Schweif verblasst.
    float fenster = floor(uZeit / 9.0);
    float lauf = fract(uZeit / 9.0) * 9.0 / 0.9;
    float w1 = fract(sin(fenster * 91.7) * 43758.5453);
    if (lauf < 1.0 && w1 < 0.7) {
      float w2 = fract(sin(fenster * 47.3) * 24634.6345);
      float w3 = w1 / 0.7;
      vec3 start = normalize(vec3(cos(w2 * 6.2832), 0.45 + w3 * 0.6, sin(w2 * 6.2832)));
      vec3 bahn = normalize(cross(start, vec3(0.0, 1.0, 0.0)) * (w3 < 0.5 ? 1.0 : -1.0) - vec3(0.0, 0.45, 0.0)) * 0.3;
      vec3 rel = v - start;
      float t = clamp(dot(rel, bahn) / dot(bahn, bahn), 0.0, 1.0);
      float quer = length(rel - bahn * t);
      float schweif = smoothstep(lauf - 0.45, lauf, t) * step(t, lauf);
      farbe += vec3(1.0, 0.97, 0.9) * smoothstep(0.0035, 0.0, quer) * schweif * sin(lauf * 3.14159) * uSchnuppen;
    }
  }
  gl_FragColor = vec4(farbe, 1.0);
  #include <colorspace_fragment>
}
`;

/*
 * Ohne Kuppel: Die Blickrichtung folgt je Auge aus der Projektion. Eine grobe Kuppel zeigte im Prüf-Browser bei weitem
 * Blickfeld in einer Bildecke einen Keil in Horizontfarbe (große, am Rand der Sicht beschnittene Dreiecke).
 */
const VR_VERTEX = /* glsl */ `
varying vec3 vRichtung;
void main() {
  vec4 fern = inverse(projectionMatrix) * vec4(position.xy, 1.0, 1.0);
  vRichtung = transpose(mat3(viewMatrix)) * (fern.xyz / fern.w);
  gl_Position = vec4(position.xy, 1.0, 1.0);
}
`;

/** Ein Dreieck, das das ganze Bild bedeckt. */
const BILDFUELLEND = new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]);

const VR_FRAGMENT = /* glsl */ `
uniform vec3 uHorizont;
uniform float uGrau;
uniform vec3 uZenit;
uniform vec3 uSchein;
uniform float uSterne;
uniform vec3 uSonne;
uniform vec3 uMond;
varying vec3 vRichtung;
void main() {
  vec3 v = normalize(vRichtung);
  vec3 oben = uHorizont * mix(uZenit, vec3(0.55, 0.6, 0.68), uGrau);
  vec3 farbe = mix(uHorizont, oben, clamp(v.y * 2.2, 0.0, 1.0));
  float ueber = smoothstep(-0.02, 0.03, v.y);
  float s = max(dot(v, uSonne), 0.0);
  farbe += uSchein * (pow(s, 24.0) * 0.28 + pow(s, 400.0) * 0.35) * (1.0 - uGrau);
  farbe = mix(farbe, mix(uSchein, vec3(1.0), 0.6), smoothstep(0.99915, 0.99955, s) * ueber * step(0.01, uSchein.r));
  if (uSterne > 0.0) {
    // Gröberes Gitter als am Bildschirm: Die Sterne bleiben in der Brille größer als ein Bildpunkt und flimmern nicht.
    vec3 gitter = v * 70.0;
    vec3 p = fract(floor(gitter) * 0.1031);
    p += dot(p, p.zyx + 31.32);
    float wurf = fract((p.x + p.y) * p.z);
    float stern = step(0.975, wurf) * smoothstep(0.24, 0.08, length(fract(gitter) - 0.5));
    farbe += vec3(stern * (0.45 + 0.55 * fract(wurf * 97.0))) * uSterne * smoothstep(0.02, 0.2, v.y);
    float scheibe = smoothstep(0.9993, 0.99958, dot(v, uMond)) * ueber;
    farbe = mix(farbe, vec3(0.93, 0.94, 0.88), scheibe * min(uSterne * 2.0, 1.0));
  }
  gl_FragColor = vec4(farbe, 1.0);
  #include <colorspace_fragment>
}
`;

export function Himmel({ lies }: { lies: (stand: HimmelStand) => void }) {
  const stand = useMemo<HimmelStand>(() => ({ horizont: new Color('#cde9fb'), grau: 0, wolken: 1, dichte: 1, zenit: new Vector3(0.42, 0.66, 1), schein: new Color(0, 0, 0), sterne: 0, sonne: new Vector3(0, -1, 0), mond: new Vector3(0, -1, 0) }), []);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { uHorizont: { value: stand.horizont }, uGrau: { value: 0 }, uWolken: { value: 1 }, uZeit: { value: 0 }, uDichte: { value: 1 }, uZenit: { value: stand.zenit }, uSchein: { value: stand.schein }, uSterne: { value: 0 }, uSonne: { value: stand.sonne }, uMond: { value: stand.mond }, uVoll: { value: 0 }, uBogen: { value: 0 }, uZug: { value: new Vector2() }, uSchnuppen: { value: 0 }, uSchritte: { value: 14 }, uFern: { value: new Vector2(1, 0) }, uLeuchten: { value: 0 }, uFront: { value: new Vector2() } },
        defines: typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? { SPARSAM: '' } : {},
        userData: { kruemmung: false },
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        side: BackSide,
        depthWrite: false,
      }),
    [stand],
  );
  const ruhig = useMemo(() => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  useEffect(() => () => material.dispose(), [material]);
  // Dieselben Werte (Uniforms) wie die große Kuppel, nur der Shader ist schlicht.
  const brille = useMemo(() => new ShaderMaterial({ uniforms: material.uniforms, vertexShader: VR_VERTEX, fragmentShader: VR_FRAGMENT, depthWrite: false, userData: { kruemmung: false } }), [material]);
  useEffect(() => () => brille.dispose(), [brille]);
  const kuppel = useRef<Mesh>(null);
  const vrKuppel = useRef<Mesh>(null);
  useFrame(({ clock, gl }) => {
    if (kuppel.current) kuppel.current.visible = !gl.xr.isPresenting;
    if (vrKuppel.current) vrKuppel.current.visible = gl.xr.isPresenting;
    lies(stand);
    material.uniforms.uGrau!.value = stand.grau;
    material.uniforms.uWolken!.value = stand.wolken;
    material.uniforms.uSterne!.value = stand.sterne;
    material.uniforms.uDichte!.value = stand.dichte;
    material.uniforms.uVoll!.value = stand.voll ? 1 : 0;
    material.uniforms.uBogen!.value = stand.bogen ?? 0;
    material.uniforms.uZeit!.value = ruhig ? 0 : clock.elapsedTime;
    if (stand.zug) material.uniforms.uZug!.value.set(...stand.zug);
    material.uniforms.uSchritte!.value = stand.fein ? 22 : 14;
    material.uniforms.uSchnuppen!.value = ruhig ? 0 : (stand.schnuppen ?? 0);
    const [lx, lz, hell] = stand.leuchten ?? [1, 0, 0];
    material.uniforms.uFern!.value.set(lx, lz);
    material.uniforms.uLeuchten!.value = ruhig ? 0 : hell;
    material.uniforms.uFront!.value.set(...(stand.front ?? [0, 0]));
  });
  return (
    <>
      <mesh ref={kuppel} material={material} renderOrder={10} frustumCulled={false}>
        <sphereGeometry args={[60, 16, 8]} />
      </mesh>
      <mesh ref={vrKuppel} material={brille} renderOrder={10} frustumCulled={false} visible={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[BILDFUELLEND, 3]} />
        </bufferGeometry>
      </mesh>
    </>
  );
}

/** Heiterer Tag für Welten ohne Uhr: Horizont wie ihr Nebel, dazu Sonne und ziehende Wolken. */
export function tagesHimmel(horizont: string): (stand: HimmelStand) => void {
  return (stand) => {
    stand.horizont.set(horizont);
    stand.schein.set('#ffe9b8');
    stand.sonne.set(0.55, 0.62, 0.56).normalize();
  };
}
