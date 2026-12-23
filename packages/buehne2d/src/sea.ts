/** Die Gegenüber am Meer (Akt 3) in der sanften Zeichnung; Zeichenfläche und Gelenke wie in `svg.ts`. */
import { armPath, cheek, circle, ellipse, eyes, group, happyEye, INK, line, openEye, path, posed, rect, spikes, tiredEye } from './svg';
import type { Mood } from './types';

export type SeaId = 'crab' | 'jellyfish' | 'pufferfish' | 'seagull' | 'octopus' | 'shark' | 'tide-dragon';

/** Offener, lachender Mund zwischen zwei Mundwinkeln. */
const laughMouth = (x: number, y: number, w: number, h: number) =>
  path(`M${x - w} ${y} Q${x} ${y + h * 0.3} ${x + w} ${y} Q${x + w * 0.8} ${y + h} ${x} ${y + h} Q${x - w * 0.8} ${y + h} ${x - w} ${y}Z`, '#7a3b52') +
  ellipse(x, y + h * 0.75, w * 0.45, h * 0.18, '#ff8f8a');

function crab(mood: Mood): string {
  const red = '#d9513f';
  const dark = '#a83429';
  const light = '#f08a6d';
  const stalk = (x: number, tx: number, ty: number) => line(`M${x} 160 Q${x} ${(ty + 160) / 2} ${tx} ${ty}`, red, 13);
  const tips: [[number, number], [number, number]] = mood === 'down' ? [[50, 128], [154, 130]] : mood === 'won' ? [[76, 82], [128, 80]] : [[76, 92], [128, 100]];
  const face = {
    normal: [
      // Schiefes Grinsen.
      path('M74 178 Q104 184 134 166 Q128 196 100 196 Q80 194 74 178Z', '#7a3b52'),
      path('M88 182 l6 9 l6 -10Z', '#fff'),
      line('M62 72 L92 82', INK, 5.5),
      line('M114 84 L142 84', INK, 5.5),
    ],
    won: [laughMouth(101, 172, 34, 30), cheek(58, 174, true), cheek(146, 172, true)],
    down: [line('M80 190 Q101 174 124 188', INK, 4), line('M36 110 L62 104', INK, 4), line('M142 106 L168 114', INK, 4)],
  }[mood];
  const head = [
    stalk(82, ...tips[0]),
    stalk(120, ...tips[1]),
    ...tips.flatMap(([x, y]) => [circle(x, y, 18, red), mood === 'won' ? happyEye(x, y, 11) : mood === 'down' ? tiredEye(x, y, 12, red) : openEye(x, y, 12)]),
  ];
  // Schere: Ballen mit Keil; `open` ist der Öffnungswinkel als halbe Breite.
  const claw = (x: number, y: number, rot: number, open: number) =>
    posed(
      `translate(${x} ${y}) rotate(${rot})`,
      path(`M0 22 C-30 20 -34 -16 -${open + 6} -34 Q-${open} -18 0 -6 Q${open - 2} -22 ${open + 2} -30 C34 -14 30 20 0 22Z`, red, { stroke: dark, 'stroke-width': 3.5, 'stroke-linejoin': 'round' }),
      line('M-16 8 Q-18 -6 -12 -16', light, 4),
    );
  const arm = (d: string) => line(d, dark, 14, { class: 'bn2-limb' });
  const left = mood === 'won' ? arm('M52 172 Q22 156 30 108') + claw(30, 94, -10, 18) : mood === 'down' ? arm('M50 188 Q22 186 22 208') + claw(28, 208, -105, 4) : arm('M52 176 Q20 172 30 134') + claw(30, 120, -18, 10);
  const right = mood === 'won' ? arm('M150 172 Q182 156 174 108') + claw(174, 94, 10, 18) : mood === 'down' ? arm('M152 188 Q182 186 182 208') + claw(176, 208, 105, 4) : arm('M150 176 Q184 172 176 140') + claw(176, 126, 24, 12);
  const leg = (side: number, i: number) => {
    const x = 101 + side * (46 - i * 8);
    const y = 194 + i * 6;
    return line(`M${x} ${y} Q${x + side * (42 - i * 4)} ${y - 6} ${x + side * (46 - i * 3)} ${226}`, dark, 9);
  };
  return [
    group('feet', ...[-1, 1].flatMap((s) => [leg(s, 0), leg(s, 1), leg(s, 2)])),
    group('arm-h', left),
    group('body', ellipse(101, 184, 68, 36, red), ellipse(101, 196, 48, 20, light), circle(56, 172, 5, light), circle(148, 170, 4, light), circle(62, 184, 3, light)),
    group('head', mood === 'down' ? posed('translate(0 14)', ...head) : head.join('')),
    group('body', ...face),
    group('arm-v', right),
  ].join('');
}

