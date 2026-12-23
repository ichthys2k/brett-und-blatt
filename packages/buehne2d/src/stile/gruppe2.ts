/** Frosch, Ziege, Dachs, Eichhörnchen und Uhu in den Stilen „kantig“ und „wild“. */
import type { Mood } from '../types';
import { brows, C, E, F, G, glowEye, INK, L, P, posed, sharpEye, type FigureSet } from './kit';

const slump = (mood: Mood, ...parts: string[]) => (mood === 'down' ? posed('translate(0 11) rotate(7 101 130)', ...parts) : parts.join(''));
const pick = <T>(mood: Mood, normal: T, won: T, down: T): T => (mood === 'won' ? won : mood === 'down' ? down : normal);
/** Arm mit dunklem Umriss. */
const limb = (d: string, color: string, w = 13) => L(d, INK, w + 7) + L(d, color, w);

export const KANTIG: FigureSet = {
  frog: (mood) => {
    const [g, g2, belly, thr, hood, hood2] = ['#4f8f35', '#336624', '#c9d67a', '#e8bb2e', '#3a3550', '#26223a'];
    const mouth = pick(
      mood,
      L('M62 134 Q92 146 122 138 L144 122', INK, 5) + L('M140 118 l9 8', INK, 3.5),
      P('M54 126 Q101 140 150 120 Q136 164 102 164 Q68 162 54 126Z', '#5a2030', 3.5) + F('M82 154 Q102 142 124 154 Q104 166 82 154Z', '#e8707a') + F('M66 133 Q101 142 136 130 L132 138 Q101 148 72 140Z', '#fff'),
      L('M64 144 Q101 124 140 144', INK, 5),
    );
    const pad = [
      P('M100 60 L150 44 L140 56 L164 62 L128 68 L100 74 L66 70 L40 58 L60 52 L56 38 L82 44 L94 30 L112 42 L138 32 L132 46Z', '#2c7a4c', 3.5),
      L('M100 60 L64 54 M100 60 L96 40 M100 60 L130 48', '#86cfa0', 2.5),
      P('M66 38 L72 24 L78 34 L90 26 L88 40 L98 46 L82 50 L68 48Z', '#e8649a', 2.5),
      C(80, 40, 5, '#ffd84a'),
    ];
    const hand = (x: number, y: number) => P(`M${x - 12} ${y - 2} L${x - 8} ${y + 10} L${x - 2} ${y + 3} L${x + 2} ${y + 13} L${x + 6} ${y + 3} L${x + 13} ${y + 9} L${x + 11} ${y - 4} L${x} ${y - 9}Z`, g, 3);
    return [
      G('feet', P('M76 204 L40 214 L18 232 L42 228 L48 236 L62 228 L76 232 L92 214Z', g2), P('M126 204 L162 214 L184 232 L160 228 L154 236 L140 228 L126 232 L110 214Z', g2)),
      G(
        'body',
        P('M64 154 Q101 140 138 154 L150 214 L124 208 L101 218 L78 208 L52 214Z', hood),
        F('M118 156 Q142 176 148 212 L128 206 Q134 180 118 156Z', hood2),
        P('M82 188 L120 188 L126 204 L76 204Z', hood2, 3),
        L('M90 164 l-3 22 M112 164 l3 18', '#e9e4f5', 3),
      ),
      G('arm-h', ...pick(mood, [limb('M68 164 Q42 184 66 202', hood), hand(70, 204)], [limb('M68 164 Q32 154 30 122', hood), hand(30, 114)], [limb('M68 168 Q52 194 56 214', hood), hand(56, 216)])),
      G(
        'head',
        slump(
          mood,
          P('M32 128 Q30 104 48 96 Q46 68 72 66 Q96 68 98 92 L104 92 Q108 68 132 66 Q158 68 154 96 Q174 106 170 130 Q156 162 101 164 Q44 162 32 128Z', g),
          F('M146 98 Q170 108 166 132 Q154 158 106 162 Q152 140 146 98Z', g2),
          P('M70 152 Q101 164 134 150 Q124 174 101 174 Q80 174 70 152Z', thr, 3),
          sharpEye(mood, 72, 93, 1, '#e0831f'),
          sharpEye(mood, 130, 93, -1, '#e0831f'),
          brows(mood, 76, 50, 152, 20),
          C(94, 112, 2.5, INK),
          C(109, 112, 2.5, INK),
          mouth,
          C(42, 136, 6, 'none', { stroke: '#f0c63c', 'stroke-width': 3 }),
          pick(mood, pad.join(''), pad.join(''), posed('translate(12 4) rotate(17 101 56)', ...pad)),
        ),
        L('M62 156 Q101 196 140 156', '#22222c', 7),
        P('M48 146 L66 142 L74 166 L56 172Z', '#d94f3d', 3.5),
        P('M154 146 L136 142 L128 166 L146 172Z', '#d94f3d', 3.5),
      ),
      G('arm-v', ...pick(mood, [limb('M134 164 Q162 188 136 200', hood), hand(132, 202)], [limb('M134 164 Q172 152 172 122', hood), hand(172, 114)], [limb('M134 168 Q150 194 146 214', hood), hand(146, 216)])),
    ].join('');
  },
  goat: (mood) => {
    const [w, sh, horn, jk, jk2] = ['#e9e5dc', '#bfb8ab', '#a97c46', '#2f2b38', '#1f1b27'];
    const hornPath = P('M88 62 L76 34 L58 20 L36 24 L22 44 L26 72 L36 60 L38 46 L50 38 L62 44 L72 68Z', horn) + L('M72 40 l-10 10 M54 26 l-3 17 M32 36 l12 10', '#6e4c26', 3.5);
    const mouth = pick(
      mood,
      L('M82 148 Q98 152 118 140', INK, 4),
      P('M76 140 Q100 150 124 134 Q120 164 98 164 Q80 162 76 140Z', '#5a2030', 3) + F('M82 144 Q100 150 118 140 L116 147 Q100 154 84 150Z', '#fff'),
      L('M84 152 Q100 142 118 152', INK, 4),
    );
    const daisy = [
      L('M86 148 Q62 156 44 142', '#4f8a3a', 4),
      P('M40 126 L45 135 L56 132 L49 141 L57 148 L46 148 L44 158 L38 149 L28 154 L31 144 L22 138 L33 137 L32 127Z', '#f4f1ea', 2.5),
      C(39, 141, 5, '#f2b632'),
    ];
    const droop = pick(mood, -6, -26, 34);
    const ear = (x: number, side: 1 | -1) =>
      posed(`rotate(${side * droop} ${x} 96)`, P(`M${x} 88 L${x + side * 26} 86 L${x + side * 44} 96 L${x + side * 24} 106 L${x} 104Z`, w), F(`M${x + side * 8} 94 L${x + side * 32} 96 L${x + side * 20} 101Z`, '#d99f90'));
    const hoof = (x: number, y: number) => P(`M${x - 10} ${y - 8} L${x + 10} ${y - 8} L${x + 12} ${y + 8} L${x + 2} ${y + 5} L${x} ${y - 1} L${x - 2} ${y + 5} L${x - 12} ${y + 8}Z`, '#453731', 3);
    return [
      G('feet', limb('M82 196 L80 218', w, 15), limb('M122 196 L126 218', w, 15), hoof(78, 222), hoof(128, 222)),
      G(
        'body',
        P('M66 138 Q101 124 138 138 L148 200 L128 194 L116 208 L101 196 L88 208 L76 194 L56 200Z', jk),
        P('M84 138 L101 198 L120 138Z', '#b5334a', 3),
        P('M78 134 L94 180 L72 164 L80 158 L64 144Z', jk2, 3),
        P('M124 134 L108 180 L130 164 L122 158 L140 144Z', jk2, 3),
        L('M62 176 l14 4 M140 176 l-14 4', '#cfd6e6', 3),
        C(70, 160, 3.5, '#cfd6e6'),
      ),
      G('arm-h', ...pick(mood, [limb('M68 148 Q42 168 66 190', jk, 15), hoof(68, 194)], [limb('M68 148 Q30 138 32 106', jk, 15), hoof(32, 98)], [limb('M68 152 Q52 180 56 206', jk, 15), hoof(56, 210)])),
      G(
        'head',
        slump(
          mood,
          hornPath,
          posed('translate(202 0) scale(-1 1)', hornPath),
          ear(68, -1),
          ear(134, 1),
          P('M64 70 Q101 48 138 70 L134 112 L122 148 L108 160 L94 160 L80 148 L68 112Z', w),
          F('M120 62 Q138 70 138 70 L134 112 L122 148 L108 158 Q132 116 120 62Z', sh),
          P('M80 122 Q101 114 122 122 L118 150 L101 156 L84 150Z', '#dfd3c6', 3),
          P('M90 160 L94 188 L102 174 L108 190 L112 160Z', sh, 3),
          P('M74 66 L84 40 L94 58 L106 34 L110 58 L130 46 L124 72 L110 66 L96 74 L88 66Z', w, 3.5),
          sharpEye(mood, 83, 92, 1, '#c98a1e'),
          sharpEye(mood, 119, 92, -1, '#c98a1e'),
          mood === 'normal' ? L('M66 76 L93 87', INK, 7) + L('M109 76 Q124 66 138 76', INK, 7) : brows(mood, 77, 66, 138),
          L('M90 124 l4 6 M112 124 l-4 6', INK, 4),
          mouth,
          mood === 'down' ? '' : daisy.join(''),
        ),
        C(mood === 'down' ? 44 : 36, pick(mood, 108, 96, 130), 5.5, 'none', { stroke: '#f0c63c', 'stroke-width': 3 }),
      ),
      G('arm-v', ...pick(mood, [limb('M134 148 Q166 172 130 180', jk, 15), hoof(122, 180)], [limb('M134 148 Q174 140 170 106', jk, 15), hoof(170, 98)], [limb('M134 152 Q152 180 146 206', jk, 15), hoof(146, 210)])),
      mood === 'down' ? posed('translate(6 80)', ...daisy) : '',
    ].join('');
  },
  badger: (mood) => {
    const [gr, blk, wh, robe, robe2, stripe] = ['#66636f', '#2b2733', '#ece8e0', '#6d2f57', '#4c1f3d', '#e0b35a'];
    const mouth = pick(
      mood,
      L('M88 142 Q102 146 120 134', INK, 4) + P('M112 139 l3 8 l4 -11Z', '#fff', 2),
      P('M80 134 Q101 142 124 130 Q120 156 102 156 Q86 154 80 134Z', '#5a2030', 3) + F('M86 138 Q101 144 118 135 L116 141 Q101 148 88 144Z', '#fff'),
      E(101, 142, 9, 11, '#5a2030', { stroke: INK, 'stroke-width': 3 }),
    );
    const cup = [
      P('M146 158 L188 158 L182 194 L154 194Z', '#2f5d63', 3.5),
      L('M186 166 L198 170 L192 184 L182 182', '#2f5d63', 6),
      P('M160 168 L172 168 L166 176 L174 176 L160 190 L164 180 L157 180Z', stripe, 2),
      mood === 'down' ? '' : L('M160 148 l-6 -10 l10 -10 l-4 -12 M178 148 l6 -9 l-8 -9 l5 -8', '#e9e4f5', 3.5),
    ];
    const paw = (x: number, y: number) => C(x, y, 11, blk, { stroke: INK, 'stroke-width': 3 }) + L(`M${x - 6} ${y + 8} l-2 6 M${x} ${y + 10} v6 M${x + 6} ${y + 8} l2 6`, wh, 2.5);
    return [
      G('feet', P('M62 228 L66 214 L92 214 L96 228Z', '#3f6485'), P('M108 228 L112 214 L138 214 L144 228Z', '#3f6485')),
      G(
        'body',
        P('M68 132 L134 132 L156 216 L132 210 L116 222 L101 212 L86 222 L70 210 L46 216Z', robe),
        F('M116 134 L134 134 L154 214 L134 208Z', robe2),
        L('M66 172 L60 210 M82 190 L80 214 M122 190 L124 214 M138 172 L144 210', stripe, 5),
        P('M82 132 L101 180 L122 132Z', gr, 3),
        P('M72 134 L84 130 L106 182 L94 186Z', '#9c527e', 3),
        P('M132 134 L118 130 L98 182 L110 186Z', '#9c527e', 3),
        L('M56 190 Q101 204 148 190', stripe, 8),
        L('M96 198 l-9 22 M106 198 l8 18', stripe, 6),
      ),
      G('arm-h', ...pick(mood, [limb('M68 144 Q40 170 54 192', robe, 19), paw(56, 196)], [limb('M68 144 Q30 136 30 104', robe, 19), paw(30, 98)], [limb('M68 150 Q48 180 50 206', robe, 19), paw(50, 210)])),
      G(
        'head',
        slump(
          mood,
          P('M62 76 L40 60 L46 42 L64 40 L76 56Z', blk),
          P('M140 76 L162 60 L156 42 L138 40 L126 56Z', blk),
          F('M50 50 l12 -2 l4 10Z M152 50 l-12 -2 l-4 10Z', wh),
          P('M60 66 Q101 36 142 66 L158 102 L144 108 L154 120 L132 124 L118 150 L101 156 L84 150 L70 124 L48 120 L58 108 L44 102Z', wh),
          P('M72 56 L92 62 L96 90 L90 118 L70 116 L54 102 L58 74Z', blk, 3),
          P('M130 56 L110 62 L106 90 L112 118 L132 116 L148 102 L144 74Z', blk, 3),
          P('M74 54 L62 20 L84 38 L92 8 L104 36 L128 14 L122 40 L148 30 L130 58 L112 50 L98 58Z', gr),
          sharpEye(mood, 77, 93, 1, '#8fb83a'),
          sharpEye(mood, 125, 93, -1, '#8fb83a'),
          mood === 'normal' ? L('M62 82 L92 87 M140 80 L110 87', gr, 6) : brows(mood, 79, 62, 140, 16, gr, 6),
          P('M89 108 L113 108 L106 122 L96 122Z', INK, 3),
          L('M101 122 v8', INK, 3),
          mouth,
          mood === 'down' ? L('M66 108 q10 6 20 0 M116 108 q10 6 20 0', '#8d86a0', 3) : '',
        ),
      ),
      G(
        'arm-v',
        pick(mood, cup.join(''), posed('translate(2 -62) rotate(-14 168 176)', ...cup), posed('translate(-6 26) rotate(28 168 176)', ...cup) + P('M188 196 q8 12 0 16 q-8 -4 0 -16Z', '#c98b4b', 2)),
        ...pick(mood, [limb('M134 144 Q146 182 150 180', robe, 19), paw(152, 180)], [limb('M134 144 Q166 152 164 122', robe, 19), paw(164, 118)], [limb('M134 150 Q146 188 148 206', robe, 19), paw(150, 208)]),
      ),
    ].join('');
  },
  squirrel: (mood) => {
    const [r, r2, li, hd, hd2] = ['#b0501f', '#7c3213', '#efbd85', '#2f5d63', '#20444a'];
    const tail =
      mood === 'down'
        ? P('M106 206 L150 190 L144 178 L178 180 L174 166 L206 190 L196 196 L208 214 L188 214 L190 232 L166 222 L156 236 L144 222 L112 224Z', r2) + L('M128 212 L170 200 L190 208', li, 9)
        : P('M112 214 L164 214 L158 200 L198 196 L182 180 L212 160 L186 152 L206 122 L178 122 L188 98 L164 92 L186 78 L212 76 L196 62 L210 40 L186 42 L182 14 L162 30 L144 6 L136 32 L112 24 L124 52 L110 68 L130 80 L122 102 L146 108 L152 142 L118 180Z', r2) +
          L('M140 198 L174 182 L176 144 L162 110 L144 78 L150 50 L174 38', li, 11);
    const mouth = pick(
      mood,
      L('M80 134 Q94 138 108 128', INK, 4) + P('M92 137 h10 l-1 9 h-8Z', '#fff', 2),
      P('M72 128 Q92 136 114 124 Q108 150 92 150 Q78 148 72 128Z', '#5a2030', 3) + P('M84 132 h8 v9 h-7Z M93 132 h8 l-1 9 h-7Z', '#fff', 1.5),
      L('M80 138 Q92 128 106 138', INK, 4) + P('M89 134 h8 v7 h-8Z', '#fff', 1.5),
    );
    const nut = (x: number, y: number) => P(`M${x - 20} ${y - 6} L${x + 20} ${y - 6} Q${x + 22} ${y + 18} ${x} ${y + 24} Q${x - 22} ${y + 18} ${x - 20} ${y - 6}Z`, '#b7793a', 3.5) + P(`M${x - 24} ${y - 5} Q${x} ${y - 34} ${x + 24} ${y - 5} L${x + 12} ${y} L${x} ${y - 6} L${x - 12} ${y}Z`, '#5f3e1c', 3.5) + L(`M${x} ${y - 20} l5 -10`, '#5f3e1c', 5);
    const paw = (x: number, y: number) => C(x, y, 9.5, r2, { stroke: INK, 'stroke-width': 3 });
    const tuft = (d: string) => P(d, r);
    return [
      G('arm-h', tail),
      G('feet', P('M52 230 L58 216 L88 214 L94 230Z', '#e9e4dc'), P('M104 230 L108 214 L136 216 L144 230Z', '#e9e4dc'), L('M56 226 H90 M107 226 H140', '#d94f3d', 4)),
      G(
        'body',
        P('M64 140 Q94 130 124 140 L136 212 L116 206 L94 218 L72 206 L52 212Z', hd),
        F('M110 142 L124 142 L134 210 L118 204Z', hd2),
        P('M72 180 L114 180 L122 200 L64 200Z', hd2, 3),
        L('M84 154 l-3 22 M104 154 l3 20', '#f2e6d8', 3),
      ),
      G('arm-h', ...pick(mood, [limb('M64 156 Q42 184 70 186', hd, 14), paw(74, 186)], [limb('M64 154 Q28 144 30 112', hd, 14), paw(30, 106)], [limb('M64 160 Q46 188 50 210', hd, 14), paw(50, 212)])),
      G(
        'head',
        slump(
          mood,
          posed(mood === 'down' ? 'rotate(-34 66 74)' : 'rotate(0)', tuft('M50 84 L54 40 L48 16 L62 32 L68 10 L72 34 L86 70Z'), F('M60 70 L62 46 L74 68Z', li)),
          posed(mood === 'down' ? 'rotate(34 118 74)' : 'rotate(0)', tuft('M134 84 L130 40 L136 16 L122 32 L116 10 L112 34 L98 70Z'), F('M124 70 L122 46 L110 68Z', li)),
          P('M56 80 Q92 52 128 80 L136 106 L152 118 L138 122 L148 136 L126 136 L112 150 L92 154 L72 150 L58 136 L36 136 L46 122 L32 118 L48 106Z', r),
          P('M56 116 L76 108 L92 120 L108 108 L128 116 L132 132 L110 146 L92 150 L74 146 L52 132Z', li, 3),
          P('M76 60 L84 42 L90 56 L102 38 L104 58 L118 52 L108 68 L94 62Z', r2, 3),
          sharpEye(mood, 76, 96, 1, '#2f8a5a'),
          sharpEye(mood, 110, 96, -1, '#2f8a5a'),
          mood === 'normal' ? L('M60 80 L86 92 M126 78 L100 92', INK, 6.5) : brows(mood, 81, 60, 126, 0, INK, 6.5),
          P('M85 112 L101 112 L93 122Z', INK, 2.5),
          mouth,
          P('M42 126 l14 -5 l3 8 l-14 5Z', '#f2d9c0', 2),
          C(130, 76, 5.5, 'none', { stroke: '#cfd6e6', 'stroke-width': 3 }),
        ),
        P('M60 142 Q92 166 126 142 L122 158 L92 172 L64 158Z', hd2, 3.5),
      ),
      G(
        'arm-v',
        pick(mood, nut(120, 182), nut(160, 92), nut(150, 212)),
        ...pick(mood, [limb('M124 156 Q152 188 130 194', hd, 14), paw(126, 196)], [limb('M124 154 Q160 146 160 122', hd, 14), paw(160, 117)], [limb('M124 160 Q142 180 134 198', hd, 14), paw(132, 200)]),
      ),
    ].join('');
  },
  owl: (mood) => {
    const [br, br2, li, gold, jk, beakC] = ['#6b5a4d', '#443830', '#d9c9ac', '#d9a62e', '#2b2a45', '#e09a2a'];
    const beak = pick(
      mood,
      P('M87 108 L115 108 L108 122 L98 134 L100 120Z', beakC, 3),
      P('M87 106 L115 106 L101 118Z', beakC, 3) + P('M89 118 Q101 148 113 118 L101 124Z', '#5a2030', 3) + P('M93 132 L109 132 L101 142Z', '#b9761a', 2.5),
      P('M89 112 L113 112 L101 130Z', beakC, 3),
    );
    const glasses = [C(77, 94, 21, 'none', { stroke: gold, 'stroke-width': 4.5 }), C(125, 94, 21, 'none', { stroke: gold, 'stroke-width': 4.5 }), L('M97 90 Q101 86 105 90 M56 92 L38 82 M146 92 L164 82', gold, 4.5), L('M64 82 l8 -5 M112 82 l8 -5', '#fff', 2.5)];
    const book = [
      P('M132 150 L182 156 L176 214 L126 208Z', '#8e2f2a'),
      P('M178 160 L188 162 L182 214 L176 212Z', '#f4ecd8', 2.5),
      P('M146 170 L156 171 L153 182 L162 183 L144 200 L148 188 L140 187Z', gold, 2),
    ];
    const claw = (x: number) => L(`M${x - 15} 229 L${x} 214 L${x + 15} 229 M${x} 214 L${x} 231`, beakC, 8);
    return [
      G('feet', claw(78), claw(124)),
      G(
        'body',
        P('M54 130 Q101 112 148 130 L160 176 L146 208 L124 220 L101 214 L78 220 L56 208 L42 176Z', br),
        P('M72 136 L130 136 L126 196 L101 212 L76 196Z', li, 3),
        L('M86 156 l7 7 l7 -7 M106 156 l7 7 l7 -7 M96 176 l7 7 l7 -7', br, 4),
        P('M54 134 L82 140 L84 212 L56 206 L44 174Z', jk, 3.5),
        P('M148 134 L120 140 L118 212 L146 206 L158 174Z', jk, 3.5),
        P('M60 126 L84 140 L74 166 L66 150 L54 148Z', '#4d4a78', 3),
        P('M142 126 L118 140 L128 166 L136 150 L148 148Z', '#4d4a78', 3),
      ),
      G('arm-h', P(pick(mood, 'M54 136 L26 158 L20 188 L32 184 L28 208 L44 198 L46 214 L68 176Z', 'M56 142 L14 120 L2 72 L18 86 L14 60 L34 84 L38 66 L66 118Z', 'M54 140 L30 176 L30 228 L40 214 L46 232 L54 210 L64 216 L66 172Z'), br2)),
      G(
        'head',
        slump(
          mood,
          P(mood === 'down' ? 'M62 62 L6 62 L26 74 L14 84 L46 92Z' : 'M54 82 L22 8 L48 30 L46 12 L68 36 L92 54Z', br2),
          P(mood === 'down' ? 'M140 62 L196 62 L176 74 L188 84 L156 92Z' : 'M148 82 L180 8 L154 30 L156 12 L134 36 L110 54Z', br2),
          P('M40 92 Q44 46 101 42 Q158 46 162 92 L152 104 L158 116 L136 126 L101 146 L66 126 L44 116 L50 104Z', br),
          P('M48 90 L66 68 L101 90 L136 68 L154 90 L144 116 L120 122 L101 108 L82 122 L58 116Z', li, 3),
          sharpEye(mood, 77, 95, 1, '#e07b1c'),
          sharpEye(mood, 125, 95, -1, '#e07b1c'),
          mood === 'down' ? posed('translate(0 13) rotate(7 101 94)', ...glasses) : glasses.join(''),
          brows(mood, 70, 54, 148, 14, br2, 9),
          beak,
          L('M88 52 l6 14 M101 48 v14 M114 52 l-6 14', br2, 4),
        ),
      ),
      G(
        'arm-v',
        pick(mood, posed('translate(-10 0)', ...book), posed('translate(2 -8) rotate(-8 156 180)', ...book), posed('translate(2 16) rotate(26 156 190)', ...book)),
        P(pick(mood, 'M148 134 L178 156 L190 194 L174 188 L176 208 L160 190 L130 196 L138 182 L154 176 L134 140Z', 'M146 142 L188 120 L200 68 L184 84 L186 56 L168 82 L164 64 L136 118Z', 'M148 140 L174 176 L178 230 L166 214 L160 232 L150 208 L138 210 L138 170Z'), br2),
      ),
    ].join('');
  },
};

