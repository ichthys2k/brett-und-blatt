/** Die großen Wächter – Gähndrache und Trotzküken – in den Stilen „kantig“ und „wild“. */
import type { Mood } from '../types';
import { brows, C, E, F, G, glowEye, INK, L, P, posed, sharpEye, type FigureSet } from './kit';

const pick = <T>(mood: Mood, normal: T, won: T, down: T): T => (mood === 'won' ? won : mood === 'down' ? down : normal);
/** Kopf hängt, wenn die Figur müde ist. */
const hang = (mood: Mood, dy: number, deg: number, ...parts: string[]) => (mood === 'down' ? posed(`translate(0 ${dy}) rotate(${deg} 101 112)`, ...parts) : parts.join(''));
/** Flügelpaar, gezeichnet wird der rechte; der linke ist gespiegelt. Gewonnen: hochgerissen, müde: gesenkt. */
const wings = (mood: Mood, ...parts: string[]) => {
  const one = posed(pick(mood, 'rotate(0)', 'rotate(-6 136 138)', 'translate(136 138) rotate(20) scale(.68) translate(-136 -138)'), ...parts);
  return { left: G('arm-h', posed('translate(202 0) scale(-1 1)', one)), right: G('arm-v', one) };
};
/** Dicker Schlauch mit Umriss (Hals, Schwanz, Arme). */
const tube = (d: string, fill: string, width: number) => L(d, INK, width + 7) + L(d, fill, width);
const zzz = (color: string) => L('M170 50 h13 l-13 13 h13 M190 28 h9 l-9 9 h9', color, 3.5);

