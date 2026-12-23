/**
 * Teiler-Tapir, Klammer-Chamäleon und Bruch-Pelikan in allen drei Stilen. `SANFT` ist rund und ohne Umrisse
 * wie in `svg.ts`; bewusst ohne Import von dort, damit kein Kreis beim Laden entsteht.
 */
import type { Mood } from '../types';
import { brows, C, E, F, G, glowEye, INK, L, P, posed, sharpEye, type FigureSet } from './kit';

const SOFT = '#2b2233';
const PINK = '#ff8f8a';
const MOUTH = '#7a3b52';

const pick = <T>(mood: Mood, normal: T, won: T, down: T): T => (mood === 'won' ? won : mood === 'down' ? down : normal);
const head = (mood: Mood, dy: number, deg: number, ...parts: string[]) => G('head', mood === 'down' ? posed(`translate(0 ${dy}) rotate(${deg} 101 130)`, ...parts) : parts.join(''));
/** Rechter Arm samt Mitbringsel; müde gesenkt, fröhlich gehoben. */
const armV = (mood: Mood, ...parts: string[]) => G('arm-v', posed(pick(mood, 'rotate(0 136 150)', 'rotate(-16 136 150)', 'rotate(24 136 150)'), ...parts));
/** Dicker Schlauch, auf Wunsch mit Umriss. */
const limb = (d: string, color: string, width: number, outline = 0) => (outline ? L(d, INK, width + outline) : '') + L(d, color, width);

/** Sanftes Auge: rund mit Glanzpunkt, lachend ein Bogen, müde halb vom Lid verdeckt. */
const softEye = (mood: Mood, x: number, y: number, r: number, lid: string) => {
  if (mood === 'won') return G('eye', L(`M${x - r} ${y + 2} Q${x} ${y - r - 3} ${x + r} ${y + 2}`, SOFT, 4.5));
  const open = C(x, y, r, '#fff') + C(x + 1.4, y + 0.6, r * 0.62, SOFT) + C(x + 3, y - 1.6, r * 0.22, '#fff');
  if (mood === 'normal') return G('eye', open);
  return G('eye', open, F(`M${x - r - 1} ${y + 0.5} A${r + 1} ${r + 1} 0 0 1 ${x + r + 1} ${y + 0.5}Z`, lid), L(`M${x - r - 1} ${y + 0.5} L${x + r + 1} ${y + 0.5}`, SOFT, 2.5));
};
/** Sanfte Brauen: ein wenig grummelig oder geknickt, beim Lachen weg. */
const softBrows = (mood: Mood, lx: number, rx: number, y: number) =>
  pick(
    mood,
    L(`M${lx - 10} ${y - 3} L${lx + 9} ${y + 3}`, SOFT, 4.5) + L(`M${rx + 10} ${y - 3} L${rx - 9} ${y + 3}`, SOFT, 4.5),
    '',
    L(`M${lx - 10} ${y + 3} L${lx + 8} ${y - 2}`, SOFT, 3.5) + L(`M${rx - 8} ${y - 2} L${rx + 10} ${y + 3}`, SOFT, 3.5),
  );
const cheeks = (mood: Mood, lx: number, rx: number, y: number) =>
  [lx, rx].map((x) => E(x, y, mood === 'won' ? 9 : 7, mood === 'won' ? 6 : 4.5, PINK, { opacity: mood === 'won' ? 0.85 : 0.55 })).join('');

/** Schokoladentafel mit abgebrochener Ecke: links oben x/y, `cols` mal `rows` Stücke. */
const chocolate = (x: number, y: number, cols: number, rows: number, fill: string, light: string, outline: string, gap = 17) => {
  const pieces: string[] = [];
  for (let c = 0; c < cols; c++)
    for (let r = 0; r < rows; r++) {
      if (cols > 1 && rows > 2 && c === cols - 1 && r === 0) continue;
      const [px, py] = [x + c * gap, y + r * gap];
      pieces.push(P(`M${px} ${py} h${gap} v${gap} h${-gap}Z`, fill, 3, outline), F(`M${px + 4} ${py + 4} h${gap - 8} v${gap - 8} h${8 - gap}Z`, light));
    }
  return pieces.join('');
};

