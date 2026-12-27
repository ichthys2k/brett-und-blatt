/*
 * Ort-Tafel (Refs #1770, #1769): eine beschreibende Tafel für Orte in der Welt (Zahlenschloss der Rätsel-Truhe, Kasse des
 * Brezelstands) in VR. Die Welt zeichnet nur, was die App beschreibt (`TafelModel`); die Logik, der Speicher und die Ereignisse
 * bleiben in der App (dieselben wie im Fenster am Bildschirm). Hier steht die reine Lage-Rechnung ohne three, React und DOM:
 * Zeilen werden zu Feldern in Metern, die Tafel wird bei Bedarf nur einmal zur Kopflage gelegt (`tafelPose`) und bleibt dann raumfest
 * (nie kopffest, Abschnitt 3.5).
 *
 * Maße: Knöpfe 6,2 cm hoch, Tasten 7 × 6 cm mit 8 mm Abstand, Schrift ab 2,6 cm Zeilenhöhe; die Tafel hängt 0,9–1,3 m entfernt,
 * die kleinste Zielgröße bleibt über 2,5° (Strahl).
 */

export type TafelTone = 'normal' | 'muted' | 'good' | 'hint' | 'accent';

export interface TafelButton {
  id: string;
  label: string;
  /** `primary` = betont, `quiet` = zurückhaltend. */
  tone?: 'primary' | 'quiet';
  disabled?: boolean;
  /** Gewählt (Rahmen). */
  active?: boolean;
}

export interface TafelKey {
  id: string;
  label: string;
  /** Breite in Tasteneinheiten (Standard 1). */
  wide?: number;
}

export type TafelRow =
  /** Textzeile(n); wird umbrochen. */
  | { kind: 'text'; text: string; tone?: TafelTone; size?: 'title' | 'body' | 'small' }
  /** Eine Reihe großer Knöpfe in gleicher Breite. */
  | { kind: 'buttons'; buttons: readonly TafelButton[] }
  /** Eine Reihe Münzen und Scheine bzw. kleine Felder (kleiner als Knöpfe), gleiche Breite. */
  | { kind: 'chips'; chips: readonly TafelButton[] }
  /** Rädchen eines Zahlen- oder Wortschlosses: je Rädchen ein Pfeil hoch, das Zeichen, ein Pfeil runter (`<id>:<i>:up|down`). */
  | { kind: 'wheels'; id: string; symbols: readonly string[]; open?: boolean }
  /** Tastenreihen (Zahlen, Buchstaben); Tasten ohne Beschriftung gibt es nicht. */
  | { kind: 'keys'; keys: readonly (readonly TafelKey[])[] }
  /** Ein Feld mit dem getippten Text und einem Rahmen. */
  | { kind: 'field'; label: string; value: string }
  /**
   * Ein gemaltes Bild (Karte, Stempel) über die ganze Breite. `paint` malt in Bildpunkten ab (0, 0); `stamp` muss sich
   * ändern, wenn das Bild neu gemalt werden soll. `hits` sind anwählbare Punkte darauf, als Anteil von Breite und Höhe.
   */
  | { kind: 'picture'; height: number; stamp: string; paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; hits?: readonly TafelHit[] }
  | { kind: 'gap' };

export interface TafelHit {
  id: string;
  label: string;
  /** Mitte, 0 bis 1. */
  cx: number;
  cy: number;
  /** Größe in Metern, wenn mehr als `TAFEL_HIT` Platz ist. */
  w?: number;
  h?: number;
}

export interface TafelModel {
  /** Kennung des Inhalts (z. B. `raetsel`, `kasse`); wechselt sie, wird die Tafel neu gelegt. */
  id: string;
  title: string;
  rows: readonly TafelRow[];
}

// ---------------------------------------------------------------- Maße

export const TAFEL_WIDTH = 0.94;
export const TAFEL_PAD = 0.024;
export const TAFEL_GAP = 0.009;
export const TAFEL_BUTTON_H = 0.062;
export const TAFEL_CHIP_H = 0.06;
export const TAFEL_KEY_W = 0.07;
export const TAFEL_KEY_H = 0.06;
export const TAFEL_FIELD_H = 0.06;
export const TAFEL_WHEEL_ARROW_H = 0.06;
export const TAFEL_WHEEL_H = 0.074;
export const TAFEL_WHEEL_W = 0.095;
/** Kantenlänge eines anwählbaren Punkts auf einem Bild. */
export const TAFEL_HIT = 0.064;
/** Zeilenhöhe (m) je Textgröße. */
export const TAFEL_LINE_H = { title: 0.05, body: 0.036, small: 0.03 } as const;
/** Zeichenhöhe (m) je Textgröße. */
export const TAFEL_FONT_H = { title: 0.034, body: 0.026, small: 0.022 } as const;
/** Mittlere Zeichenbreite als Anteil der Zeichenhöhe (für den Umbruch ohne Leinwand). */
const CHAR_W = 0.56;

export type TafelCellKind = 'button' | 'chip' | 'key' | 'wheel' | 'arrow' | 'field' | 'text' | 'picture' | 'hit';

