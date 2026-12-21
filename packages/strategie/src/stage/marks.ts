import { Mesh, type Group, type ShaderMaterial } from 'three';

import { TEAM_INFO } from '../light';
import { popIn, type ActorLayer } from './actors';
import { DECAL, colorOf, type DecalLayer } from './decals';
import { actorMaterial, type SharedUniforms } from './material';
import { ICONS, PING_COLOR, type IconId, type IconLayer, type TextLayer } from './sprites';
import { buildStructure } from './structures';
import type { AimShape, GroundMark, StructureId } from './types';

/* Zielhilfen und dauerhafte Bodenzeichen. Alles Flache geht in die Bodenzeichen, Geisterbilder sind eigene Netze. */

const GOOD = '#7fe8ff';
const BAD = '#c98383';

export class MarkLayer {
  private readonly ghosts = new Map<StructureId, Mesh>();
  private readonly shared: SharedUniforms;

  constructor(private readonly root: Group, shared: SharedUniforms, private readonly reduced: boolean) {
    this.shared = shared;
  }

  aims(list: readonly AimShape[], decals: DecalLayer): void {
    for (const g of this.ghosts.values()) g.visible = false;
    for (const a of list) {
      switch (a.kind) {
        case 'range':
          decals.add(DECAL.range, a.x, a.z, a.r, a.r, 0, '#ffffff', 0.85);
          break;
        case 'circle':
          decals.add(DECAL.circle, a.x, a.z, a.r, a.r, 0, a.ok === false ? BAD : GOOD, 0.95);
          break;
        case 'line':
          decals.strip(DECAL.line, a.x, a.z, a.tx, a.tz, a.width, a.ok === false ? BAD : GOOD, 0.95);
          break;
        case 'cone':
          decals.add(DECAL.cone, a.x, a.z, a.r, a.r, a.yaw, a.ok === false ? BAD : GOOD, 0.95, a.half);
          break;
        case 'ghost': {
          const half = a.cells / 2;
          decals.add(DECAL.cells, a.x, a.z, half, half, 0, a.ok ? '#8dff9c' : '#e06a62', 0.95, a.cells, a.ok ? 1 : 0);
          this.ghost(a.structure, a.x, a.z, a.ok ? TEAM_INFO[a.team].color : '#a78a88', a.ok);
          break;
        }
      }
    }
  }

  private ghost(id: StructureId, x: number, z: number, color: string, ok: boolean): void {
    let mesh = this.ghosts.get(id);
    if (!mesh) {
      mesh = new Mesh(buildStructure(id), actorMaterial(this.shared, true, true));
      mesh.name = `geist-${id}`;
      mesh.renderOrder = 4;
      this.ghosts.set(id, mesh);
      this.root.add(mesh);
    }
    mesh.visible = true;
    mesh.position.set(x, 0.02, z);
    const u = (mesh.material as ShaderMaterial).uniforms;
    const c = colorOf(color);
    u.uGhostTeam!.value = [c.r, c.g, c.b, 999];
    u.uOpacity!.value = ok ? 0.72 : 0.38;
  }

  marks(list: readonly GroundMark[], decals: DecalLayer, actors: ActorLayer, icons: IconLayer, texts: TextLayer, now: number): void {
    const t = now / 1000;
    const calm = this.reduced ? 0.2 : 1;
    for (const m of list) {
      switch (m.kind) {
        case 'way':
          decals.strip(DECAL.dashes, m.fromX, m.fromZ, m.x, m.z, 0.16, '#c9ffb8', 0.85);
          decals.add(DECAL.dot, m.x, m.z, 0.34, 0.34, 0, '#c9ffb8', 0.95);
          break;
        case 'rally': {
          const color = TEAM_INFO[m.team].color;
          decals.strip(DECAL.dashes, m.fromX, m.fromZ, m.x, m.z, 0.2, TEAM_INFO[m.team].paint, 0.9);
          decals.add(DECAL.dot, m.x, m.z, 0.6, 0.6, 0, TEAM_INFO[m.team].paint, 0.8);
          actors.prop('sammelfahne', m.x, 0, m.z, 0, 0, 0, 1, 1, 1, color);
          break;
        }
        case 'ping': {
          const id: IconId = (ICONS as readonly string[]).includes(m.ping) ? (m.ping as IconId) : 'hierhin';
          const age = (now - m.bornMs) / 1000;
          const drop = this.reduced ? 1 : popIn(age / 0.3);
          const hop = Math.abs(Math.sin(t * 3.6)) * 12 * calm;
          decals.add(DECAL.ping, m.x, m.z, 1.7, 1.7, 0, PING_COLOR[id], 1);
          icons.add(id, m.x, 0.1, m.z, 58 * drop, 6 + hop, id === 'achtung' ? Math.sin(t * 9) * 0.08 * calm : 0);
          break;
        }
        case 'zone':
          decals.add(DECAL.zone, m.x, m.z, m.r, m.r, 0, m.color, 0.95);
          if (m.label) texts.add(m.label, '#ffffff', m.x, 0.3, m.z, 24, 0, 0.95);
          break;
        case 'pickup': {
          const bob = 0.75 + Math.sin(t * 2.4 + m.x) * 0.12 * calm;
          const turn = Math.sin(t * 1.5 + m.z) * 0.55 * calm;
          decals.add(DECAL.shadowRound, m.x, m.z, 0.55, 0.45, 0, '#0d1024', 0.4);
          decals.add(DECAL.zone, m.x, m.z, 0.8, 0.8, 0, '#fff2b8', 0.55);
          if (m.look === 'punsch' || m.look === 'kakao') {
            actors.prop('tasse', m.x, bob - 0.1, m.z, 0, turn, 0, 1.5, 1.5, 1.5, m.look === 'punsch' ? '#d8344f' : '#8a5230');
            break;
          }
          actors.prop(m.look === 'herz' ? 'bonusherz' : m.look, m.x, bob, m.z, m.look === 'farbe' ? 0 : -0.45, turn, 0, 1.25, 1.25, 1.25, '#ffffff');
          break;
        }
        case 'strip':
          decals.strip(DECAL.line, m.x, m.z, m.tx, m.tz, m.width, m.color, 0.95);
          break;
        case 'thing': {
          const size = m.size ?? 1;
          actors.prop(m.look, m.x, 0, m.z, 0, m.yaw ?? 0, 0, size, size, size, '#ffffff');
          break;
        }
      }
    }
  }

  dispose(): void {
    for (const g of this.ghosts.values()) {
      g.geometry.dispose();
      (g.material as ShaderMaterial).dispose();
    }
  }
}
