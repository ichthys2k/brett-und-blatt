/*
 * Sprechblasen (Schnellsätze) der anderen in VR: Am Bildschirm sind sie DOM, in der Brille unsichtbar. Hier als Schild
 * über dem Kopf, mit denselben Regeln (nur Katalogtexte, Ruhemodus, Ausgeblendete; keine neuen Wege). Zeichnet nur in
 * einer laufenden XR-Sitzung; je Blase ein Schild (höchstens `BUBBLE_MAX`), die eigene bleibt weg.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { CanvasTexture, LinearFilter, SRGBColorSpace, Sprite, SpriteMaterial, Vector3, type Group } from 'three';
import { BUBBLE_MAX, type PhraseBubbles } from '../sozial/phrasen';

export interface XrBubblesProps {
  bubbles: PhraseBubbles;
  poseOf: (id: string) => readonly [number, number, number] | null;
  ownId: string | null;
  hiddenRef: RefObject<ReadonlySet<string>>;
  calmRef: RefObject<boolean>;
}

const W = 512;
const H = 128;
const NONE: ReadonlySet<string> = new Set();

function paint(ctx: CanvasRenderingContext2D, text: string): void {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#fffdf5';
  ctx.strokeStyle = '#1b2631';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(4, 4, W - 8, H - 8, 40);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#1b2631';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let px = 52;
  do ctx.font = `700 ${px}px system-ui, sans-serif`;
  while (ctx.measureText(text).width > W - 40 && (px -= 4) > 24);
  ctx.fillText(text, W / 2, H / 2);
}

export function XrBubbles({ bubbles, poseOf, ownId, hiddenRef, calmRef }: XrBubblesProps) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const group = useRef<Group>(null);
  const slots = useMemo(
    () =>
      Array.from({ length: BUBBLE_MAX }, () => {
        const canvas = document.createElement('canvas');
        canvas.width = W;
        canvas.height = H;
        const texture = new CanvasTexture(canvas);
        texture.colorSpace = SRGBColorSpace;
        texture.minFilter = LinearFilter;
        texture.generateMipmaps = false;
        const sprite = new Sprite(new SpriteMaterial({ map: texture, depthTest: false, transparent: true }));
        sprite.visible = false;
        sprite.renderOrder = 15;
        sprite.name = 'sprechblase';
        sprite.center.set(0.5, 0);
        return { sprite, texture, ctx: canvas.getContext('2d')!, text: '' };
      }),
    [],
  );
  useEffect(
    () => () =>
      slots.forEach((s) => {
        s.texture.dispose();
        s.sprite.material.dispose();
      }),
    [slots],
  );
  const tmp = useMemo(() => ({ at: new Vector3(), eye: new Vector3(), scale: new Vector3() }), []);
  useFrame(() => {
    const root = group.current;
    if (!root) return;
    const mine = ownId ? poseOf(ownId) : null;
    const list =
      !gl.xr.isPresenting || bubbles.size === 0
        ? []
        : bubbles
            .visible(Date.now(), {
              pos: (id) => {
                const p = poseOf(id);
                return p ? [p[0], p[2]] : null;
              },
              from: mine ? [mine[0], mine[2]] : [0, 0],
              hidden: hiddenRef.current ?? NONE,
              calm: calmRef.current === true,
              own: ownId,
            })
            .filter((b) => b.memberId !== ownId);
    camera.getWorldPosition(tmp.eye);
    root.getWorldScale(tmp.scale);
    slots.forEach((slot, i) => {
      const b = list[i];
      const p = b ? poseOf(b.memberId) : null;
      slot.sprite.visible = Boolean(p);
      if (!b || !p) return;
      if (slot.text !== b.text) {
        slot.text = b.text;
        paint(slot.ctx, b.text);
        slot.texture.needsUpdate = true;
      }
      slot.sprite.position.set(p[0], p[1] + 2.35, p[2]);
      // Mit dem Abstand wachsen, damit man sie lesen kann (Meter im Raum, unabhängig vom Maßstab des Tisch-Dioramas).
      const distance = root.localToWorld(tmp.at.copy(slot.sprite.position)).distanceTo(tmp.eye);
      const height = Math.min(1.2, Math.max(0.05, distance * 0.07)) / (tmp.scale.y || 1);
      slot.sprite.scale.set((height * W) / H, height, 1);
      slot.sprite.material.opacity = b.age > 3000 ? Math.max(0, (3500 - b.age) / 500) : 1;
    });
  });
  return (
    <group ref={group}>
      {slots.map((s, i) => (
        <primitive key={i} object={s.sprite} />
      ))}
    </group>
  );
}
