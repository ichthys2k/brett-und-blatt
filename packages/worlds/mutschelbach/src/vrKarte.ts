/*
 * Große Karte, Stempelbuch und „Wohin?“ als VR-Tafeln. Gemalt wird mit denselben Funktionen wie am Bildschirm
 * (`karte/ansicht.ts`), auch hier nur Erkundetes. Ohne three und React.
 */
import { TAFEL_PAD, TAFEL_WIDTH, type TafelHit, type TafelModel, type TafelRow } from '@brett-und-blatt/hud/light';
import { begrenzeMpp, begrenzeSicht, entfernung, kartenInhalt, maleKarte, mppGanz, ortsName, WELT_KARTE, type KartenLage } from './karte/ansicht';
import type { KartenKacheln } from './karte/kacheln';
import { sichtbareEintraege, type KartenEintrag } from './karte/namen';
import { STEMPEL_LAENDER, stempelZahl } from './stempel';

/** Ausschnitt der großen Karte: Mitte und Meter je Punkt. */
export interface VrSicht {
  x: number;
  z: number;
  mpp: number;
}

/** Die Karte rechnet in 640 Punkten Breite, unabhängig von der Größe der Leinwand. */
export const KARTE_PUNKTE = 640;
const KARTE_HOEHE_M = 0.56;
const INNEN_M = TAFEL_WIDTH - TAFEL_PAD * 2;
export const KARTE_PUNKTE_HOCH = Math.round((KARTE_PUNKTE * KARTE_HOEHE_M) / INNEN_M);
/** Start: ein paar hundert Meter um die eigene Figur. */
export const vrStartSicht = (eigen: readonly [number, number]): VrSicht => ({ x: eigen[0], z: eigen[1], mpp: 0.9 });

/** Die Knöpfe der Karte (`k:…`) angewandt auf den Ausschnitt. */
export function vrSichtNach(id: string, s: VrSicht, eigen: readonly [number, number]): VrSicht {
  const schritt = KARTE_PUNKTE * s.mpp * 0.35;
  const schiebe = (dx: number, dz: number): VrSicht => {
    const [x, z] = begrenzeSicht(s.x + dx, s.z + dz);
    return { ...s, x, z };
  };
  switch (id) {
    case 'k:nah':
      return { ...s, mpp: begrenzeMpp(s.mpp / 2) };
    case 'k:weit':
      return { ...s, mpp: begrenzeMpp(s.mpp * 2) };
    case 'k:ich':
      return vrStartSicht(eigen);
    case 'k:ganz':
      return { x: (WELT_KARTE.x0 + WELT_KARTE.x1) / 2, z: (WELT_KARTE.z0 + WELT_KARTE.z1) / 2, mpp: mppGanz(KARTE_PUNKTE, KARTE_PUNKTE_HOCH) };
    case 'k:w':
      return schiebe(-schritt, 0);
    case 'k:o':
      return schiebe(schritt, 0);
    case 'k:n':
      return schiebe(0, -schritt);
    case 'k:s':
      return schiebe(0, schritt);
    default:
      return s;
  }
}

/** Reihen zu je `n` Knöpfen. */
function reihen(knoepfe: readonly { id: string; label: string; active?: boolean; disabled?: boolean }[], n: number): TafelRow[] {
  const out: TafelRow[] = [];
  for (let i = 0; i < knoepfe.length; i += n) out.push({ kind: 'buttons', buttons: knoepfe.slice(i, i + n) });
  return out;
}

/** Wo auf dem Bild der Strahl ein Ziel wählen kann: auf den Zeichen (`ziel:<Eintrag>`). */
export function kartenPunkte(eintraege: readonly KartenEintrag[], sicht: VrSicht, lage: KartenLage): TafelHit[] {
  return sichtbareEintraege(kartenInhalt(eintraege, lage), sicht.x, sicht.z, sicht.mpp, KARTE_PUNKTE, KARTE_PUNKTE_HOCH)
    .filter((e) => e.zeichen)
    .map((e) => ({ id: `ziel:${e.id}`, label: e.name, cx: e.px / KARTE_PUNKTE, cy: e.py / KARTE_PUNKTE_HOCH }));
}

/** Die große Karte. `stand` steigt, wenn neue Kacheln fertig sind. */
export function karteTafel(kacheln: KartenKacheln, eintraege: readonly KartenEintrag[], sicht: VrSicht, lage: KartenLage, stand: number): TafelModel {
  const { marke, eigen } = lage;
  return {
    id: 'karte',
    title: `Karte · ${ortsName(eigen[0], eigen[1])}`,
    rows: [
      {
        kind: 'picture',
        height: KARTE_HOEHE_M,
        stamp: [stand, Math.round(sicht.x), Math.round(sicht.z), sicht.mpp, Math.round(eigen[0]), Math.round(eigen[1]), lage.yaw.toFixed(1), marke?.name, lage.erkundet?.version, lage.lager?.map((e) => e.zusatz).join()].join('|'),
        paint: (ctx, w) => {
          const k = w / KARTE_PUNKTE;
          ctx.scale(k, k);
          maleKarte(ctx, kacheln, eintraege, { ...sicht, breite: KARTE_PUNKTE, hoehe: KARTE_PUNKTE_HOCH }, lage, { schaerfe: Math.min(1.5, k) });
        },
        hits: kartenPunkte(eintraege, sicht, lage),
      },
      {
        kind: 'text',
        size: 'small',
        text: marke ? `Ziel: ${marke.name}, ${entfernung(Math.hypot(marke.x - eigen[0], marke.z - eigen[1]))}. Folge der roten Fahne.` : 'Tippe auf ein Zeichen, um es als Ziel zu wählen.',
      },
      ...reihen([{ id: 'k:nah', label: 'Näher' }, { id: 'k:weit', label: 'Weiter weg' }, { id: 'k:ich', label: 'Zu mir' }, { id: 'k:ganz', label: 'Ganze Welt' }], 4),
      ...reihen([{ id: 'k:w', label: '◀ West' }, { id: 'k:n', label: '▲ Nord' }, { id: 'k:s', label: '▼ Süd' }, { id: 'k:o', label: 'Ost ▶' }], 4),
      ...reihen([{ id: 'ziele', label: 'Wohin?' }, { id: 'buch', label: 'Stempelbuch' }, ...(marke ? [{ id: 'marke-weg', label: 'Ziel löschen' }] : []), { id: 'zu', label: 'Schließen' }], marke ? 4 : 3),
    ],
  };
}