/** Zackenkamm aus Dreiecken entlang einer Punktliste (für „wild“). */
const thorns = (points: [number, number, number, number][], fill: string) => points.map(([x, y, tx, ty]) => P(`M${x - 9} ${y} L${tx} ${ty} L${x + 9} ${y}Z`, fill, 3)).join('');
const sparks = (color: string) => [[16, 48, 4], [30, 24, 3], [190, 92, 4], [196, 56, 2.5]].map(([x, y, r]) => C(x!, y!, r!, color)).join('');

export const SANFT: FigureSet = {
  tapir: (mood) => {
    const [fur, dark, white, snout, choc, light] = ['#5d5668', '#433d4f', '#f6f0e4', '#857a8c', '#8a5233', '#a96c45'];
    const mouth = pick(
      mood,
      L('M82 126 Q96 117 110 124', SOFT, 3.5),
      F('M76 118 Q96 122 118 114 Q114 138 96 138 Q80 136 76 118Z', MOUTH) + E(97, 131, 9, 4.5, PINK),
      L('M84 127 Q96 121 108 127', SOFT, 3),
    );
    return [
      G('feet', E(76, 221, 19, 10, dark), E(130, 221, 19, 10, dark)),
      G('body', E(103, 170, 50, 50, fur), F('M55 164 Q103 138 151 164 Q158 204 126 215 Q103 222 80 215 Q48 204 55 164Z', white)),
      G('arm-h', limb('M66 148 Q44 160 44 182', fur, 18), chocolate(24, 162, 2, 1, choc, light, choc), C(44, 186, 11, dark)),
      head(
        mood,
        10,
        -6,
        E(64, 48, 15, 19, fur, { transform: 'rotate(-28 64 48)' }),
        E(63, 46, 7, 10, white, { transform: 'rotate(-28 63 46)' }),
        E(140, 48, 15, 19, fur, { transform: 'rotate(28 140 48)' }),
        E(141, 46, 7, 10, white, { transform: 'rotate(28 141 46)' }),
        E(102, 84, 49, 46, fur),
        softEye(mood, 84, 70, 9, fur),
        softEye(mood, 122, 70, 9, fur),
        softBrows(mood, 84, 122, 54),
        cheeks(mood, 66, 138, 96),
        mouth,
        F('M88 82 C62 84 38 104 36 134 Q34 154 52 154 Q68 152 64 138 Q70 116 104 112 Q122 108 116 92 Q108 78 88 82Z', snout),
        E(47, 147, 3.5, 4.5, dark),
        E(57, 146, 3, 4, dark),
        L('M66 102 q8 6 14 2 M54 114 q8 6 14 3', dark, 2.5),
      ),
      armV(mood, limb('M136 148 Q158 152 164 174', fur, 18), chocolate(148, 118, 2, 3, choc, light, '#6a3b22'), C(166, 172, 12, dark)),
    ].join('');
  },
  chameleon: (mood) => {
    const [g, dark, belly, gold] = ['#6cc08a', '#45956a', '#e4efac', '#f3c24f'];
    const tail = 'M84 200 C52 232 6 214 10 178 C14 148 58 144 60 170 C61 190 34 194 30 178 C29 169 39 165 43 172';
    const mouth = pick(
      mood,
      L('M70 122 Q101 107 132 122', SOFT, 4),
      F('M64 112 Q101 122 138 112 Q130 140 101 140 Q72 140 64 112Z', MOUTH) + limb('M94 130 Q70 152 54 138', PINK, 9) + C(52, 135, 9, PINK),
      L('M78 121 Q101 113 124 121', SOFT, 3.5),
    );
    const hand = (x: number, y: number) => C(x - 7, y + 5, 7, dark) + C(x + 7, y + 5, 7, dark) + C(x, y - 2, 9, dark);
    return [
      G('body', limb(tail, g, 17)),
      G('feet', E(82, 221, 18, 9, dark), E(132, 221, 18, 9, dark)),
      G('body', E(108, 168, 42, 50, g), E(106, 178, 26, 35, belly), L('M88 164 Q106 171 126 164 M84 182 Q106 190 128 182 M90 200 Q106 207 122 200', '#c3d583', 3)),
      G('arm-h', limb('M74 150 Q52 160 56 184', g, 14), hand(56, 186)),
      head(
        mood,
        11,
        -5,
        // Die beiden Klammern als Hörner.
        limb('M62 56 Q36 32 58 4', gold, 12),
        limb('M140 56 Q166 32 144 4', gold, 12),
        F('M62 84 Q68 26 101 22 Q134 26 140 84Z', g),
        C(101, 40, 5, dark),
        C(90, 54, 3.5, dark),
        C(113, 53, 3.5, dark),
        E(101, 101, 54, 38, g),
        C(63, 84, 24, dark),
        C(139, 84, 24, dark),
        softEye(mood, 63, 84, 14, dark),
        softEye(mood, 139, 84, 14, dark),
        softBrows(mood, 63, 139, 60),
        C(95, 92, 2.5, dark),
        C(108, 92, 2.5, dark),
        cheeks(mood, 62, 140, 114),
        mouth,
      ),
      armV(mood, limb('M136 152 Q160 156 168 170', g, 14), hand(170, 170)),
    ].join('');
  },
  pelican: (mood) => {
    const [w, shade, or, pouch, line] = ['#f8f4ee', '#d9d3e0', '#ee9a3a', '#ffcb58', '#6b3d2e'];
    const jaw = pick(
      mood,
      'M112 74 L20 104 Q28 164 78 164 Q122 156 126 86Z',
      'M112 74 L22 118 Q24 184 80 176 Q128 162 126 86Z',
      'M112 74 L22 104 Q40 154 80 156 Q120 148 126 86Z',
    );
    const leg = (x: number) => limb(`M${x} 204 L${x} 222`, or, 9) + F(`M${x} 214 L${x - 24} 229 Q${x - 4} 234 ${x + 14} 229Z`, or);
    return [
      G('feet', leg(102), leg(142)),
      G('body', F('M150 160 Q190 158 208 136 Q206 180 160 194Z', shade), E(122, 172, 50, 42, w)),
      G('arm-h', F('M86 154 Q50 158 46 196 Q68 188 94 190Z', shade)),
      head(
        mood,
        14,
        -6,
        limb('M128 152 Q156 118 128 72', w, 30),
        C(124, 62, 32, w),
        limb('M136 34 Q146 16 162 20', w, 7) + limb('M128 32 Q130 16 142 10', w, 7),
        F(jaw, pouch),
        // Bruchstrich auf dem Kehlsack: eine Perle oben, zwei unten.
        L('M48 128 L100 122', line, 6),
        C(72, 112, 7, line),
        C(63, 143, 7, line),
        C(88, 140, 7, line),
        F('M104 62 Q62 62 14 94 Q6 108 22 108 L114 80Z', or),
        L('M22 107 L110 79', '#c4702a', 3.5),
        C(20, 101, 4, '#c4702a'),
        softEye(mood, 116, 56, 8, w),
        softEye(mood, 139, 56, 8, w),
        softBrows(mood, 116, 139, 42),
        cheeks(mood, 108, 146, 72),
        mood === 'won' ? L('M110 84 Q118 90 124 82', SOFT, 3.5) : '',
      ),
      armV(mood, F('M132 146 Q180 140 198 196 Q178 188 176 202 Q164 190 154 200 Q132 186 126 166Z', shade), L('M144 162 Q166 168 180 188', '#b9b1c6', 3.5)),
    ].join('');
  },
};