export const WILD: FigureSet = {
  frog: (mood) => {
    const [g, g2, belly, glow] = ['#1f4a3c', '#112c26', '#6b7a2e', '#c6ff3a'];
    const dim = mood === 'down' ? 0.4 : 0.95;
    const dot = (x: number, y: number, r: number) => C(x, y, r * 1.8, glow, { opacity: dim * 0.22 }) + C(x, y, r, glow, { opacity: dim });
    const mouth = pick(
      mood,
      P('M44 130 Q101 150 158 126 Q136 160 101 158 Q68 158 44 130Z', '#0b1512', 3.5) + P('M62 137 l6 14 l7 -10Z M128 141 l8 9 l5 -16Z', '#e9ffd0', 2),
      P('M42 122 Q101 138 160 118 Q150 176 101 178 Q54 176 42 122Z', '#0b1512', 3.5) + F('M72 164 Q101 146 132 162 Q102 182 72 164Z', '#b8e23a') + P('M58 128 l6 14 l7 -11Z M94 133 l7 13 l7 -13Z M134 128 l6 13 l8 -18Z', '#e9ffd0', 2),
      L('M56 150 L74 138 L90 142 L101 136 L114 142 L130 138 L146 150', INK, 5),
    );
    const pad = [
      P('M100 58 L162 36 L144 54 L172 66 L134 66 L120 76 L104 62 L86 76 L70 64 L32 70 L56 54 L36 36 L76 46 L88 20 L104 42 L132 18 L124 46Z', '#0f3a2c', 3.5),
      L('M100 58 L54 50 M100 58 L90 34 M100 58 L136 34', glow, 2),
      P('M68 36 L60 14 L76 26 L82 6 L88 28 L102 22 L92 42 L78 46Z', '#7b2a8c', 3),
      dot(80, 32, 5),
    ];
    const claw = (x: number, y: number) => P(`M${x - 13} ${y - 6} L${x - 16} ${y + 16} L${x - 5} ${y + 5} L${x} ${y + 19} L${x + 5} ${y + 5} L${x + 16} ${y + 16} L${x + 13} ${y - 6} L${x} ${y - 11}Z`, g, 3) + dot(x, y - 1, 3);
    return [
      G('feet', P('M76 196 L30 190 L44 210 L10 232 L38 226 L44 238 L60 226 L74 236 L94 210Z', g2), P('M126 196 L172 190 L158 210 L192 232 L164 226 L158 238 L142 226 L128 236 L108 210Z', g2)),
      G(
        'body',
        P('M62 144 Q101 130 140 144 L156 188 L140 214 L101 222 L62 214 L46 188Z', g),
        P('M76 164 Q101 156 126 164 L132 200 L101 214 L70 200Z', belly, 3),
        L('M78 180 Q101 188 124 180 M80 196 Q101 204 122 196', g2, 3.5),
        dot(58, 184, 4),
        dot(146, 178, 5),
        dot(138, 200, 3),
      ),
      G('arm-h', ...pick(mood, [limb('M66 160 Q34 180 46 206', g), claw(46, 210)], [limb('M66 158 Q24 148 22 112', g), claw(22, 106)], [limb('M66 166 Q42 190 42 212', g), claw(42, 214)])),
      G(
        'head',
        slump(
          mood,
          P('M52 90 L12 62 L40 100 L8 108 L36 118Z', g2),
          P('M150 90 L190 62 L162 100 L194 108 L166 118Z', g2),
          P('M26 126 Q22 100 44 92 Q42 62 72 60 Q96 62 98 88 L106 88 Q110 62 132 60 Q164 62 160 92 Q182 102 176 128 Q160 172 101 174 Q40 172 26 126Z', g),
          F('M152 94 Q176 106 172 130 Q158 166 110 172 Q158 146 152 94Z', g2),
          glowEye(mood, 72, 90, 1, '#ffb02e'),
          glowEye(mood, 130, 90, -1, '#ffb02e'),
          brows(mood, 75, 46, 156, 18, INK, 8),
          C(94, 108, 2.5, INK),
          C(109, 108, 2.5, INK),
          mouth,
          dot(40, 118, 4),
          dot(50, 108, 2.5),
          dot(162, 116, 4.5),
          dot(152, 106, 2.5),
          pick(mood, pad.join(''), pad.join(''), posed('translate(10 6) rotate(15 101 56)', ...pad)),
        ),
      ),
      G('arm-v', ...pick(mood, [limb('M136 160 Q168 180 156 206', g), claw(156, 210)], [limb('M136 158 Q178 148 180 112', g), claw(180, 106)], [limb('M136 166 Q160 190 160 212', g), claw(160, 214)])),
    ].join('');
  },
  goat: (mood) => {
    const [w, w2, horn, glow] = ['#3f3a52', '#262236', '#c2ae86', '#ff4fd0'];
    const dim = mood === 'down' ? 1.5 : 3;
    const hornPath = P('M92 66 L84 36 L66 12 L38 6 L12 20 L0 48 L8 80 L30 92 L24 72 L20 54 L28 40 L44 34 L58 42 L68 76Z', horn) + L('M70 24 l-12 16 M46 10 l-2 22 M18 22 l12 16 M4 52 l20 2', '#6f5d3f', 4) + L('M80 46 L68 28 L46 20 L24 28 L12 48 L14 70', glow, dim);
    const mouth = pick(
      mood,
      P('M82 142 Q101 134 122 142 L114 150 L101 146 L90 152Z', '#14081c', 3) + P('M88 143 l3 7 l4 -8Z M110 141 l4 8 l3 -8Z', '#fff', 1.5),
      P('M74 136 Q101 148 128 134 Q122 166 101 166 Q80 166 74 136Z', '#14081c', 3) + P('M80 139 l5 10 l6 -8Z M110 143 l6 8 l5 -13Z', '#fff', 1.5),
      L('M84 152 Q101 138 120 152', INK, 4),
    );
    const bloom = [
      L('M88 150 Q62 158 44 146', '#6b7a4a', 4),
      C(38, 143, 18, glow, { opacity: mood === 'down' ? 0.08 : 0.25 }),
      P('M38 126 L43 138 L55 134 L47 144 L55 154 L43 150 L38 162 L34 150 L22 154 L29 144 L22 134 L34 138Z', '#e8c6ee', 2.5),
      C(38, 144, 4.5, glow),
    ];
    const hoof = (x: number, y: number) => P(`M${x - 11} ${y - 9} L${x + 11} ${y - 9} L${x + 14} ${y + 9} L${x + 2} ${y + 5} L${x} ${y - 2} L${x - 2} ${y + 5} L${x - 14} ${y + 9}Z`, '#0f0c18', 3);
    const droop = pick(mood, 0, -18, 34);
    const ear = (x: number, side: 1 | -1) => posed(`rotate(${side * droop} ${x} 98)`, P(`M${x} 90 L${x + side * 30} 84 L${x + side * 54} 92 L${x + side * 32} 96 L${x + side * 40} 106 L${x} 108Z`, w2));
    return [
      G('feet', limb('M82 196 L78 218', w2, 16), limb('M122 196 L128 218', w2, 16), hoof(76, 223), hoof(130, 223)),
      G(
        'body',
        P('M70 132 L42 140 L60 150 L40 170 L60 176 L46 204 L70 198 L76 214 L92 200 L101 216 L112 200 L128 214 L134 198 L158 204 L144 176 L164 170 L144 150 L162 140 L132 132Z', w),
        F('M122 138 L158 142 L144 152 L162 170 L142 176 L152 200 L130 196 Q144 164 122 138Z', w2),
        L('M101 164 L92 176 L101 190 L110 176Z M101 190 v10', glow, dim),
      ),
      G('arm-h', ...pick(mood, [limb('M66 150 Q36 170 48 196', w, 15), hoof(50, 200)], [limb('M66 148 Q22 140 24 106', w, 15), hoof(24, 98)], [limb('M66 156 Q46 184 48 208', w, 15), hoof(48, 212)])),
      G(
        'head',
        slump(
          mood,
          hornPath,
          posed('translate(202 0) scale(-1 1)', hornPath),
          ear(70, -1),
          ear(132, 1),
          P('M62 72 Q101 46 140 72 L136 112 L122 152 L106 164 L96 164 L80 152 L66 112Z', w),
          F('M122 62 L140 72 L136 112 L122 152 L106 162 Q134 114 122 62Z', w2),
          P('M80 122 Q101 112 122 122 L116 152 L101 158 L86 152Z', '#6a6280', 3),
          P('M86 164 L82 196 L96 180 L101 204 L107 180 L120 196 L116 164Z', w2, 3),
          P('M101 52 L109 66 L101 80 L93 66Z', glow, 2.5),
          glowEye(mood, 82, 94, 1, '#ffd23e'),
          glowEye(mood, 120, 94, -1, '#ffd23e'),
          brows(mood, 80, 62, 140, 16, INK, 8),
          L('M90 124 l5 6 M112 124 l-5 6', INK, 4),
          mouth,
          mood === 'down' ? '' : bloom.join(''),
        ),
      ),
      G('arm-v', ...pick(mood, [limb('M136 150 Q166 170 154 196', w, 15), hoof(152, 200)], [limb('M136 148 Q180 140 178 106', w, 15), hoof(178, 98)], [limb('M136 156 Q156 184 154 208', w, 15), hoof(154, 212)])),
      mood === 'down' ? posed('translate(14 74)', ...bloom) : '',
    ].join('');
  },
  badger: (mood) => {
    const [blk, wh, gr, robe, robe2, glow] = ['#17131f', '#c9c6d8', '#4a4560', '#321a4a', '#1f0f30', '#4de8ff'];
    const dim = mood === 'down' ? 1.5 : 3;
    const mouth = pick(
      mood,
      P('M82 138 Q101 130 122 138 L116 148 L101 142 L86 148Z', '#14081c', 3) + P('M87 139 l4 8 l4 -10Z M108 136 l5 11 l4 -8Z', '#fff', 1.5),
      P('M76 132 Q101 144 128 130 Q122 164 102 164 Q82 162 76 132Z', '#14081c', 3) + P('M82 135 l5 11 l6 -9Z M112 139 l6 8 l5 -13Z', '#fff', 1.5) + F('M90 156 Q102 146 114 155 Q103 165 90 156Z', glow, 0.7),
      E(101, 144, 9, 11, '#14081c', { stroke: INK, 'stroke-width': 3 }),
    );
    const cup = [
      P('M142 160 L192 160 L182 196 L152 196Z', '#2b2440', 3.5),
      E(167, 160, 25, 6, glow, { stroke: INK, 'stroke-width': 3, opacity: mood === 'down' ? 0.5 : 1 }),
      L('M150 172 l8 10 l8 -10 l8 10 l8 -10', glow, dim),
      mood === 'down' ? '' : L('M156 148 Q144 134 160 124 Q174 114 160 100 Q152 90 166 80 M180 148 Q192 134 180 122 Q172 112 184 102', glow, 4) + C(150, 112, 3, glow) + C(188, 84, 3.5, glow),
    ];
    const paw = (x: number, y: number) => C(x, y, 12, blk, { stroke: INK, 'stroke-width': 3 }) + P(`M${x - 10} ${y + 6} l-3 14 l9 -8Z M${x - 2} ${y + 10} l0 14 l7 -12Z M${x + 7} ${y + 8} l6 12 l1 -14Z`, wh, 1.5);
    return [
      G('feet', P('M58 230 L66 212 L92 212 L96 230 L86 224 L78 232 L70 224Z', blk), P('M106 230 L110 212 L136 212 L146 230 L134 224 L126 232 L116 224Z', blk)),
      G(
        'body',
        P('M70 128 L40 128 L64 144 L48 186 L38 222 L58 208 L66 228 L80 208 L92 224 L101 206 L112 224 L122 208 L136 228 L144 208 L166 222 L154 186 L138 144 L164 128 L132 128Z', robe),
        F('M120 132 L140 146 L164 218 L144 204 L138 222 Q134 170 120 132Z', robe2),
        P('M82 132 L101 186 L122 132Z', gr, 3),
        L('M80 134 L100 188 L124 134', '#6d3a94', 9),
        L('M64 172 L56 204 M138 172 L148 204', glow, dim),
        L('M58 190 Q101 204 146 190', '#8a6bd8', 7),
      ),
      G('arm-h', ...pick(mood, [limb('M68 142 Q36 166 46 192', robe, 20), paw(48, 196)], [limb('M68 142 Q26 134 26 100', robe, 20), paw(26, 94)], [limb('M68 148 Q44 178 46 204', robe, 20), paw(46, 208)])),
      G(
        'head',
        slump(
          mood,
          P('M62 80 L30 58 L32 26 L54 44 L60 30 L78 56Z', blk),
          P('M140 80 L172 58 L170 26 L148 44 L142 30 L124 56Z', blk),
          P('M58 68 Q101 36 144 68 L164 104 L146 106 L168 128 L136 124 L120 154 L101 164 L82 154 L66 124 L34 128 L56 106 L38 104Z', wh),
          P('M70 56 L92 64 L96 92 L90 122 L68 118 L48 108 L56 74Z', blk, 3),
          P('M132 56 L110 64 L106 92 L112 122 L134 118 L154 108 L146 74Z', blk, 3),
          P('M76 56 L56 10 L82 34 L90 0 L104 30 L130 4 L124 38 L156 22 L132 60 L112 50 L98 60Z', gr),
          L('M101 58 L101 74 L94 82 L101 90 L101 104', glow, dim),
          glowEye(mood, 78, 93, 1, glow),
          glowEye(mood, 124, 93, -1, glow),
          brows(mood, 79, 60, 142, 16, wh, 6),
          P('M89 108 L113 108 L106 122 L96 122Z', INK, 3),
          mouth,
        ),
      ),
      G(
        'arm-v',
        pick(mood, cup.join(''), posed('translate(4 -54) rotate(-12 168 176)', ...cup), posed('translate(-6 28) rotate(30 168 176)', ...cup)),
        ...pick(mood, [limb('M134 142 Q142 182 148 182', robe, 20), paw(150, 182)], [limb('M134 142 Q170 154 166 126', robe, 20), paw(166, 122)], [limb('M134 148 Q148 184 146 204', robe, 20), paw(148, 208)]),
      ),
    ].join('');
  },
  squirrel: (mood) => {
    const [r, r2, li, glow] = ['#5a1f24', '#33101c', '#a4553a', '#ffa21f'];
    const tail =
      mood === 'down'
        ? P('M106 204 L148 188 L140 170 L172 182 L176 160 L192 186 L212 182 L200 200 L212 216 L190 216 L194 236 L170 224 L156 238 L146 224 L112 224Z', r2) + L('M128 212 L168 202 L196 208', '#8a3a2a', 7)
        : P('M112 216 L170 222 L160 204 L206 202 L184 184 L214 160 L190 150 L210 118 L184 122 L196 88 L170 100 L174 70 L196 80 L212 66 L198 58 L212 26 L190 40 L192 0 L170 24 L152 -4 L146 28 L112 8 L130 44 L106 56 L132 70 L116 96 L146 98 L134 128 L154 138 L140 166 L118 182Z', r2) +
          P('M134 204 L182 190 L170 176 L190 152 L172 150 L182 116 L164 118 L164 84 L144 64 L162 58 L150 36 L172 44 L182 30 L178 52 L162 66 L170 66 L156 96 L160 140 L146 190Z', '#e0461c', 0) +
          L('M142 196 L170 176 L168 140 L174 110 L158 82 L156 52 L176 36', glow, 5) + C(204, 98, 3.5, glow) + C(120, 30, 3, glow) + C(206, 140, 3, glow);
    const mouth = pick(
      mood,
      P('M76 130 Q93 124 110 130 L104 140 L93 134 L82 142Z', '#14081c', 3) + P('M81 131 l3 9 l5 -10Z M101 129 l4 10 l4 -9Z', '#fff', 1.5),
      P('M68 124 Q93 136 118 122 Q112 154 93 154 Q74 152 68 124Z', '#14081c', 3) + P('M74 127 l5 11 l6 -8Z M100 131 l6 8 l5 -13Z', '#fff', 1.5),
      L('M76 142 Q93 128 110 142', INK, 4),
    );
    const nut = (x: number, y: number, lit = 1) =>
      C(x, y + 2, 34, glow, { opacity: 0.22 * lit }) +
      P(`M${x - 20} ${y - 6} L${x + 20} ${y - 6} L${x + 16} ${y + 16} L${x} ${y + 28} L${x - 16} ${y + 16}Z`, '#6b3a1c', 3.5) +
      P(`M${x - 26} ${y - 4} L${x - 16} ${y - 22} L${x} ${y - 36} L${x + 16} ${y - 22} L${x + 26} ${y - 4} L${x + 12} ${y - 1} L${x} ${y - 8} L${x - 12} ${y - 1}Z`, '#2a1710', 3.5) +
      L(`M${x - 8} ${y + 2} L${x + 6} ${y + 9} L${x - 3} ${y + 15} L${x + 4} ${y + 21}`, glow, lit < 1 ? 1.5 : 3.5);
    const paw = (x: number, y: number) => P(`M${x - 11} ${y - 5} L${x - 14} ${y + 12} L${x - 4} ${y + 6} L${x} ${y + 15} L${x + 5} ${y + 6} L${x + 14} ${y + 11} L${x + 11} ${y - 5} L${x} ${y - 10}Z`, r2, 3);
    return [
      G('arm-h', tail),
      G('feet', P('M46 232 L60 214 L90 212 L96 230 L84 224 L74 234 L66 224Z', r2), P('M102 230 L108 212 L136 214 L152 232 L132 224 L122 234 L114 224Z', r2)),
      G(
        'body',
        P('M66 138 Q94 128 122 138 L140 174 L128 190 L138 206 L116 206 L108 220 L94 206 L78 220 L70 204 L50 208 L60 188 L48 176Z', r),
        P('M78 148 L94 156 L110 148 L116 186 L104 182 L100 198 L92 186 L82 200 L84 182 L72 188Z', li, 3),
      ),
      G('arm-h', ...pick(mood, [limb('M64 154 Q34 172 56 192', r, 14), paw(60, 193)], [limb('M64 152 Q24 142 26 108', r, 14), paw(26, 101)], [limb('M64 160 Q42 186 46 206', r, 14), paw(46, 208)])),
      G(
        'head',
        slump(
          mood,
          posed(mood === 'down' ? 'rotate(-38 66 76)' : 'rotate(0)', P('M50 88 L38 40 L22 8 L50 30 L58 0 L68 34 L90 66Z', r), L('M62 70 L48 36 L34 20', glow, 2.5)),
          posed(mood === 'down' ? 'rotate(38 118 76)' : 'rotate(0)', P('M134 88 L146 40 L162 8 L136 30 L128 0 L118 34 L96 66Z', r), L('M122 70 L138 36 L150 20', glow, 2.5)),
          P('M56 76 Q92 48 128 76 L138 102 L162 110 L140 118 L156 138 L126 136 L114 154 L93 162 L72 154 L60 136 L30 138 L46 118 L24 110 L48 102Z', r),
          P('M60 116 L78 106 L93 118 L108 106 L126 116 L122 136 L93 152 L64 136Z', li, 3),
          L('M93 58 L93 72 L86 80 M93 72 L100 80', glow, 3),
          glowEye(mood, 75, 95, 1, glow),
          glowEye(mood, 111, 95, -1, glow),
          brows(mood, 81, 56, 130, 4, INK, 8),
          P('M85 110 L101 110 L93 121Z', INK, 2.5),
          mouth,
        ),
      ),
      G(
        'arm-v',
        pick(mood, nut(126, 184), nut(162, 84), nut(154, 204, 0.4)),
        ...pick(mood, [limb('M122 154 Q156 184 140 196', r, 14), paw(136, 197)], [limb('M122 152 Q160 142 162 118', r, 14), paw(162, 111)], [limb('M122 160 Q140 178 134 194', r, 14), paw(132, 196)]),
      ),
    ].join('');
  },
  owl: (mood) => {
    const [br, br2, mid, glow, rim] = ['#221d3a', '#120f24', '#3a3360', '#ffd23e', '#6f8cff'];
    const dim = mood === 'down' ? 1.5 : 3;
    const beak = pick(
      mood,
      P('M86 106 L116 106 L110 122 L98 142 L100 122Z', '#c9b27a', 3),
      P('M86 104 L116 104 L101 120Z', '#c9b27a', 3) + P('M86 120 Q101 156 116 120 L101 128Z', '#14081c', 3) + P('M92 138 L110 138 L101 152Z', '#c9b27a', 2.5),
      P('M88 112 L114 112 L101 134Z', '#c9b27a', 3),
    );
    const rings = [C(76, 93, 24, 'none', { stroke: '#b98a2a', 'stroke-width': 4 }), C(126, 93, 24, 'none', { stroke: '#b98a2a', 'stroke-width': 4 }), L('M98 86 Q101 82 104 86', '#b98a2a', 4)];
    const book = [
      C(158, 184, 40, glow, { opacity: mood === 'down' ? 0.06 : 0.18 }),
      P('M132 150 L184 156 L178 216 L126 210Z', '#2f1a4c'),
      P('M180 160 L190 162 L184 216 L178 214Z', '#e8dfc4', 2.5),
      L('M155 166 L168 182 L152 198 L142 182Z M155 174 v16', glow, dim),
      P('M132 150 L144 151 L132 164Z M178 216 L166 215 L180 202Z', '#b98a2a', 2),
    ];
    const claw = (x: number) => L(`M${x - 17} 230 L${x} 213 L${x + 17} 230 M${x} 213 L${x} 233`, '#c9b27a', 8);
    return [
      G('arm-h', P(pick(mood, 'M60 130 L4 110 L22 138 L0 150 L26 166 L6 194 L34 190 L28 222 L52 200 L58 216 L74 160Z', 'M60 134 L2 100 L20 92 L-4 62 L22 66 L6 24 L36 52 L36 26 L56 74 L76 120Z', 'M58 140 L22 174 L34 180 L14 214 L34 208 L30 236 L48 220 L56 236 L72 168Z'), br2), L(pick(mood, 'M16 116 L62 142 M14 164 L58 160', 'M10 36 L56 102 M4 76 L58 114', 'M28 196 L60 156 M40 222 L66 170'), rim, dim)),
      G('feet', claw(78), claw(124)),
      G(
        'body',
        P('M54 128 Q101 112 148 128 L164 170 L150 192 L158 208 L130 206 L122 222 L101 210 L80 222 L72 206 L44 208 L52 192 L38 170Z', br),
        P('M76 134 L126 134 L130 176 L101 208 L72 176Z', mid, 3),
        L('M84 152 l8 9 l8 -9 M102 152 l8 9 l8 -9 M93 174 l8 9 l8 -9', rim, dim),
      ),
      G(
        'head',
        slump(
          mood,
          P(mood === 'down' ? 'M62 58 L-2 54 L22 68 L6 82 L30 80 L22 98 L50 94Z' : 'M54 84 L14 2 L40 24 L38 -2 L60 24 L68 14 L72 40 L94 54Z', br2),
          P(mood === 'down' ? 'M140 58 L204 54 L180 68 L196 82 L172 80 L180 98 L152 94Z' : 'M148 84 L188 2 L162 24 L164 -2 L142 24 L134 14 L130 40 L108 54Z', br2),
          P('M38 90 Q44 44 101 40 Q158 44 164 90 L152 100 L172 116 L144 118 L132 138 L101 154 L70 138 L58 118 L30 116 L50 100Z', br),
          P('M46 86 L62 62 L101 88 L140 62 L156 86 L146 116 L120 126 L101 108 L82 126 L56 116Z', mid, 3),
          rings.join(''),
          L('M101 44 L109 56 L101 68 L93 56Z', glow, dim),
          glowEye(mood, 77, 94, 1, glow),
          glowEye(mood, 125, 94, -1, glow),
          brows(mood, 68, 50, 152, 14, rim, 7),
          beak,
        ),
      ),
      G(
        'arm-v',
        pick(mood, posed('translate(-10 0)', ...book), posed('translate(0 -2) rotate(-8 156 180)', ...book), posed('translate(2 16) rotate(26 156 190)', ...book)),
        P(pick(mood, 'M146 132 L190 150 L178 160 L202 182 L180 182 L188 212 L164 192 L130 198 L138 184 L156 178 L136 140Z', 'M142 136 L198 106 L182 98 L208 70 L184 72 L196 30 L168 58 L166 32 L146 76 L128 122Z', 'M146 138 L176 176 L168 182 L188 214 L170 208 L174 236 L156 220 L150 232 L136 210 L142 178 L134 150Z'), br2),
        L(pick(mood, 'M152 142 L184 154', 'M194 48 L146 112', 'M152 150 L170 178'), rim, dim),
      ),
    ].join('');
  },
};