export interface TafelCell {
  /** Bereichs-Kennung für Strahl und Finger (`''` bei Text, Rädchen und Feld: nicht anwählbar). */
  id: string;
  kind: TafelCellKind;
  /** Lage in Metern von der linken oberen Ecke. */
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  tone?: TafelTone | 'primary' | 'quiet';
  disabled?: boolean;
  active?: boolean;
  size?: 'title' | 'body' | 'small';
  /** Pfeil: nach oben (`true`) oder unten. */
  up?: boolean;
  /** Rädchen im geöffneten Zustand. */
  open?: boolean;
  /** Maler eines Bildfelds. */
  paint?: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
}

export interface TafelLayout {
  width: number;
  height: number;
  /** Höhe des Titelbands. */
  head: number;
  cells: TafelCell[];
}

/** Bricht Text an Leerzeichen in Zeilen mit höchstens `maxChars` Zeichen (Wörter länger als die Zeile werden hart getrennt). */
export function wrapText(text: string, maxChars: number): string[] {
  const limit = Math.max(4, Math.floor(maxChars));
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (let word of para.split(/\s+/).filter(Boolean)) {
      while (word.length > limit) {
        if (line) {
          out.push(line);
          line = '';
        }
        out.push(word.slice(0, limit));
        word = word.slice(limit);
      }
      if (!line) line = word;
      else if (line.length + 1 + word.length <= limit) line += ` ${word}`;
      else {
        out.push(line);
        line = word;
      }
    }
    out.push(line);
  }
  return out.length > 0 ? out : [''];
}

/** Zeichen je Zeile einer Textgröße bei `width` m nutzbarer Breite. */
export const charsPerLine = (width: number, size: 'title' | 'body' | 'small'): number => width / (TAFEL_FONT_H[size] * CHAR_W);

/** Legt die Zeilen von oben nach unten; liefert Felder in Metern und die Gesamtgröße. */
export function tafelLayout(model: TafelModel): TafelLayout {
  const inner = TAFEL_WIDTH - TAFEL_PAD * 2;
  const head = TAFEL_LINE_H.title + TAFEL_PAD * 0.9;
  const cells: TafelCell[] = [];
  let y = head + TAFEL_GAP;
  const pushRow = (items: readonly { id: string; label: string; w: number; tone?: TafelCell['tone']; disabled?: boolean; active?: boolean }[], h: number, kind: TafelCellKind) => {
    const total = items.reduce((s, i) => s + i.w, 0) + TAFEL_GAP * (items.length - 1);
    let x = TAFEL_PAD + (inner - total) / 2;
    for (const it of items) {
      cells.push({ id: it.id, kind, x, y, w: it.w, h, label: it.label, ...(it.tone ? { tone: it.tone } : {}), ...(it.disabled ? { disabled: true } : {}), ...(it.active ? { active: true } : {}) });
      x += it.w + TAFEL_GAP;
    }
    y += h + TAFEL_GAP;
  };
  for (const row of model.rows) {
    switch (row.kind) {
      case 'gap':
        y += TAFEL_GAP * 2;
        break;
      case 'picture': {
        cells.push({ id: '', kind: 'picture', x: TAFEL_PAD, y, w: inner, h: row.height, label: '', paint: row.paint });
        const clamp = (v: number, max: number, size: number) => Math.max(0, Math.min(max - size, v));
        for (const hit of row.hits ?? []) {
          const [hw, hh] = [hit.w ?? TAFEL_HIT, hit.h ?? TAFEL_HIT];
          cells.push({ id: hit.id, kind: 'hit', x: TAFEL_PAD + clamp(hit.cx * inner - hw / 2, inner, hw), y: y + clamp(hit.cy * row.height - hh / 2, row.height, hh), w: hw, h: hh, label: hit.label });
        }
        y += row.height + TAFEL_GAP;
        break;
      }
      case 'text': {
        const size = row.size ?? 'body';
        const lines = wrapText(row.text, charsPerLine(inner, size));
        for (const line of lines) {
          cells.push({ id: '', kind: 'text', x: TAFEL_PAD, y, w: inner, h: TAFEL_LINE_H[size], label: line, tone: row.tone ?? 'normal', size });
          y += TAFEL_LINE_H[size];
        }
        y += TAFEL_GAP * 0.6;
        break;
      }
      case 'buttons': {
        const n = Math.max(1, row.buttons.length);
        const w = Math.min(0.3, (inner - TAFEL_GAP * (n - 1)) / n);
        pushRow(row.buttons.map((b) => ({ id: b.id, label: b.label, w, tone: b.tone ?? 'quiet', ...(b.disabled ? { disabled: true } : {}), ...(b.active ? { active: true } : {}) })), TAFEL_BUTTON_H, 'button');
        break;
      }
      case 'chips': {
        const n = Math.max(1, row.chips.length);
        const w = Math.min(0.2, (inner - TAFEL_GAP * (n - 1)) / n);
        pushRow(row.chips.map((b) => ({ id: b.id, label: b.label, w, tone: b.tone ?? 'quiet', ...(b.disabled ? { disabled: true } : {}), ...(b.active ? { active: true } : {}) })), TAFEL_CHIP_H, 'chip');
        break;
      }
      case 'keys': {
        for (const keys of row.keys) pushRow(keys.map((k) => ({ id: k.id, label: k.label, w: TAFEL_KEY_W * (k.wide ?? 1) + TAFEL_GAP * ((k.wide ?? 1) - 1) })), TAFEL_KEY_H, 'key');
        break;
      }
      case 'field': {
        const label = row.label ? `${row.label}  ` : '';
        cells.push({ id: '', kind: 'field', x: TAFEL_PAD, y, w: inner, h: TAFEL_FIELD_H, label: `${label}${row.value}▏` });
        y += TAFEL_FIELD_H + TAFEL_GAP;
        break;
      }
      case 'wheels': {
        const n = Math.max(1, row.symbols.length);
        const total = n * TAFEL_WHEEL_W + (n - 1) * TAFEL_GAP;
        let x = TAFEL_PAD + (inner - total) / 2;
        row.symbols.forEach((s, i) => {
          cells.push({ id: row.open ? '' : `${row.id}:${i}:up`, kind: 'arrow', x, y, w: TAFEL_WHEEL_W, h: TAFEL_WHEEL_ARROW_H, label: '▲', up: true, ...(row.open ? { disabled: true } : {}) });
          cells.push({ id: '', kind: 'wheel', x, y: y + TAFEL_WHEEL_ARROW_H + TAFEL_GAP, w: TAFEL_WHEEL_W, h: TAFEL_WHEEL_H, label: s, ...(row.open ? { open: true } : {}) });
          cells.push({ id: row.open ? '' : `${row.id}:${i}:down`, kind: 'arrow', x, y: y + TAFEL_WHEEL_ARROW_H + TAFEL_WHEEL_H + TAFEL_GAP * 2, w: TAFEL_WHEEL_W, h: TAFEL_WHEEL_ARROW_H, label: '▼', up: false, ...(row.open ? { disabled: true } : {}) });
          x += TAFEL_WHEEL_W + TAFEL_GAP;
        });
        y += TAFEL_WHEEL_ARROW_H * 2 + TAFEL_WHEEL_H + TAFEL_GAP * 3;
        break;
      }
    }
  }
  return { width: TAFEL_WIDTH, height: y + TAFEL_PAD * 0.5, head, cells };
}