export const KANTIG: FigureSet = {
  tapir: (mood) => {
    const [fur, dark, white, snout, choc, light] = ['#4c4a63', '#2f2d44', '#efe9da', '#77728c', '#7e4527', '#a9653a'];
    const mouth = pick(
      mood,
      L('M80 129 L94 122 L114 122', INK, 4.5) + P('M96 123 l6 10 l5 -10Z', '#fff', 2),
      P('M74 118 L120 112 L112 138 L90 142Z', '#4a1a34') + P('M82 119 l6 10 l6 -11Z M102 115 l6 10 l6 -12Z', '#fff', 2),
      L('M84 132 L98 122 L112 130', INK, 4.5),
    );
    const ear = P('M54 64 L44 42 L50 24 L66 22 L82 46Z', fur) + F('M56 50 L51 40 L55 31 L65 30 L72 42Z', white);
    return [
      G('feet', P('M54 230 L60 208 L92 208 L96 230Z', dark), P('M110 230 L114 208 L146 208 L154 230Z', dark)),
      G('body', P('M64 130 L142 130 L158 190 L140 218 L66 218 L48 190Z', fur), P('M55 166 L103 150 L151 166 L150 196 L130 213 L76 213 L56 196Z', white, 3.5)),
      G('arm-h', limb('M66 150 L42 162 L44 184', fur, 16, 8), chocolate(24, 162, 2, 1, choc, light, INK), P('M36 178 L54 180 L54 196 L38 198Z', dark)),
      head(
        mood,
        10,
        -7,
        ear,
        posed('translate(204 0) scale(-1 1)', ear),
        P('M58 58 L76 42 L128 42 L148 60 L154 100 L136 128 L80 130 L54 104Z', fur),
        P('M92 42 L100 24 L106 40 L116 26 L120 44Z', dark, 3),
        sharpEye(mood, 82, 74, 1, '#f28c28'),
        sharpEye(mood, 126, 74, -1, '#f28c28'),
        brows(mood, 60, 62, 146),
        mouth,
        P('M88 82 L62 90 L42 110 L32 144 L42 158 L64 152 L60 138 L74 116 L106 112 L118 96 L108 82Z', snout),
        E(45, 148, 3.5, 4.5, INK),
        E(55, 146, 3, 4, INK),
        L('M68 98 l10 8 M54 112 l10 8 M44 128 l12 6', dark, 3),
        C(146, 108, 6, 'none', { stroke: '#f2b632', 'stroke-width': 3.5 }),
      ),
      armV(mood, limb('M136 148 L162 154 L166 174', fur, 16, 8), chocolate(148, 118, 2, 3, choc, light, INK), P('M154 164 L176 162 L180 180 L158 184Z', dark)),
      mood === 'won' ? L('M14 60 l-8 -10 M22 42 l-3 -14 M188 80 l14 -3', '#f2b632', 4.5) : '',
    ].join('');
  },
  chameleon: (mood) => {
    const [g, dark, belly, gold] = ['#43a56f', '#27704f', '#d9e08a', '#f2b632'];
    const tail = 'M84 200 L58 222 L28 218 L10 192 L14 164 L36 150 L58 160 L60 180 L46 192 L32 184 L32 172 L43 172';
    const mouth = pick(
      mood,
      L('M68 124 L84 112 L118 112 L134 124', INK, 4.5) + P('M110 113 l5 10 l6 -9Z', '#fff', 2),
      P('M62 110 L140 110 L126 138 L78 138Z', '#4a1a34') + limb('M94 128 L70 148 L56 138', '#ff6f7d', 8, 6) + C(52, 134, 9, '#ff6f7d', { stroke: INK, 'stroke-width': 3 }),
      L('M76 124 L90 116 L112 116 L126 124', INK, 4.5),
    );
    const claw = (x: number, y: number) => P(`M${x - 14} ${y + 12} L${x - 8} ${y - 8} L${x + 8} ${y - 10} L${x + 16} ${y + 10} L${x + 5} ${y + 3} L${x} ${y + 14} L${x - 5} ${y + 3}Z`, dark, 3.5);
    return [
      G('body', limb(tail, g, 15, 8)),
      G('feet', P('M60 230 L74 212 L96 214 L102 230 L88 222Z', dark), P('M112 230 L118 214 L140 212 L154 230 L126 222Z', dark)),
      G('body', P('M82 122 L134 122 L152 176 L136 214 L84 216 L66 176Z', g), P('M88 146 L126 146 L124 206 L90 208Z', belly, 3.5), L('M88 164 L106 172 L125 164 M89 184 L106 192 L124 184', '#a9b65a', 3.5)),
      G('arm-h', limb('M76 150 L50 160 L56 184', g, 12, 8), claw(56, 184)),
      head(
        mood,
        11,
        -6,
        limb('M62 58 Q34 34 58 2', gold, 11, 8),
        limb('M140 58 Q168 34 144 2', gold, 11, 8),
        P('M60 86 L76 40 L101 12 L126 40 L142 86Z', g),
        P('M88 34 L101 20 L114 34 L101 46Z', dark, 3),
        P('M46 96 L66 72 L136 72 L156 96 L140 126 L101 140 L62 126Z', g),
        P('M40 74 L52 58 L76 58 L88 76 L82 100 L62 110 L44 100Z', dark),
        P('M162 74 L150 58 L126 58 L114 76 L120 100 L140 110 L158 100Z', dark),
        sharpEye(mood, 64, 85, 1, '#e0452f'),
        sharpEye(mood, 138, 85, -1, '#e0452f'),
        brows(mood, 64, 46, 156, 34),
        C(95, 96, 2.5, INK),
        C(108, 96, 2.5, INK),
        mouth,
      ),
      armV(mood, limb('M136 152 L162 154 L170 170', g, 12, 8), claw(170, 170)),
      mood === 'won' ? L('M20 70 l-12 -6 M188 70 l12 -6 M190 116 h14', gold, 4.5) : '',
    ].join('');
  },
  pelican: (mood) => {
    const [w, sh, or, od, pouch, line] = ['#eeeaf0', '#b7b3cb', '#ee8a2b', '#bd5f18', '#f7bd3c', '#4a2540'];
    const jaw = pick(mood, 'M112 74 L18 104 L36 146 L66 164 L104 156 L126 112 L126 86Z', 'M112 74 L20 120 L36 166 L70 180 L110 166 L128 116 L126 86Z', 'M112 74 L20 104 L44 142 L76 158 L106 148 L124 112 L126 86Z');
    const leg = (x: number) => limb(`M${x} 204 L${x} 222`, or, 7, 6) + P(`M${x - 2} 217 L${x - 26} 230 L${x - 8} 226 L${x - 3} 232 L${x + 6} 226 L${x + 16} 230Z`, or, 3);
    return [
      G('feet', leg(102), leg(142)),
      G('body', P('M148 156 L208 134 L194 158 L210 164 L160 196Z', sh), P('M82 148 L122 130 L164 144 L178 176 L156 208 L104 214 L74 188Z', w), F('M106 210 L154 205 L176 176 L140 196Z', sh)),
      G('arm-h', P('M88 154 L58 160 L40 198 L60 190 L62 204 L76 190 L96 194Z', sh)),
      head(
        mood,
        14,
        -6,
        limb('M128 152 Q156 118 128 72', w, 26, 8),
        P('M130 36 L150 8 L146 30 L172 20 L150 44Z', w, 3.5),
        P('M94 56 L106 34 L138 30 L156 50 L154 80 L134 94 L108 92 L94 76Z', w),
        P(jaw, pouch),
        L('M46 128 L102 120', line, 6),
        P('M72 102 l9 9 l-9 9 l-9 -9Z', line, 2, line),
        P('M62 134 l9 9 l-9 9 l-9 -9Z M90 130 l9 9 l-9 9 l-9 -9Z', line, 2, line),
        P('M104 64 L62 66 L12 92 L10 110 L24 100 L26 108 L114 80Z', or),
        L('M28 104 L104 82', od, 4),
        sharpEye(mood, 114, 58, 1, '#d08a12'),
        sharpEye(mood, 142, 58, -1, '#d08a12'),
        brows(mood, 40, 98, 160, 34, INK, 6),
        C(146, 86, 6, 'none', { stroke: '#f2b632', 'stroke-width': 3.5 }),
      ),
      armV(mood, P('M130 144 L172 144 L206 196 L186 190 L190 210 L170 194 L164 208 L150 188 L128 172Z', w), L('M144 158 L170 170 L188 188', sh, 4)),
      mood === 'won' ? L('M30 40 l-10 -10 M52 34 l-2 -14 M188 110 l14 -4', '#f2b632', 4.5) : '',
    ].join('');
  },
};