function jellyfish(mood: Mood): string {
  const violet = '#9a72cf';
  const dark = '#70499f';
  const light = '#c8abee';
  // Gewellter Tentakel von (x, y) nach unten.
  const wave = (x: number, y: number, dx: number, dy: number, amp: number) => {
    const at = (t: number, off = 0) => `${Math.round(x + dx * t + off)} ${Math.round(y + dy * t)}`;
    return `M${at(0)} C${at(0.1, amp)} ${at(0.25, amp)} ${at(0.33)} C${at(0.42, -amp)} ${at(0.58, -amp)} ${at(0.66)} C${at(0.75, amp)} ${at(0.9, amp)} ${at(1)}`;
  };
  const thin = (x: number, dx: number, dy: number) =>
    mood === 'down' ? line(`M${x} 148 Q${x} 214 ${x + dx * 2} 224`, dark, 6) : line(wave(x, mood === 'won' ? 122 : 126, mood === 'won' ? dx * 2.6 : dx, mood === 'won' ? dy * 0.8 : dy, 11), dark, 6);
  const thick = (side: number) => {
    const x = 101 + side * 34;
    const d = mood === 'won' ? wave(x, 124, side * 58, -30, 12) : mood === 'down' ? `M${x} 148 Q${x + side * 4} 224 ${x + side * 48} 220` : wave(x, 126, side * 40, 66, 13);
    return line(d, violet, 13, { class: 'bn2-limb' });
  };
  const y = mood === 'down' ? 24 : 0;
  const face = {
    normal: [eyes(mood, [80, 92], [122, 92], 11, violet), line('M62 72 L92 84', INK, 5.5), line('M140 72 L110 84', INK, 5.5), line('M86 120 q8 -9 15 -1 q8 8 15 -2', INK, 4)],
    won: [eyes(mood, [80, 90], [122, 90], 12, violet), laughMouth(101, 106, 20, 20), cheek(64, 108, true), cheek(138, 108, true)],
    down: [eyes(mood, [80, 96], [122, 96], 11, violet), line('M66 82 L90 74', INK, 4), line('M112 74 L136 82', INK, 4), line('M90 120 q11 -8 22 0', INK, 3.5)],
  }[mood];
  const bell = [
    path(
      mood === 'down'
        ? 'M26 130 Q34 58 101 58 Q168 58 176 130 Q164 146 150 134 Q138 148 126 136 Q114 150 101 138 Q88 150 76 136 Q64 148 52 134 Q38 146 26 130Z'
        : 'M36 122 Q34 30 101 30 Q168 30 166 122 Q154 140 140 126 Q128 142 114 128 Q101 144 88 128 Q74 142 62 126 Q48 140 36 122Z',
      violet,
    ),
    line(mood === 'down' ? 'M50 100 Q56 74 80 68' : 'M54 82 Q60 50 88 42', light, 9),
    circle(130, 52 + y, 7, light),
    circle(148, 74 + y, 4.5, light),
    ...face,
  ];
  const sparkle = (x: number, sy: number) => path(`M${x} ${sy - 11} Q${x + 2} ${sy - 2} ${x + 11} ${sy} Q${x + 2} ${sy + 2} ${x} ${sy + 11} Q${x - 2} ${sy + 2} ${x - 11} ${sy} Q${x - 2} ${sy - 2} ${x} ${sy - 11}Z`, '#ffe27a');
  return [
    group('feet', thin(80, -8, 92), thin(122, 8, 92)),
    group('body', thin(62, -18, 80), thin(101, 4, 96), thin(140, 18, 80)),
    group('arm-h', thick(-1)),
    group('head', mood === 'down' ? posed('rotate(-6 101 120)', ...bell) : bell.join(''), mood === 'won' ? sparkle(24, 60) + sparkle(184, 44) : ''),
    group('arm-v', thick(1)),
  ].join('');
}

