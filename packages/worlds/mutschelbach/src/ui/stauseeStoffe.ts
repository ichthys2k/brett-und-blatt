/*
 * Oberflächen und Wasser des Stausees: Betonplatten (auf dem Gerät gezeichnet, keine Bilddatei), Pegellatte, Wasser mit
 * ziehenden Wellen und Schaumrand wie im Sammelfieber und der nasse Rand an den Wänden.
 */
import { bodenKachel } from '@brett-und-blatt/welt3d/boden';
import { GLSL_HIMMEL, GLSL_SCHAUM, GLSL_WASSER, GLSL_WELLEN, HIMMEL_SPIEGEL } from '@brett-und-blatt/welt3d/stoffe';
import { CanvasTexture, DoubleSide, MeshLambertMaterial, RepeatWrapping, SRGBColorSpace } from 'three';
import { GRUND_Y } from '../stausee/form';
import { BETON_M } from '../stausee/netz';
import { STOCK_H } from '../stausee/platz';


const finger = (): boolean => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

function textur(c: HTMLCanvasElement): CanvasTexture {
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Nahtlose Betonplatten mit Fugen, Ankerlöchern, Körnung, Flecken und Ablaufspuren. */
export function betonBild(): CanvasTexture {
  const n = finger() ? 256 : 512;
  const s = n / 512;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  let saat = 11;
  const zufall = () => (saat = (saat * 16807) % 2147483647) / 2147483647;
  /** Zeichnet auch auf den Gegenseiten, damit die Kachel nahtlos bleibt. */
  const rundum = (x: number, y: number, malen: (x: number, y: number) => void): void => {
    for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) malen(x + dx, y + dy);
  };
  // Jede Platte in einem etwas anderen Grau.
  ['#c3c0b8', '#b7b4ac', '#bbb9b2', '#c6c2b8'].forEach((farbe, i) => {
    g.fillStyle = farbe;
    g.fillRect((i % 2) * (n / 2), Math.floor(i / 2) * (n / 2), n / 2, n / 2);
  });
  // Wolkige Flecken.
  for (let i = 0; i < 90; i += 1) {
    const [x, y, r, dunkel] = [zufall() * n, zufall() * n, (12 + zufall() * 55) * s, zufall() < 0.55];
    rundum(x, y, (px, py) => {
      const v = g.createRadialGradient(px, py, 0, px, py, r);
      v.addColorStop(0, dunkel ? 'rgba(70,66,56,0.16)' : 'rgba(245,242,230,0.16)');
      v.addColorStop(1, 'rgba(128,128,128,0)');
      g.fillStyle = v;
      g.fillRect(px - r, py - r, r * 2, r * 2);
    });
  }
  // Körnung und kleine Poren.
  for (let i = 0; i < 9000; i += 1) {
    const r = (0.8 + zufall() * 2.2) * s;
    g.fillStyle = zufall() < 0.6 ? 'rgba(60,56,48,0.35)' : 'rgba(255,252,240,0.4)';
    g.fillRect(zufall() * (n - r), zufall() * (n - r), r, r);
  }
  // Ablaufspuren unter den Fugen.
  for (let i = 0; i < 26; i += 1) {
    const [x, oben, l, b] = [zufall() * n, zufall() < 0.5 ? 0 : n / 2, (30 + zufall() * 130) * s, (2 + zufall() * 7) * s];
    const v = g.createLinearGradient(0, oben, 0, oben + l);
    v.addColorStop(0, 'rgba(72,66,52,0.3)');
    v.addColorStop(1, 'rgba(72,66,52,0)');
    g.fillStyle = v;
    g.fillRect(x, oben, b, l);
  }
  // Fugen: dunkle Rille mit heller Kante.
  for (const p of [0, n / 2, n]) {
    g.fillStyle = 'rgba(52,48,40,0.6)';
    g.fillRect(p - 2 * s, 0, 4 * s, n);
    g.fillRect(0, p - 2 * s, n, 4 * s);
    g.fillStyle = 'rgba(255,252,240,0.6)';
    g.fillRect(p + 2 * s, 0, 2 * s, n);
    g.fillRect(0, p + 2 * s, n, 2 * s);
  }
  // Ankerlöcher in den Plattenecken.
  for (const px of [0.09, 0.41, 0.59, 0.91]) {
    for (const py of [0.09, 0.41, 0.59, 0.91]) {
      g.fillStyle = 'rgba(48,44,38,0.55)';
      g.beginPath();
      g.arc(px * n, py * n, 3.5 * s, 0, Math.PI * 2);
      g.fill();
    }
  }
  return textur(c);
}