export const WILD: FigureSet = {
  tapir: (mood) => {
    const [fur, dark, white, snout, choc, glow] = ['#2c2440', '#191328', '#8f86a8', '#453862', '#5a2b34', '#ffb02e'];
    const mouth = pick(
      mood,
      P('M76 120 L116 116 L108 132 L84 134Z', '#12081a') + P('M80 121 l5 11 l6 -12Z M100 118 l6 12 l6 -13Z', '#fff8e8', 1.8),
      P('M70 114 L124 108 L112 142 L86 146Z', '#12081a') + E(98, 136, 11, 5, glow, { opacity: 0.6 }) + P('M76 114 l6 14 l6 -15Z M104 111 l6 13 l6 -15Z M90 144 l4 -10 l5 9Z', '#fff8e8', 1.8),
      L('M84 132 L98 120 L112 130', INK, 4.5) + P('M90 127 l4 9 l5 -11Z', '#fff8e8', 1.8),
    );
    const ear = P('M56 68 L34 42 L44 36 L38 18 L60 22 L86 46Z', fur) + F('M56 50 L48 30 L58 30 L70 44Z', white);
    return [
      G('feet', P('M50 232 L60 206 L92 206 L98 232 L86 224 L78 232 L68 222Z', dark), P('M108 232 L114 206 L146 206 L158 232 L144 222 L134 232 L126 224Z', dark)),
      G('body', thorns([[62, 146, 36, 130], [56, 172, 30, 164], [152, 150, 184, 134], [158, 178, 188, 172]], dark), P('M64 128 L142 128 L160 190 L140 218 L66 218 L46 190Z', fur), P('M54 166 L78 156 L103 168 L128 154 L152 166 L146 198 L128 188 L116 212 L103 194 L90 212 L78 188 L58 198Z', white, 3.5)),
      G('arm-h', limb('M66 150 L40 162 L44 184', fur, 16, 8), chocolate(22, 160, 2, 1, choc, '#7d3f45', INK), P('M34 176 L56 180 L58 200 L50 192 L46 202 L40 192 L32 196Z', dark)),
      head(
        mood,
        10,
        -7,
        ear,
        posed('translate(204 0) scale(-1 1)', ear),
        P('M56 60 L76 40 L86 18 L94 38 L104 12 L112 38 L124 18 L130 42 L150 58 L164 94 L148 100 L158 122 L134 126 L122 140 L82 136 L68 122 L44 124 L56 104 L40 92Z', fur),
        glowEye(mood, 82, 74, 1, glow),
        glowEye(mood, 126, 74, -1, glow),
        brows(mood, 58, 58, 150, 14, INK, 9),
        mouth,
        P('M90 80 L62 88 L42 108 L30 146 L40 162 L66 156 L58 140 L74 116 L108 112 L120 94 L108 80Z', snout),
        E(43, 150, 3.5, 4.5, glow),
        E(53, 148, 3, 4, glow),
        L('M68 96 L80 106 M54 110 L66 120 M42 128 L56 134', glow, 2.5),
      ),
      armV(mood, limb('M136 148 L162 154 L166 174', fur, 16, 8), chocolate(148, 118, 2, 3, choc, '#7d3f45', INK), L('M165 120 L160 140 L170 150 L162 168', glow, 3), P('M152 164 L178 160 L188 184 L176 178 L172 190 L164 178 L156 186Z', dark)),
      mood === 'won' ? sparks(glow) : '',
    ].join('');
  },
  chameleon: (mood) => {
    const [g, dark, belly, gold, glow] = ['#1f5247', '#112e2c', '#5a2f6b', '#d8c8a0', '#b6ff3c'];
    const tail = 'M84 200 L58 224 L26 220 L8 192 L14 162 L38 148 L60 160 L62 182 L46 194 L30 184 L32 170 L44 172';
    const mouth = pick(
      mood,
      P('M66 116 L101 108 L136 116 L124 130 L101 122 L78 130Z', '#0d1410') + P('M76 114 l6 12 l6 -14Z M114 111 l6 14 l6 -11Z', '#fff8e8', 1.8),
      P('M60 108 L101 118 L142 108 L126 144 L76 144Z', '#0d1410') + limb('M96 132 L72 154 L54 140', '#ff4f8b', 8, 6) + P('M54 130 L66 138 L58 150 L42 142 L44 130Z', '#ff4f8b', 3) + P('M68 111 l6 14 l7 -12Z M120 113 l7 12 l6 -15Z', '#fff8e8', 1.8),
      L('M74 126 L90 114 L112 114 L128 126', INK, 4.5) + P('M90 115 l4 10 l6 -10Z', '#fff8e8', 1.8),
    );
    const claw = (x: number, y: number) => P(`M${x - 18} ${y + 16} L${x - 9} ${y - 9} L${x + 9} ${y - 11} L${x + 20} ${y + 14} L${x + 7} ${y + 4} L${x} ${y + 19} L${x - 6} ${y + 4}Z`, dark, 3.5);
    return [
      G('body', limb(tail, g, 15, 8), L('M70 212 L50 218 M28 208 L18 190 M22 170 L36 160', glow, 3)),
      G('feet', P('M56 232 L72 210 L98 212 L106 232 L90 222 L80 232 L72 222Z', dark), P('M106 232 L116 212 L142 210 L160 232 L142 222 L134 232 L124 222Z', dark)),
      G('body', thorns([[138, 148, 170, 132], [148, 178, 180, 170], [142, 204, 170, 206]], dark), P('M80 120 L136 120 L156 178 L138 214 L82 216 L62 178Z', g), P('M88 144 L126 144 L122 208 L92 208Z', belly, 3.5), L('M107 146 L107 204 M107 162 L92 154 M107 162 L122 154 M107 184 L94 176 M107 184 L120 176', glow, mood === 'down' ? 1.5 : 3)),
      G('arm-h', limb('M76 150 L48 158 L54 182', g, 12, 8), claw(54, 182)),
      head(
        mood,
        11,
        -6,
        // Klammern als gebogene Knochenhörner.
        P('M66 62 Q18 34 58 -4 Q40 30 80 52Z', gold),
        P('M136 62 Q184 34 144 -4 Q162 30 122 52Z', gold),
        P('M60 86 L70 46 L84 50 L101 6 L118 50 L132 46 L142 86Z', g),
        L('M101 20 L101 62', glow, mood === 'down' ? 1.5 : 3),
        P('M34 98 L60 72 L142 72 L170 98 L148 104 L156 122 L132 126 L101 146 L70 126 L46 122 L54 104Z', g),
        P('M36 74 L42 52 L56 60 L76 54 L90 76 L82 102 L60 112 L42 100Z', dark),
        P('M166 74 L160 52 L146 60 L126 54 L112 76 L120 102 L142 112 L160 100Z', dark),
        glowEye(mood, 64, 84, 1, glow),
        glowEye(mood, 138, 84, -1, glow),
        brows(mood, 64, 44, 158, 32, INK, 9),
        C(95, 96, 2.5, glow),
        C(108, 96, 2.5, glow),
        mouth,
      ),
      armV(mood, limb('M136 152 L162 152 L170 168', g, 12, 8), claw(170, 168)),
      mood === 'won' ? sparks(glow) : '',
    ].join('');
  },
  pelican: (mood) => {
    const [w, sh, beak, pouch, glow] = ['#453a5e', '#2a2140', '#c9b48c', '#7a1f3d', '#54ffc4'];
    const jaw = pick(mood, 'M112 74 L18 104 L30 142 L46 140 L58 168 L76 154 L100 164 L126 114 L126 86Z', 'M112 74 L20 122 L30 160 L48 158 L62 186 L82 170 L106 178 L128 116 L126 86Z', 'M112 74 L20 104 L36 136 L52 136 L68 162 L84 148 L104 154 L124 112 L126 86Z');
    const leg = (x: number) => limb(`M${x} 204 L${x} 222`, beak, 7, 6) + P(`M${x - 2} 215 L${x - 30} 232 L${x - 10} 226 L${x - 4} 234 L${x + 6} 226 L${x + 20} 232Z`, beak, 3);
    const vein = (d: string, width = 3) => L(d, glow, mood === 'down' ? width * 0.5 : width);
    return [
      G('feet', leg(102), leg(142)),
      G('body', P('M148 154 L212 122 L196 150 L212 160 L186 166 L198 188 L158 196Z', sh), P('M80 148 L122 128 L166 144 L182 176 L156 210 L104 216 L72 188Z', w), vein('M112 190 L134 182 L150 192 M134 182 L140 168')),
      G('arm-h', P('M90 150 L54 148 L30 186 L48 182 L40 208 L64 192 L70 208 L96 190Z', sh)),
      head(
        mood,
        14,
        -6,
        limb('M128 152 Q156 118 128 72', w, 26, 8),
        P('M128 36 L134 0 L142 28 L166 6 L156 36 L188 34 L152 54Z', sh, 3.5),
        P('M94 56 L106 34 L138 30 L158 50 L154 80 L136 96 L108 92 L92 76Z', w),
        P(jaw, pouch),
        vein('M46 128 L102 120', 6),
        P('M72 100 l9 10 l-9 10 l-9 -10Z', glow, 2),
        P('M62 132 l8 9 l-8 9 l-8 -9Z M90 128 l8 9 l-8 9 l-8 -9Z', glow, 2),
        P('M104 66 L62 66 L14 90 L6 116 L20 104 L26 112 L34 102 L44 108 L52 96 L66 100 L114 80Z', beak),
        L('M30 92 L100 72', '#8c7a58', 4),
        glowEye(mood, 114, 58, 1, glow),
        glowEye(mood, 142, 58, -1, glow),
        brows(mood, 40, 96, 162, 30, INK, 9),
      ),
      armV(mood, P('M128 144 L174 136 L210 184 L188 182 L206 210 L178 198 L174 218 L158 194 L146 204 L140 180 L124 172Z', sh), vein('M142 158 L170 164 L190 182 M170 164 L172 186', 2.5)),
      mood === 'won' ? sparks(glow) : '',
    ].join('');
  },
};