function pufferfish(mood: Mood): string {
  const yellow = '#f2c53d';
  const dark = '#c78d22';
  const belly = '#fbeeb8';
  const [cy, rx, ry, out] = mood === 'down' ? [176, 62, 44, 1.08] : mood === 'won' ? [134, 62, 60, 1.16] : [138, 68, 66, 1.24];
  const thorns = posed(`translate(101 ${cy}) scale(1 ${ry / rx})`, path(spikes(0, 0, rx * out, rx - 3, 22, mood === 'down' ? 20 : 0, mood === 'down' ? 380 : 360), dark, { 'stroke-linejoin': 'round' }));
  const e = cy - 22;
  const face = {
    normal: [
      eyes(mood, [76, e], [124, e], 12, yellow),
      line(`M58 ${e - 22} L90 ${e - 11}`, INK, 6),
      line(`M142 ${e - 22} L110 ${e - 11}`, INK, 6),
      // Aufgeblasene Backen und spitzer Mund.
      circle(68, cy + 12, 18, '#f7d35c'),
      circle(134, cy + 12, 18, '#f7d35c'),
      cheek(68, cy + 14, true),
      cheek(134, cy + 14, true),
      ellipse(101, cy + 12, 11, 12, '#e8766a'),
      ellipse(101, cy + 12, 5, 6, '#7a3b52'),
    ],
    won: [eyes(mood, [76, e], [124, e], 13, yellow), laughMouth(101, cy + 2, 30, 30), cheek(58, cy + 4, true), cheek(146, cy + 4, true)],
    down: [eyes(mood, [76, e + 6], [124, e + 6], 11, yellow), line(`M64 ${e - 6} L88 ${e - 13}`, INK, 4), line(`M114 ${e - 13} L138 ${e - 6}`, INK, 4), line(`M88 ${cy + 16} q13 -10 26 0`, INK, 4)],
  }[mood];
  const fin = (side: number) => {
    const x = 101 + side * (rx - 4);
    const tipY = mood === 'won' ? cy - 34 : mood === 'down' ? cy + 36 : cy + 4;
    return (
      path(`M${x - side * 6} ${cy} Q${x + side * 26} ${tipY - 22} ${x + side * 36} ${tipY} Q${x + side * 30} ${tipY + 8} ${x + side * 34} ${tipY + 18} Q${x + side * 14} ${tipY + 22} ${x - side * 6} ${cy + 20}Z`, '#f29a3a') +
      line(`M${x + side * 4} ${cy + 8} L${x + side * 26} ${tipY + 4}`, dark, 3)
    );
  };
  const head = [
    thorns,
    ellipse(101, cy, rx, ry, yellow),
    ellipse(101, cy + ry * 0.55, rx * 0.66, ry * 0.4, belly),
    circle(101 - 30, cy - ry + 16, 4, dark),
    circle(101 + 20, cy - ry + 12, 5, dark),
    ...face,
  ];
  return [
    group('feet', path(`M86 ${cy + ry - 6} L72 224 Q101 212 130 224 L116 ${cy + ry - 6}Z`, '#f29a3a')),
    group('arm-h', fin(-1)),
    group('head', mood === 'down' ? posed(`rotate(-5 101 ${cy})`, ...head) : head.join('')),
    group('arm-v', fin(1)),
  ].join('');
}

