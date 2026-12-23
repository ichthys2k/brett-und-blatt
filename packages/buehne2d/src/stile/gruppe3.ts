/** Schmollschnecke, Zetergans, Maulender Maulwurf, Jammerschaf und Angeberpfau in den Stilen „kantig“ und „wild“. */
import type { Mood } from '../types';
import { C, E, F, G, glowEye, INK, L, P, posed, sharpEye, type FigureSet } from './kit';

/** Zackenumriss um eine Ellipse: `n` Spitzen, dazwischen auf `inner` eingezogen. */
const jag = (cx: number, cy: number, rx: number, ry: number, n: number, inner = 0.82, turn = 0) =>
  `M${Array.from({ length: n * 2 }, (_, i) => {
    const a = (Math.PI * i) / n + turn;
    const s = i % 2 ? inner : 1;
    return `${Math.round(cx + Math.cos(a) * rx * s)} ${Math.round(cy + Math.sin(a) * ry * s)}`;
  }).join(' L')}Z`;

/** Braue über einem einzelnen Auge; `dir` wie bei den Augen (1 = linkes, -1 = rechtes). */
const brow = (mood: Mood, x: number, y: number, dir: 1 | -1, color = INK, width = 7) => {
  if (mood === 'won') return L(`M${x - 12} ${y} Q${x} ${y - 9} ${x + 12} ${y}`, color, width - 2.5);
  const [outer, inner] = mood === 'down' ? [y + 7, y - 4] : [y - 6, y + 6];
  return L(`M${x - 15 * dir} ${outer} L${x + 14 * dir} ${inner}`, color, width);
};

const drop = (mood: Mood, transform: string, ...parts: string[]) => (mood === 'down' ? posed(transform, ...parts) : parts.join(''));

