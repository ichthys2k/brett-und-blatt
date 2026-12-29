import { BufferAttribute, BufferGeometry, Group, Mesh, MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { GelaendeBloecke, type BlockKachel } from '../src/ui/gelaendeBloecke';

const material = new MeshBasicMaterial();

function kachel(stufe = 16): BlockKachel {
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(9), 3));
  geo.setIndex([0, 1, 2]);
  return { stufe, mesh: new Mesh(geo, material) };
}

const sichtbar = (g: Group): number => g.children.filter((c) => c.visible).length;

describe('Gelände-Blöcke', () => {
  it('fasst ferne Nachbarn zusammen und lässt nahe einzeln', () => {
    const gruppe = new Group();
    const kacheln = new Map([
      ['0,0', kachel()],
      ['1,0', kachel(8)],
      ['2,0', kachel(2)],
      ['-1,0', kachel()],
    ]);
    for (const k of kacheln.values()) gruppe.add(k.mesh);
    new GelaendeBloecke().fasse(gruppe, kacheln);
    // Ein Block für 0,0 und 1,0; die feine und die einsame Kachel bleiben, wie sie sind.
    expect(sichtbar(gruppe)).toBe(3);
    expect(kacheln.get('0,0')!.mesh.visible).toBe(false);
    expect(kacheln.get('2,0')!.mesh.visible).toBe(true);
    expect(kacheln.get('-1,0')!.mesh.visible).toBe(true);
  });

  it('löst den Block auf, bevor eine Kachel ersetzt wird', () => {
    const gruppe = new Group();
    const kacheln = new Map([
      ['0,0', kachel()],
      ['1,0', kachel()],
    ]);
    for (const k of kacheln.values()) gruppe.add(k.mesh);
    const bloecke = new GelaendeBloecke();
    bloecke.fasse(gruppe, kacheln);
    expect(gruppe.children).toHaveLength(3);
    bloecke.loese('1,0');
    expect(gruppe.children).toHaveLength(2);
    expect(sichtbar(gruppe)).toBe(2);
  });
});