function seagull(mood: Mood): string {
  const white = '#fbfbf7';
  const shade = '#d9dde3';
  const grey = '#8d99a8';
  const beak = '#f5bc2f';
  const leg = '#ee8a2b';
  const edge = { stroke: shade, 'stroke-width': 2.5, 'stroke-linejoin': 'round' };
  // Pommes im Wellenschnitt.
  const fry = (x: number, y: number, rot: number) =>
    posed(`rotate(${rot} ${x} ${y})`, rect(x - 28, y - 6, 56, 12, 4, '#ffd44f', { stroke: '#c98b22', 'stroke-width': 2.5 }), line(`M${x - 18} ${y - 1} L${x + 16} ${y - 1}`, '#ffeaa0', 3));
  const face = {
    normal: [
      path('M58 74 L12 82 Q10 92 20 94 L62 92Z', beak),
      path('M60 94 L28 98 Q34 106 62 100Z', '#d9961f'),
      fry(26, 94, -12),
      eyes(mood, [76, 64], [106, 64], 10, white),
      line('M62 47 L90 56', INK, 5),
      line('M122 46 L96 56', INK, 5),
      cheek(100, 90),
    ],
    won: [
      path('M62 90 Q46 112 26 112 Q46 130 76 102Z', '#d9961f'),
      path('M60 72 Q34 66 12 78 Q40 96 72 92Z', beak),
      line('M64 92 Q76 94 82 84', INK, 3),
      eyes(mood, [76, 63], [106, 63], 11, white),
      cheek(98, 88, true),
    ],
    down: [path('M60 76 Q32 84 22 112 Q40 102 66 96Z', beak), eyes(mood, [76, 68], [106, 68], 10, white), line('M63 55 L86 48', INK, 4), line('M98 48 L120 55', INK, 4)],
  }[mood];
  const head = [
    path('M70 150 Q62 110 76 96 L122 92 Q130 120 134 150Z', white),
    circle(94, 72, 39, white, edge),
    path('M92 36 q4 -20 16 -20 q-7 9 -2 20Z', white, edge),
    ...face,
  ];
  const tail = [path('M140 176 L204 170 L192 184 L206 190 L190 196 L198 206 L138 196Z', grey), path('M196 172 L206 170 L192 184 L206 190 L190 196 L198 206 L186 203Z', INK)];
  const wing = (side: number) => {
    const d =
      mood === 'won'
        ? 'M134 150 Q154 108 204 84 Q202 98 208 102 Q194 108 198 120 Q182 122 184 136 Q168 138 164 152 Q152 166 134 172Z'
        : mood === 'down'
          ? 'M130 148 Q176 158 182 216 Q170 208 166 220 Q156 206 146 210 Q136 190 122 182Z'
          : 'M132 146 Q180 148 196 196 Q184 192 182 204 Q170 194 164 202 Q152 188 126 188Z';
    const shape = path(d, grey, { stroke: '#6d7887', 'stroke-width': 2.5, 'stroke-linejoin': 'round' });
    return side > 0 ? shape : posed('translate(202 0) scale(-1 1)', shape);
  };
  return [
    group('arm-h', ...tail),
    group('feet', ...[82, 116].map((x) => line(`M${x} 196 L${x} 222`, leg, 8) + path(`M${x - 2} 219 L${x - 20} 229 L${x + 14} 229Z`, leg))),
    group('arm-h', wing(-1)),
    group('body', ellipse(101, 170, 44, 38, white, edge), line('M82 188 Q101 200 122 188', shade, 4)),
    group('head', mood === 'down' ? posed('translate(0 18) rotate(-9 101 130)', ...head) : head.join('')),
    group('arm-v', wing(1), mood === 'won' ? fry(188, 80, -60) : ''),
    mood === 'down' ? group('prop', fry(36, 222, 6)) : '',
  ].join('');
}

