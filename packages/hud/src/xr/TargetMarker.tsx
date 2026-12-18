/*
 * Zielrahmen in der Welt (HUD H3 #1806, Abschnitt 3.5 und 5): ersetzt in VR das Fadenkreuz. Ein Drahtwürfel um das Ziel
 * (Linien, keine Dreiecke) und auf Wunsch der Name des Ziels als Schild darüber (ein Zeichenaufruf). Die Welt setzt Lage
 * und Sichtbarkeit über die weitergereichte Gruppe selbst (`ref`), ohne React je Bild.
 */
import { forwardRef, useEffect, useMemo } from 'react';
import { BoxGeometry, CanvasTexture, EdgesGeometry, LineBasicMaterial, LineSegments, SRGBColorSpace, Sprite, SpriteMaterial, type Group } from 'three';
import { XR_COLORS, fitText, font, roundRect } from './surface';

export interface TargetMarkerProps {
  /** Kantenlänge des Würfels (in den Einheiten der Welt). */
  size?: number;
  color?: string;
  /** Name des Ziels; `null` = kein Schild. */
  label?: string | null;
}

const LABEL_PX: [number, number] = [384, 96];

/** Zielrahmen: Drahtwürfel und Namensschild. Startet unsichtbar; die Welt schaltet `visible` und setzt die Lage. */
export const TargetMarker = forwardRef<Group, TargetMarkerProps>(function TargetMarker({ size = 1, color = '#ffd34d', label = null }, ref) {
  const frame = useMemo(() => {
    const box = new BoxGeometry(size * 1.02, size * 1.02, size * 1.02);
    const lines = new LineSegments(new EdgesGeometry(box), new LineBasicMaterial({ color, depthTest: false, transparent: true }));
    box.dispose();
    lines.renderOrder = 19;
    lines.name = 'zielrahmen';
    return lines;
  }, [size, color]);
  const tag = useMemo(() => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = LABEL_PX;
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    const sprite = new Sprite(new SpriteMaterial({ map: texture, depthTest: false, transparent: true }));
    sprite.renderOrder = 19;
    sprite.scale.set(size * 1.6, size * 0.4, 1);
    sprite.position.set(0, size * 0.95, 0);
    sprite.name = 'zielname';
    return { canvas, texture, sprite };
  }, [size]);
  useEffect(() => {
    const ctx = tag.canvas.getContext('2d');
    tag.sprite.visible = Boolean(label);
    if (!ctx || !label) return;
    const [w, h] = LABEL_PX;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = XR_COLORS.panel;
    roundRect(ctx, 0, 0, w, h, 24);
    ctx.fill();
    ctx.fillStyle = XR_COLORS.text;
    ctx.font = font(48, true);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(fitText(ctx, label, w - 32), w / 2, h / 2);
    tag.texture.needsUpdate = true;
  }, [tag, label]);
  useEffect(
    () => () => {
      frame.geometry.dispose();
      (frame.material as LineBasicMaterial).dispose();
      tag.texture.dispose();
      tag.sprite.material.dispose();
    },
    [frame, tag],
  );
  return (
    <group ref={ref} visible={false} userData={{ hud: 'root' }}>
      <primitive object={frame} />
      <primitive object={tag.sprite} />
    </group>
  );
});