export const KANTIG: FigureSet = {
  snail: (mood) => {
    const [skin, sk2, shell, sh2, str, ph] = ['#7d97b5', '#5b7493', '#b86f45', '#8a4a35', '#f2d488', '#d6455f'];
    const tips: [number, number][] = mood === 'down' ? [[22, 108], [108, 106]] : mood === 'won' ? [[32, 34], [100, 30]] : [[34, 56], [96, 50]];
    const bend = mood === 'down' ? ['M50 118 Q38 80 22 106', 'M74 116 Q96 78 108 104'] : [`M50 116 Q34 92 ${tips[0]![0]} ${tips[0]![1]}`, `M76 114 Q94 88 ${tips[1]![0]} ${tips[1]![1]}`];
    const mouth =
      mood === 'won' ? P('M40 138 Q62 148 86 132 Q78 162 60 160 Q46 156 40 138Z', '#5a2030', 3) + F('M46 141 Q64 148 80 138 L78 144 Q62 152 49 147Z', '#fff') : mood === 'down' ? L('M48 150 Q62 140 76 149') : L('M46 147 Q62 150 80 136') + L('M76 134 l8 6', INK, 3);
    return [
      G('arm-h', P('M106 196 L170 198 L210 228 L160 224 L110 228Z', skin)),
      G('feet', P('M18 228 L24 204 L60 196 L172 204 L190 220 L182 229Z', skin), L('M36 222 L168 221', sk2, 4)),
      G(
        'body',
        P('M140 72 L170 80 L198 70 L196 104 L214 130 L198 158 L206 190 L172 196 L150 214 L120 198 L90 200 L80 172 L90 160 L76 130 L96 112 L90 84 L120 92Z', shell),
        F('M198 70 L196 104 L214 130 L198 158 L206 190 L172 196 L150 214 L120 198 Q190 188 186 134 Q184 98 160 80Z', sh2),
        L('M142 146 L156 150 L154 164 L134 170 L120 154 L124 132 L146 120 L170 130 L178 156 L162 182 L130 188 L104 170', str, 8),
        L('M110 108 L130 96 M184 98 L192 116', '#fff1cc', 5),
        P('M36 218 Q46 178 34 142 L88 134 Q86 190 124 214Z', skin),
        F('M48 212 Q58 180 52 162 Q74 178 94 212Z', '#b4c6da'),
      ),
      G(
        'head',
        drop(
          mood,
          'translate(0 9) rotate(-4 61 140)',
          L(bend[0]!, INK, 17),
          L(bend[1]!, INK, 17),
          L(bend[0]!, skin, 10),
          L(bend[1]!, skin, 10),
          P('M28 120 Q34 98 62 98 Q94 98 96 130 Q96 164 62 168 Q28 166 28 134Z', skin),
          F('M74 102 Q96 110 96 132 Q94 162 66 168 Q90 142 74 102Z', sk2),
          ...tips.map(([x, y], i) => {
            const d = i ? -1 : 1;
            return C(x, y, 19, skin, { stroke: INK, 'stroke-width': 4 }) + sharpEye(mood, x, y + 2, d, '#c2466a') + brow(mood, x, y - 14, d);
          }),
          mouth,
        ),
        L('M26 160 Q58 196 100 158', INK, 12),
        L('M26 160 Q58 196 100 158', '#343044', 6),
        E(28, 162, 10, 15, ph, { stroke: INK, 'stroke-width': 4, transform: 'rotate(-22 28 162)' }),
        E(97, 160, 10, 15, ph, { stroke: INK, 'stroke-width': 4, transform: 'rotate(30 97 160)' }),
      ),
      G(
        'arm-v',
        L(mood === 'won' ? 'M90 188 Q128 190 134 140' : mood === 'down' ? 'M90 188 Q116 196 122 216' : 'M90 188 Q116 210 126 184', INK, 18),
        L(mood === 'won' ? 'M90 188 Q128 190 134 140' : mood === 'down' ? 'M90 188 Q116 196 122 216' : 'M90 188 Q116 210 126 184', skin, 11),
        mood === 'won' ? C(134, 138, 11, skin, { stroke: INK, 'stroke-width': 3.5 }) + L('M112 120 l-6 -10 M154 122 l10 -8 M160 142 h12', INK, 3.5) : '',
      ),
    ].join('');
  },
  goose: (mood) => {
    const [w, sh, or, od, red, j, j2] = ['#f1efe8', '#c3c4d2', '#ee8a2b', '#bd5f18', '#c8313c', '#34405e', '#222a42'];
    const neck = mood === 'down' ? 'M108 168 Q102 112 76 108 Q58 108 56 126' : mood === 'won' ? 'M104 166 Q118 116 100 86 Q90 70 92 58' : 'M102 168 Q112 124 92 98 Q78 82 80 66';
    const [hx, hy] = mood === 'down' ? [60, 126] : mood === 'won' ? [94, 54] : [80, 62];
    // Kopf um (80, 62) gezeichnet und an die Halsspitze geschoben.
    const beak =
      mood === 'won'
        ? P('M60 66 L20 82 L46 90 L74 78Z', od) + P('M62 52 L12 38 L32 56 L60 70Z', or) + F('M58 66 L32 72 L56 76Z', '#5a2030')
        : mood === 'down'
          ? P('M58 58 L22 72 L14 86 L40 80 L64 72Z', or) + L('M22 78 L58 66', INK, 2.5)
          : P('M60 52 L10 60 L34 70 L62 70Z', or) + P('M58 70 L24 76 L40 84 L64 78Z', od) + L('M62 70 q8 2 13 -6', INK, 3.5);
    const head = posed(
      `translate(${hx - 80} ${hy - 62})`,
      P('M54 56 L60 40 L80 34 L102 40 L120 32 L110 50 L124 56 L108 64 L112 78 L88 90 L62 82 L54 66Z', w),
      beak,
      sharpEye(mood, 80, 58, -1, '#d08a12'),
      brow(mood, 80, 44, -1, INK, 6),
      P('M58 44 Q64 16 92 18 Q112 22 110 44 Q86 34 58 44Z', j),
      P('M106 34 L134 36 L130 48 L108 44Z', j2),
      C(84, 17, 4.5, red, { stroke: INK, 'stroke-width': 2.5 }),
      C(104, 70, 6, 'none', { stroke: '#e8b93a', 'stroke-width': 3.5 }),
    );
    const wing =
      mood === 'won' ? 'M140 164 L150 106 L204 62 L194 94 L210 96 L186 120 L198 130 L170 146 L178 158 L148 182Z' : mood === 'down' ? 'M140 158 L188 172 L206 228 L188 214 L184 228 L170 212 L158 218 L134 188Z' : 'M140 162 L170 134 L212 120 L196 142 L208 148 L184 160 L194 172 L166 174 L146 188Z';
    const leg = (x: number) => L(`M${x} 196 L${x} 222`, INK, 13) + L(`M${x} 196 L${x} 222`, or, 7) + P(`M${x - 4} 218 L${x - 26} 229 L${x - 8} 226 L${x - 4} 230 L${x + 6} 226 L${x + 16} 229Z`, or, 3);
    return [
      G('feet', leg(94), leg(132)),
      G('arm-h', P(mood === 'down' ? 'M150 184 L198 214 L176 210 L180 222 L146 204Z' : 'M150 168 L206 160 L190 174 L202 186 L182 188 L188 202 L148 196Z', w)),
      G('body', P('M70 162 L104 148 L150 154 L172 178 L156 204 L112 212 L76 200 L62 180Z', w), F('M110 208 L156 204 L172 178 Q150 196 110 208Z', sh)),
      G('arm-h', P(mood === 'won' ? 'M80 168 L34 150 L10 106 L30 122 L34 110 L50 134 L60 124 L94 156Z' : 'M82 164 L48 174 L32 206 L52 196 L52 210 L70 196 L80 202 L98 180Z', w)),
      G('head', L(neck, INK, 34), L(neck, w, 26), head),
      G(
        'body',
        P('M68 164 L96 156 L108 178 L120 154 L152 158 L172 180 L156 206 L112 214 L76 202 L64 184Z', j),
        P('M92 150 L108 182 L76 172Z', j2, 3.5),
        P('M122 148 L108 182 L144 170Z', j2, 3.5),
        L('M108 182 L110 212', '#9fb0d8', 3),
        P(mood === 'down' ? 'M80 138 L120 150 L112 182 L92 158Z' : 'M88 140 L130 142 L110 172Z', red, 3.5),
        C(138, 190, 7, '#e8b93a', { stroke: INK, 'stroke-width': 3 }),
      ),
      G('arm-v', P(wing, w), L(mood === 'won' ? 'M152 160 L186 100' : mood === 'down' ? 'M152 176 L190 214' : 'M154 170 L192 138', sh, 4)),
    ].join('');
  },
  mole: (mood) => {
    const [fur, hood, h2, nose, paw, soil, gold] = ['#55525e', '#3f6b52', '#2b4b3a', '#ee93a4', '#eba79b', '#7a4c2e', '#e8b93a'];
    const mouth =
      mood === 'won' ? P('M80 134 Q104 146 128 128 Q120 156 101 156 Q86 154 80 134Z', '#5a2030', 3) + P('M88 138 h9 v8 h-9Z M99 140 h9 v8 h-9Z', '#fff', 1.5) : mood === 'down' ? L('M88 146 q13 -9 26 0') : L('M86 142 q16 4 34 -9') + P('M96 144 h8 v8 h-8Z', '#fff', 2);
    const claws = (x: number, y: number, rot: number) =>
      posed(`rotate(${rot} ${x} ${y})`, ...[-13, -4, 5, 14].map((dx) => P(`M${x + dx - 5} ${y - 10} L${x + dx * 1.5} ${y - 30} L${x + dx + 5} ${y - 10}Z`, '#fff1d8', 2.5)), P(`M${x - 20} ${y - 8} L${x} ${y - 17} L${x + 20} ${y - 8} L${x + 16} ${y + 13} L${x - 14} ${y + 15}Z`, paw, 3.5));
    const arm = (d: string) => L(d, INK, 28) + L(d, hood, 20);
    const glass = (x: number) => P(`M${x - 20} ${80} L${x + 20} ${80} L${x + 16} ${108} L${x - 14} ${110}Z`, 'none', 4.5, gold);
    return [
      G('body', P('M52 214 Q48 150 72 134 L130 134 Q156 150 150 214Z', hood), F('M128 138 Q156 156 150 214 L130 214Z', h2), P('M80 178 L122 178 L132 202 L70 202Z', h2, 3)),
      G(
        'head',
        drop(
          mood,
          'translate(0 12) rotate(-6 101 135)',
          P('M36 148 L30 92 L46 52 L40 30 L72 40 L102 20 L128 40 L162 34 L154 56 L174 96 L164 148 L132 164 L70 164Z', hood),
          F('M128 40 L162 34 L154 56 L174 96 L164 148 L132 164 Q166 100 128 40Z', h2),
          P('M52 106 Q52 56 100 54 Q150 56 150 106 Q148 156 101 160 Q54 156 52 106Z', fur),
          P('M80 58 L86 38 L96 56 L108 36 L112 56 L130 48 L122 66Z', '#3a3743', 3),
          sharpEye(mood, 77, 96, 1, '#b8641f'),
          sharpEye(mood, 125, 96, -1, '#b8641f'),
          glass(78),
          glass(124),
          L('M98 84 L104 84', gold, 4),
          brow(mood, 77, 72, 1),
          brow(mood, 125, 72, -1),
          P('M84 116 Q101 106 118 116 Q116 132 101 133 Q86 132 84 116Z', nose, 3.5),
          C(94, 116, 3, '#fff', { opacity: 0.7 }),
          L('M80 122 L56 116 M80 130 L58 136 M122 122 L146 116 M122 130 L144 136', '#d5d2de', 2.5),
          mouth,
        ),
        L('M86 162 l-5 24 M116 162 l5 24', '#f1ead8', 4),
      ),
      G('feet', P('M4 229 L22 206 L40 208 L54 192 L80 202 L100 190 L122 202 L146 190 L164 208 L184 204 L200 229Z', soil), P('M24 224 L36 212 L48 224Z M148 224 L164 212 L174 226Z M92 222 L104 210 L116 224Z', '#9c6a44', 3)),
      G('arm-h', mood === 'won' ? arm('M62 172 Q34 164 32 134') + claws(32, 124, -18) : mood === 'down' ? arm('M62 176 Q40 184 40 202') + claws(38, 204, 190) : arm('M62 170 Q34 196 60 196') + claws(68, 192, 68)),
      G('arm-v', mood === 'won' ? arm('M140 172 Q168 164 170 134') + claws(170, 124, 18) : mood === 'down' ? arm('M140 176 Q162 184 162 202') + claws(164, 204, 170) : arm('M140 170 Q176 176 170 154') + claws(168, 144, 16)),
    ].join('');
  },
  sheep: (mood) => {
    const [wool, ws, face, sc, sc2, gold] = ['#f3e9d0', '#cdbd97', '#4b4048', '#4a74b8', '#31508a', '#e8b93a'];
    const eye = (x: number, d: 1 | -1) => sharpEye(mood, x, 100, d, '#d9912a');
    const mouth =
      mood === 'won' ? P('M82 124 Q102 134 122 118 Q116 142 101 142 Q88 140 82 124Z', '#d0667c', 3) + F('M87 127 Q102 133 116 123 L114 129 Q102 137 91 132Z', '#fff') : mood === 'down' ? L('M88 132 q13 -9 26 0', '#f3e9d0', 3.5) : L('M88 128 q14 4 30 -8', '#f3e9d0', 3.5) + P('M110 124 l3 8 l5 -11Z', '#fff', 1.5);
    const ear = (side: 1 | -1) => {
      const rot = mood === 'down' ? 62 : mood === 'won' ? -12 : 26;
      return posed(`translate(${side < 0 ? 202 : 0} 0) scale(${side} 1)`, posed(`rotate(${rot} 134 90)`, P('M132 80 L170 84 L190 96 L166 104 L134 102Z', face), F('M140 89 L170 92 L178 96 L142 97Z', '#c98f95'), side > 0 ? C(178, 108, 7, 'none', { stroke: gold, 'stroke-width': 4 }) : ''));
    };
    const leg = (x: number) => P(`M${x - 8} 196 L${x + 8} 196 L${x + 7} 218 L${x - 7} 218Z`, face) + P(`M${x - 13} 229 L${x - 8} 214 L${x + 8} 214 L${x + 13} 229Z`, '#241e28', 3);
    const hanky = (x: number, y: number) => P(`M${x - 6} ${y - 6} L${x + 14} ${y - 2} L${x + 24} ${y + 16} L${x + 12} ${y + 12} L${x + 10} ${y + 26} L${x} ${y + 16} L${x - 14} ${y + 22} L${x - 10} ${y + 6}Z`, '#fff', 3, '#6f9ac4');
    const arm = (d: string, x: number, y: number) => L(d, INK, 21) + L(d, face, 14) + C(x, y, 10, face, { stroke: INK, 'stroke-width': 3.5 });
    return [
      G('feet', leg(78), leg(126)),
      G('body', P(jag(101, 174, 68, 46, 13, 0.84), wool), F('M148 150 Q178 180 140 208 Q110 222 74 210 Q140 206 148 150Z', ws, 0.8)),
      G(
        'head',
        drop(
          mood,
          'translate(0 12) rotate(-7 101 135)',
          ear(1),
          ear(-1),
          P('M62 76 L140 76 L144 112 L126 146 L101 154 L76 146 L58 112Z', face),
          P('M93 111 L109 111 L101 119Z', '#c98f95', 2.5),
          eye(82, 1),
          eye(120, -1),
          brow(mood, 82, 85, 1, '#f3e9d0', 6),
          brow(mood, 120, 85, -1, '#f3e9d0', 6),
          mouth,
          P('M54 76 L48 54 L66 56 L64 32 L86 42 L98 20 L112 40 L136 26 L138 50 L158 48 L148 70 L156 82 L132 76 L122 84 L112 70 L96 80 L88 68 L70 82Z', wool),
          L('M80 52 q8 -10 16 0 M112 56 q8 -10 16 0', ws, 4),
        ),
      ),
      G(
        'body',
        P('M60 136 L101 156 L142 136 L150 154 L101 178 L52 154Z', sc),
        P('M72 158 L58 204 L68 200 L74 208 L80 201 L88 206 L96 168Z', sc2),
        L('M66 188 L88 192 M70 177 L90 182', '#f3e9d0', 3.5),
      ),
      G('arm-h', mood === 'won' ? arm('M58 170 Q28 166 26 136', 26, 132) : arm('M60 172 Q44 192 68 198', 70, 198)),
      G('arm-v', mood === 'won' ? hanky(168, 104) + arm('M144 170 Q172 164 170 134', 169, 130) : mood === 'down' ? arm('M144 172 Q164 188 156 206', 156, 208) + hanky(160, 204) : hanky(122, 160) + arm('M144 172 Q168 198 128 176', 126, 174)),
    ].join('');
  },
  peacock: (mood) => {
    const [blue, b2, teal, green, gr2, gold, pink] = ['#2563a8', '#163c6e', '#1f9184', '#35894f', '#236038', '#e8b93a', '#e2577a'];
    const degs = mood === 'down' ? [10, 30, 50, 130, 150, 170] : mood === 'won' ? [160, 189, 215, 242, 270, 298, 325, 351, 20] : [176, 200, 223, 247, 270, 293, 317, 340, 4];
    const len = mood === 'down' ? 76 : mood === 'won' ? 98 : 90;
    const feather = (deg: number) => {
      const s = mood === 'down' ? 0.75 : 1;
      return posed(
        `rotate(${deg} 101 150)`,
        P(`M101 150 L${101 + len - 30} ${150 - 17 * s} L${101 + len - 14} ${150 - 11 * s} L${101 + len + 14 * s} 150 L${101 + len - 14} ${150 + 11 * s} L${101 + len - 30} ${150 + 17 * s}Z`, green, 3.5),
        P(`M${101 + len - 26} 150 L${101 + len - 12} ${150 - 10 * s} L${101 + len + 2} 150 L${101 + len - 12} ${150 + 10 * s}Z`, gold, 2),
        C(101 + len - 12, 150, 5 * s, '#1d2350'),
        L(`M128 150 L${101 + len - 32} 150`, '#8fd07a', 2.5),
      );
    };
    const beak =
      mood === 'won' ? P('M88 92 L114 92 L101 102Z', '#e0a03c', 3) + P('M92 101 L110 101 L101 116Z', '#5a2030', 3) : mood === 'down' ? P('M90 94 L112 94 L101 116Z', '#e0a03c', 3) : P('M88 92 L114 92 L106 104 L98 112Z', '#e0a03c', 3) + L('M90 99 L108 101 l8 -6', INK, 2.5);
    const crest = [P('M80 56 L66 20 L86 36 L86 4 L102 30 L118 0 L118 34 L142 18 L122 56Z', teal), P('M92 46 L90 26 L100 38 L112 18 L110 44Z', pink, 2.5)];
    const wing = (side: 1 | -1, up: boolean) => posed(side > 0 ? '' : 'translate(202 0) scale(-1 1)', P(up ? 'M130 150 L166 134 L196 86 L192 114 L208 116 L188 134 L198 146 L168 160 L134 184Z' : 'M128 146 L162 158 L172 212 L158 196 L152 210 L144 192 L126 194Z', b2));
    const leg = (x: number) => L(`M${x} 200 L${x} 222 M${x - 13} 229 L${x} 219 L${x + 13} 229`, INK, 10) + L(`M${x} 200 L${x} 222 M${x - 13} 229 L${x} 219 L${x + 13} 229`, '#d8ad66', 5);
    return [
      G('arm-h', ...degs.map(feather), mood === 'down' ? '' : F(jag(101, 140, 62, 56, 14, 0.8), gr2)),
      G('feet', leg(86), leg(118)),
      G('body', P('M68 148 L101 134 L134 148 L138 188 L118 210 L84 210 L64 188Z', blue), P('M68 148 L90 140 L101 178 L112 140 L134 148 L138 188 L118 210 L84 210 L64 188Z', '#2a2438'), P('M90 140 L101 178 L84 162Z M112 140 L101 178 L118 162Z', '#463d5c', 3), L('M101 178 L101 208', gold, 3)),
      G('arm-h', wing(-1, mood === 'won')),
      G(
        'head',
        drop(
          mood,
          'translate(0 14) rotate(-10 101 140)',
          L('M101 148 Q96 122 101 94', INK, 33),
          L('M101 148 Q96 122 101 94', blue, 25),
          P('M68 70 L78 48 L100 42 L124 48 L136 70 L130 96 L101 110 L72 96Z', blue),
          F('M124 48 L136 70 L130 96 L101 110 Q130 80 124 48Z', b2),
          drop(mood, 'translate(-12 10) rotate(-22 101 52)', ...crest),
          P('M68 70 L98 68 L94 88 L76 88Z M134 70 L104 68 L108 88 L126 88Z', '#f1f5fa', 2.5),
          sharpEye(mood, 84, 76, 1, '#1f9184'),
          sharpEye(mood, 118, 76, -1, '#1f9184'),
          brow(mood, 84, 61, 1, INK, 6),
          brow(mood, 118, 61, -1, INK, 6),
          beak,
          C(131, 98, 6, 'none', { stroke: gold, 'stroke-width': 3.5 }),
        ),
      ),
      G('arm-v', wing(1, mood !== 'down')),
    ].join('');
  },
};