function octopus(mood: Mood): string {
  const teal = '#2ba89a';
  const dark = '#1b7a72';
  const light = '#8fe0d0';
  const arm = (d: string) => line(d, dark, 19) + line(d, teal, 14, { class: 'bn2-limb' });
  // Acht Dinge für acht Arme.
  const things = [
    // Muschel
    path('M-14 8 Q-18 -14 0 -16 Q18 -14 14 8Z', '#f4a9b8') + line('M0 8 L0 -13 M0 8 L-9 -10 M0 8 L9 -10', '#c86f85', 2.5),
    // Seestern
    path('M0 -17 L5 -5 L17 -4 L8 4 L11 16 L0 9 L-11 16 L-8 4 L-17 -4 L-5 -5Z', '#f08c3c'),
    // Tasse
    rect(-11, -13, 22, 24, 4, '#e2574c') + line('M11 -7 q10 2 0 12', '#e2574c', 4.5),
    // Gummistiefel
    path('M-9 -16 L7 -16 L7 2 L18 6 Q20 15 8 15 L-9 15Z', '#f5bc2f'),
    // Schlüssel
    circle(-8, 0, 8, 'none', { stroke: '#c9941f', 'stroke-width': 5 }) + line('M0 0 L19 0 M13 0 L13 8 M19 0 L19 7', '#c9941f', 5),
    // Flaschenpost
    rect(-8, -10, 16, 28, 6, '#9fd89a') + rect(-4, -19, 8, 10, 2, '#a86a38') + rect(-5, -2, 10, 13, 2, '#fff6dc'),
    // Fischchen
    ellipse(-3, 0, 14, 9, '#5b86c4') + path('M9 0 L20 -9 L20 9Z', '#5b86c4') + circle(-8, -2, 2.5, INK),
    // Ball
    circle(0, 0, 14, '#fff') + path('M-14 0 Q0 -10 14 0 Q0 10 -14 0Z', '#e2574c') + circle(0, 0, 14, 'none', { stroke: '#3f8fc4', 'stroke-width': 3 }),
  ];
  // [Pfad, x, y] je Arm; Reihenfolge links oben nach rechts oben.
  const arms: [string, number, number][] = {
    normal: [
      ['M58 130 Q10 134 22 84', 22, 74],
      ['M54 148 Q6 160 18 142', 17, 140],
      ['M62 162 Q30 214 14 198', 17, 193],
      ['M82 170 Q84 212 58 216', 52, 214],
      ['M120 170 Q112 214 140 214', 147, 214],
      ['M140 162 Q166 214 188 198', 186, 192],
      ['M148 148 Q196 160 184 138', 183, 136],
      ['M144 130 Q192 134 180 80', 180, 70],
    ],
    won: [
      ['M58 130 Q2 124 30 56', 31, 46],
      ['M54 148 Q0 140 10 98', 11, 88],
      ['M62 164 Q14 190 14 156', 14, 148],
      ['M82 170 Q64 224 40 204', 36, 198],
      ['M120 170 Q138 224 162 204', 166, 198],
      ['M140 164 Q188 190 188 156', 188, 148],
      ['M148 148 Q202 140 192 98', 191, 88],
      ['M144 130 Q200 124 172 56', 171, 46],
    ],
    down: [
      ['M58 156 Q22 160 14 214', 14, 214],
      ['M58 168 Q36 188 36 216', 36, 216],
      ['M70 176 Q70 214 58 218', 58, 217],
      ['M88 180 Q94 214 82 220', 81, 220],
      ['M114 180 Q108 214 122 220', 123, 220],
      ['M132 176 Q132 214 146 218', 146, 217],
      ['M144 168 Q166 188 168 216', 168, 216],
      ['M144 156 Q180 160 190 214', 190, 214],
    ],
  }[mood] as [string, number, number][];
  const draw = (i: number) => {
    const [d, x, y] = arms[i]!;
    return arm(d) + posed(`translate(${x} ${y})${mood === 'down' ? ` translate(0 6) rotate(${i % 2 ? 65 : -55}) scale(0.82)` : ''}`, things[i]!) + circle(x, y + (mood === 'down' ? 6 : 10), 6, teal);
  };
  const face = {
    normal: [eyes(mood, [80, 100], [122, 100], 14, teal), line('M60 74 L92 88', INK, 6), line('M142 70 L112 82', INK, 6), line('M84 138 Q96 126 106 136 Q114 144 122 132', INK, 4.5)],
    won: [eyes(mood, [80, 98], [122, 98], 15, teal), laughMouth(101, 120, 24, 27), cheek(60, 122, true), cheek(142, 122, true)],
    down: [eyes(mood, [80, 106], [122, 106], 14, teal), line('M62 90 L90 82', INK, 4.5), line('M112 82 L140 90', INK, 4.5), line('M88 140 q13 -11 26 0', INK, 4)],
  }[mood];
  const head = [
    path('M48 134 Q26 30 101 28 Q176 30 154 134 Q150 178 101 178 Q52 178 48 134Z', teal),
    line('M58 78 Q64 46 92 40', light, 9),
    circle(128, 48, 7, light),
    circle(144, 68, 5, light),
    circle(112, 40, 3.5, light),
    ...face,
  ];
  return [
    group('arm-h', draw(0), draw(1)),
    group('feet', draw(3), draw(4)),
    group('body', draw(2), draw(5)),
    group('head', mood === 'down' ? posed('translate(0 14) rotate(-6 101 150)', ...head) : head.join('')),
    group('arm-v', draw(7), draw(6)),
  ].join('');
}

