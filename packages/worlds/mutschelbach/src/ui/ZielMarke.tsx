import { MAP_ICON_PATHS } from '@brett-und-blatt/hud/light';
import { kruemme } from '@brett-und-blatt/welt3d/kruemmung';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { CanvasTexture, Group, PerspectiveCamera, SRGBColorSpace, Sprite, SpriteMaterial, Vector3 } from 'three';
import { entfernung, type Marke } from '../karte/ansicht';
import { nebenweltAn } from '../nebenwelt/index';
import { fussweg } from '../fuehrung';
import type { Welt } from '../welt';

/*
 * Das selbst gewählte Ziel als Marke über der Welt (Etappe 2 des Wegweiser-Plans): Flagge mit Entfernung, nie verdeckt.
 * Liegt das Ziel außerhalb des Bildes, rückt die Marke an den Rand und ein Pfeil zeigt die Richtung. In VR steht sie nur
 * in Richtung des Ziels (nichts klebt am Kopf). Zwei Sprites, vier Dreiecke.
 */

/** So nah gilt das Ziel als erreicht. */
export const ANGEKOMMEN_M = 5;
/** Höhe der Marke am Bildschirm in Punkten; auf niedrigen Bildschirmen (Handy quer) kleiner. */
const PUNKTE = 72;
const PUNKTE_KLEIN = 56;
/** Breite, die links und rechts den HUD-Teilen gehört (der Knopf „Sagen und Gesten“ und die halbe Marke). */
const SEITE_PUNKTE = 250;
/** Bildbereich, in dem die Marke stehen darf (oben und unten liegen HUD-Teile). */
const RAND_X = 0.82;
const OBEN = 0.55;
const UNTEN = -0.45;

function flaeche(w: number, h: number): { canvas: HTMLCanvasElement; tex: CanvasTexture } {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return { canvas, tex };
}

