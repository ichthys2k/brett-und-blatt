/*
 * Lichtstrahlen durch die Kronen: Für jeden Bildpunkt wird der Blick bis zur sichtbaren Fläche abgetastet und an jeder
 * Stelle in der Schattenkarte der Sonne nachgesehen, ob dort Licht hinfällt. Gerechnet in halber Auflösung, leicht
 * weichgezeichnet und aufaddiert. Strahlen entstehen nur, wo der Blick auch durch Schatten führt; freie Wiesen bleiben klar.
 */
import {
  Color,
  HalfFloatType,
  Matrix4,
  ShaderMaterial,
  Vector2,
  WebGLRenderTarget,
  type Camera,
  type DirectionalLight,
  type Object3D,
  type Scene,
  type WebGLRenderer,
} from 'three';
import { kruemmungUniform } from '../kruemmung';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { STRAHLEN_STAERKEN, WALDLICHT, type StrahlenStufe } from './strahlen';

/** So weit (Meter) wird abgetastet; weiter reicht die Schattenkarte um die Figur ohnehin nicht. */
const WEITE = 48;

const VERTEX = /* glsl */ `varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const abtasten = (schritte: number) => /* glsl */ `
uniform highp sampler2D uTiefe;
uniform highp sampler2DShadow uSchatten;
uniform mat4 uSchattenMatrix;
uniform mat4 uProjektionZurueck;
uniform mat4 uKameraWelt;
uniform vec3 uKamera;
uniform vec3 uSonne;
uniform float wkK[1];
varying vec2 vUv;
void main() {
  float d = texture2D(uTiefe, vUv).x;
  vec4 v = uProjektionZurueck * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  vec3 ziel = (uKameraWelt * vec4(v.xyz / v.w, 1.0)).xyz;
  vec3 weg = ziel - uKamera;
  float laenge = length(weg);
  vec3 blick = weg / max(laenge, 0.001);
  float schritt = min(laenge, ${WEITE.toFixed(1)}) / ${schritte.toFixed(1)};
  // Versetzter Anfang statt sichtbarer Stufen.
  float versatz = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float hell = 0.0;
  float dunkel = 0.0;
  for (int i = 0; i < ${schritte}; i++) {
    float t = (float(i) + versatz) * schritt;
    vec3 p = uKamera + blick * t;
    // Mit Weltkrümmung ist das Bild abgesenkt, die Schattenkarte bleibt flach.
    vec2 weit = p.xz - uKamera.xz;
    p.y += wkK[0] * dot(weit, weit);
    vec4 s = uSchattenMatrix * vec4(p, 1.0);
    vec3 k = s.xyz / s.w;
    vec2 rand = abs(k.xy - 0.5) * 2.0;
    float innen = 1.0 - smoothstep(0.8, 1.0, max(rand.x, rand.y));
    if (innen <= 0.0 || k.z > 1.0) continue;
    float licht = texture(uSchatten, vec3(k.xy, k.z - 0.0005));
    // Ganz nah an der Kamera trüben die Strahlen nicht das Bild.
    float anteil = innen * smoothstep(1.0, 8.0, t) * schritt;
    hell += licht * anteil;
    dunkel += (1.0 - licht) * anteil;
  }
  // Gegen die Sonne leuchtet die Luft stärker.
  float gegen = max(dot(blick, uSonne), 0.0);
  float streu = 0.55 + 1.1 * gegen * gegen * gegen;
  float menge = (1.0 - exp(-hell * 0.075)) * smoothstep(0.3, 5.0, dunkel) * streu;
  gl_FragColor = vec4(menge, menge, menge, 1.0);
}`;

const AUFTRAGEN = /* glsl */ `uniform sampler2D tDiffuse;
uniform sampler2D uStrahlen;
uniform vec2 uPunkt;
uniform vec3 uFarbe;
varying vec2 vUv;
void main() {
  float s = 0.0;
  for (int x = -1; x <= 1; x++)
    for (int y = -1; y <= 1; y++) s += texture2D(uStrahlen, vUv + vec2(float(x), float(y)) * uPunkt * 1.5).r * float((2 - abs(x)) * (2 - abs(y)));
  vec4 c = texture2D(tDiffuse, vUv);
  gl_FragColor = vec4(c.rgb + uFarbe * (s / 16.0), c.a);
}`;

/** Die Sonne ist das eine Richtungslicht mit Schattenkarte (`atmosphaere/Sonnenschatten`). */
function findeSonne(szene: Object3D): DirectionalLight | null {
  let sonne: DirectionalLight | null = null;
  szene.traverse((o) => {
    const l = o as DirectionalLight;
    if (!sonne && l.isDirectionalLight && l.castShadow) sonne = l;
  });
  return sonne;
}

export class StrahlenPass extends Pass {
  private readonly halb = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
  private readonly abtast: ShaderMaterial;
  private readonly auftrag: ShaderMaterial;
  private readonly flaeche = new FullScreenQuad();
  private sonne: DirectionalLight | null = null;

  constructor(
    private readonly szene: Scene,
    private readonly kamera: Camera,
    private readonly stufe: Exclude<StrahlenStufe, 0>,
  ) {
    super();
    const ohneTiefe = { depthTest: false, depthWrite: false };
    this.abtast = new ShaderMaterial({
      ...ohneTiefe,
      uniforms: {
        uTiefe: { value: null },
        uSchatten: { value: null },
        uSchattenMatrix: { value: new Matrix4() },
        uProjektionZurueck: { value: new Matrix4() },
        uKameraWelt: { value: new Matrix4() },
        uKamera: { value: null },
        uSonne: { value: null },
        wkK: kruemmungUniform,
      },
      vertexShader: VERTEX,
      fragmentShader: abtasten(STRAHLEN_STAERKEN[stufe].schritte),
    });
    this.abtast.uniforms.uKamera!.value = kamera.position.clone();
    this.abtast.uniforms.uSonne!.value = kamera.position.clone();
    this.auftrag = new ShaderMaterial({
      ...ohneTiefe,
      uniforms: { tDiffuse: { value: null }, uStrahlen: { value: this.halb.texture }, uPunkt: { value: new Vector2() }, uFarbe: { value: new Color() } },
      vertexShader: VERTEX,
      fragmentShader: AUFTRAGEN,
    });
  }

  override setSize(breite: number, hoehe: number): void {
    const [b, h] = [Math.max(1, Math.round(breite / 2)), Math.max(1, Math.round(hoehe / 2))];
    this.halb.setSize(b, h);
    (this.auftrag.uniforms.uPunkt!.value as Vector2).set(1 / b, 1 / h);
  }

  override render(gl: WebGLRenderer, ziel: WebGLRenderTarget, bild: WebGLRenderTarget): void {
    if (!this.sonne?.parent || !this.sonne.castShadow) this.sonne = findeSonne(this.szene);
    const schatten = this.sonne?.shadow;
    const karte = schatten?.map?.depthTexture;
    this.needsSwap = Boolean(karte && WALDLICHT.wald > 0.01);
    if (!this.needsSwap) return;
    const u = this.abtast.uniforms;
    u.uTiefe!.value = bild.depthTexture;
    u.uSchatten!.value = karte;
    (u.uSchattenMatrix!.value as Matrix4).copy(schatten!.matrix);
    (u.uProjektionZurueck!.value as Matrix4).copy(this.kamera.projectionMatrixInverse);
    (u.uKameraWelt!.value as Matrix4).copy(this.kamera.matrixWorld);
    this.kamera.getWorldPosition(u.uKamera!.value);
    // Die Schattenkamera schaut von der Sonne weg; ihre Rückwärtsachse zeigt also zur Sonne.
    u.uSonne!.value.setFromMatrixColumn(schatten!.camera.matrixWorld, 2).normalize();
    this.flaeche.material = this.abtast;
    gl.setRenderTarget(this.halb);
    this.flaeche.render(gl);

    this.auftrag.uniforms.tDiffuse!.value = bild.texture;
    (this.auftrag.uniforms.uFarbe!.value as Color).setRGB(1, 0.86, 0.56).multiply(this.sonne!.color).multiplyScalar(STRAHLEN_STAERKEN[this.stufe].hell * WALDLICHT.wald);
    this.flaeche.material = this.auftrag;
    gl.setRenderTarget(this.renderToScreen ? null : ziel);
    this.flaeche.render(gl);
  }

  override dispose(): void {
    this.halb.dispose();
    this.abtast.dispose();
    this.auftrag.dispose();
    this.flaeche.dispose();
  }
}