function shark(mood: Mood): string {
  const grey = '#7b8b9b';
  const dark = '#566373';
  const white = '#f4f7f8';
  const edge = { stroke: dark, 'stroke-width': 3, 'stroke-linejoin': 'round' };
  const teeth = (x: number, y: number, dx: number, dy: number, n: number, len: number) =>
    Array.from({ length: n }, (_, i) => {
      const at = x + dx * i;
      const top = y + dy * Math.sin((Math.PI * (i + 0.5)) / n);
      return path(`M${Math.round(at)} ${Math.round(top - 1)} l${dx / 2} ${len} l${dx / 2} ${-len}Z`, '#fff', { stroke: '#c5ccd4', 'stroke-width': 0.8 });
    }).join('');
  const face = {
    normal: [
      eyes(mood, [72, 68], [118, 68], 11, grey),
      line('M54 47 L86 59', INK, 6),
      line('M138 47 L104 59', INK, 6),
      path('M42 96 Q92 112 146 92 Q134 138 92 138 Q54 134 42 96Z', '#7a3b52', { stroke: INK, 'stroke-width': 3, 'stroke-linejoin': 'round' }),
      teeth(50, 98, 12.5, 7, 7, 12),
      path('M66 130 l7 -11 l7 13 l8 -13 l8 14 l8 -13 l7 9 Q92 140 66 130Z', '#fff'),
    ],
    won: [
      eyes(mood, [72, 67], [118, 67], 12, grey),
      path('M40 92 Q92 108 150 88 Q140 156 94 156 Q50 152 40 92Z', '#7a3b52', { stroke: INK, 'stroke-width': 3, 'stroke-linejoin': 'round' }),
      ellipse(94, 142, 24, 10, '#ff8f8a'),
      teeth(48, 94, 13.5, 8, 7, 13),
      cheek(38, 82, true),
      cheek(148, 80, true),
    ],
    down: [eyes(mood, [72, 72], [118, 72], 11, grey), line('M56 58 L84 49', INK, 4.5), line('M108 49 L136 58', INK, 4.5), line('M58 122 Q92 96 130 120', INK, 4.5), path('M76 111 l6 12 l7 -15Z', '#fff', { stroke: '#8a949e', 'stroke-width': 1.5 })],
  }[mood];
  const dorsal = mood === 'down' ? path('M132 56 Q190 46 204 100 Q176 84 146 100Z', grey, edge) : path('M120 40 Q154 -4 190 0 Q170 34 164 98Z', grey, edge);
  const head = [
    dorsal,
    path('M42 158 Q22 122 30 86 Q44 20 96 12 Q150 18 164 80 Q174 130 156 172Z', grey),
    path('M42 156 Q30 124 34 94 Q92 92 154 86 Q160 130 150 168Z', white),
    circle(84, 34, 3, dark),
    circle(104, 34, 3, dark),
    line('M154 112 q-6 10 0 20 M164 110 q-6 10 0 20', dark, 3.5),
    ...face,
  ];
  const fin = (side: number) => {
    const d =
      mood === 'won'
        ? 'M148 146 Q166 100 206 90 Q198 138 154 176Z'
        : mood === 'down'
          ? 'M146 150 Q184 172 190 224 Q158 210 138 184Z'
          : 'M148 144 Q194 148 206 188 Q178 180 148 178Z';
    const shape = path(d, grey, edge);
    return side > 0 ? shape : posed('translate(202 0) scale(-1 1)', shape);
  };
  return [
    group('arm-h', path('M122 204 Q166 216 186 172 Q188 202 208 208 Q190 230 130 224Z', grey, edge)),
    group('feet', path('M66 204 Q40 208 30 226 Q56 232 90 220Z', grey, edge), path('M136 204 Q160 208 168 224 Q140 232 110 220Z', grey, edge)),
    group('arm-h', fin(-1)),
    group('body', path('M44 138 Q34 210 80 222 Q101 228 126 222 Q170 208 156 138Z', grey), path('M54 146 Q50 206 101 218 Q150 208 146 146Z', white)),
    group('head', mood === 'down' ? posed('translate(0 16) rotate(-6 101 150)', ...head) : head.join('')),
    group('arm-v', fin(1)),
  ].join('');
}