/** Anwählbare Felder (mit Kennung, nicht gesperrt). */
export const tafelTargets = (layout: TafelLayout): TafelCell[] => layout.cells.filter((c) => c.id !== '' && !c.disabled);

/** Kleinste Seite eines anwählbaren Ziels (m). */
export function smallestTarget(layout: TafelLayout): number {
  return Math.min(...tafelTargets(layout).map((c) => Math.min(c.w, c.h)));
}

// ---------------------------------------------------------------- Lage

/** Wo die Tafel hängt: Mitte (m, Szenenraum) und Blickrichtung (Gierwinkel um die Hochachse, 0 = schaut nach +z). */
export interface TafelPose {
  position: [number, number, number];
  yaw: number;
  pitch: number;
}

/** Abstand zur Tafel (m) bei ihrer Entstehung. */
export const TAFEL_DISTANCE = { min: 0.9, max: 1.3, default: 1.2 } as const;

/** Höchste Abweichung (Grad) zwischen Blickrichtung und Ort, damit die Tafel in Richtung des Ortes hängt. */
export const TAFEL_TOWARD_DEG = 60;

/**
 * Legt die Tafel einmal: in Richtung des Ortes (`toward`, Weltlage) von der Kopflage aus, auf `distance` begrenzt, etwas unter der
 * Augenhöhe und dem Betrachter zugewandt. Ohne Ort (Tischansicht) geradeaus. Danach ändert sich nichts mehr (raumfest).
 */
export function tafelPose(head: { x: number; y: number; z: number; yaw: number }, toward: { x: number; z: number } | null, distance: number = TAFEL_DISTANCE.default): TafelPose {
  let dx = -Math.sin(head.yaw);
  let dz = -Math.cos(head.yaw);
  let d: number = distance;
  if (toward) {
    const tx = toward.x - head.x;
    const tz = toward.z - head.z;
    const len = Math.hypot(tx, tz);
    // Nur wenn der Ort ungefähr im Blickfeld liegt; sonst hinge die Tafel hinter dem Rücken.
    const cos = len > 0.05 ? (tx * dx + tz * dz) / len : -1;
    if (cos >= Math.cos((TAFEL_TOWARD_DEG * Math.PI) / 180)) {
      dx = tx / len;
      dz = tz / len;
      d = Math.min(TAFEL_DISTANCE.max, Math.max(TAFEL_DISTANCE.min, len));
    }
  }
  const position: [number, number, number] = [head.x + dx * d, head.y - 0.12, head.z + dz * d];
  // Die Tafel liegt in der x–y-Ebene und zeigt nach +z: zum Betrachter gedreht.
  const yaw = Math.atan2(head.x - position[0], head.z - position[2]);
  return { position, yaw, pitch: 0.12 };
}