export const WILD: FigureSet = {
  snail: (mood) => {
    const [skin, sk2, shell, sh2, horn, glow] = ['#2f4a55', '#1d313c', '#35213f', '#211329', '#8d7a9c', '#4dffd2'];
    const tips: [number, number][] = mood === 'down' ? [[20, 108], [108, 104]] : mood === 'won' ? [[26, 32], [104, 26]] : [[30, 52], [98, 46]];
    const bend = mood === 'down' ? ['M48 118 Q36 76 20 108', 'M74 114 Q98 74 108 104'] : [`M48 116 Q24 90 ${tips[0]![0]} ${tips[0]![1]}`, `M74 112 Q104 86 ${tips[1]![0]} ${tips[1]![1]}`];
    const mouth =
      mood === 'down' ? L('M44 152 q18 -14 36 0', glow, 3.5) : P(mood === 'won' ? 'M36 136 Q62 150 92 134 Q84 166 62 166 Q44 162 36 136Z' : 'M38 142 Q62 134 88 142 Q80 162 62 158 Q48 162 38 142Z', '#0c1418', 3) + L('M43 143 l6 8 l7 -9 l7 9 l7 -9 l7 8 l7 -8', glow, 2.5);
    const dim = mood === 'down' ? 0.45 : 1;
    return [
      G('arm-h', P('M106 192 L160 194 L190 182 L184 206 L212 228 L160 222 L110 228Z', skin)),
      G('feet', P('M10 229 L4 214 L28 210 L30 196 L60 194 L172 204 L192 220 L184 229Z', skin), L('M30 221 L170 220', glow, 2.5)),
      G(
        'body',
        P('M98 96 L84 52 L120 78 L128 24 L150 72 L188 34 L180 86 L214 80 L196 118 L212 140 L192 156 L212 190 L178 188 L164 214 L122 200 L90 196 L80 164 L86 128Z', shell),
        F('M188 34 L180 86 L214 80 L196 118 L212 140 L192 156 L212 190 L178 188 L164 214 L122 200 Q196 180 178 110 Q170 84 150 72Z', sh2),
        P('M96 104 L84 52 L116 90Z M128 80 L128 24 L148 76Z M164 82 L188 34 L178 92Z M188 100 L214 80 L196 118Z', horn, 3),
        `<g opacity="${dim}">${L('M142 146 L156 150 L154 164 L134 170 L120 154 L124 132 L146 120 L170 130 L178 156 L162 182 L130 188 L104 170 L98 140 L112 112', glow, 5)}${P('M142 138 L150 150 L142 162 L134 150Z', glow, 2)}</g>`,
        P('M34 218 Q48 178 32 142 L86 130 Q84 188 124 212Z', skin),
        L('M50 180 q14 8 26 4 M52 194 q18 10 36 6', glow, 2),
      ),
      G(
        'head',
        drop(
          mood,
          'translate(0 9) rotate(-4 61 140)',
          L(bend[0]!, INK, 18),
          L(bend[1]!, INK, 18),
          L(bend[0]!, skin, 11),
          L(bend[1]!, skin, 11),
          P('M26 128 L22 108 L40 110 L42 90 L62 102 L80 88 L84 108 L102 108 L94 128 Q98 164 62 172 Q26 168 26 128Z', skin),
          F('M80 108 Q100 130 90 154 Q82 170 64 172 Q92 140 80 108Z', sk2),
          ...tips.map(([x, y], i) => {
            const d = i ? -1 : 1;
            return P(`M${x - 18 * d} ${y - 8} L${x - 24 * d} ${y - 36} L${x - 2 * d} ${y - 18}Z`, horn, 3) + C(x, y, 19, sk2, { stroke: INK, 'stroke-width': 4 }) + glowEye(mood, x, y, d, glow) + brow(mood, x, y - 15, d);
          }),
          mouth,
        ),
      ),
      G(
        'arm-v',
        L(mood === 'won' ? 'M90 188 Q134 184 134 134' : mood === 'down' ? 'M90 188 Q116 196 126 216' : 'M90 188 Q118 210 130 180', INK, 19),
        L(mood === 'won' ? 'M90 188 Q134 184 134 134' : mood === 'down' ? 'M90 188 Q116 196 126 216' : 'M90 188 Q118 210 130 180', skin, 12),
        posed(mood === 'won' ? 'translate(134 134)' : mood === 'down' ? 'translate(126 216) rotate(140)' : 'translate(130 180) rotate(20)', P('M-10 4 L-14 -16 L-3 -6 L2 -22 L7 -6 L18 -14 L10 6Z', horn, 3)),
      ),
      G('arm-h', ...[[14, 170, 4], [196, 40, 4], [60, 18, 3], [176, 14, 3]].map(([x, y, r]) => C(x!, y!, r!, glow, { opacity: 0.7 * dim }))),
    ].join('');
  },
  goose: (mood) => {
    const [w, w2, rim, red, bk, glow] = ['#3a3f58', '#23273b', '#9fd8ff', '#9b1f3a', '#c96a1e', '#ff4f6d'];
    const neck = mood === 'down' ? 'M108 170 Q104 110 76 108 Q56 108 56 128' : mood === 'won' ? 'M104 168 Q130 122 104 90 Q90 72 94 58' : 'M102 170 Q128 128 98 102 Q76 84 80 66';
    const [hx, hy] = mood === 'down' ? [60, 128] : mood === 'won' ? [96, 54] : [80, 62];
    const beak =
      mood === 'down'
        ? P('M60 56 L24 70 L12 90 L38 80 L66 72Z', bk) + L('M24 76 L58 64', INK, 2.5)
        : P(mood === 'won' ? 'M58 64 L18 90 L46 92 L78 78Z' : 'M60 68 L14 84 L42 90 L72 80Z', '#8f4614') +
          F('M64 68 L24 70 L24 82 L68 78Z', '#3d0f1c') +
          P('M64 48 L8 44 L2 62 L18 56 L62 68Z', bk) +
          P('M22 57 l4 9 l5 -8Z M36 61 l4 9 l5 -8Z M30 83 l4 -9 l5 8Z M46 80 l4 -9 l5 8Z', '#f4efe2', 1.5);
    const head = posed(
      `translate(${hx - 80} ${hy - 62})`,
      P('M84 36 L98 4 L104 32 L136 12 L120 42 L152 40 L120 58Z', w2),
      P('M56 56 L62 38 L84 32 L108 40 L122 56 L110 64 L126 74 L106 74 L108 86 L86 92 L62 82 L54 68Z', w),
      beak,
      glowEye(mood, 80, 56, -1, glow),
      brow(mood, 82, 42, -1, INK, 8),
      P('M70 36 L60 12 L84 32Z', '#d8cfe0', 3),
    );
    const wing =
      mood === 'won' ? 'M138 166 L142 100 L168 56 L212 26 L198 66 L214 70 L188 100 L208 112 L178 130 L192 150 L164 154 L150 186Z' : mood === 'down' ? 'M138 158 L192 160 L212 230 L192 210 L186 230 L174 204 L160 222 L154 198 L132 188Z' : 'M138 164 L150 120 L184 92 L214 82 L198 112 L214 120 L190 136 L208 154 L180 156 L190 178 L148 188Z';
    const left = mood === 'won' ? 'M82 170 L38 156 L2 108 L28 118 L18 78 L46 118 L56 96 L66 134 L94 156Z' : mood === 'down' ? 'M82 166 L48 176 L16 222 L40 210 L36 228 L58 208 L68 220 L98 184Z' : 'M82 166 L42 162 L4 134 L32 138 L12 112 L52 134 L56 116 L72 146 L96 164Z';
    const leg = (x: number) => L(`M${x} 196 L${x} 220`, INK, 14) + L(`M${x} 196 L${x} 220`, bk, 8) + P(`M${x - 4} 214 L${x - 28} 229 L${x - 10} 224 L${x - 6} 231 L${x + 4} 224 L${x + 18} 229 L${x + 5} 214Z`, bk, 3);
    return [
      G('feet', leg(94), leg(132)),
      G('arm-h', P(mood === 'down' ? 'M150 184 L204 218 L178 210 L182 228 L146 204Z' : 'M148 164 L212 168 L188 180 L210 198 L178 196 L190 216 L146 198Z', w2)),
      G('arm-h', P(left, w2), L(mood === 'won' ? 'M80 164 L28 118' : mood === 'down' ? 'M80 174 L36 214' : 'M78 162 L28 136', rim, 2.5)),
      G('body', P('M66 162 L104 146 L150 154 L174 176 L160 194 L168 204 L140 204 L130 216 L112 204 L94 216 L84 200 L68 200 L62 180Z', w), L('M128 164 l14 12 l-10 6 l16 14', rim, 3)),
      G(
        'head',
        L(neck, INK, 34),
        L(neck, w, 26),
        L(neck, rim, 2.5),
        head,
      ),
      G('body', P('M80 136 L108 146 L130 136 L136 154 L112 164 L122 190 L106 180 L104 196 L92 164 L76 156Z', red), L('M92 150 L112 154', '#ff8098', 2.5)),
      G('arm-v', P(wing, w2), L(mood === 'won' ? 'M150 162 L200 42 M160 140 L198 82' : mood === 'down' ? 'M150 176 L196 216 M162 172 L198 204' : 'M150 172 L200 96 M160 170 L198 134', rim, 2.5)),
    ].join('');
  },
  mole: (mood) => {
    const [fur, f2, rock, rk2, glow, nose, claw] = ['#2e2a38', '#1d1a26', '#4a352e', '#32231f', '#ffa63a', '#b0506a', '#cfc4b0'];
    const g = mood === 'down' ? 0.4 : 1;
    const crystal = (d: string) => P(d, '#7d4fd0', 3) ;
    const mouth =
      mood === 'down' ? L('M84 148 q17 -12 34 0', glow, 3) : P(mood === 'won' ? 'M74 136 Q101 150 128 136 Q122 166 101 166 Q80 166 74 136Z' : 'M76 140 Q101 130 126 140 L118 154 L101 150 L84 154Z', '#150c14', 3) + P('M84 139 l5 10 l5 -12Z M108 137 l5 12 l5 -10Z', '#fff4dc', 1.5);
    const claws = (x: number, y: number, rot: number) =>
      posed(`rotate(${rot} ${x} ${y})`, ...[-15, -5, 5, 15].map((dx) => P(`M${x + dx - 6} ${y - 8} Q${x + dx * 1.3 - 4} ${y - 28} ${x + dx * 1.9} ${y - 38} Q${x + dx * 1.4 + 6} ${y - 22} ${x + dx + 5} ${y - 8}Z`, claw, 2.5)), P(`M${x - 22} ${y - 8} L${x - 6} ${y - 17} L${x + 8} ${y - 12} L${x + 22} ${y - 9} L${x + 18} ${y + 14} L${x - 15} ${y + 17}Z`, f2, 4), L(`M${x - 8} ${y + 2} l8 6 l10 -8`, glow, 2.5));
    const arm = (d: string) => L(d, INK, 29) + L(d, fur, 21);
    return [
      G('body', P('M54 214 L42 184 L56 176 L40 150 L66 150 L70 130 L134 130 L140 150 L164 148 L148 176 L162 186 L148 214Z', fur), crystal('M58 162 L30 120 L68 144Z'), crystal('M146 160 L174 118 L136 142Z'), L('M84 172 l14 14 l-10 8 M122 170 l-12 16 l12 10', glow, 3)),
      G(
        'head',
        drop(
          mood,
          'translate(0 12) rotate(-6 101 135)',
          crystal('M66 62 L36 8 L90 50Z'),
          crystal('M136 62 L170 6 L112 50Z'),
          crystal('M86 56 L101 14 L116 56Z'),
          P('M50 108 L36 90 L54 86 L44 60 L72 66 L86 48 L104 58 L124 46 L134 66 L162 58 L150 86 L168 90 L154 110 L164 134 L138 142 L122 164 L82 164 L64 142 L40 134Z', fur),
          F('M134 66 L162 58 L150 86 L168 90 L154 110 L164 134 L138 142 L122 164 Q160 110 134 66Z', f2),
          P('M72 72 L101 62 L130 72 L116 82 L101 76 L86 82Z', rock, 3),
          glowEye(mood, 77, 100, 1, glow),
          glowEye(mood, 125, 100, -1, glow),
          brow(mood, 77, 86, 1, INK, 9),
          brow(mood, 125, 86, -1, INK, 9),
          P('M86 116 L101 110 L118 116 L110 132 L101 136 L92 132Z', nose, 3.5),
          L('M82 122 L48 112 M82 130 L52 138 M122 122 L154 112 M122 130 L150 138', glow, 2),
          mouth,
        ),
      ),
      G(
        'feet',
        P('M2 230 L16 206 L32 214 L44 188 L68 204 L84 190 L104 200 L124 188 L142 206 L160 186 L176 212 L190 204 L204 230Z', rock),
        F('M104 200 L124 188 L142 206 L160 186 L176 212 L190 204 L204 230 L104 230Z', rk2),
        `<g opacity="${g}">${L('M38 228 L48 212 L44 204 M92 228 L100 214 L112 210 L108 202 M158 228 L152 214 L164 204', glow, 3.5)}</g>`,
      ),
      G('arm-h', mood === 'won' ? arm('M62 172 Q32 164 32 132') + claws(32, 120, -16) : mood === 'down' ? arm('M62 176 Q38 184 38 200') + claws(40, 195, 195) : arm('M62 170 Q34 192 46 190') + claws(42, 180, -24)),
      G('arm-v', mood === 'won' ? arm('M140 172 Q170 164 170 132') + claws(170, 120, 16) : mood === 'down' ? arm('M140 176 Q164 184 164 200') + claws(162, 195, 165) : arm('M140 170 Q168 192 156 190') + claws(160, 180, 24)),
    ].join('');
  },
  sheep: (mood) => {
    const [wool, w2, face, horn, h2, glow] = ['#4a4266', '#2e2945', '#17121f', '#c9b894', '#8d7a5c', '#7fe0ff'];
    const g = mood === 'down' ? 0.35 : 1;
    const mouth =
      mood === 'won' ? P('M80 128 Q101 138 122 128 Q116 150 101 150 Q86 150 80 128Z', '#3b5b7a', 3) + L('M86 133 l6 6 l5 -5 l4 5 l5 -5 l5 5 l5 -7', '#eaf8ff', 2) : mood === 'down' ? L('M88 131 q13 -9 26 0', glow, 3) : L('M84 132 L92 127 L101 134 L110 127 L118 132', glow, 3);
    const ram = (side: 1 | -1) =>
      posed(
        side > 0 ? '' : 'translate(202 0) scale(-1 1)',
        P('M116 56 Q150 16 186 38 Q214 62 204 100 Q194 134 164 130 Q144 124 148 104 Q154 92 166 100 Q162 112 174 112 Q188 108 186 86 Q182 64 160 62 Q142 64 134 80Z', horn),
        L('M148 42 l-6 18 M178 36 l-12 24 M202 68 l-24 8 M198 108 l-18 -8', h2, 4),
      );
    const leg = (x: number) => P(`M${x - 8} 196 L${x + 8} 196 L${x + 6} 218 L${x - 6} 218Z`, face) + P(`M${x - 15} 230 L${x - 8} 212 L${x} 222 L${x + 8} 212 L${x + 15} 230Z`, '#5b5478', 3);
    const wisp = (x: number, y: number) => P(`M${x} ${y - 10} L${x + 16} ${y - 6} L${x + 24} ${y + 14} L${x + 12} ${y + 8} L${x + 8} ${y + 26} L${x - 2} ${y + 10} L${x - 16} ${y + 16} L${x - 10} ${y}Z`, '#bfeaff', 2.5, '#4a8fb8');
    const arm = (d: string, x: number, y: number) => L(d, INK, 22) + L(d, face, 15) + P(jag(x, y, 15, 15, 5, 0.6), w2, 3);
    const bolt = (d: string) => `<g opacity="${g}">${L(d, glow, 3)}</g>`;
    return [
      G('feet', leg(78), leg(126)),
      G('body', P(jag(101, 174, 76, 52, 11, 0.74), w2), P(jag(101, 170, 56, 40, 10, 0.82, 0.3), wool, 3), bolt('M62 168 l18 8 l-8 8 l16 14 M140 164 l-16 12 l10 6 l-14 18')),
      G(
        'head',
        drop(
          mood,
          'translate(6 12) rotate(-7 101 135)',
          ram(1),
          ram(-1),
          P('M62 74 L140 74 L148 112 L126 148 L101 158 L76 148 L54 112Z', face),
          P('M92 112 L110 112 L101 122Z', '#5d4a74', 2.5),
          glowEye(mood, 81, 100, 1, glow),
          glowEye(mood, 121, 100, -1, glow),
          brow(mood, 81, 86, 1, wool, 8),
          brow(mood, 121, 86, -1, wool, 8),
          mouth,
          P('M50 78 L54 54 L38 40 L68 42 L66 14 L88 34 L101 4 L114 34 L138 16 L136 42 L166 40 L146 58 L154 82 L132 74 L122 86 L112 68 L98 82 L88 66 L70 84Z', wool),
          bolt('M96 26 l10 14 l-10 6 l8 14'),
        ),
      ),
      G('body', P('M58 138 L101 158 L144 138 L156 156 L130 164 L101 180 L72 166 L48 158Z', '#28587a'), P('M72 162 L52 208 L66 198 L66 214 L76 200 L84 210 L96 170Z', '#1d3f5c'), L('M62 150 L101 168 L140 150', glow, 2.5)),
      G('arm-h', mood === 'won' ? arm('M58 170 Q28 166 26 138', 26, 134) : arm('M60 172 Q34 186 32 204', 32, 204)),
      G('arm-v', mood === 'won' ? wisp(170, 100) + arm('M144 170 Q174 166 172 136', 172, 132) : mood === 'down' ? arm('M144 172 Q168 188 160 204', 160, 206) + wisp(186, 204) : arm('M144 172 Q166 190 174 168', 174, 164) + wisp(176, 140)),
    ].join('');
  },
  peacock: (mood) => {
    const [blue, b2, plume, p2, glow, gold, horn] = ['#1f2f6e', '#121c45', '#143f4a', '#3a1c55', '#3dffd0', '#ffb52e', '#c9b9e0'];
    const degs = mood === 'down' ? [8, 29, 50, 130, 151, 172] : mood === 'won' ? [160, 188, 215, 242, 270, 298, 325, 352, 20] : [176, 200, 223, 247, 270, 293, 317, 340, 4];
    const len = mood === 'down' ? 76 : mood === 'won' ? 98 : 92;
    const g = mood === 'down' ? 0.35 : 1;
    const feather = (deg: number, i: number) => {
      const s = mood === 'down' ? 0.75 : 1;
      const x = 101 + len;
      return posed(
        `rotate(${deg} 101 150)`,
        P(`M101 150 L${x - 46} ${150 - 9 * s} L${x - 38} ${150 - 20 * s} L${x - 18} ${150 - 14 * s} L${x + 16 * s} 150 L${x - 18} ${150 + 14 * s} L${x - 38} ${150 + 20 * s} L${x - 46} ${150 + 9 * s}Z`, i % 2 ? p2 : plume, 3.5),
        `<g opacity="${g}">${P(`M${x - 28} 150 Q${x - 12} ${150 - 16 * s} ${x + 3} 150 Q${x - 12} ${150 + 16 * s} ${x - 28} 150Z`, gold, 2)}${E(x - 12, 150, 3 * s, 8 * s, INK)}${L(`M132 150 L${x - 32} 150`, glow, 2.5)}</g>`,
      );
    };
    const beak =
      mood === 'won' ? P('M86 90 L116 90 L101 104Z', '#b98a5c', 3) + P('M91 102 L111 102 L101 120Z', '#2b0f2e', 3) : mood === 'down' ? P('M90 94 L112 94 L101 120Z', '#b98a5c', 3) : P('M86 90 L116 90 L108 108 L101 122 L94 108Z', '#b98a5c', 3) + L('M90 99 L101 107 L112 99', INK, 2.5);
    const crest = [
      P('M80 58 Q56 44 50 10 Q70 34 90 44Z M122 58 Q146 44 152 10 Q132 34 112 44Z', horn, 3),
      P('M86 50 L80 18 L94 32 L101 -2 L108 32 L122 18 L116 50Z', p2),
      `<g opacity="${g}">${C(101, 30, 4.5, glow)}${C(82, 18, 3.5, glow)}${C(120, 18, 3.5, glow)}</g>`,
    ];
    const wing = (side: 1 | -1, up: boolean) =>
      posed(
        side > 0 ? '' : 'translate(202 0) scale(-1 1)',
        P(up ? 'M130 150 L158 128 L172 90 L208 68 L194 98 L212 104 L188 120 L204 138 L176 142 L184 164 L134 186Z' : 'M128 146 L166 152 L184 222 L168 200 L164 220 L152 196 L144 210 L126 192Z', b2),
        `<g opacity="${g}">${L(up ? 'M140 156 L194 82 M146 162 L188 134' : 'M140 156 L176 206 M136 170 L154 196', glow, 2.5)}</g>`,
      );
    const leg = (x: number) => L(`M${x} 200 L${x} 222 M${x - 14} 229 L${x} 218 L${x + 14} 229`, INK, 11) + L(`M${x} 200 L${x} 222 M${x - 14} 229 L${x} 218 L${x + 14} 229`, horn, 5);
    return [
      G('arm-h', ...degs.map(feather)),
      G('feet', leg(86), leg(118)),
      G('body', P('M66 146 L101 132 L136 146 L140 184 L126 194 L130 210 L112 202 L101 214 L90 202 L72 210 L76 194 L62 184Z', blue), L('M82 164 l19 12 l19 -12 M86 184 l15 10 l15 -10', glow, 3)),
      G('arm-h', wing(-1, mood === 'won')),
      G(
        'head',
        drop(
          mood,
          'translate(0 14) rotate(-10 101 140)',
          L('M101 148 Q94 122 101 94', INK, 32),
          L('M101 148 Q94 122 101 94', blue, 24),
          drop(mood, 'translate(-8 8) rotate(-18 101 52)', ...crest),
          P('M62 66 L80 48 L101 42 L122 48 L140 66 L130 74 L138 90 L118 98 L101 112 L84 98 L64 90 L72 74Z', blue),
          F('M122 48 L140 66 L130 74 L138 90 L118 98 L101 112 Q132 82 122 48Z', b2),
          glowEye(mood, 83, 76, 1, glow),
          glowEye(mood, 119, 76, -1, glow),
          brow(mood, 83, 62, 1, INK, 8),
          brow(mood, 119, 62, -1, INK, 8),
          beak,
        ),
      ),
      G('arm-v', wing(1, mood !== 'down')),
    ].join('');
  },
};