export const KANTIG: FigureSet = {
  'yawn-dragon': (mood) => {
    const [g, g2, hi, belly, cap] = ['#4f9a72', '#2f6b55', '#8fd0a0', '#e6dc9a', '#b02f52'];
    const wing = wings(
      mood,
      P('M132 132 L156 72 L208 40 L198 76 L208 104 L192 104 L204 142 L178 134 L180 170 L160 150 L138 160Z', g2),
      L('M136 140 L160 80 L206 46 M160 82 L190 102 M154 96 L174 132', hi, 3.5),
    );
    const horn = P('M128 58 L176 20 L164 52 L186 50 L140 88Z', '#f0e2b0');
    const mouth = pick(
      mood,
      // Schmunzeln mit einem Eckzahn.
      L('M76 122 Q98 134 130 114', INK, 4.5) + L('M128 108 l7 10', INK, 3.5) + P('M108 125 l6 13 l6 -16Z', '#fff', 2.5),
      P('M68 114 Q101 124 138 108 Q132 148 101 150 Q76 148 68 114Z', '#4a1a34') + F('M84 142 Q101 128 122 141 Q104 154 84 142Z', '#ff7d86') + P('M76 118 l7 13 l7 -11Z M118 118 l6 12 l8 -17Z', '#fff', 2),
      E(101, 128, 17, 14, '#4a1a34', { stroke: INK, 'stroke-width': 4 }) + E(101, 135, 10, 6, '#ff7d86') + E(72, 106, 5, 9, '#bfe4f5', { stroke: INK, 'stroke-width': 2 }),
    );
    const phones = L('M46 84 Q40 6 101 8 Q162 6 156 84', INK, 13) + L('M46 84 Q40 6 101 8 Q162 6 156 84', '#f2b632', 6);
    const cup = (x: number) => P(`M${x - 13} 64 L${x + 13} 64 L${x + 17} 84 L${x + 11} 108 L${x - 11} 108 L${x - 17} 84Z`, '#2b2a45') + L(`M${x - 6} 78 l8 8 l-4 2 l8 10`, '#f2b632', 3.5);
    return [
      wing.left,
      wing.right,
      G('body', P('M60 128 L44 150 L56 154 L38 180 L54 182 L46 214 L156 214 L148 182 L166 180 L146 154 L160 150 L142 128Z', g), P('M76 134 L126 134 L140 214 L62 214Z', belly, 3.5), L('M76 152 L101 160 L126 152 M72 172 L101 181 L130 172 M68 193 L101 202 L134 193', '#b9a95c', 3.5)),
      G('feet', P('M30 230 L38 204 L66 198 L84 214 L82 230 L70 224 L62 232 L52 224 L42 232Z', g2), P('M172 230 L164 204 L136 198 L118 214 L120 230 L132 224 L140 232 L150 224 L160 232Z', g2)),
      G(
        'head',
        hang(
          mood,
          17,
          9,
          horn,
          posed('translate(202 0) scale(-1 1)', horn),
          P('M54 70 L68 46 L101 38 L134 46 L148 70 L152 100 L172 112 L148 116 L156 134 L134 134 L116 150 L86 150 L68 134 L46 134 L54 116 L30 112 L50 100Z', g),
          P('M64 112 Q101 94 138 112 L132 134 Q101 154 70 134Z', hi, 3),
          P('M86 102 l5 7 l-9 0Z M116 102 l-5 7 l9 0Z', INK, 2),
          sharpEye(mood, 78, 84, 1, '#f28c28'),
          sharpEye(mood, 124, 84, -1, '#f28c28'),
          brows(mood, 69, 56, 146),
          mouth,
          // Zipfelmütze als lässige Beanie mit langem Zipfel.
          P('M54 68 Q56 24 101 24 Q138 22 168 40 L196 70 L180 74 Q166 52 144 46 L148 66 Q101 48 54 68Z', cap),
          L('M56 62 Q101 44 147 61', '#f2e6d8', 8),
          P('M190 66 L206 76 L198 94 L182 86Z', '#f2e6d8', 3),
          phones,
          cup(44),
          cup(158),
          C(152, 122, 6, 'none', { stroke: '#f2b632', 'stroke-width': 3.5 }),
        ),
        mood === 'down' ? zzz('#cfe6f2') : '',
      ),
      // Ei, davor der Schwanz.
      E(101, 188, 28, 36, '#fbf0d4', { stroke: INK, 'stroke-width': 4 }),
      F('M84 172 l9 -5 l5 9 l-9 5Z M110 186 l11 2 l-5 10Z M90 200 l8 3 l-7 8Z', '#e07b3a'),
      F('M108 164 l9 6 l-9 4Z M80 190 l8 -2 l-2 9Z', '#3f9fc4'),
      L('M84 176 q4 -14 13 -18', '#fff', 4),
      G(
        'body',
        tube('M150 190 Q192 206 172 222 Q130 240 76 228 Q42 220 44 196', g, 19),
        P('M44 198 L24 190 L34 184 L28 164 L46 176 L56 160 L58 182 L68 188Z', g2, 3.5),
        P('M160 204 L178 188 L178 208Z M124 224 L136 208 L144 226Z M80 220 L90 205 L98 224Z', g2, 3),
      ),
      mood === 'won' ? L('M14 60 l-8 -10 M22 42 l-3 -14 M188 118 l14 -3 M186 134 l12 6', '#f2b632', 4.5) : '',
    ].join('');
  },
  hatchling: (mood) => {
    const [g, g2, hi, shell, sh] = ['#63ad6c', '#356e4c', '#a5dc96', '#f7ecd0', '#d8c493'];
    const wing = wings(mood, P('M132 148 L164 104 L208 96 L196 120 L208 142 L188 140 L192 168 L170 156 L158 178 L138 170Z', g2), L('M140 154 L166 112 L204 100 M166 114 L188 138', hi, 3.5));
    const spots = (list: [number, number, string][]) => list.map(([x, y, c]) => F(`M${x - 6} ${y} l5 -6 l7 3 l-2 7 l-7 1Z`, c)).join('');
    const mouth = pick(
      mood,
      L('M82 128 Q100 132 120 119', INK, 4.5) + P('M87 129 l5 10 l6 -9Z', '#fff', 2) + L('M118 114 l7 9', INK, 3.5),
      P('M74 118 Q101 126 130 112 Q124 148 101 148 Q80 146 74 118Z', '#4a1a34') + F('M88 141 Q102 130 118 140 Q104 152 88 141Z', '#ff7d86') + P('M82 121 l6 11 l6 -9Z M112 121 l6 9 l6 -14Z', '#fff', 2),
      L('M84 134 Q101 118 118 134', INK, 4.5) + E(68, 112, 5, 9, '#bfe4f5', { stroke: INK, 'stroke-width': 2 }),
    );
    const horn = P('M62 68 L28 36 L68 46 L76 40 L86 58Z', '#f0e2b0');
    const arm = (d: string) => tube(d, g, 17);
    return [
      wing.left,
      wing.right,
      G('body', P('M68 134 L134 134 L152 196 L50 196Z', g), P('M82 140 L120 140 L128 196 L74 196Z', '#e6dc9a', 3.5)),
      G(
        'head',
        hang(
          mood,
          9,
          8,
          horn,
          posed('translate(202 0) scale(-1 1)', horn),
          P('M50 90 L58 62 L101 48 L144 62 L152 90 L178 92 L154 106 L170 122 L140 124 L122 144 L80 144 L62 124 L32 122 L48 106 L24 92Z', g),
          P('M70 112 Q101 96 132 112 L124 130 Q101 146 78 130Z', hi, 3),
          C(92, 108, 3, INK),
          C(110, 108, 3, INK),
          sharpEye(mood, 77, 90, 1, '#e0452f'),
          sharpEye(mood, 125, 90, -1, '#e0452f'),
          brows(mood, 75, 55, 147),
          mouth,
          C(38, 120, 7, 'none', { stroke: '#f2b632', 'stroke-width': 3.5 }),
        ),
        // Eierschale als schief sitzende Kapuze.
        posed(
          pick(mood, 'rotate(-6 101 50)', 'translate(4 -4) rotate(-17 101 50)', 'translate(2 20) rotate(14 101 50)'),
          P('M48 66 Q48 4 101 2 Q156 4 156 66 L140 52 L128 70 L112 52 L96 66 L80 50 L66 68Z', shell),
          F('M126 10 Q152 26 153 60 L140 50 L134 58 Q142 30 126 10Z', sh),
          spots([
            [70, 34, '#e07b3a'],
            [136, 34, '#3f9fc4'],
          ]),
          P('M104 10 L86 34 L99 34 L91 54 L118 26 L104 26 L114 10Z', '#f2b632', 3),
        ),
        mood === 'down' ? zzz('#cfe6f2') : '',
      ),
      G(
        'feet',
        P('M32 170 L50 190 L66 166 L82 192 L101 172 L118 194 L136 168 L152 190 L170 170 Q170 230 101 232 Q32 230 32 170Z', shell),
        F('M152 190 L168 176 Q166 224 118 231 Q154 214 152 190Z', sh),
        spots([
          [58, 208, '#e07b3a'],
          [92, 218, '#3f9fc4'],
          [128, 204, '#e07b3a'],
          [146, 214, '#3f9fc4'],
        ]),
        L('M101 232 l-6 -14 l10 -8 l-5 -12', INK, 3),
      ),
      // Trotzig verschränkte Arme; gewonnen: Fäuste hoch, müde: hängend.
      G('arm-h', mood === 'won' ? arm('M70 146 Q40 144 32 116') + C(32, 112, 12, g, { stroke: INK, 'stroke-width': 4 }) : mood === 'down' ? arm('M68 148 Q48 170 52 188') : arm('M68 146 Q62 178 130 164')),
      G('arm-v', mood === 'won' ? arm('M132 146 Q164 142 172 112') + C(172, 108, 12, g, { stroke: INK, 'stroke-width': 4 }) : mood === 'down' ? arm('M134 148 Q154 170 150 188') : arm('M134 146 Q140 182 72 164') + L('M70 158 l-8 2 M71 166 l-9 5', INK, 3)),
    ].join('');
  },
};

