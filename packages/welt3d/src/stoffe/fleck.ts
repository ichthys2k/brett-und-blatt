/*
 * Weiche Schatten ohne Schattenkarten: ein Fleck als Textur für bewegte Dinge (instanziert, ein Zeichenaufruf) und eine
 * einmal gemalte Schattenkarte für alles, was stehen bleibt. Die Karte legt sich über jedes Gelände und kostet je Bildpunkt
 * einen Texturzugriff, keinen Zeichenaufruf und kein Dreieck – so auch in der Brille und auf „Sparsam“.
 */
import { CanvasTexture, MeshBasicMaterial, PlaneGeometry, Vector4, type Material } from 'three';

/** Runder Verlauf von voll (Mitte) nach durchsichtig (Rand), als `alphaMap`. */
export function fleckBild(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, 64, 64);
  const v = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  v.addColorStop(0, 'rgba(255,255,255,1)');
  v.addColorStop(0.45, 'rgba(255,255,255,0.75)');
  v.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = v;
  g.fillRect(0, 0, 64, 64);
  return new CanvasTexture(c);
}

/** Weicher Schattenfleck (liegt in der Ebene, Länge entlang z). */
export function fleckTeile(breite = 1.7, laenge = 2.5, deckung = 0.55, farbe = '#0c1c3a'): { form: PlaneGeometry; stoff: MeshBasicMaterial; bild: CanvasTexture } {
  const bild = fleckBild();
  const form = new PlaneGeometry(breite, laenge);
  form.rotateX(-Math.PI / 2);
  const stoff = new MeshBasicMaterial({ color: farbe, alphaMap: bild, transparent: true, opacity: deckung, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  return { form, stoff, bild };
}

/** Ein stehender Schatten auf der Karte: Mitte, Halbachsen in Metern, Drehung (Bogenmaß, x nach z) und Stärke 0…1. */
export interface Standfleck {
  x: number;
  z: number;
  rx: number;
  rz: number;
  winkel?: number;
  kraft: number;
}

export interface SchattenKarte {
  uSchattenKarte: { value: CanvasTexture };
  /** x0, z0, 1/Breite, 1/Tiefe des abgedeckten Rechtecks. */
  uSchattenFeld: { value: Vector4 };
}

/** Malt alle Flecken in ein Bild (weiß = Licht). Überlappungen zählen nicht doppelt (nur das Dunkelste bleibt). */
export function schattenKarte(flecken: readonly Standfleck[], feld: { x0: number; z0: number; breite: number; tiefe: number }, pixelJeMeter = 6): SchattenKarte {
  const c = document.createElement('canvas');
  const mass = Math.min(pixelJeMeter, 2048 / Math.max(feld.breite, feld.tiefe));
  c.width = Math.max(1, Math.round(feld.breite * mass));
  c.height = Math.max(1, Math.round(feld.tiefe * mass));
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'darken';
  for (const f of flecken) {
    g.setTransform(1, 0, 0, 1, (f.x - feld.x0) * mass, (f.z - feld.z0) * mass);
    g.rotate(f.winkel ?? 0);
    g.scale(Math.max(0.5, f.rx * mass), Math.max(0.5, f.rz * mass));
    const dunkel = Math.round(255 * (1 - Math.min(1, f.kraft)));
    const halb = Math.round((dunkel + 255) / 2);
    const v = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    v.addColorStop(0, `rgb(${dunkel},${dunkel},${dunkel})`);
    v.addColorStop(0.5, `rgb(${dunkel},${dunkel},${dunkel})`);
    v.addColorStop(0.78, `rgb(${halb},${halb},${halb})`);
    v.addColorStop(1, '#fff');
    g.fillStyle = v;
    g.fillRect(-1, -1, 2, 2);
  }
  const bild = new CanvasTexture(c);
  bild.flipY = false;
  return { uSchattenKarte: { value: bild }, uSchattenFeld: { value: new Vector4(feld.x0, feld.z0, 1 / feld.breite, 1 / feld.tiefe) } };
}

/**
 * Hängt die Schattenkarte an einen Boden-Stoff (nach dessen eigenem Umbau). Die Lage kommt aus `transformed` (Netz ohne
 * Verschiebung, Ecken in Weltmetern), damit sie auch im verkleinerten VR-Diorama stimmt. Schatten sind bläulich.
 */
export function mitSchattenKarte<M extends Material>(material: M, karte: SchattenKarte): M {
  const vorher = material.onBeforeCompile;
  const schluessel = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    vorher.call(material, shader, renderer);
    Object.assign(shader.uniforms, karte);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSchattenOrt;')
      .replace('#include <project_vertex>', 'vSchattenOrt = transformed.xz;\n#include <project_vertex>');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSchattenOrt;\nuniform sampler2D uSchattenKarte;\nuniform vec4 uSchattenFeld;')
      // Erst am fertigen Bildpunkt: Heller Schnee ist im Licht übersteuert, vorher gerechnet bliebe vom Schatten nichts.
      .replace(
        '#include <fog_fragment>',
        `{
  vec2 sk = (vSchattenOrt - uSchattenFeld.xy) * uSchattenFeld.zw;
  if (sk.x > 0.0 && sk.x < 1.0 && sk.y > 0.0 && sk.y < 1.0) gl_FragColor.rgb *= mix(vec3(0.55, 0.65, 0.86), vec3(1.0), texture2D(uSchattenKarte, sk).r);
}
#include <fog_fragment>`,
      );
  };
  material.customProgramCacheKey = () => `${schluessel}+schatten`;
  return material;
}