function tideDragon(mood: Mood): string {
  const sea = '#1f8a93';
  const dark = '#12596b';
  const fin = '#46c9b4';
  const belly = '#d9ecc0';
  const gold = '#f4cf55';
  const rim = { stroke: dark, 'stroke-width': 3, 'stroke-linejoin': 'round' };
  const eye = (x: number, y: number, r: number) =>
    mood === 'won'
      ? line(`M${x - r} ${y + 2} Q${x} ${y - r - 3} ${x + r} ${y + 2}`, INK, 5)
      : mood === 'down'
        ? tiredEye(x, y + 1, r, sea)
        : group('eye', ellipse(x, y, r, r * 0.85, gold), ellipse(x - 1, y, r * 0.26, r * 0.7, INK), circle(x + 3, y - 3, 2, '#fff'));
  const mouth = {
    normal: [
      line('M36 46 L70 60', INK, 7),
      line('M106 50 L80 62', INK, 7),
      path('M16 92 Q48 100 82 90 Q70 118 44 114 Q24 110 16 92Z', '#5a2440'),
      path('M22 93 l5 12 l7 -10Z M46 96 l6 11 l6 -11Z M68 93 l4 10 l7 -13Z M32 112 l5 -9 l6 11Z', '#fff'),
    ],
    won: [path('M12 88 Q48 98 90 84 Q80 130 48 128 Q20 124 12 88Z', '#5a2440'), ellipse(48, 118, 18, 7, '#ff8f8a'), path('M20 91 l5 11 l7 -9Z M70 90 l5 9 l7 -14Z', '#fff'), cheek(92, 86, true)],
    down: [line('M46 56 L70 49', INK, 4.5), line('M82 49 L106 57', INK, 4.5), line('M20 102 Q48 90 80 100', INK, 4.5), path('M32 97 l4 10 l6 -11Z', '#fff')],
  }[mood];
  // Flossenkamm hinter Kopf und Hals.
  const crest =
    mood === 'down'
      ? path('M98 40 L164 40 L146 56 L182 74 L148 78 L170 108 L112 90Z', fin, rim)
      : path(mood === 'won' ? 'M86 40 L104 -6 L112 24 L152 -4 L140 32 L190 18 L156 54 L200 66 L150 76 L172 108 L112 88Z' : 'M88 40 L108 0 L114 28 L150 8 L138 36 L184 30 L150 60 L190 76 L146 80 L166 108 L112 88Z', fin, rim);
  const barbel = (d: string) => line(d, dark, 7) + line(d, gold, 3.5);
  const barbels =
    mood === 'down'
      ? barbel('M24 82 Q-2 104 6 150 Q10 164 2 176') + barbel('M76 86 Q90 130 72 160 Q66 174 78 184')
      : mood === 'won'
        ? barbel('M24 78 Q-10 66 0 34 Q6 16 22 24') + barbel('M80 82 Q128 118 120 62')
        : barbel('M24 80 Q-8 86 0 120 Q6 142 26 134') + barbel('M76 86 Q96 134 66 140 Q52 142 56 128');
  const head = [
    crest,
    path('M68 40 Q76 4 110 -4 Q92 14 96 44Z M94 42 Q112 18 142 18 Q118 28 116 52Z', '#f6ead0', rim),
    path('M108 62 Q112 26 70 30 Q42 34 34 58 Q10 62 6 82 Q8 98 36 96 Q60 106 84 98 Q112 92 108 62Z', sea),
    path('M8 86 Q30 100 58 100 Q88 100 106 80 Q106 102 80 110 Q40 122 8 86Z', belly),
    circle(16, 74, 3.5, dark),
    circle(32, 68, 3.5, dark),
    eye(56, 62, 11),
    eye(90, 62, 11),
    ...mouth,
    barbels,
  ];
  const coil = 'M106 118 Q150 138 164 172 Q180 214 122 214 Q70 214 50 196';
  const tail = 'M50 196 Q14 184 22 216 Q50 232 150 222 Q204 214 192 162';
  const spine = [
    [134, 122],
    [160, 144],
    [178, 170],
    [182, 198],
  ]
    .map(([x, y], i) => path(`M${x! - 14} ${y!} L${x! + 14 - i} ${y! - 18} L${x! + 10} ${y! + 10}Z`, fin, rim))
    .join('');
  const wave = (x: number) => path(`M${x - 24} 230 Q${x - 18} 210 ${x} 210 Q${x + 14} 212 ${x + 6} 220 Q${x + 18} 214 ${x + 24} 230Z`, '#9bdcea', { stroke: '#fff', 'stroke-width': 2.5 });
  const claw = (x: number, y: number) =>
    circle(x, y, 10, sea, rim) + [-6, 1, 8].map((d) => path(`M${x + d - 4} ${y + 6} L${x + d - 1} ${y + 17} L${x + d + 3} ${y + 6}Z`, '#fff4e0', { stroke: '#c9a57c', 'stroke-width': 1.2 })).join('');
  const pearl = (x: number, y: number) =>
    (mood === 'won' ? circle(x, y, 40, '#fff6c8', { opacity: 0.55 }) + line(`M${x - 46} ${y} h-9 M${x} ${y - 44} v-9 M${x + 44} ${y - 6} l9 -3 M${x - 32} ${y - 32} l-6 -6`, gold, 4) : '') +
    circle(x, y, 28, mood === 'down' ? '#b9c4cc' : '#f6f3ff', { stroke: mood === 'down' ? '#8d99a6' : '#a996e0', 'stroke-width': 3.5 }) +
    circle(x - 9, y - 10, 7, '#fff', { opacity: mood === 'down' ? 0.5 : 1 });
  const hold = (x: number, y: number) => armPath(128, 150, x + 34, y + 12, sea, sea) + armPath(62, 146, x - 34, y + 12, sea, sea) + pearl(x, y) + claw(x + 27, y + 14) + claw(x - 27, y + 14);
  return [
    group('arm-h', line(tail, dark, 30), line(tail, sea, 23), path('M192 172 Q160 150 168 108 Q186 130 196 132 Q206 120 214 106 Q218 152 192 172Z', fin, rim)),
    group(
      'body',
      spine,
      line(coil, dark, 50),
      line(coil, sea, 43),
      line(mood === 'down' ? 'M76 108 Q64 134 106 118' : 'M68 96 Q50 128 104 120', dark, 46),
      line(mood === 'down' ? 'M76 108 Q64 134 106 118' : 'M68 96 Q50 128 104 120', sea, 39),
      line('M98 128 Q142 146 152 182 Q154 204 122 204 Q82 204 62 192', belly, 17),
      line('M126 141 l-9 12 M145 162 l-13 8 M150 186 l-15 -1 M128 196 l-4 15 M98 195 l-2 15', '#a9c794', 3),
    ),
    group('feet', wave(30), wave(182)),
    group('head', mood === 'down' ? posed('translate(8 26) rotate(-7 100 100)', ...head) : head.join('')),
    group('arm-v', mood === 'down' ? hold(78, 192) : mood === 'won' ? hold(98, 164) : hold(92, 172)),
  ].join('');
}

// Funktionsdeklarationen und kein Zugriff auf `svg.ts` auf Modulebene: die beiden Dateien importieren sich gegenseitig.
export const SEA_SANFT: Record<SeaId, (mood: Mood) => string> = { crab, jellyfish, pufferfish, seagull, octopus, shark, 'tide-dragon': tideDragon };