/** Pegellatte von der Sohle (unten) bis zur Krone: rot-weiße Felder je Stockwerk, Zahlen alle sechs. */
export function latteBild(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 1024;
  const g = c.getContext('2d')!;
  const feld = 1024 / 24;
  g.fillStyle = '#f5f2e8';
  g.fillRect(0, 0, 128, 1024);
  for (let i = 0; i < 24; i += 1) {
    g.fillStyle = i % 2 ? '#c8392f' : '#22333f';
    g.fillRect(0, 1024 - (i + 1) * feld, 34, feld);
    g.fillRect(34, 1024 - (i + 1) * feld, 22, 4);
  }
  g.font = 'bold 50px system-ui, sans-serif';
  g.textAlign = 'right';
  g.textBaseline = 'middle';
  g.fillStyle = '#22333f';
  for (const stock of [6, 12, 18, 24]) {
    const y = 1024 - stock * feld;
    g.fillRect(34, Math.max(0, y - 4), 94, 8);
    g.fillText(String(stock), 122, Math.max(30, y + 32));
  }
  const t = textur(c);
  t.wrapS = t.wrapT = 1001; // ClampToEdgeWrapping
  return t;
}

export interface Pegel {
  value: number;
}

/**
 * Beton- oder Lattenstoff, unter dem Wasserspiegel und knapp darüber nass (dunkler), mit `linie` samt heller Wasserlinie
 * (nur an Wänden; eine ebene Fläche würde sonst ganz weiß).
 * `pegel.value` ist die Höhe des Wassers in der Welt, ohne Wasser weit unter der Sohle.
 */