export const WILD: FigureSet = {
  'yawn-dragon': (mood) => {
    const [k, k2, plate, glow, horn] = ['#1f4a4a', '#132c33', '#4a2b5e', '#54ffc4', '#d8c8a0'];
    const vein = (d: string, w = 3) => L(d, glow, mood === 'down' ? w * 0.5 : w);
    const wing = wings(
      mood,
      P('M128 138 L144 60 L176 24 L186 0 L190 30 L208 44 L200 62 L208 100 L194 94 L206 146 L184 128 L188 180 L166 152 L156 184 L134 166Z', plate),
      F('M148 66 L184 34 L198 92 L178 82 L190 132 L168 116 L172 154 L144 140Z', '#2c1840'),
      L('M132 142 L146 62 L188 28 M160 46 L198 92 M150 76 L188 130 M142 104 L170 156', k, 6),
      vein('M148 66 L184 34 M156 82 L180 96 L186 122 M146 106 L164 126', 2.5),
    );
    const bighorn = P('M130 56 Q158 40 164 2 Q188 34 164 66 L190 56 Q178 82 146 86Z', horn) + L('M150 50 l12 8 M158 34 l14 8', '#8c7a58', 3);
    const teeth = (d: string) => P(d, '#fff8e8', 1.8);
    const mouth = pick(
      mood,
      P('M70 118 L101 112 L132 118 L122 136 L101 142 L80 136Z', '#140a16') + teeth('M74 119 l6 14 l6 -15Z M116 117 l6 15 l6 -14Z M92 114 l4 8 l5 -9Z M106 113 l4 9 l4 -8Z M86 138 l5 -10 l5 12Z M108 140 l5 -12 l4 10Z'),
      P('M66 110 Q101 122 136 110 L126 144 L101 154 L76 144Z', '#140a16') + E(101, 143, 15, 6, glow, { opacity: 0.55 }) + teeth('M71 113 l7 17 l7 -15Z M117 116 l7 15 l7 -19Z M92 118 l5 10 l5 -10Z M80 144 l6 -11 l5 17Z M111 150 l5 -17 l6 11Z'),
      L('M76 128 Q101 112 126 128', INK, 4.5) + teeth('M84 123 l4 10 l6 -13Z M108 119 l6 13 l4 -9Z'),
    );
    return [
      wing.left,
      wing.right,
      G(
        'body',
        P('M58 126 L30 142 L52 152 L28 176 L50 182 L40 216 L162 216 L152 182 L174 176 L150 152 L172 142 L144 126Z', k),
        P('M76 134 L126 134 L140 214 L62 214Z', k2, 3.5),
        vein('M101 140 L101 210 M101 158 L84 150 M101 158 L118 150 M101 180 L78 170 M101 180 L124 170 M101 200 L76 192 M101 200 L126 192'),
      ),
      G('feet', P('M26 232 L34 200 L64 192 L86 210 L84 230 L76 222 L68 236 L58 222 L48 236 L40 222Z', k), P('M176 232 L168 200 L138 192 L116 210 L118 230 L126 222 L134 236 L144 222 L154 236 L162 222Z', k)),
      G(
        'head',
        hang(
          mood,
          18,
          9,
          bighorn,
          posed('translate(202 0) scale(-1 1)', bighorn),
          P('M58 66 L76 46 L90 18 L101 40 L112 18 L126 46 L144 66 L150 96 L176 104 L148 112 L164 132 L138 130 L122 154 L101 164 L80 154 L64 130 L38 132 L54 112 L26 104 L52 96Z', k),
          P('M76 98 L101 70 L126 98 L134 118 L101 108 L68 118Z', k2, 3),
          vein('M101 42 L101 70 M101 56 L88 48 M101 56 L114 48 M62 100 L72 112 L64 122 M140 100 L130 112 L138 122', 2.5),
          P('M86 98 l8 8 l-11 1Z M116 98 l-8 8 l11 1Z', INK, 2),
          glowEye(mood, 77, 82, 1, '#ffb02e'),
          glowEye(mood, 125, 82, -1, '#ffb02e'),
          brows(mood, 67, 54, 148, 14, INK, 9),
          mouth,
          // Zerfetzte Zipfelmütze.
          P('M80 44 Q84 16 112 16 Q146 14 160 34 L172 58 L162 54 L164 66 L148 46 Q136 34 122 44 L112 34 L102 46 L92 36Z', '#6e1f38'),
          C(170, 64, 9, horn, { stroke: INK, 'stroke-width': 3 }),
        ),
        mood === 'down' ? zzz(glow) : '',
      ),
      // Leuchtendes Ei, vom Schwanz umschlungen.
      E(101, 190, 38, 42, glow, { opacity: mood === 'down' ? 0.1 : 0.24 }),
      E(101, 190, 27, 34, '#cfe8d8', { stroke: INK, 'stroke-width': 4 }),
      F('M116 164 Q134 190 118 218 Q108 226 96 223 Q124 206 116 164Z', '#8fbfae'),
      vein('M101 157 L92 172 L104 182 L94 196 L106 206 M92 172 L80 176 M104 182 L118 178 M94 196 L82 204'),
      G(
        'body',
        tube('M150 190 Q194 204 174 222 Q132 240 76 229 Q40 220 42 192', k, 19),
        P('M42 196 L14 186 L32 180 L22 156 L44 170 L52 146 L58 174 L76 180 L56 190Z', plate, 3.5),
        P('M162 204 L188 184 L178 210Z M124 226 L134 204 L146 228Z M76 221 L84 201 L98 226Z', plate, 3),
        vein('M160 210 Q130 232 82 222 Q54 214 50 198', 2.5),
      ),
      mood === 'won' ? [[14, 40, 4], [30, 22, 3], [186, 130, 4], [10, 120, 3], [190, 160, 2.5]].map(([x, y, r]) => C(x!, y!, r!, glow)).join('') : '',
    ].join('');
  },
  hatchling: (mood) => {
    const [k, k2, belly, glow, shell, sh] = ['#7a1f34', '#42101f', '#c4512c', '#ffc23a', '#cfc3d6', '#9486a6'];
    const vein = (d: string, w = 3) => L(d, glow, mood === 'down' ? w * 0.5 : w);
    const wing = wings(
      mood,
      P('M130 146 L152 92 L178 68 L192 44 L192 74 L208 90 L196 102 L208 136 L190 128 L196 168 L172 150 L164 184 L136 172Z', k2),
      L('M134 150 L154 94 L190 58 M154 96 L202 132 M144 124 L180 156', k, 6),
      vein('M160 98 L186 112 M150 128 L166 144', 2.5),
    );
    const bighorn = P('M66 66 Q30 58 30 10 Q48 36 70 36 Q84 42 90 56Z', '#e6d3a8') + L('M44 40 l12 -8 M56 52 l10 -12', '#8c7a58', 3);
    const teeth = (d: string) => P(d, '#fff8e8', 1.8);
    const mouth = pick(
      mood,
      P('M78 124 L101 119 L124 124 L116 136 L101 132 L86 136Z', '#1c0810') + teeth('M82 124 l5 12 l6 -14Z M110 122 l5 13 l5 -11Z'),
      P('M72 118 Q101 126 130 118 L120 148 L101 154 L82 148Z', '#1c0810') + E(101, 142, 13, 7, glow, { opacity: 0.7 }) + teeth('M76 121 l6 13 l6 -10Z M114 124 l6 10 l6 -13Z M87 149 l4 -9 l5 13Z M107 152 l4 -12 l5 8Z'),
      L('M82 135 Q101 119 120 135', INK, 4.5) + teeth('M90 130 l3 8 l5 -11Z'),
    );
    const claw = (x: number, y: number) => P(`M${x - 13} ${y} Q${x} ${y - 16} ${x + 13} ${y} L${x + 9} ${y + 14} L${x + 4} ${y + 6} L${x} ${y + 16} L${x - 4} ${y + 6} L${x - 9} ${y + 14}Z`, k, 3.5);
    const arm = (d: string) => tube(d, k, 17);
    return [
      wing.left,
      wing.right,
      G('body', P('M68 134 L40 150 L60 158 L44 180 L62 196 L140 196 L158 180 L142 158 L162 150 L134 134Z', k), P('M82 138 L120 138 L130 196 L72 196Z', belly, 3.5), vein('M101 144 L101 192 M101 158 L86 150 M101 158 L116 150 M101 176 L82 168 M101 176 L120 168')),
      G(
        'head',
        hang(
          mood,
          9,
          8,
          bighorn,
          posed('translate(202 0) scale(-1 1)', bighorn),
          P('M54 82 L68 54 L101 44 L134 54 L148 82 L178 78 L156 102 L174 118 L144 118 L124 146 L101 154 L78 146 L58 118 L28 118 L46 102 L24 78Z', k),
          P('M80 100 L101 72 L122 100 L130 116 L101 108 L72 116Z', k2, 3),
          P('M88 104 l7 7 l-10 1Z M114 104 l-7 7 l10 1Z', INK, 2),
          vein('M60 98 L70 108 L64 118 M142 98 L132 108 L138 118', 2.5),
          glowEye(mood, 77, 90, 1, glow),
          glowEye(mood, 125, 90, -1, glow),
          brows(mood, 74, 55, 147, 14, INK, 9),
          mouth,
        ),
        // Zackige Schalenscherbe zwischen den Hörnern.
        posed(
          pick(mood, 'rotate(-5 101 40)', 'translate(6 -8) rotate(-21 101 40)', 'translate(0 20) rotate(15 101 40)'),
          P('M68 54 Q70 6 101 4 Q134 6 136 52 L122 40 L114 56 L102 38 L90 54 L82 40Z', shell),
          F('M114 10 Q134 22 134 48 L124 40 Q128 22 114 10Z', sh),
          vein('M100 6 L92 20 L104 28 L96 40', 2.5),
        ),
        mood === 'down' ? zzz(glow) : '',
      ),
      G(
        'feet',
        E(101, 214, 82, 22, glow, { opacity: mood === 'down' ? 0.08 : 0.2 }),
        P('M30 164 L48 192 L62 158 L80 194 L101 168 L118 196 L138 160 L152 192 L172 162 Q174 230 101 232 Q28 230 30 164Z', shell),
        F('M152 192 L168 170 Q168 224 116 231 Q154 214 152 192Z', sh),
        vein('M101 231 L90 214 L104 206 L96 188 M90 214 L70 218 L58 208 M104 206 L126 214 L144 204 M48 196 L56 208'),
      ),
      G('arm-h', mood === 'won' ? arm('M70 148 Q38 144 30 114') + claw(30, 108) : mood === 'down' ? arm('M68 150 Q46 168 50 182') + claw(50, 182) : arm('M68 146 Q62 180 128 166') + claw(130, 164)),
      G('arm-v', mood === 'won' ? arm('M132 148 Q164 142 174 112') + claw(174, 106) : mood === 'down' ? arm('M134 150 Q156 168 152 182') + claw(152, 182) : arm('M134 146 Q140 186 74 166') + claw(70, 162)),
      mood === 'won' ? [[18, 150, 4], [184, 196, 4], [14, 66, 3], [176, 36, 3]].map(([x, y, r]) => C(x!, y!, r!, glow)).join('') : '',
    ].join('');
  },
};