export const ZIELE_JE_SEITE = 12;

/** Liste aller Ziele zum Antippen (`z:<Ziel>`), seitenweise (`seite:<n>`). */
export function zieleTafel(ziele: readonly { id: string; name: string }[], seite: number, markiert: string | undefined): TafelModel {
  const seiten = Math.max(1, Math.ceil(ziele.length / ZIELE_JE_SEITE));
  const s = Math.max(0, Math.min(seiten - 1, seite));
  return {
    id: 'ziele',
    title: seiten > 1 ? `Wohin möchtest du? (${s + 1}/${seiten})` : 'Wohin möchtest du?',
    rows: [
      ...reihen(ziele.slice(s * ZIELE_JE_SEITE, (s + 1) * ZIELE_JE_SEITE).map((z) => ({ id: `z:${z.id}`, label: z.name, active: z.name === markiert })), 3),
      { kind: 'gap' },
      ...reihen(
        [
          ...(seiten > 1 ? [{ id: `seite:${(s + seiten - 1) % seiten}`, label: 'Zurückblättern' }, { id: `seite:${(s + 1) % seiten}`, label: 'Weiterblättern' }] : []),
          { id: 'karte', label: 'Karte' },
          { id: 'zu', label: 'Schließen' },
        ],
        4,
      ),
    ],
  };
}

const BUCH_HOEHE_M = 0.45;

/** Die neun Stempel als Bild (3 × 3); Antippen (`stempel:<Land>`) zeigt den Hinweis. `bilder`: geladene Stempelbilder. */
export function stempelTafel(gesammelt: ReadonlySet<string>, wahl: string | null, bilder: ReadonlyMap<string, CanvasImageSource>, stehtDa: (id: string) => boolean): TafelModel {
  const zelle = (i: number) => ({ cx: ((i % 3) + 0.5) / 3, cy: (Math.floor(i / 3) + 0.5) / 3 });
  const land = STEMPEL_LAENDER.find((l) => l.id === wahl);
  return {
    id: 'stempelbuch',
    title: `Stempelbuch · ${stempelZahl(gesammelt)} von ${STEMPEL_LAENDER.length}`,
    rows: [
      {
        kind: 'picture',
        height: BUCH_HOEHE_M,
        stamp: `${[...gesammelt].sort().join(',')}|${wahl}|${bilder.size}`,
        paint: (ctx, w, h) => {
          ctx.fillStyle = '#efe4c8';
          ctx.fillRect(0, 0, w, h);
          const zh = h / 3;
          const r = zh * 0.33;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          STEMPEL_LAENDER.forEach((l, i) => {
            const x = zelle(i).cx * w;
            const y = zelle(i).cy * h - zh * 0.12;
            const bild = gesammelt.has(l.id) ? bilder.get(l.id) : undefined;
            if (bild) ctx.drawImage(bild, x - r, y - r, r * 2, r * 2);
            else {
              ctx.strokeStyle = l.farbe;
              ctx.lineWidth = Math.max(2, r * 0.08);
              ctx.setLineDash([r * 0.3, r * 0.2]);
              ctx.beginPath();
              ctx.arc(x, y, r, 0, Math.PI * 2);
              ctx.stroke();
              ctx.setLineDash([]);
            }
            ctx.fillStyle = '#2c2118';
            ctx.font = `${l.id === wahl ? '700 ' : ''}${Math.round(zh * 0.17)}px system-ui, sans-serif`;
            ctx.fillText(l.id === wahl ? `› ${l.name} ‹` : l.name, x, y + r + zh * 0.15);
          });
          ctx.textAlign = 'left';
        },
        hits: STEMPEL_LAENDER.map((l, i) => ({ id: `stempel:${l.id}`, label: l.name, ...zelle(i), w: 0.26, h: 0.13 })),
      },
      { kind: 'text', size: 'small', text: land ? `${land.name}: ${gesammelt.has(land.id) ? 'gestempelt' : land.hinweis}` : 'Tippe auf ein Land.' },
      { kind: 'gap' },
      ...reihen([...(land && !gesammelt.has(land.id) && stehtDa(land.id) ? [{ id: 'stempel-weg', label: 'Zeig mir den Weg' }] : []), { id: 'karte', label: 'Karte' }, { id: 'zu', label: 'Schließen' }], 3),
    ],
  };
}