export function wandStoff(map: CanvasTexture, color: string, pegel: Pegel, linie = true): MeshLambertMaterial {
  // Etwas Eigenlicht: Die Wände im Schatten sollen grau bleiben und nicht schwarz werden.
  const material = new MeshLambertMaterial({ map, color, emissive: color, emissiveMap: map, emissiveIntensity: 0.22, side: DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uPegel = pegel;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vHoehe;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHoehe = position.y;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vHoehe;\nuniform float uPegel;')
      .replace(
        '#include <opaque_fragment>',
        `{
  float nass = 1.0 - smoothstep(uPegel + 0.35, uPegel + 0.9, vHoehe);
  outgoingLight *= mix(vec3(1.0), vec3(0.55, 0.62, 0.62), nass);
  outgoingLight = mix(outgoingLight, vec3(0.86, 0.94, 0.95), (1.0 - smoothstep(0.08, 0.16, abs(vHoehe - uPegel - 0.1))) * ${linie ? '0.8' : '0.0'});
}
#include <opaque_fragment>`,
      );
  };
  material.customProgramCacheKey = () => (linie ? 'see-wand' : 'see-flaeche');
  return material;
}

const WASSER = /* glsl */ `#include <color_fragment>
{
  vec2 zug = vec2(uZeit * 0.05, uZeit * 0.031);
  float wA = texture2D(uKachel, vOrt / 9.0 + zug).a;
  float wB = texture2D(uKachel, vec2(vOrt.y, -vOrt.x) / 6.4 - zug).a;
  float gross = texture2D(uKachel, vOrt / 37.0 - zug * 0.4).a - 0.5;
  float welle = wA - wB;
  float fern = 1.0 - smoothstep(30.0, 90.0, vViewPosition.z);
  // Zur Mitte hin tiefer und dunkler.
  vec3 c = mix(vec3(0.33, 0.73, 0.83), vec3(0.09, 0.40, 0.60), smoothstep(0.5, 9.0, vRand + gross * 5.0));
  // Flach darauf gesehen spiegelt das Wasser den Himmel.
  float flach = 1.0 - abs(normalize(vViewPosition).z);
  c = mix(c, vec3(0.72, 0.86, 0.95), smoothstep(0.35, 1.0, flach * flach + welle * 0.35) * 0.55);
  c *= 1.0 + welle * 0.55 + gross * 0.18;
  // Lichtlinien, wo sich beide Wellenlagen treffen.
  c += (1.0 - smoothstep(0.012, 0.035, abs(welle))) * 0.16 * fern;
  // Sonnenfunken auf den Kämmen.
  c += smoothstep(0.28, 0.34, welle + gross * 0.1) * 0.4 * fern;
  // Schaum am Ufer und eine zweite, atmende Linie davor.
  float rand = vRand + (wA - 0.5) * 0.9;
  float schaum = 1.0 - smoothstep(0.3, 0.42, rand);
  float zweite = (1.0 - smoothstep(0.08, 0.16, abs(rand - 1.2 - sin(uZeit * 0.9) * 0.25))) * 0.5;
  diffuseColor.rgb = mix(c, vec3(0.94, 0.98, 1.0), max(schaum, zweite) * 0.9);
  diffuseColor.a = max(mix(0.72, 0.9, smoothstep(0.0, 6.0, vRand)), max(schaum, zweite) * 0.95);
}`;

/* Das feine Wasser: die gemeinsamen Bausteine (`welt3d/stoffe`), dazu die Farbstufen des Sees. */
const WASSER_FEIN = /* glsl */ `#include <color_fragment>
{
  vec3 blick = inverseTransformDirection(normalize(vViewPosition), viewMatrix);
  float fern = 1.0 - smoothstep(25.0, 80.0, vViewPosition.z);
  vec4 welle = stWellen(uKachel, vOrt, uZeit, 1.5 * (0.35 + 0.65 * fern));
  float gross = texture2D(uKachel, vOrt / 41.0 - vec2(uZeit * 0.008, uZeit * 0.005)).a - 0.5;
  /* Grundfarbe in zwei weichen Stufen: türkis am Ufer, tiefblau zur Mitte. */
  float tief = vRand + gross * 9.0;
  vec3 grund = mix(vec3(0.09, 0.50, 0.56), vec3(0.025, 0.29, 0.48), smoothstep(2.0, 4.0, tief));
  grund = mix(grund, vec3(0.010, 0.17, 0.37), smoothstep(8.0, 11.0, tief));
  vec4 w = stWasser(uKachel, grund, blick, welle, vOrt, uZeit, fern);
  vec2 schaum = stSchaum(vRand, texture2D(uKachel, vOrt / 5.5 + vec2(uZeit * 0.02, 0.0)).a - 0.5, uZeit);
  diffuseColor.rgb = stSchaumAuf(w.rgb, schaum);
  diffuseColor.a = max(mix(0.8, 0.95, smoothstep(0.0, 7.0, vRand)), max(schaum.x, w.a));
}`;

/**
 * Die Wasserfläche. Das Netz trägt je Ecke `ufer`, den Abstand zum Ufer in Metern; `zeit.value` in Sekunden weiterzählen.
 * Selbstleuchtend, damit das Blau an jeder Tageszeit erkennbar bleibt. `fein`: mit Himmelsspiegelung (folgt dem
 * Himmel der `Atmosphaere`, `helle` zählt dann nicht); ohne: das schlichte Wasser für „Sparsam“ und die Brille.
 */
export function seeWasserStoff(zeit: { value: number }, helle: { value: number }, fein = false): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ color: '#000000', transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uKachel: { value: bodenKachel() }, uZeit: zeit, uHelle: helle }, fein ? HIMMEL_SPIEGEL : {});
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float ufer;\nvarying float vRand;\nvarying vec2 vOrt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRand = ufer;\nvOrt = position.xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vRand;\nvarying vec2 vOrt;\nuniform sampler2D uKachel;\nuniform float uZeit;\nuniform float uHelle;${fein ? GLSL_HIMMEL + GLSL_WELLEN + GLSL_SCHAUM + GLSL_WASSER : ''}`)
      .replace('#include <color_fragment>', fein ? WASSER_FEIN : WASSER)
      .replace('#include <opaque_fragment>', `outgoingLight = diffuseColor.rgb${fein ? '' : ' * uHelle'};\n#include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => (fein ? 'see-wasser-fein' : 'see-wasser');
  return material;
}

/** Höhe des Wassers in der Welt für `stock` Stockwerke. */
export const pegelY = (stock: number): number => GRUND_Y + stock * STOCK_H;
