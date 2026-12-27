/*
 * Ort-Tafel in VR (Refs #1770, #1769): zeichnet ein `TafelModel` (Zahlenschloss, Kasse) auf eine Tafel, die einmal zur Kopflage in
 * Richtung des Ortes gelegt wird und dann raumfest bleibt (nie kopffest). Ein Zeichenaufruf, zwei Dreiecke. Die Logik liegt in der App;
 * hier wird nur gezeichnet und der gewählte Bereich gemeldet.
 */
import { useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { tafelLayout, tafelPose, type TafelCell, type TafelModel, type TafelPose } from '../light/tafel';
import type { HudPanel3D as HudPanel3DSpec } from '../light/layout';
import { HudPanel3D, headPoseOf } from './HudPanel3D';
import { XR_COLORS, fitText, font, roundRect, type Region } from './surface';

/** Platzhalter der Befestigung; die Lage kommt über `fixedPose`. */
const SPEC: HudPanel3DSpec = { widget: 'containerWindow', mount: 'body', distance: 1.3, below: 15, side: 0, slotSize: 0.06, trigger: 'button' };

export interface OrtTafelProps {
  model: TafelModel;
  /** Weltlage des Ortes (Szenenraum); die Tafel hängt in dessen Richtung. Ohne Angabe geradeaus. */
  toward?: { x: number; z: number } | null;
  onPress: (id: string) => void;
}

function drawCell(ctx: CanvasRenderingContext2D, c: TafelCell, k: number, hovered: string | null): void {
  const x = c.x * k;
  const y = c.y * k;
  const w = c.w * k;
  const h = c.h * k;
  ctx.textBaseline = 'middle';
  if (c.kind === 'picture') {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    c.paint?.(ctx, w, h);
    ctx.restore();
    return;
  }
  // Ein Punkt auf dem Bild ist unsichtbar, bis der Strahl darauf zeigt.
  if (c.kind === 'hit') {
    if (hovered !== c.id) return;
    ctx.strokeStyle = XR_COLORS.selected;
    ctx.lineWidth = Math.max(3, h * 0.1);
    roundRect(ctx, x, y, w, h, h * 0.3);
    ctx.stroke();
    return;
  }
  if (c.kind === 'text') {
    const size = c.size ?? 'body';
    const px = (size === 'title' ? 0.034 : size === 'body' ? 0.026 : 0.022) * k;
    ctx.font = font(px, size === 'title');
    ctx.fillStyle = c.tone === 'muted' ? XR_COLORS.muted : c.tone === 'good' ? XR_COLORS.good : c.tone === 'accent' || c.tone === 'hint' ? XR_COLORS.selected : XR_COLORS.text;
    ctx.fillText(fitText(ctx, c.label, w), x, y + h / 2);
    return;
  }
  if (c.kind === 'field') {
    ctx.fillStyle = '#16120e';
    roundRect(ctx, x, y, w, h, h * 0.2);
    ctx.fill();
    ctx.strokeStyle = XR_COLORS.selected;
    ctx.lineWidth = Math.max(2, h * 0.05);
    ctx.stroke();
    ctx.font = font(h * 0.5, true);
    ctx.fillStyle = XR_COLORS.text;
    ctx.fillText(fitText(ctx, c.label, w - h * 0.5), x + h * 0.25, y + h / 2);
    return;
  }
  const hot = c.id !== '' && hovered === c.id && !c.disabled;
  if (c.kind === 'wheel') {
    ctx.fillStyle = c.open ? '#5b4a1c' : '#241d16';
    roundRect(ctx, x, y, w, h, h * 0.18);
    ctx.fill();
    ctx.strokeStyle = c.open ? XR_COLORS.selected : XR_COLORS.border;
    ctx.lineWidth = Math.max(2, h * 0.04);
    ctx.stroke();
    ctx.font = font(h * 0.62, true);
    ctx.textAlign = 'center';
    ctx.fillStyle = XR_COLORS.text;
    ctx.fillText(c.label, x + w / 2, y + h / 2);
    ctx.textAlign = 'left';
    return;
  }
  const primary = c.tone === 'primary';
  ctx.globalAlpha = c.disabled ? 0.5 : 1;
  ctx.fillStyle = hot ? XR_COLORS.slotHover : primary ? '#6a4a14' : XR_COLORS.slot;
  roundRect(ctx, x, y, w, h, h * 0.22);
  ctx.fill();
  ctx.strokeStyle = hot || c.active ? XR_COLORS.selected : primary ? XR_COLORS.selected : XR_COLORS.border;
  ctx.lineWidth = Math.max(2, h * (hot || c.active ? 0.09 : 0.04));
  ctx.stroke();
  ctx.fillStyle = c.disabled ? XR_COLORS.disabledText : XR_COLORS.text;
  ctx.textAlign = 'center';
  ctx.font = font(h * (c.kind === 'key' ? 0.5 : c.kind === 'arrow' ? 0.5 : 0.4), c.kind !== 'key');
  ctx.fillText(fitText(ctx, c.label, w - h * 0.2), x + w / 2, y + h / 2);
  ctx.textAlign = 'left';
  ctx.globalAlpha = 1;
}

export function OrtTafel3D({ model, toward = null, onPress }: OrtTafelProps) {
  const camera = useThree((s) => s.camera);
  const layout = useMemo(() => tafelLayout(model), [model]);
  // Einmal legen, solange derselbe Inhalt (`model.id`) offen ist; danach raumfest.
  const posed = useRef<{ id: string; pose: TafelPose; head: { x: number; y: number; z: number; yaw: number } } | null>(null);
  if (!posed.current || posed.current.id !== model.id) {
    const head = headPoseOf(camera);
    posed.current = { id: model.id, pose: tafelPose(head, toward), head };
  }
  // Maler fehlen im JSON; ein neues Bild meldet sich über `stamp`.
  const version = useMemo(() => JSON.stringify(model), [model]);
  // Für die Messung im Quest-Nachbau (`scripts/welt-vr-messung.mjs`): Lage der Tafel und ihrer Felder.
  const pose = posed.current.pose;
  useEffect(() => {
    const w = window as unknown as { __ortTafel?: unknown };
    w.__ortTafel = { id: model.id, pose, head: posed.current?.head, width: layout.width, height: layout.height, cells: layout.cells.map((c) => ({ id: c.id, kind: c.kind, x: c.x, y: c.y, w: c.w, h: c.h, label: c.label, disabled: Boolean(c.disabled) })) };
    return () => {
      w.__ortTafel = undefined;
    };
  }, [model.id, pose, layout]);
  return (
    <HudPanel3D
      panel={SPEC}
      width={layout.width}
      height={layout.height}
      version={version}
      renderOrder={26}
      fixedPose={posed.current.pose}
      onPress={onPress}
      draw={(ctx, w, h, hovered) => {
        const k = w / layout.width;
        ctx.fillStyle = XR_COLORS.panel;
        roundRect(ctx, 0, 0, w, h, 0.03 * k);
        ctx.fill();
        ctx.textBaseline = 'middle';
        ctx.font = font(0.034 * k, true);
        ctx.fillStyle = XR_COLORS.selected;
        ctx.fillText(fitText(ctx, model.title, (layout.width - 0.048) * k), 0.024 * k, layout.head * 0.55 * k);
        const regions: Region[] = [];
        for (const c of layout.cells) {
          drawCell(ctx, c, k, hovered);
          if (c.id !== '' && !c.disabled) regions.push({ id: c.id, x: c.x * k, y: c.y * k, w: c.w * k, h: c.h * k });
        }
        return regions;
      }}
    />
  );
}