function maleMarke(canvas: HTMLCanvasElement, text: string): void {
  const g = canvas.getContext('2d')!;
  g.clearRect(0, 0, 160, 144);
  g.fillStyle = '#ffffff';
  g.strokeStyle = '#c62f1c';
  g.lineWidth = 8;
  g.beginPath();
  g.arc(80, 48, 42, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.save();
  g.translate(52, 20);
  g.scale(56 / 24, 56 / 24);
  g.fillStyle = '#c62f1c';
  g.fill(new Path2D(MAP_ICON_PATHS.flagge));
  g.restore();
  g.font = '700 34px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 8;
  g.strokeStyle = '#26211c';
  g.strokeText(text, 80, 120);
  g.fillStyle = '#ffffff';
  g.fillText(text, 80, 120);
}

function malePfeil(canvas: HTMLCanvasElement): void {
  const g = canvas.getContext('2d')!;
  g.beginPath();
  // Spitze nach rechts; die Drehung des Sprites richtet ihn aus.
  g.moveTo(126, 64);
  g.lineTo(92, 42);
  g.lineTo(92, 86);
  g.closePath();
  g.fillStyle = '#c62f1c';
  g.strokeStyle = '#ffffff';
  g.lineWidth = 5;
  g.fill();
  g.stroke();
}

export interface ZielMarkeProps {
  welt: Welt;
  marke: Marke | null;
  figur: RefObject<{ pos: readonly [number, number, number] | [number, number, number] }>;
  hoehe: (x: number, z: number) => number;
  onDa: (name: string) => void;
}

export function ZielMarke({ welt, marke, figur, hoehe, onDa }: ZielMarkeProps) {
  const gl = useThree((s) => s.gl);
  const teile = useMemo(() => {
    const zeichen = flaeche(160, 144);
    const pfeil = flaeche(128, 128);
    malePfeil(pfeil.canvas);
    const sprite = (tex: CanvasTexture, ordnung: number) => {
      const s = new Sprite(new SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true, toneMapped: false, fog: false }));
      s.renderOrder = ordnung;
      return s;
    };
    const group = new Group();
    const marker = sprite(zeichen.tex, 31);
    const zeiger = sprite(pfeil.tex, 30);
    group.add(marker, zeiger);
    group.visible = false;
    return { group, marker, zeiger, zeichen, pfeil };
  }, []);
  useEffect(
    () => () => {
      teile.zeichen.tex.dispose();
      teile.pfeil.tex.dispose();
      teile.marker.material.dispose();
      teile.zeiger.material.dispose();
      delete gl.domElement.dataset.ziel;
    },
    [teile, gl],
  );

  const text = useRef('');
  const gemeldet = useRef<Marke | null>(null);
  const gemessen = useRef<{ marke: Marke | null; zeit: number; m: number }>({ marke: null, zeit: 0, m: 0 });
  const v = useMemo(() => ({ ziel: new Vector3(), kamera: new Vector3(), sicht: new Vector3(), ort: new Vector3() }), []);

  useFrame((state) => {
    const pos = figur.current?.pos;
    if (!marke || !pos || nebenweltAn(pos[0], pos[2])) {
      teile.group.visible = false;
      delete state.gl.domElement.dataset.ziel;
      return;
    }
    const weit = Math.hypot(marke.x - pos[0], marke.z - pos[2]);
    if (weit < ANGEKOMMEN_M) {
      if (gemeldet.current !== marke) {
        gemeldet.current = marke;
        onDa(marke.name);
      }
      teile.group.visible = false;
      return;
    }
    teile.group.visible = true;
    // Die Zahl ist der Fußweg wie auf den Wegweisern.
    // Ausmessen kostet etwas: zweimal je Sekunde reicht.
    const jetzt = state.clock.elapsedTime;
    if (gemessen.current.marke !== marke || jetzt - gemessen.current.zeit > 0.5) gemessen.current = { marke, zeit: jetzt, m: fussweg(welt, [pos[0], pos[2]], [marke.x, marke.z]) };
    const schrift = entfernung(gemessen.current.m);
    if (schrift !== text.current) {
      text.current = schrift;
      maleMarke(teile.zeichen.canvas, schrift);
      teile.zeichen.tex.needsUpdate = true;
    }
    state.gl.domElement.dataset.ziel = `${marke.name}|${schrift}`;
    const cam = state.camera;
    const vr = state.gl.xr.isPresenting;
    cam.getWorldPosition(v.kamera);
    teile.group.parent?.localToWorld(v.ziel.set(marke.x, hoehe(marke.x, marke.z) + 3.5, marke.z));
    // Wo das Ziel gezeichnet wird (Weltkrümmung, sonst unverändert).
    kruemme(v.ziel, v.kamera);
    // Fernes Ziel heranholen, damit es nicht hinter der Sichtweite verschwindet: Richtung und Höhe im Bild bleiben.
    const abstand = v.kamera.distanceTo(v.ziel);
    const nah = Math.min(abstand, vr ? 30 : 20);
    v.ort.copy(v.ziel).sub(v.kamera).multiplyScalar(nah / Math.max(0.001, abstand)).add(v.kamera);
    let winkel: number | null = null;
    if (!vr) {
      v.sicht.copy(v.ziel).applyMatrix4(cam.matrixWorldInverse);
      const hinten = v.sicht.z > 0;
      const bild = v.ziel.clone().project(cam);
      const randX = Math.max(0.4, Math.min(RAND_X, 1 - (2 * SEITE_PUNKTE) / Math.max(1, state.size.width)));
      if (hinten || Math.abs(bild.x) > randX || bild.y > OBEN || bild.y < UNTEN) {
        // Richtung im Bild: was hinter der Kamera liegt, zeigt nach unten bzw. zur Seite.
        const rx = v.sicht.x;
        const ry = hinten ? Math.min(v.sicht.y, -Math.abs(v.sicht.x) * 0.4 - 1) : v.sicht.y;
        winkel = Math.atan2(ry, rx);
        const cx = Math.cos(winkel);
        const cy = Math.sin(winkel);
        const k = Math.min(randX / Math.max(1e-3, Math.abs(cx)), (cy > 0 ? OBEN : -UNTEN) / Math.max(1e-3, Math.abs(cy)));
        v.ort.set(cx * k, cy * k, 0.5).unproject(cam).sub(v.kamera).setLength(8).add(v.kamera);
      }
    }
    const tan = cam instanceof PerspectiveCamera ? Math.tan((cam.fov * Math.PI) / 360) / cam.zoom : 0.58;
    const d = v.kamera.distanceTo(v.ort);
    teile.group.parent?.worldToLocal(v.ort);
    const massstab = teile.group.parent?.getWorldScale(v.sicht).x || 1;
    const punkte = state.size.height < 500 ? PUNKTE_KLEIN : PUNKTE;
    const h = (vr ? d * 0.07 : (punkte * 2 * d * tan) / Math.max(1, state.size.height)) / massstab;
    teile.marker.position.copy(v.ort);
    teile.marker.scale.set((h * 160) / 144, h, 1);
    teile.zeiger.position.copy(v.ort);
    teile.zeiger.scale.set(h * 1.5, h * 1.5, 1);
    teile.zeiger.visible = winkel !== null;
    if (winkel !== null) teile.zeiger.material.rotation = winkel;
  });

  return <primitive object={teile.group} />;
}
