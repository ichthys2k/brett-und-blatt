import { smallestTarget, tafelLayout, tafelTargets, xrPanelProblems } from '@brett-und-blatt/hud/light';
import { LOBBY_PHRASES } from '@brett-und-blatt/online';
import { describe, expect, it } from 'vitest';
import { MUTSCHEL_HUD } from '../src/hud';
import { SICHT, ortTafel, sagenTafel, vrTeile, type VrSagenAnsicht } from '../src/vr';
import { endeTafel, laufTafel, wahlTafel } from '../src/vrTurm';

const SCHUTZ = { blase: true, ruhe: false };
const ids = (ansicht: VrSagenAnsicht) => tafelTargets(tafelLayout(sagenTafel(ansicht, SCHUTZ))).map((c) => c.id);

describe('Mutschelbach in VR', () => {
  it('hat in Ich- und Tischansicht eine gültige Aufstellung der VR-Tafeln', () => {
    expect(xrPanelProblems(MUTSCHEL_HUD, 'ego')).toEqual([]);
    expect(xrPanelProblems(MUTSCHEL_HUD, 'diorama')).toEqual([]);
  });

  it('erreicht über „Sagen und Gesten“ alle Schnellsätze, Schutz, Hilfe und den Ausstieg', () => {
    const main = ids('main');
    expect(main).toEqual(expect.arrayContaining(['gesten', 'mehr', 'blase', 'ruhe', 'hilfe', 'zu']));
    const saetze = main.filter((id) => id.startsWith('g:')).flatMap((id) => ids({ gruppe: id.slice(2) }).filter((x) => x.startsWith('p:')));
    expect(new Set(saetze).size).toBe(LOBBY_PHRASES.length);
    expect(ids('gesten').some((id) => id.startsWith('e:'))).toBe(true);
    expect(ids('mehr')).not.toContain('e:streicheln');
  });

  it('zeigt nur Katalogtexte als Sätze und Ziele, die der Strahl trifft', () => {
    for (const ansicht of ['main', 'gesten', 'mehr', { gruppe: 'hilfe' }] as VrSagenAnsicht[]) {
      const layout = tafelLayout(sagenTafel(ansicht, SCHUTZ));
      expect(smallestTarget(layout)).toBeGreaterThanOrEqual(0.052);
      for (const c of layout.cells) if (c.id.startsWith('p:')) expect(c.label).toBe(LOBBY_PHRASES[Number(c.id.slice(2))]!.text);
    }
  });

  it('gibt jedem Knopf eines Ortes ein Feld', () => {
    const layout = tafelLayout(ortTafel('Rathaus', 'Ein Text.', ['Party', 'Offene Runden', 'Turniere', 'Questbuch']));
    expect(tafelTargets(layout).map((c) => c.id)).toEqual(['ort:0', 'ort:1', 'ort:2', 'ort:3', 'zu']);
  });

  it('lichtet in VR nur den Wald und tauscht die teure Fensterwand', () => {
    const teile = [
      ...Array.from({ length: 7 }, () => ({ from: 'wald', model: 'tree' })),
      { from: 'haus', model: 'wall-window-shutters' },
      { from: 'haus', model: 'wall' },
    ];
    const vr = vrTeile(teile, SICHT.vr.jederBaum);
    expect(vr.filter((t) => t.from === 'wald')).toHaveLength(3);
    expect(vr.filter((t) => t.from === 'haus').map((t) => t.model)).toEqual(['wall-window-small', 'wall']);
    expect(teile[7]!.model).toBe('wall-window-shutters');
  });

  it('lässt die Sichtweiten am Bildschirm unverändert', () => {
    expect(SICHT.bildschirm).toEqual({ fern: 800, nah: 380, gelaende: 800, zelleFern: 160, zelleNah: 64, nebel: [440, 1040], jederBaum: 1, zelleAue: 64, aue: 180 });
  });
});

describe('Turmbau und Stausee in der Brille', () => {
  const frage = (choices: string[], image?: string, tippen = false) => laufTafel({ id: 'turm-lauf', titel: 'Turmbau', stand: '3 / 30', rang: 'Du 3', frage: { prompt: 'Was ist $\\frac{1}{2}$ von 8?', choices, image, tippen } });
  const felder = (model: ReturnType<typeof frage>) => tafelTargets(tafelLayout(model)).map((c) => c.id);

  it('bietet Stufen, Antworten, Leitung und Aufhören als große Ziele an', () => {
    const stufen = laufTafel({ id: 'see-lauf', titel: 'Stausee', stand: '0', rang: '', stufen: [1, 2, 3].map((stufe) => ({ stufe, name: `Stufe ${stufe}`, lohn: '+1' })), leitung: { pause: true, anheben: true } });
    expect(felder(stufen)).toEqual(['stufe:1', 'stufe:2', 'stufe:3', 'pause', 'anheben', 'ende']);
    expect(felder(frage(['1', '2', '3', '4']))).toEqual(['antwort:0', 'antwort:1', 'antwort:2', 'antwort:3', 'ende']);
    expect(smallestTarget(tafelLayout(stufen))).toBeGreaterThanOrEqual(0.052);
  });

  it('schreibt lange Antworten aus und verweist bei Bild und Tippen an den Bildschirm', () => {
    const lang = 'eine sehr lange Antwort mit vielen Wörtern';
    const texte = tafelLayout(frage([lang, 'kurz'])).cells.map((c) => c.label).join(' ');
    expect(texte).toContain('eine sehr lange Antwort');
    expect(felder(frage(['a', 'b']))).not.toContain('bildschirm');
    expect(felder(frage(['a', 'b'], '🍎🍎'))).not.toContain('bildschirm');
    expect(felder(frage(['a', 'b'], 'figur:uhr(3; 0)'))).toContain('bildschirm');
    expect(felder(frage([], undefined, true))).toEqual(['bildschirm', 'ende']);
  });

  it('rahmt die Wahl und bietet im Ergebnis Zurück und Nochmal', () => {
    const wahl = tafelLayout(wahlTafel({ id: 'turm-wahl', titel: 'Turmbau', gruppen: [{ key: 'bots', werte: [['0', 'Keine'], ['1', '1 Bot']], wert: '1' }], knoepfe: [{ id: 'start', label: 'Turm bauen' }] }));
    expect(wahl.cells.filter((c) => c.active).map((c) => c.id)).toEqual(['bots:1']);
    expect(tafelTargets(wahl).map((c) => c.id)).toEqual(['bots:0', 'bots:1', 'start']);
    expect(tafelTargets(tafelLayout(endeTafel('turm-ende', 'Geschafft!', ['x'], 'Zurück', true))).map((c) => c.id)).toEqual(['ende', 'nochmal']);
  });
});
