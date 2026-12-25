/*
 * Leiste als Handfächer (HUD H3 #1806, Abschnitt 3.5): bis zu neun Plätze auf einem flachen Bogen und bis zu drei
 * Knöpfe (Beutel, Modus, Reaktionen) darunter, alles eine Geometrie mit einer Canvas-Textur (ein Zeichenaufruf).
 * Erscheint an der Haltehand nur mit der Handflächen-Geste (angehoben und zum Gesicht gedreht, `stepPalmGesture`) und
 * verschwindet beim Wegdrehen; nichts klebt am Handgelenk. Im Diorama liegt der Fächer sonst raumfest an der Tischkante
 * (wie der Kartenfächer der Taverne: an der Hand oder am Tisch). Antippen mit der anderen Hand oder mit dem Strahl.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BufferAttribute, BufferGeometry, DoubleSide, Matrix4, Mesh, MeshBasicMaterial, Quaternion, Vector3, type Group } from 'three';
import type { ResolvedSlot } from '../light/actions';
import { HAND_LIFT_BELOW_HEAD, facingDot, fanSlots, forearmPanelFrame, type ForearmAnchor, newPalmGesture, palmNormal, stepPalmGesture } from '../light/handFan';
import type { HudPanel3D as HudPanel3DSpec } from '../light/layout';
import { XR_FOLLOW, needsFollow, panelPose, type HeadPose, type PanelPose } from '../light/panels';
import { headPoseOf, useXrPointerHub } from './HudPanel3D';
import { PanelSurface, XR_COLORS, fitText, font, roundRect } from './surface';
import type { XrHand } from './pointer';
import { useXrImages, xrImageSrc } from './images';

export interface HandBarButton {
  id: string;
  label: string;
  active?: boolean;
}

export interface HandBarProps {
  slots: readonly ResolvedSlot[];
  selected: number;
  onSelect: (index: number) => void;
  /** Höchstens drei Knöpfe unter dem Fächer. */
  buttons?: readonly HandBarButton[];
  onButton?: (id: string) => void;
  /** Tafel an der Hand (Pflicht) und ggf. an der Tischkante (Diorama). */
  handPanel: HudPanel3DSpec;
  edgePanel?: HudPanel3DSpec | null;
  /** Haltehand (Standard links; Linkshänder rechts). */
  holdHand?: XrHand;
  /** Farbe je Gegenstand (Farbfeld der Symbolschrift). */
  colorOf?: (slot: ResolvedSlot) => string | null;
  hideCounts?: boolean;
  /**
   * Unterarm der Haltehand (Ellbogen und Handgelenk im Raum der Szene), wenn die Welt eigene Arme zeigt: dann hängt die
   * Leiste am Unterarm statt über dem Controller. `null` oder fehlend: wie bisher über der Hand.
   */
  forearm?: (() => ForearmAnchor | null) | null;
}

const CELL = 112;
const BUTTON_W = 0.075;
const BUTTON_H = 0.036;

interface Quad {
  id: string;
  x: number;
  y: number;
  angle: number;
  w: number;
  h: number;
}

function buildGeometry(quads: readonly Quad[], uvRects: readonly [number, number, number, number][], atlasW: number, atlasH: number): BufferGeometry {
  const pos = new Float32Array(quads.length * 12);
  const uv = new Float32Array(quads.length * 8);
  const index: number[] = [];
  quads.forEach((q, i) => {
    const c = Math.cos(q.angle);
    const s = Math.sin(q.angle);
    const corners: [number, number][] = [
      [-q.w / 2, -q.h / 2],
      [q.w / 2, -q.h / 2],
      [q.w / 2, q.h / 2],
      [-q.w / 2, q.h / 2],
    ];
    corners.forEach(([dx, dy], k) => {
      pos[i * 12 + k * 3] = q.x + dx * c - dy * s;
      pos[i * 12 + k * 3 + 1] = q.y + dx * s + dy * c;
      pos[i * 12 + k * 3 + 2] = 0;
    });
    const [rx, ry, rw, rh] = uvRects[i]!;
    const u0 = rx / atlasW;
    const u1 = (rx + rw) / atlasW;
    const v0 = 1 - (ry + rh) / atlasH;
    const v1 = 1 - ry / atlasH;
    uv.set([u0, v0, u1, v0, u1, v1, u0, v1], i * 8);
    const b = i * 4;
    index.push(b, b + 1, b + 2, b, b + 2, b + 3);
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
}

const tmp = { hand: new Vector3(), up: new Vector3(), head: new Vector3(), quat: new Quaternion(), basis: new Matrix4(), bx: new Vector3(), by: new Vector3(), bz: new Vector3() };

/** Leiste als Handfächer bzw. an der Tischkante. */
export function HandBar({ slots, selected, onSelect, buttons = [], onButton, handPanel, edgePanel, holdHand = 'left', colorOf, hideCounts, forearm }: HandBarProps) {
  const hub = useXrPointerHub();
  const { camera, gl } = useThree();
  const group = useRef<Group>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const n = slots.length;
  const size = handPanel.slotSize;
  const gap = handPanel.gap ?? 0.012;
  const btns = buttons.slice(0, 3);
  const btnPxW = Math.round((BUTTON_W / size) * CELL);
  const btnPxH = Math.round((BUTTON_H / size) * CELL);
  const atlasW = Math.max(n * CELL, btns.length * btnPxW, CELL);
  const atlasH = CELL + (btns.length ? btnPxH : 0);
  const layout = useMemo(() => {
    const fan = fanSlots(n, size, gap);
    const quads: Quad[] = fan.map((f, i) => ({ id: `slot:${i}`, x: f.x, y: f.y, angle: f.angle, w: size, h: size }));
    const uvRects: [number, number, number, number][] = fan.map((_, i) => [i * CELL, 0, CELL, CELL]);
    const minY = Math.min(0, ...fan.map((f) => f.y));
    const rowW = btns.length * BUTTON_W + Math.max(0, btns.length - 1) * gap;
    btns.forEach((b, j) => {
      quads.push({ id: `btn:${b.id}`, x: -rowW / 2 + BUTTON_W / 2 + j * (BUTTON_W + gap), y: minY - size / 2 - gap - BUTTON_H / 2, angle: 0, w: BUTTON_W, h: BUTTON_H });
      uvRects.push([j * btnPxW, CELL, btnPxW, btnPxH]);
    });
    return { quads, uvRects };
    // Knöpfe nur nach Kennung, damit ein neuer Zustand („aktiv“) die Geometrie nicht neu baut.
  }, [n, size, gap, btns.map((b) => b.id).join('|'), btnPxW, btnPxH]); // eslint-disable-line react-hooks/exhaustive-deps
  const surface = useMemo(() => new PanelSurface(atlasW, atlasH), [atlasW, atlasH]);
  const mesh = useMemo(() => {
    const m = new Mesh(buildGeometry(layout.quads, layout.uvRects, atlasW, atlasH), new MeshBasicMaterial({ map: surface.texture, transparent: true, depthTest: false, depthWrite: false, side: DoubleSide }));
    m.renderOrder = 21;
    m.name = 'faecher';
    return m;
  }, [layout, surface, atlasW, atlasH]);
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      (mesh.material as MeshBasicMaterial).dispose();
      surface.dispose();
    },
    [mesh, surface],
  );

  const images = useXrImages(slots.map((s) => xrImageSrc(s.icon)));
  const version = JSON.stringify([slots.map((s) => [s.item, s.label, s.count, s.disabled, s.kind]), selected, btns, hovered, hideCounts, images.loaded]);
  useEffect(() => {
    surface.draw((ctx) => {
      slots.forEach((s, i) => {
        const x = i * CELL;
        const id = `slot:${i}`;
        const sel = i === selected;
        ctx.fillStyle = hovered === id ? XR_COLORS.slotHover : XR_COLORS.slot;
        roundRect(ctx, x + 3, 3, CELL - 6, CELL - 6, 14);
        ctx.fill();
        ctx.lineWidth = sel ? 9 : 3;
        ctx.strokeStyle = sel ? XR_COLORS.selected : hovered === id ? XR_COLORS.text : XR_COLORS.border;
        ctx.stroke();
        const color = colorOf?.(s) ?? (s.icon?.kind === 'swatch' ? s.icon.color : s.icon?.kind === 'image' ? (s.icon.color ?? null) : null);
        ctx.globalAlpha = s.disabled && !hideCounts ? 0.5 : 1;
        const image = images.get(xrImageSrc(s.icon));
        if (image) ctx.drawImage(image, x + CELL * 0.27, CELL * 0.12, CELL * 0.46, CELL * 0.46);
        else if (color) {
          ctx.fillStyle = color;
          roundRect(ctx, x + CELL * 0.3, CELL * 0.2, CELL * 0.4, CELL * 0.36, 6);
          ctx.fill();
        }
        ctx.fillStyle = XR_COLORS.text;
        ctx.textBaseline = 'middle';
        ctx.font = font(20, true);
        ctx.fillText(String(i + 1), x + 12, 20);
        ctx.textAlign = 'center';
        ctx.font = font(19, true);
        ctx.fillText(fitText(ctx, s.label || 'leer', CELL - 14), x + CELL / 2, CELL * 0.7);
        if (!hideCounts && s.count !== null) {
          ctx.font = font(18);
          ctx.fillStyle = XR_COLORS.muted;
          ctx.fillText(String(s.count), x + CELL / 2, CELL * 0.87);
        }
        ctx.textAlign = 'left';
        ctx.globalAlpha = 1;
      });
      btns.forEach((b, j) => {
        const x = j * btnPxW;
        const id = `btn:${b.id}`;
        ctx.fillStyle = hovered === id ? XR_COLORS.slotHover : XR_COLORS.slot;
        roundRect(ctx, x + 3, CELL + 3, btnPxW - 6, btnPxH - 6, 14);
        ctx.fill();
        ctx.lineWidth = b.active ? 8 : 3;
        ctx.strokeStyle = b.active ? XR_COLORS.selected : hovered === id ? XR_COLORS.text : XR_COLORS.border;
        ctx.stroke();
        ctx.fillStyle = XR_COLORS.text;
        ctx.font = font(26, true);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(fitText(ctx, b.label, btnPxW - 16), x + btnPxW / 2, CELL + btnPxH / 2);
        ctx.textAlign = 'left';
      });
      return [];
    });
  }, [surface, version]); // eslint-disable-line react-hooks/exhaustive-deps

  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;
  const buttonRef = useRef(onButton);
  buttonRef.current = onButton;
  useEffect(() => {
    if (!hub) return;
    const press = (region: string) => {
      if (region.startsWith('slot:')) selectRef.current(Number(region.slice(5)));
      else if (region.startsWith('btn:')) buttonRef.current?.(region.slice(4));
    };
    return hub.add({
      mesh,
      regionAtUv: (uv) => {
        const px = uv.x * atlasW;
        const py = (1 - uv.y) * atlasH;
        if (py < CELL) {
          const i = Math.floor(px / CELL);
          return i >= 0 && i < n ? `slot:${i}` : null;
        }
        const j = Math.floor(px / btnPxW);
        return btns[j] ? `btn:${btns[j]!.id}` : null;
      },
      regionAtLocal: (p) => {
        for (const q of layout.quads) {
          const dx = p.x - q.x;
          const dy = p.y - q.y;
          const c = Math.cos(-q.angle);
          const s = Math.sin(-q.angle);
          if (Math.abs(dx * c - dy * s) <= q.w / 2 && Math.abs(dx * s + dy * c) <= q.h / 2) return q.id;
        }
        return null;
      },
      onHover: (region) => setHovered(region),
      onPress: press,
    });
  }, [hub, mesh, layout, atlasW, atlasH, n, btnPxW, btns.map((b) => b.id).join('|')]); // eslint-disable-line react-hooks/exhaustive-deps

  const palm = useRef(newPalmGesture());
  const edgeAnchor = useRef<{ head: HeadPose; pose: PanelPose } | null>(null);
  useFrame((_, __, frame) => {
    const g = group.current;
    if (!g) return;
    const head = headPoseOf(camera);
    tmp.head.set(head.x, head.y, head.z);
    let dot: number | null = null;
    const session = gl.xr.getSession();
    const index = hub ? [0, 1].find((i) => hub.handOf(i) === holdHand) : undefined;
    if (session && hub && index !== undefined) {
      const controller = hub.controllers[index]!;
      const source = [...session.inputSources].find((x) => x.handedness === holdHand);
      const space = gl.xr.getReferenceSpace();
      let tracked = false;
      if (source?.hand && frame && space) {
        const at = (name: XRHandJoint): [number, number, number] | null => {
          const joint = source.hand!.get(name);
          const pose = joint ? frame.getJointPose?.(joint, space) : undefined;
          return pose ? [pose.transform.position.x, pose.transform.position.y, pose.transform.position.z] : null;
        };
        const wrist = at('wrist');
        const iBase = at('index-finger-metacarpal');
        const pBase = at('pinky-finger-metacarpal');
        if (wrist && iBase && pBase) {
          tmp.hand.set(...wrist);
          tmp.up.set(...palmNormal(wrist, iBase, pBase, holdHand));
          tracked = true;
        }
      } else if (controller.visible) {
        controller.updateMatrixWorld(true);
        controller.getWorldPosition(tmp.hand);
        tmp.up.set(0, 1, 0).applyQuaternion(controller.getWorldQuaternion(tmp.quat));
        tracked = true;
      }
      if (tracked) dot = facingDot([tmp.hand.x, tmp.hand.y, tmp.hand.z], [tmp.up.x, tmp.up.y, tmp.up.z], [head.x, head.y, head.z]);
    }
    const lifted = tmp.hand.y > head.y - HAND_LIFT_BELOW_HEAD;
    const atHand = stepPalmGesture(palm.current, dot, lifted, performance.now());
    g.userData.hudMount = atHand ? 'hand' : edgePanel ? 'diorama-edge' : 'none';
    if (atHand) {
      g.visible = true;
      g.scale.setScalar(1);
      edgeAnchor.current = null;
      const arm = forearm?.() ?? null;
      if (arm) {
        // Am Unterarm: schwebt knapp über dem Arm und folgt ihm (nur mit dem Arm, nie mit dem Kopf).
        const f = forearmPanelFrame(arm, [head.x, head.y, head.z]);
        tmp.bx.set(...f.x);
        tmp.by.set(...f.y);
        tmp.bz.set(...f.z);
        tmp.basis.makeBasis(tmp.bx, tmp.by, tmp.bz);
        g.position.set(...f.position);
        g.quaternion.setFromRotationMatrix(tmp.basis);
        return;
      }
      g.position.set(tmp.hand.x, tmp.hand.y + 0.1, tmp.hand.z);
      g.lookAt(tmp.head);
      return;
    }
    if (!edgePanel) {
      g.visible = false;
      return;
    }
    // Tischkante: raumfest an der beim Erscheinen gemerkten Kopflage, erst nach 1,5 m Weg neu gelegt.
    if (!edgeAnchor.current || needsFollow(edgeAnchor.current.head, head, { distance: XR_FOLLOW.distance, turnDeg: 181 })) {
      edgeAnchor.current = { head: { ...head }, pose: panelPose(edgePanel, head) };
    }
    const p = edgeAnchor.current.pose;
    g.visible = true;
    g.scale.setScalar(edgePanel.slotSize / size);
    g.position.set(p.position[0], p.position[1], p.position[2]);
    g.rotation.set(p.pitch, p.yaw, 0, 'YXZ');
  });

  return (
    <group ref={group} visible={false} userData={{ hud: 'root' }}>
      <primitive object={mesh} />
    </group>
  );
}
