/** Meeresfiguren (Krabbe, Qualle, Kugelfisch, Möwe, Krake, Hai, Gezeitendrache) in den Stilen „kantig“ und „wild“. */
import type { FigureId, Mood } from '../types';
import { brows, C, E, F, G, glowEye, INK, L, P, posed, sharpEye, type FigureSet } from './kit';

const pick = <T>(mood: Mood, normal: T, won: T, down: T): T => (mood === 'won' ? won : mood === 'down' ? down : normal);
const drop = (mood: Mood, transform: string, ...parts: string[]) => (mood === 'down' ? posed(transform, ...parts) : parts.join(''));
/** Zeichnung an der Mittelachse spiegeln. */
const flip = (...parts: string[]) => posed('translate(202 0) scale(-1 1)', ...parts);
/** Dicker Schlauch mit Umriss (Arme, Tentakel, Hals). */
const tube = (d: string, fill: string, width: number) => L(d, INK, width + 7) + L(d, fill, width);
/** Zackenumriss um eine Ellipse. */
const jag = (cx: number, cy: number, rx: number, ry: number, n: number, inner = 0.82, turn = 0) =>
  `M${Array.from({ length: n * 2 }, (_, i) => {
    const a = (Math.PI * i) / n + turn;
    const s = i % 2 ? inner : 1;
    return `${Math.round(cx + Math.cos(a) * rx * s)} ${Math.round(cy + Math.sin(a) * ry * s)}`;
  }).join(' L')}Z`;
const teeth = (d: string, width = 2) => P(d, '#fff8e8', width);
const zzz = (color: string, x = 170, y = 44) => L(`M${x} ${y} h13 l-13 13 h13 M${x + 20} ${y - 22} h9 l-9 9 h9`, color, 3.5);
const sparks = (color: string, list: [number, number, number][]) => list.map(([x, y, r]) => P(jag(x, y, r, r, 4, 0.35), color, 1.5)).join('');
const bubbles = (color: string, list: [number, number, number][]) => list.map(([x, y, r]) => C(x, y, r, 'none', { stroke: color, 'stroke-width': 2.5 })).join('');
const ring = (cx: number, cy: number, r: number, color = '#f2b632') => C(cx, cy, r, 'none', { stroke: INK, 'stroke-width': 6 }) + C(cx, cy, r, 'none', { stroke: color, 'stroke-width': 3 });
const phones = (band: string, x1: number, x2: number, y: number, top: number, accent: string) => {
  const arc = `M${x1} ${y} Q${x1} ${top} 101 ${top} Q${x2} ${top} ${x2} ${y}`;
  const cup = (x: number) => P(`M${x - 11} ${y - 16} L${x + 11} ${y - 16} L${x + 15} ${y} L${x + 9} ${y + 18} L${x - 9} ${y + 18} L${x - 15} ${y}Z`, '#2b2a45') + L(`M${x - 5} ${y - 6} l7 7 l-4 2 l7 9`, accent, 3);
  return L(arc, INK, 12) + L(arc, band, 6) + cup(x1) + cup(x2);
};

/** Verkleinert um den Fußpunkt und hebt an, damit jede Figur ganz auf die Zeichenfläche passt: `[Maßstab, Anheben]`. */
function fitted(set: FigureSet, fit: Partial<Record<FigureId, [number, number]>>): FigureSet {
  const entries = Object.entries(set).map(([id, draw]) => {
    const [scale, lift] = fit[id as FigureId] ?? [1, 0];
    return [id, (mood: Mood) => posed(`translate(101 ${228 - lift}) scale(${scale}) translate(-101 -228)`, draw(mood))];
  });
  return Object.fromEntries(entries) as FigureSet;
}

const KANTIG_DRAW: FigureSet = {
  crab: (mood) => {
    const [r, r2, hi, belly] = ['#e2483a', '#a82a32', '#ff7d5c', '#f6c08a'];
    // Rechte Schere; die linke ist gespiegelt.
    const claw = () => {
      const open = pick(mood, 0, 14, -16);
      return (
        tube('M144 156 Q178 164 172 126', r2, 15) +
        posed(
          pick(mood, 'translate(34 32) scale(.82)', 'translate(34 10) scale(.82) rotate(-6 172 110)', 'translate(30 84) scale(.82) rotate(48 172 116)'),
          P('M156 130 L140 104 L146 70 L166 44 L164 66 L172 80 L166 98 L178 110Z', r),
          posed(`rotate(${open} 176 112)`, P('M168 118 L174 88 L186 72 L182 54 L204 74 L210 100 L200 124 L180 134 L160 130Z', r), L('M192 80 L200 98 L196 114', hi, 4)),
          P('M160 66 l-10 6 l9 3Z M180 74 l6 10 l4 -10Z', '#fff8e8', 2),
        )
      );
    };
    const leg = (d: string) => tube(d, r2, 9);
    const legs = leg('M142 188 L176 196 L184 228') + leg('M134 200 L156 210 L160 229') + leg('M148 176 L194 176 L204 214');
    const stalk = (x: number, d: 1 | -1) => {
      const y = pick(mood, 76, 64, 92);
      return tube(`M${101 - d * 22} 132 L${x} ${y + 8}`, r, 10) + P(jag(x, y, 24, 21, 7, 0.86), r) + sharpEye(mood, x, y + 2, d, '#1f8a8a');
    };
    const mouth = pick(
      mood,
      P('M70 170 Q104 182 138 160 Q128 194 100 194 Q78 190 70 170Z', '#4a1420') + teeth('M76 173 l8 10 l7 -7 l7 9 l8 -10 l7 7 l8 -11 l6 5 l6 -12 Q104 182 76 173Z'),
      P('M64 160 Q101 174 138 158 Q132 204 101 204 Q72 200 64 160Z', '#4a1420') + F('M84 192 Q101 180 120 192 Q104 204 84 192Z', '#ff8f8a') + teeth('M70 164 l10 9 l8 -5 l9 8 l10 -7 l10 6 l8 -8 l8 -3 Q101 174 70 164Z'),
      L('M80 188 Q101 172 122 186', INK, 5) + teeth('M108 178 l3 9 l6 -7Z'),
    );
    return [
      G('feet', legs, flip(legs)),
      G('body', P('M36 160 L48 132 L64 138 L76 118 L90 128 L101 114 L112 128 L126 118 L138 138 L154 132 L168 160 L150 196 L126 210 L76 210 L52 196Z', r), P('M62 186 L140 186 L126 208 L76 208Z', belly, 3), F('M154 140 L164 160 L148 192 L126 206 Q156 182 154 140Z', r2)),
      G(
        'head',
        drop(
          mood,
          'translate(0 8)',
          stalk(72, 1),
          stalk(132, -1),
          brows(mood, pick(mood, 46, 36, 60), 46, 158, 18),
          mouth,
          ring(154, pick(mood, 90, 78, 104), 7),
          // Cap, schief auf dem linken Stielauge.
          posed(pick(mood, 'rotate(-12 68 54)', 'translate(-2 -12) rotate(-22 68 54)', 'translate(-6 22) rotate(-30 68 54)'), P('M48 58 Q48 30 72 30 Q92 32 92 56Z', '#27738a'), P('M50 54 L16 60 L22 68 L56 62Z', '#1b4f66'), P('M70 36 l-8 10 h7 l-4 9 l13 -13 h-7 l4 -6Z', '#f2b632', 2)),
        ),
        mood === 'down' ? zzz('#cfe6f2') : '',
      ),
      G('arm-h', flip(claw())),
      G('arm-v', claw()),
      mood === 'won' ? sparks('#ffd84a', [[14, 24, 9], [101, 26, 11], [192, 20, 9]]) : '',
    ].join('');
  },
  jellyfish: (mood) => {
    const [v, v2, hi, pink] = ['#9a68d8', '#6a3fa8', '#cfaaf5', '#f060b0'];
    const tent = (d: string, w: number, c: string) => tube(d, c, w);
    const t = pick(
      mood,
      ['M56 128 L40 152 L60 172 L38 196 L52 222', 'M82 132 L94 156 L74 178 L92 200 L78 226', 'M120 132 L108 158 L130 176 L112 204 L126 224'],
      ['M56 128 L26 138 L30 164 L8 176 L14 204', 'M82 132 L96 160 L72 184 L86 206 L66 224', 'M120 132 L106 160 L132 182 L116 206 L138 224'],
      ['M56 128 L50 164 L56 196 L34 224 L14 226', 'M82 132 L86 170 L80 204 L92 226 L66 228', 'M120 132 L116 170 L124 204 L112 226 L140 228'],
    );
    const arm = pick(mood, 'M146 126 L166 150 L152 172 L178 188 L170 214', 'M146 122 L178 112 L174 90 L196 74 L190 50', 'M146 134 L162 172 L154 204 L176 226 L198 226');
    const armH = pick(mood, 'M56 126 L34 144 L44 166 L18 184 L24 208', 'M56 122 L24 112 L28 90 L6 74 L12 50', 'M56 134 L40 172 L48 204 L28 224 L6 222');
    const mouth = pick(
      mood,
      L('M82 116 L92 110 L101 117 L110 110 L122 114', INK, 4.5) + teeth('M108 112 l3 9 l6 -8Z'),
      P('M76 104 Q101 114 128 100 Q124 134 101 134 Q82 132 76 104Z', '#3c1650') + teeth('M81 107 l6 8 l6 -5Z M112 108 l6 6 l5 -10Z') + F('M88 128 Q101 118 116 126 Q104 136 88 128Z', '#ff8fb8'),
      L('M84 122 Q101 108 118 122', INK, 4.5),
    );
    return [
      G('feet', tent(t[0]!, 9, v2), tent(t[1]!, 9, pink), tent(t[2]!, 9, v2)),
      G('arm-h', tent(armH, 11, v)),
      G('arm-v', tent(arm, 11, v)),
      G('body', P('M52 116 L60 142 L74 126 L86 146 L101 128 L116 146 L128 126 L142 142 L150 116Z', pink, 3.5)),
      G(
        'head',
        drop(
          mood,
          'translate(0 26) rotate(-7 101 90)',
          P('M30 112 Q20 24 101 18 Q182 22 172 112 L156 128 L140 112 L122 130 L101 114 L80 130 L62 112 L46 128Z', v),
          F('M140 34 Q172 56 172 112 L156 128 L146 116 Q160 70 140 34Z', v2),
          L('M48 72 Q52 42 80 32', hi, 7),
          C(46, 90, 4, hi),
          sharpEye(mood, 78, 80, 1, '#2bb6a8'),
          sharpEye(mood, 124, 80, -1, '#2bb6a8'),
          brows(mood, 63, 56, 148, 16),
          mouth,
          phones('#38c6b4', 34, 168, 84, -2, '#ffd84a'),
          ring(146, 126, 6),
        ),
        mood === 'down' ? zzz('#cfe6f2') : '',
      ),
      mood === 'won' ? L('M44 40 l-14 -12 l8 -2 l-10 -14 M160 38 l12 -14 l-8 -1 l10 -15', '#ffd84a', 4.5) : '',
    ].join('');
  },
  pufferfish: (mood) => {
    const [y, y2, belly, fin, spike] = ['#f2c332', '#c98a1c', '#fdf0c4', '#e8772e', '#8a4a1c'];
    const [rx, ry, cy] = pick<[number, number, number]>(mood, [74, 72, 130], [82, 80, 126], [70, 52, 172]);
    const finR = posed(pick(mood, 'rotate(0 168 140)', 'rotate(-34 164 136)', 'translate(-4 30) rotate(34 168 140)'), P('M162 138 L190 116 L186 134 L206 136 L190 148 L204 164 L182 160 L180 174 L160 156Z', fin), L('M170 142 L192 136 M170 150 L190 158', y2, 3));
    const mouth = pick(
      mood,
      L('M80 158 Q104 166 126 148', INK, 5) + teeth('M110 158 l5 10 l6 -14Z') + L('M124 144 l8 7', INK, 3.5),
      P('M72 148 Q101 160 132 144 Q126 184 101 184 Q78 180 72 148Z', '#5a2016') + teeth('M80 152 l9 -1 l-1 12 l-8 -3Z M91 154 l10 0 l-2 12 l-8 -1Z') + F('M88 176 Q101 166 118 174 Q106 186 88 176Z', '#ff7d86'),
      E(101, 188, 11, 8, '#5a2016', { stroke: INK, 'stroke-width': 4 }),
    );
    const head = drop(
      mood,
      'translate(0 40)',
      sharpEye(mood, 76, 112, 1, '#1f8a5a'),
      sharpEye(mood, 126, 112, -1, '#1f8a5a'),
      brows(mood, 94, 54, 150, 16, INK, 8),
    );
    return [
      G('feet', mood === 'down' ? '' : E(101, 224, 32, 4, '#000', { opacity: 0.12 }), P(`M${101 - 26} ${cy + ry - 14} L60 ${cy + ry + 8} L78 ${cy + ry + 2} L86 ${cy + ry + 12} L94 ${cy + ry - 6}Z`, fin, 3.5), flip(P(`M${101 - 26} ${cy + ry - 14} L60 ${cy + ry + 8} L78 ${cy + ry + 2} L86 ${cy + ry + 12} L94 ${cy + ry - 6}Z`, fin, 3.5))),
      G('arm-h', flip(finR)),
      G('arm-v', finR),
      G('body', P(jag(101, cy, rx + 13, ry + 13, 17, mood === 'down' ? 0.9 : 0.81, 0.09), spike), E(101, cy, rx - 6, ry - 6, y, { stroke: INK, 'stroke-width': 4 }), F(`M${101 - rx + 18} ${cy + 14} Q101 ${cy + 2} ${101 + rx - 18} ${cy + 14} Q${101 + rx - 26} ${cy + ry - 10} 101 ${cy + ry - 9} Q${101 - rx + 26} ${cy + ry - 10} ${101 - rx + 18} ${cy + 14}Z`, belly), F(`M${101 + rx - 30} ${cy - ry + 18} Q${101 + rx - 4} ${cy} ${101 + rx - 18} ${cy + 30} Q${101 + rx - 16} ${cy - 16} ${101 + rx - 30} ${cy - ry + 18}Z`, y2)),
      G('head', head, mood === 'down' ? posed('translate(0 6)', mouth) : mouth, C(56, pick(mood, 146, 142, 180), 9, '#ff8a5c', { opacity: 0.7 }), C(146, pick(mood, 146, 142, 180), 9, '#ff8a5c', { opacity: 0.7 })),
      // Irokese und Ohrring.
      G('head', posed(pick(mood, 'rotate(0)', 'translate(0 -6)', 'translate(10 58) rotate(14 101 70)'), P('M78 70 L66 30 L86 48 L90 8 L106 42 L128 12 L122 48 L142 36 L126 70 Q101 56 78 70Z', '#2bb6a8'), L('M92 54 L92 30 M110 52 L122 30', '#a8f0e4', 3))),
      ring(pick(mood, 170, 178, 164), pick(mood, 108, 100, 160), 7, '#e8e8f4'),
      mood === 'down' ? zzz('#cfe6f2', 168, 70) + bubbles('#cfe6f2', [[34, 96, 6], [44, 78, 4]]) : '',
      mood === 'won' ? sparks('#fff1a0', [[14, 40, 9], [190, 36, 10], [10, 214, 7]]) : '',
    ].join('');
  },
  seagull: (mood) => {
    const [w, sh, gr, gr2, yl, or] = ['#f3f1ea', '#c6c7d6', '#76809c', '#4a526e', '#f5bd2e', '#e07b22'];
    const fry = (x: number, yy: number, rot: number) => posed(`translate(${x} ${yy}) rotate(${rot})`, P('M-30 -5 L28 -7 L30 4 L-28 6Z', '#ffd35a', 3), F('M14 -5 L26 -5 L27 2 L15 3Z', '#d99426'));
    const wingR = () =>
      posed(
        pick(mood, 'rotate(0)', 'translate(136 142) rotate(-58) scale(.84) translate(-136 -142)', 'translate(136 142) rotate(30) scale(.95) translate(-136 -142)'),
        P('M128 132 L164 138 L188 164 L206 204 L186 196 L188 214 L170 200 L164 210 L154 190 L132 180Z', gr),
        P('M188 164 L206 204 L186 196 L188 214 L170 200 L168 180Z', gr2, 3),
        L('M140 148 L166 160 L178 182 M138 164 L156 174', sh, 3.5),
      );
    const beakTop = pick(mood, 'M82 86 L34 92 L20 104 L26 112 L40 102 L86 108Z', 'M82 80 L32 68 L18 74 L22 84 L38 80 L84 98Z', 'M84 88 L48 108 L44 122 L54 122 L60 114 L90 106Z');
    const beakLow = pick(mood, 'M82 106 L46 108 L52 116 L86 116Z', 'M82 98 L40 112 L44 122 L86 112Z', 'M88 106 L62 122 L76 122 L94 112Z');
    return [
      G('feet', L('M86 196 L80 226 M64 229 L80 224 L96 230 M118 196 L122 226 M108 230 L122 224 L140 229', INK, 11), L('M86 196 L80 226 M64 229 L80 224 L96 230 M118 196 L122 226 M108 230 L122 224 L140 229', or, 5.5)),
      G('arm-h', flip(wingR())),
      G('body', P('M60 128 L56 162 L66 190 L90 204 L128 200 L154 184 L188 196 L172 176 L194 172 L152 150 L140 124Z', w), F('M140 130 L152 150 L190 172 L170 174 L184 192 L154 182 L128 198 L100 202 Q156 176 140 130Z', sh), P('M76 152 l8 10 l8 -8 l9 11 l9 -11 l8 8 l8 -10', 'none', 3, sh)),
      G(
        'head',
        drop(
          mood,
          'translate(0 16) rotate(-8 101 130)',
          P('M60 84 L66 50 L90 36 L120 38 L140 54 L144 78 L156 86 L142 96 L148 112 L132 118 L134 138 L101 148 L72 136 L62 114Z', w),
          F('M126 44 L144 60 L144 80 L156 86 L142 96 L148 112 L132 118 L134 138 L104 147 Q140 110 126 44Z', sh),
          P(beakLow, or),
          P(beakTop, yl),
          mood === 'won' ? F('M76 100 L42 110 L74 108Z', '#5a2030') : '',
          sharpEye(mood, 82, 74, 1, '#e8a21a'),
          sharpEye(mood, 118, 74, -1, '#e8a21a'),
          brows(mood, 58, 62, 138, 14),
          // Geklaute Pommes im Schnabel.
          pick(mood, fry(52, 110, -14), fry(48, 104, -30), ''),
          // Verkehrt herum getragene Cap.
          P('M64 56 Q66 16 104 18 Q140 20 138 56 Q101 42 64 56Z', '#d6455f'),
          P('M132 42 L172 48 L178 60 L136 56Z', '#8f2440'),
          P('M84 47 Q101 38 118 46 L116 54 Q101 48 86 55Z', w, 3),
          C(101, 18, 5, '#8f2440', { stroke: INK, 'stroke-width': 3 }),
          ring(148, 106, 7),
        ),
        mood === 'down' ? zzz('#cfe6f2') : '',
      ),
      G('arm-v', wingR()),
      mood === 'down' ? fry(36, 222, 8) : '',
      mood === 'won' ? sparks('#ffd84a', [[14, 40, 9], [186, 24, 11]]) : '',
    ].join('');
  },
  octopus: (mood) => {
    const [t, t2, hi, suck] = ['#24b3a6', '#147a7c', '#7de0c8', '#ffd2b0'];
    const arm = (d: string, c = t) => tube(d, c, 17) + `<path d="${d}" fill="none" stroke="${suck}" stroke-width="5" stroke-linecap="round" stroke-dasharray="0.1 17"/>`;
    const back = pick(
      mood,
      ['M70 160 Q40 172 40 200 Q40 226 16 220', 'M86 170 Q68 196 76 214 Q80 230 56 228'],
      ['M70 160 Q36 168 36 196 Q34 224 10 210', 'M86 170 Q66 196 76 214 Q80 230 56 228'],
      ['M70 176 Q48 210 6 222', 'M86 180 Q72 224 36 228'],
    );
    const front = pick(mood, 'M62 150 Q14 164 10 126 Q8 98 22 88', 'M62 140 Q10 138 10 90 Q10 58 24 44', 'M62 166 Q34 190 34 212 Q32 230 8 228');
    const [ax, ay] = pick<[number, number]>(mood, [22, 88], [24, 44], [8, 228]);
    const phone = (x: number, y: number, r: number) => posed(`translate(${x} ${y}) rotate(${r})`, P('M-11 -18 L11 -18 L11 18 L-11 18Z', '#2b2a45'), F('M-7 -13 L7 -13 L7 11 L-7 11Z', '#ff6fa8'), F('M-4 -3 l4 -4 l4 4 l-4 6Z', '#fff'));
    const can = (x: number, y: number, r: number) => posed(`translate(${x} ${y}) rotate(${r})`, P('M-11 -16 L11 -16 L13 -10 L13 14 L9 19 L-9 19 L-13 14 L-13 -10Z', '#f2b632'), L('M2 -10 L-5 2 L3 2 L-3 13', '#d6455f', 4));
    const mouth = pick(
      mood,
      L('M80 134 Q104 146 130 124', INK, 5) + teeth('M110 138 l5 11 l6 -15Z') + L('M126 120 l9 8', INK, 3.5),
      P('M72 126 Q101 138 134 120 Q128 164 101 164 Q78 160 72 126Z', '#0f3a44') + teeth('M78 130 l7 10 l8 -7 l8 9 l9 -9 l8 7 l9 -13 Q101 138 78 130Z') + F('M88 156 Q101 144 118 154 Q106 166 88 156Z', '#ff8f8a'),
      L('M84 148 Q101 132 118 148', INK, 5),
    );
    return [
      G('feet', arm(back[0]!, t2), arm(back[1]!), flip(arm(back[0]!, t2), arm(back[1]!))),
      G('arm-h', arm(front), phone(ax + 6, ay + pick(mood, -10, -12, -14), pick(mood, -14, -30, 80))),
      G('arm-v', flip(arm(front)), can(202 - ax - 4, ay + pick(mood, -10, -12, -14), pick(mood, 14, 34, 96))),
      G('body', P('M60 144 L142 144 L150 180 L134 170 L124 190 L112 174 L101 192 L90 174 L78 190 L68 170 L52 180Z', t)),
      G(
        'head',
        posed('translate(15 22) scale(.85)', drop(
          mood,
          'translate(0 30) rotate(-6 101 110)',
          P('M52 148 L44 118 L32 100 L46 92 Q40 24 101 18 Q162 24 156 92 L170 100 L158 118 L150 148 Q101 168 52 148Z', t),
          F('M130 28 Q158 48 156 92 L170 100 L158 118 L150 148 L128 156 Q152 110 130 28Z', t2),
          L('M60 68 Q64 40 90 32', hi, 7),
          E(62, 56, 5, 4, hi),
          sharpEye(mood, 78, 102, 1, '#f28c28'),
          sharpEye(mood, 126, 102, -1, '#f28c28'),
          brows(mood, 85, 56, 148, 16, INK, 8),
          mouth,
          // Beanie mit Zackenkrempe.
          P('M52 60 Q54 2 101 2 Q150 2 152 60 Q101 44 52 60Z', '#7b3fa0'),
          L('M54 56 L68 46 L80 54 L94 44 L108 52 L122 44 L134 56 L150 56', '#f2d488', 5),
          P('M112 4 L128 -4 L130 12 L120 14Z', '#f2d488', 3),
          ring(158, 118, 7),
        )),
        mood === 'down' ? zzz('#cfe6f2', 174, 74) : '',
      ),
      mood === 'won' ? sparks('#ffd84a', [[101, 4, 0], [184, 16, 10], [190, 116, 8], [10, 140, 8]].slice(1) as [number, number, number][]) : '',
    ].join('');
  },
  shark: (mood) => {
    const [g, g2, hi, w] = ['#7e93a8', '#4e6078', '#b7cada', '#eef1f2'];
    const finR = posed(
      pick(mood, 'rotate(0)', 'translate(142 134) rotate(-38) scale(.76) translate(-142 -134)', 'translate(142 134) rotate(34) translate(-142 -134)'),
      P('M140 120 L172 134 L198 160 L206 188 L188 176 L182 186 L170 170 L138 156Z', g),
      L('M148 136 L176 150 L192 172', hi, 3.5),
    );
    const mouth = pick(
      mood,
      P('M56 98 Q101 118 150 88 Q142 142 101 146 Q66 140 56 98Z', '#4a1a2c') +
        teeth('M59 100 l6 15 l7 -10 l5 15 l8 -12 l6 14 l8 -13 l8 13 l7 -15 l8 12 l7 -18 l8 10 l5 -15 l6 3 Q101 118 59 100Z') +
        teeth('M68 126 l7 -9 l5 14 l9 -10 l7 13 l8 -11 l8 11 l7 -15 l7 9 l8 -15 Q126 142 101 145 Q82 143 68 126Z'),
      P('M50 90 Q101 112 154 82 Q150 160 101 164 Q58 156 50 90Z', '#4a1a2c') +
        F('M76 148 Q101 128 128 146 Q104 166 76 148Z', '#ff7d86') +
        teeth('M54 92 l7 18 l8 -11 l6 17 l9 -13 l7 16 l10 -14 l9 14 l8 -17 l9 12 l7 -20 l8 11 l8 -20 Q101 112 54 92Z') +
        teeth('M66 141 l9 -10 l6 17 l10 -10 l9 14 l10 -13 l9 11 l7 -18 l10 6 Q128 160 101 163 Q80 160 66 141Z'),
      L('M68 132 Q101 110 136 130', INK, 5) + teeth('M84 122 l4 11 l7 -14Z M112 118 l6 14 l5 -10Z'),
    );
    const tail = P('M140 190 L172 200 L188 170 L206 156 L200 188 L188 202 L204 226 L178 218 L150 222 L128 210Z', g2);
    return [
      G('body', posed(pick(mood, 'rotate(0)', 'rotate(-10 140 200)', 'translate(0 4)'), tail)),
      G('arm-h', flip(finR)),
      G('feet', P('M62 204 L34 228 L58 226 L70 232 L96 214Z', g2), flip(P('M62 204 L34 228 L58 226 L70 232 L96 214Z', g2))),
      G(
        'body',
        P('M58 110 L48 168 L60 206 L101 222 L142 206 L154 168 L144 110Z', g),
        P('M72 128 L66 176 L76 208 L101 218 L126 208 L136 176 L130 128Z', w, 3.5),
        L('M60 152 l12 6 M59 164 l12 6 M59 176 l11 5 M142 152 l-12 6 M143 164 l-12 6 M143 176 l-11 5', INK, 3),
      ),
      G(
        'head',
        drop(
          mood,
          'translate(0 12) rotate(7 101 120)',
          P('M82 36 L112 -4 L138 -2 L126 12 L130 46Z', g2),
          P('M46 118 L42 72 Q56 30 101 26 Q146 30 162 72 L158 118 L170 132 L148 134 L132 156 L101 164 L70 156 L54 134 L32 132Z', g),
          P('M52 100 Q101 124 154 88 L152 128 L132 152 L101 160 L72 152 L54 128Z', w, 3),
          F('M134 36 Q160 56 162 80 L156 94 Q156 56 134 36Z', g2),
          L('M58 62 Q70 40 92 36', hi, 6),
          C(92, 90, 2.5, INK),
          C(110, 90, 2.5, INK),
          sharpEye(mood, 76, 68, 1, '#e0452f'),
          sharpEye(mood, 128, 68, -1, '#e0452f'),
          brows(mood, 52, 52, 152, 18, INK, 9),
          mouth,
          phones('#d6455f', 40, 164, 76, 10, '#f2b632'),
          ring(166, 132, 7),
        ),
        mood === 'down' ? zzz('#cfe6f2') : '',
      ),
      G('arm-v', finR),
      mood === 'won' ? sparks('#ffd84a', [[14, 36, 10], [188, 30, 11]]) : '',
    ].join('');
  },
  'tide-dragon': (mood) => {
    const [sea, deep, lt, belly, fin, fin2, pearl, horn] = ['#1f9a94', '#10636e', '#6fd8c4', '#e4f0c0', '#3d5fc4', '#27408c', '#f4f0ff', '#f0e2b0'];
    const coil = 'M140 160 Q196 176 182 206 Q166 232 101 226 Q36 224 28 200 Q22 178 46 172';
    const tail = P('M46 182 L18 176 L28 164 L2 142 L30 148 L34 124 L46 150 L62 142 L56 172Z', fin);
    const crest = P('M60 62 L14 40 L34 66 L-2 78 L30 90 L4 116 L40 112 L28 144 L66 124Z', fin) + L('M54 70 L22 48 M50 84 L10 80 M52 100 L18 112 M58 114 L38 134', '#9fc0ff', 3);
    const horns = P('M74 46 L48 24 L40 -4 L60 16 L62 0 L74 24 L92 40Z', horn) + L('M58 24 l10 -4 M66 34 l10 -4', '#b09a60', 3);
    const barbel = (d: string) => L(d, INK, 8) + L(d, '#f2b632', 4);
    const mouth = pick(
      mood,
      P('M62 112 Q101 128 140 108 Q136 140 101 144 Q70 140 62 112Z', '#1c2448') + teeth('M66 115 l6 16 l7 -12 M122 122 l7 11 l6 -20Z') + teeth('M66 114 l7 17 l7 -12Z M122 119 l6 14 l8 -21Z') + teeth('M82 140 l5 -10 l6 12Z M110 141 l6 -12 l5 9Z'),
      P('M56 106 Q101 122 146 102 Q142 164 101 168 Q62 162 56 106Z', '#1c2448') + F('M80 154 Q101 134 124 152 Q104 170 80 154Z', '#ff7d86') + teeth('M60 109 l8 18 l8 -13Z M122 115 l8 14 l10 -25Z M88 117 l6 10 l6 -10Z M106 117 l6 10 l5 -11Z') + teeth('M70 150 l9 -11 l4 20Z M122 158 l7 -20 l8 9Z'),
      L('M74 132 Q101 114 130 130', INK, 5) + teeth('M84 124 l4 12 l7 -15Z M112 119 l6 14 l5 -9Z'),
    );
    const orb = (x: number, y: number, r: number) => (mood === 'down' ? '' : C(x, y, r + 9, lt, { opacity: mood === 'won' ? 0.55 : 0.3 })) + C(x, y, r, mood === 'down' ? '#c3c0d4' : pearl, { stroke: INK, 'stroke-width': 4 }) + L(`M${x - r * 0.55} ${y - r * 0.2} Q${x - r * 0.3} ${y - r * 0.65} ${x + r * 0.2} ${y - r * 0.6}`, '#fff', 4);
    const claw = (x: number, y: number) => P(`M${x - 15} ${y - 4} Q${x} ${y - 16} ${x + 15} ${y - 4} L${x + 16} ${y + 14} L${x + 7} ${y + 5} L${x + 3} ${y + 18} L${x - 4} ${y + 6} L${x - 13} ${y + 15}Z`, sea, 3.5);
    const [px, py] = pick<[number, number]>(mood, [101, 188], [101, 186], [101, 208]);
    return [
      G(
        'body',
        posed(pick(mood, 'rotate(0)', 'translate(0 -8)', 'translate(0 8)'), tail),
        P('M160 164 L180 140 L184 164 L206 160 L192 180 L208 196 L186 196Z M56 168 L46 144 L68 160Z', fin, 3.5),
        tube(coil, sea, 30),
        L('M150 172 Q180 186 170 204 Q154 222 101 218 Q50 216 40 200', belly, 7),
        L('M160 214 l6 10 M130 221 l2 11 M100 223 l0 11 M70 220 l-3 11 M44 212 l-8 8', deep, 4),
        P('M66 134 L58 176 L76 206 L126 206 L144 176 L136 134Z', sea),
        P('M80 138 L74 176 L86 204 L116 204 L128 176 L122 138Z', belly, 3.5),
        L('M78 160 L101 168 L124 160 M77 176 L101 186 L125 176', '#b4c27c', 3.5),
      ),
      G(
        'head',
        drop(
          mood,
          'translate(0 14) rotate(-7 101 120)',
          crest,
          flip(crest),
          horns,
          flip(horns),
          P('M84 40 L92 12 L101 28 L112 4 L120 40Z', fin2),
          P('M52 80 L64 46 L101 32 L138 46 L150 80 L166 96 L146 108 L152 128 L132 134 L120 152 L101 156 L82 152 L70 134 L50 128 L56 108 L36 96Z', sea),
          F('M126 42 L140 52 L150 80 L166 96 L146 108 L152 128 L132 134 L120 152 L108 155 Q152 110 126 42Z', deep),
          P('M68 108 Q101 90 134 108 L130 122 Q101 140 72 122Z', lt, 3),
          P('M86 100 l7 8 l-11 1Z M116 100 l-7 8 l11 1Z', INK, 2),
          P('M101 48 l8 11 l-8 13 l-8 -13Z', '#f2b632', 3),
          sharpEye(mood, 76, 80, 1, '#f2a012'),
          sharpEye(mood, 126, 80, -1, '#f2a012'),
          brows(mood, 63, 52, 150, 18, INK, 10),
          mouth,
          pick(mood, barbel('M72 108 Q34 112 30 140 Q28 158 12 156') + barbel('M130 108 Q168 112 172 140 Q174 158 192 154'), barbel('M72 108 Q34 112 26 92 Q20 72 6 86') + barbel('M130 108 Q168 112 176 92 Q182 72 198 84'), barbel('M72 110 Q48 134 50 170 Q52 190 36 196') + barbel('M130 110 Q154 134 152 170 Q150 190 168 194')),
          ring(160, 116, 7),
        ),
        mood === 'down' ? zzz('#cfe6f2') : '',
      ),
      G('feet', orb(px, py, pick(mood, 20, 24, 17))),
      G('arm-h', tube(pick(mood, 'M68 152 Q42 180 74 192', 'M68 150 Q30 146 28 118', 'M68 154 Q46 182 52 206'), sea, 15), pick(mood, claw(78, 192), claw(28, 112), claw(52, 208))),
      G('arm-v', tube(pick(mood, 'M134 152 Q160 180 128 192', 'M134 150 Q172 146 174 118', 'M134 154 Q156 182 150 206'), sea, 15), pick(mood, claw(124, 192), claw(174, 112), claw(150, 208))),
      mood === 'won' ? sparks('#ffd84a', [[14, 14, 10], [188, 16, 11], [200, 124, 8], [6, 196, 8]]) + bubbles('#9fe8dc', [[184, 44, 6], [18, 56, 4]]) : '',
    ].join('');
  },
};

/** Leuchtlinie; bei Müdigkeit glimmt sie nur noch schwach. */
const vein = (mood: Mood, d: string, color: string, width = 3) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${mood === 'down' ? width * 0.5 : width}" stroke-linecap="round" stroke-linejoin="round" opacity="${mood === 'down' ? 0.55 : 1}"/>`;
const motes = (color: string, list: [number, number, number][]) => list.map(([x, y, r]) => C(x, y, r * 2.2, color, { opacity: 0.25 }) + C(x, y, r, color)).join('');
const aura = (mood: Mood, color: string, cx: number, cy: number, rx: number, ry: number) => E(cx, cy, rx, ry, color, { opacity: pick(mood, 0.16, 0.3, 0.07) });

const WILD_DRAW: FigureSet = {
  crab: (mood) => {
    const [k, k2, plate, glow] = ['#6d1b2e', '#3c0d22', '#8f2a35', '#ff9b2e'];
    const claw = () =>
      tube('M146 160 Q184 164 182 128', k2, 17) +
      posed(
        pick(mood, 'rotate(0)', 'translate(0 -20) rotate(-4 180 110)', 'translate(20 80) scale(.84) rotate(40 178 122)'),
        P('M168 136 L154 114 L166 108 L156 88 L166 70 L162 46 L180 66 L174 82 L182 92 L172 104 L184 116Z', k),
        posed(`rotate(${pick(mood, 0, 12, -14)} 182 120)`, P('M170 124 L182 100 L190 76 L180 44 L198 58 L204 46 L206 74 L212 92 L206 104 L212 112 L200 132 L182 140 L168 136Z', k), F('M198 66 L206 92 L200 126 L190 134 Q204 104 198 66Z', k2), vein(mood, 'M188 68 L196 86 L188 100 L196 114 L186 130', glow)),
        teeth('M166 66 l12 6 l-9 4Z M170 86 l10 8 l-10 2Z M186 68 l-9 7 l9 3Z', 1.5),
      );
    const leg = (d: string) => tube(d, k2, 10);
    const legs = leg('M142 190 L178 194 L190 229') + leg('M132 204 L158 212 L162 231') + leg('M150 176 L198 168 L210 208');
    const stalk = (x: number, d: 1 | -1) => {
      const y = pick(mood, 80, 68, 96);
      return tube(`M${101 - d * 22} 134 L${x} ${y + 8}`, k, 11) + P(`M${x - 22} ${y - 4} L${x - 30 * d} ${y - 36} L${x - 4} ${y - 18} L${x + 18} ${y - 12} L${x + 24} ${y + 4} L${x + 12} ${y + 18} L${x - 14} ${y + 16}Z`, k) + glowEye(mood, x, y, d, '#ffd23a');
    };
    const mouth = pick(
      mood,
      P('M68 168 Q101 184 136 164 L126 190 L101 198 L78 190Z', '#17040c') + teeth('M72 170 l8 15 l7 -10 l7 8 l7 -9 l7 9 l8 -12 l7 8 l9 -15 Q101 184 72 170Z M84 192 l6 -10 l5 14Z M108 196 l7 -14 l5 9Z', 1.5),
      P('M62 160 Q101 176 142 156 L128 196 L101 208 L74 196Z', '#17040c') + E(101, 194, 18, 8, glow, { opacity: 0.6 }) + teeth('M66 162 l10 18 l8 -12 l8 13 l9 -12 l9 12 l9 -15 l8 11 l11 -21 Q101 176 66 162Z M78 197 l8 -13 l6 20Z M110 204 l7 -19 l7 9Z', 1.5),
      L('M78 188 Q101 170 124 188', INK, 5) + teeth('M86 180 l4 11 l7 -14Z M108 177 l6 13 l4 -8Z', 1.5),
    );
    return [
      aura(mood, glow, 101, 214, 100, 20),
      G('feet', legs, flip(legs)),
      G(
        'body',
        P('M30 158 L18 132 L50 142 L48 112 L72 134 L82 104 L101 128 L120 104 L130 134 L154 112 L152 142 L184 132 L172 158 L154 198 L126 214 L76 214 L48 198Z', k),
        P('M50 152 L76 138 L101 150 L126 138 L152 152 L140 168 L101 160 L62 168Z', plate, 3),
        F('M154 144 L172 158 L154 198 L126 212 Q162 184 154 144Z', k2),
        vein(mood, 'M44 160 L62 176 L54 190 M158 160 L140 176 L148 190 M101 130 L101 152 M82 120 L86 140 M120 120 L116 140', glow),
      ),
      G('head', drop(mood, 'translate(0 8)', stalk(70, 1), stalk(132, -1), brows(mood, pick(mood, 54, 40, 68), 44, 158, 18, INK, 9), mouth), mood === 'down' ? zzz(glow) : ''),
      G('arm-h', flip(claw())),
      G('arm-v', claw()),
      mood === 'won' ? motes(glow, [[14, 30, 4], [101, 24, 4], [190, 24, 3], [62, 16, 2.5], [144, 18, 2.5]]) : '',
    ].join('');
  },
  jellyfish: (mood) => {
    const [v, v2, v3, glow, pink] = ['#33246b', '#1c1244', '#4d338f', '#4ef0ff', '#e04fd0'];
    const tent = (d: string, w: number, c: string, g: string) => tube(d, c, w) + vein(mood, d, g, 2.5);
    const t = pick(
      mood,
      ['M58 122 Q30 148 54 166 Q76 186 46 204 Q36 214 46 230', 'M84 128 Q104 152 80 170 Q62 188 90 204 Q102 214 82 232', 'M118 128 Q96 152 124 170 Q144 188 114 206 Q102 218 126 232'],
      ['M58 122 Q20 130 30 160 Q40 186 10 196 Q-2 204 8 220', 'M84 128 Q106 152 78 172 Q56 190 80 206 Q92 218 68 232', 'M118 128 Q94 152 126 170 Q150 188 124 206 Q112 220 142 232'],
      ['M58 122 Q48 170 58 196 Q56 224 14 224', 'M84 128 Q92 170 78 196 Q72 226 100 230', 'M118 128 Q108 170 124 196 Q134 226 164 228'],
    );
    const armR = pick(mood, 'M148 116 Q190 132 168 160 Q150 184 186 190 Q204 196 196 216', 'M148 112 Q196 120 186 88 Q176 66 200 56 Q212 46 200 30', 'M148 124 Q178 158 160 188 Q150 222 196 226');
    const armL = pick(mood, 'M54 116 Q12 132 34 160 Q52 184 16 190 Q-2 196 6 216', 'M54 112 Q6 120 16 88 Q26 66 2 56 Q-2 46 2 30', 'M54 124 Q24 158 42 188 Q52 222 6 226');
    const mouth = pick(
      mood,
      P('M76 108 Q101 120 126 108 L114 122 L101 126 L88 122Z', '#0c0620', 3) + teeth('M80 110 l5 11 l6 -8Z M110 116 l6 7 l5 -13Z', 1.2),
      P('M70 102 Q101 114 132 100 Q124 138 101 138 Q78 136 70 102Z', '#0c0620', 3) + E(101, 129, 13, 6, glow, { opacity: 0.7 }) + teeth('M75 105 l6 13 l7 -9 l7 8 l6 -6 l6 7 l7 -10 l6 7 l7 -13 Q101 114 75 105Z', 1.2),
      L('M84 122 Q101 108 118 122', INK, 4.5),
    );
    return [
      aura(mood, glow, 101, 82, 100, 78),
      G('feet', tent(t[0]!, 8, v3, glow), tent(t[1]!, 9, v2, pink), tent(t[2]!, 8, v3, glow)),
      G('arm-h', tent(armL, 10, v, glow)),
      G('arm-v', tent(armR, 10, v, glow)),
      G('body', P('M50 108 L54 148 L68 124 L76 158 L90 128 L101 150 L112 128 L126 158 L134 124 L148 148 L152 108Z', '#7a2a8c', 3.5)),
      G(
        'head',
        drop(
          mood,
          'translate(0 28) rotate(-8 101 90)',
          P('M28 112 Q14 52 58 30 L46 2 L80 22 L101 -4 L122 22 L156 2 L144 30 Q188 52 174 112 L192 132 L160 122 L148 138 L132 114 L116 132 L101 112 L86 132 L70 114 L54 138 L42 122 L10 132Z', v),
          F('M140 34 Q182 58 174 112 L192 132 L160 122 L150 110 Q164 66 140 34Z', v2),
          P('M58 40 Q101 18 144 40 Q128 52 101 52 Q74 52 58 40Z', v3, 3),
          vein(mood, 'M101 24 L101 44 M101 34 L86 28 M101 34 L116 28 M40 100 Q36 68 58 48 M162 100 Q166 68 144 48 M32 112 L48 104 L60 112 M170 112 L154 104 L142 112', glow),
          P('M101 50 l8 9 l-8 12 l-8 -12Z', pink, 3),
          glowEye(mood, 76, 82, 1, glow),
          glowEye(mood, 126, 82, -1, glow),
          brows(mood, 66, 52, 150, 16, INK, 8),
          mouth,
        ),
        mood === 'down' ? zzz(glow) : '',
      ),
      mood === 'won' ? motes(glow, [[30, 16, 3], [178, 148, 3.5], [22, 140, 3], [184, 4, 2.5]]) : mood === 'normal' ? motes(glow, [[18, 46, 2.5], [188, 70, 2]]) : '',
    ].join('');
  },
  pufferfish: (mood) => {
    const [k, k2, belly, glow, fin] = ['#2f4a3a', '#172b27', '#8f9a6a', '#d8ff3e', '#4a2b5e'];
    const [rx, ry, cy] = pick<[number, number, number]>(mood, [68, 66, 128], [74, 72, 122], [68, 50, 174]);
    const n = 14;
    const spikes = Array.from({ length: n }, (_, i) => {
      const a = (Math.PI * 2 * i) / n + 0.22;
      const len = mood === 'down' ? 16 : mood === 'won' ? 36 : 30;
      const at = (ang: number, extra: number) => [Math.round(101 + Math.cos(ang) * (rx + extra)), Math.round(Math.min(230, cy + Math.sin(ang) * (ry + extra)))];
      const [x1, y1] = at(a - 0.15, -6);
      const [x2, y2] = at(a + (mood === 'down' ? 0.3 : 0.05), Math.min(len, 36));
      const [x3, y3] = at(a + 0.15, -6);
      return P(`M${x1} ${y1} L${x2} ${y2} L${x3} ${y3}Z`, k2, 3.5) + C(x2!, y2!, 3, glow, { opacity: mood === 'down' ? 0.4 : 1 });
    }).join('');
    const finR = posed(pick(mood, 'rotate(0 164 140)', 'rotate(-36 160 134)', 'translate(-6 34) rotate(28 164 140)'), P('M156 134 L190 106 L186 126 L210 122 L194 140 L212 156 L188 156 L192 180 L172 166 L158 164Z', fin), vein(mood, 'M166 144 L190 126 M168 150 L198 146 M164 156 L186 166', '#c77dff', 2.5));
    const mouth = pick(
      mood,
      P('M66 148 Q101 164 136 146 L124 170 L101 176 L78 170Z', '#07140f') + teeth('M70 150 l8 15 l8 -10 l7 9 l8 -9 l8 9 l8 -12 l7 7 l8 -14 Q101 164 70 150Z M84 171 l6 -10 l6 13Z M108 175 l6 -13 l6 8Z', 1.5),
      P('M62 142 Q101 160 140 140 Q132 186 101 188 Q70 184 62 142Z', '#07140f') + E(101, 174, 20, 9, glow, { opacity: 0.6 }) + teeth('M66 145 l9 18 l8 -11 l9 12 l9 -10 l9 10 l9 -14 l7 10 l10 -18 Q101 160 66 145Z M78 179 l8 -13 l7 20Z M108 186 l7 -19 l8 10Z', 1.5),
      L('M80 192 Q101 176 122 192', INK, 5) + teeth('M90 184 l3 10 l7 -13Z', 1.5),
    );
    const dy = mood === 'down' ? 44 : mood === 'won' ? -6 : 0;
    return [
      aura(mood, glow, 101, cy, 104, ry + 30),
      G('feet', flip(P(`M76 ${cy + ry - 12} L52 ${Math.min(232, cy + ry + 22)} L72 ${cy + ry + 12} L80 ${Math.min(232, cy + ry + 26)} L96 ${cy + ry - 4}Z`, fin, 3.5)), P(`M76 ${cy + ry - 12} L52 ${Math.min(232, cy + ry + 22)} L72 ${cy + ry + 12} L80 ${Math.min(232, cy + ry + 26)} L96 ${cy + ry - 4}Z`, fin, 3.5)),
      G('arm-h', flip(finR)),
      G('arm-v', finR),
      G(
        'body',
        spikes,
        E(101, cy, rx, ry, k, { stroke: INK, 'stroke-width': 4 }),
        F(`M${101 - rx + 10} ${cy + 16} Q101 ${cy + 4} ${101 + rx - 10} ${cy + 16} Q${101 + rx - 20} ${cy + ry - 4} 101 ${cy + ry - 3} Q${101 - rx + 20} ${cy + ry - 4} ${101 - rx + 10} ${cy + 16}Z`, belly),
        F(`M${101 + rx - 24} ${cy - ry + 14} Q${101 + rx + 2} ${cy - 6} ${101 + rx - 10} ${cy + 26} Q${101 + rx - 10} ${cy - 22} ${101 + rx - 24} ${cy - ry + 14}Z`, k2),
      ),
      G(
        'head',
        posed(
          `translate(0 ${dy})`,
          P('M72 76 L60 38 L86 62 L101 24 L116 62 L142 38 L130 76 L101 68Z', fin, 3.5),
          vein(mood, 'M101 68 L101 40 M86 70 L68 48 M116 70 L134 48 M54 138 L66 128 L60 116 M148 138 L136 128 L142 116', glow, 2.5),
          glowEye(mood, 75, 108, 1, glow),
          glowEye(mood, 127, 108, -1, glow),
          brows(mood, 90, 50, 152, 16, INK, 9),
        ),
        mouth,
        mood === 'down' ? zzz(glow, 168, 80) : '',
      ),
      mood === 'won' ? motes(glow, [[14, 30, 4], [186, 28, 3], [12, 214, 2.5]]) : '',
    ].join('');
  },
  seagull: (mood) => {
    const [w, sh, gr, gr2, glow, beak] = ['#8d93ad', '#5d6283', '#2c2f52', '#171a35', '#5ce6ff', '#c99a3a'];
    const wingR = () =>
      posed(
        pick(mood, 'rotate(0)', 'translate(146 146) rotate(-16) scale(.88) translate(-134 -140)', 'translate(134 140) rotate(46) scale(.7) translate(-134 -140)'),
        P('M126 134 L150 104 L180 90 L210 56 L200 98 L212 106 L196 124 L210 142 L190 148 L202 174 L178 168 L182 196 L160 176 L156 196 L130 176Z', gr),
        F('M180 92 L204 66 L196 100 L206 108 L190 122 L202 140 L184 144 L192 166 L172 160 Q196 124 180 92Z', gr2),
        L('M132 142 L154 110 L206 62', gr2, 7),
        vein(mood, 'M140 146 L172 124 L198 104 M144 158 L170 148 L196 144 M146 166 L166 170 L178 188', glow),
      );
    const beakTop = pick(mood, 'M86 84 L40 90 L18 108 L22 122 L34 108 L50 104 L90 106Z', 'M86 76 L38 62 L16 74 L18 90 L32 78 L88 96Z', 'M88 86 L48 108 L40 130 L54 118 L64 114 L94 106Z');
    const beakLow = pick(mood, 'M86 106 L46 112 L58 122 L90 116Z', 'M88 96 L40 116 L48 126 L92 112Z', 'M92 106 L66 126 L80 126 L98 112Z');
    return [
      aura(mood, glow, 101, 130, 104, 96),
      G('feet', L('M84 196 L76 224 M54 231 L76 222 L96 232 M78 224 L76 236 M118 196 L126 224 M106 232 L126 222 L148 231 M126 224 L128 236', INK, 11), L('M84 196 L76 224 M54 231 L76 222 L96 232 M118 196 L126 224 M106 232 L126 222 L148 231', beak, 5)),
      G('arm-h', flip(wingR())),
      G(
        'body',
        P('M62 126 L50 160 L62 166 L56 184 L76 186 L74 204 L94 196 L101 214 L110 196 L130 204 L126 186 L148 184 L140 166 L154 160 L140 126Z', w),
        F('M140 130 L152 160 L140 166 L146 182 L126 186 L130 202 L112 196 L101 212 Q146 176 140 130Z', sh),
        vein(mood, 'M101 148 L92 164 L106 170 L96 188', glow),
      ),
      G(
        'head',
        drop(
          mood,
          'translate(0 18) rotate(-9 101 130)',
          // Sturmschopf.
          P('M84 44 L80 8 L98 28 L108 -4 L116 26 L146 6 L134 38 L166 34 L142 56 L170 68 L140 74Z', gr),
          P('M60 82 L68 50 L92 36 L122 40 L142 56 L146 80 L164 96 L142 100 L154 122 L130 118 L132 140 L101 150 L72 138 L60 112Z', w),
          F('M126 44 L142 56 L146 80 L164 96 L142 100 L154 122 L130 118 L132 140 L104 149 Q142 112 126 44Z', sh),
          P('M58 68 L90 40 L130 50 L156 76 L120 66 L101 86 L82 66Z', gr2, 3),
          P(beakLow, '#8a6428'),
          P(beakTop, beak),
          mood === 'won' ? F('M78 96 L42 114 L84 108Z', '#1c0810') + teeth('M68 90 l4 10 l6 -8Z M52 92 l3 8 l6 -6Z', 1.2) : '',
          vein(mood, 'M101 34 L106 12 M118 40 L136 18 M134 56 L152 42', glow, 2.5),
          glowEye(mood, 80, 76, 1, glow),
          glowEye(mood, 122, 76, -1, glow),
          brows(mood, 61, 56, 146, 14, INK, 9),
        ),
        mood === 'down' ? zzz(glow) : '',
      ),
      G('arm-v', wingR()),
      mood === 'won' ? L('M20 14 L34 32 L24 34 L40 56 M182 6 L170 24 L180 28 L166 46', glow, 4) + motes(glow, [[12, 80, 3], [196, 204, 3]]) : '',
    ].join('');
  },
  octopus: (mood) => {
    const [k, k2, hi, glow, horn] = ['#4a1f5e', '#2a0f3c', '#6e3488', '#ff4fd8', '#d8c8a0'];
    const arm = (d: string, c = k) => tube(d, c, 19) + `<path d="${d}" fill="none" stroke="${glow}" stroke-width="5.5" stroke-linecap="round" stroke-dasharray="0.1 18" opacity="${mood === 'down' ? 0.45 : 1}"/>`;
    const back = pick(
      mood,
      ['M70 160 Q34 166 36 198 Q40 228 8 214 Q-2 206 6 198', 'M86 172 Q66 198 76 216 Q78 232 48 228'],
      ['M70 160 Q30 162 34 194 Q34 226 6 204 Q-2 192 8 186', 'M86 172 Q62 198 76 216 Q78 232 48 228'],
      ['M70 178 Q48 212 4 222', 'M86 182 Q72 226 30 230'],
    );
    const front = pick(mood, 'M62 146 Q14 160 10 118 Q8 80 34 78 Q48 82 40 94', 'M62 136 Q12 130 10 80 Q10 36 36 28 Q52 30 46 46', 'M62 168 Q34 192 32 214 Q30 232 4 228');
    const mouth = pick(
      mood,
      P('M70 126 Q101 144 136 120 L124 148 L101 158 L80 148Z', '#14061c') + teeth('M74 128 l8 16 l7 -10 l8 10 l8 -10 l8 9 l8 -13 l7 6 l8 -14 Q101 144 74 128Z M86 150 l5 -9 l6 14Z M108 155 l6 -13 l5 7Z', 1.5),
      P('M64 118 Q101 136 140 114 Q134 166 101 170 Q72 164 64 118Z', '#14061c') + E(101, 156, 19, 9, glow, { opacity: 0.6 }) + teeth('M68 121 l9 19 l8 -12 l9 13 l9 -11 l9 11 l9 -15 l7 10 l10 -20 Q101 136 68 121Z M80 160 l8 -13 l7 20Z M108 168 l7 -19 l8 9Z', 1.5),
      L('M80 150 Q101 132 122 150', INK, 5) + teeth('M88 143 l4 10 l7 -14Z M108 138 l6 14 l4 -10Z', 1.5),
    );
    return [
      aura(mood, glow, 101, 110, 100, 100),
      G('feet', arm(back[0]!, k2), arm(back[1]!), flip(arm(back[0]!, k2), arm(back[1]!))),
      G('arm-h', arm(front)),
      G('arm-v', flip(arm(front))),
      G('body', P('M58 142 L144 142 L156 184 L136 174 L128 198 L114 178 L101 202 L88 178 L74 198 L66 174 L46 184Z', k)),
      G(
        'head',
        posed(
          'translate(10 16) scale(.9)',
          drop(
            mood,
            'translate(0 30) rotate(-7 101 110)',
            P('M62 52 Q30 46 30 2 Q46 28 66 26 L80 40Z', horn),
            flip(P('M62 52 Q30 46 30 2 Q46 28 66 26 L80 40Z', horn)),
            P('M50 150 L40 122 L22 108 L44 96 Q38 40 74 28 L82 6 L96 24 L101 -4 L108 24 L122 6 L128 28 Q164 40 158 96 L180 108 L162 122 L152 150 Q101 170 50 150Z', k),
            F('M132 34 Q162 52 158 96 L180 108 L162 122 L152 150 L128 158 Q158 100 132 34Z', k2),
            P('M62 84 L101 56 L140 84 L150 98 L101 90 L52 98Z', hi, 3),
            vein(mood, 'M101 14 L101 56 M101 34 L82 22 M101 34 L120 22 M62 60 L76 70 L70 82 M140 60 L126 70 L132 82 M52 120 L62 130 L56 142 M150 120 L140 130 L146 142', glow),
            glowEye(mood, 76, 104, 1, '#ffd23a'),
            glowEye(mood, 126, 104, -1, '#ffd23a'),
            brows(mood, 87, 50, 152, 16, INK, 10),
            mouth,
          ),
        ),
        mood === 'down' ? zzz(glow, 172, 74) : '',
      ),
      mood === 'won' ? motes(glow, [[101, 3, 3], [186, 14, 3.5], [14, 148, 3], [192, 152, 3]]) : '',
    ].join('');
  },
  shark: (mood) => {
    const [k, k2, belly, glow] = ['#1d3150', '#0f1b30', '#59708a', '#ff3d5a'];
    const finR = posed(
      pick(mood, 'rotate(0)', 'translate(142 136) rotate(-32) scale(.72) translate(-142 -136)', 'translate(142 136) rotate(30) translate(-142 -136)'),
      P('M138 118 L172 130 L208 156 L196 162 L212 192 L190 184 L188 198 L172 178 L138 160Z', k),
      F('M172 132 L204 156 L192 160 L206 188 L188 178 Q190 152 172 132Z', k2),
      vein(mood, 'M146 138 L174 148 L194 174 M160 160 L174 170', '#54e8ff', 2.5),
    );
    const mouth = pick(
      mood,
      P('M52 96 Q101 122 156 86 L142 134 L101 150 L68 136Z', '#12040c') + teeth('M55 98 l7 18 l8 -10 l6 18 l8 -12 l7 17 l8 -15 l8 15 l8 -17 l8 13 l8 -21 l8 11 l7 -18 l10 -6 Q101 122 55 98Z') + teeth('M68 133 l8 -11 l6 17 l9 -12 l7 16 l8 -13 l8 12 l8 -18 l8 9 l10 -18 L141 135 L101 149 L69 137Z'),
      P('M46 90 Q101 112 158 78 Q154 158 101 168 Q54 158 46 90Z', '#12040c') + E(101, 150, 26, 12, glow, { opacity: 0.6 }) + teeth('M50 92 l8 21 l8 -11 l7 20 l9 -14 l8 19 l10 -17 l9 16 l9 -19 l9 13 l9 -23 l8 11 l10 -28 Q101 112 50 92Z') + teeth('M64 142 l10 -12 l6 20 l11 -12 l9 17 l10 -15 l9 13 l9 -21 l10 7 L142 140 Q126 164 101 167 Q78 164 64 142Z'),
      L('M64 136 Q101 108 140 134', INK, 5) + teeth('M80 125 l4 13 l8 -17Z M114 116 l7 16 l5 -11Z'),
    );
    const tail = P('M140 186 L170 194 L184 158 L212 132 L202 174 L188 196 L212 232 L180 214 L168 226 L152 220 L128 212Z', k2) + vein(mood, 'M150 204 L182 198 L200 154', glow);
    return [
      aura(mood, glow, 101, 110, 100, 100),
      G('body', posed(pick(mood, 'rotate(0)', 'rotate(-10 140 200)', 'translate(0 4)'), tail)),
      G('arm-h', flip(finR)),
      G('feet', P('M64 202 L24 228 L52 224 L60 236 L76 222 L98 214Z', k2), flip(P('M64 202 L24 228 L52 224 L60 236 L76 222 L98 214Z', k2))),
      G(
        'body',
        P('M58 108 L40 128 L52 134 L34 160 L52 164 L46 190 L62 206 L101 224 L140 206 L156 190 L150 164 L168 160 L150 134 L162 128 L144 108Z', k),
        P('M74 126 L66 176 L78 210 L101 222 L124 210 L136 176 L128 126Z', belly, 3.5),
        vein(mood, 'M58 150 l18 8 M54 168 l20 8 M58 186 l18 7 M144 150 l-18 8 M148 168 l-20 8 M144 186 l-18 7 M101 170 L94 186 L108 194 L101 210', glow),
      ),
      G(
        'head',
        drop(
          mood,
          'translate(0 14) rotate(8 101 120)',
          P('M76 40 L104 16 L140 -6 L130 14 L142 20 L128 26 L136 52Z', k2),
          P('M44 118 L22 104 L42 92 L28 70 L54 66 Q66 30 101 24 Q136 30 148 66 L174 70 L160 92 L180 104 L158 118 L168 138 L144 134 L130 158 L101 168 L72 158 L58 134 L34 138Z', k),
          P('M50 100 Q101 128 158 88 L152 128 L130 154 L101 164 L72 154 L52 128Z', belly, 3),
          F('M132 36 Q146 48 148 66 L174 70 L160 92 L152 96 Q156 60 132 36Z', k2),
          vein(mood, 'M101 28 L101 46 M84 34 L90 46 M118 34 L112 46 M40 72 L58 80 M162 76 L144 82 M38 104 L54 108 M164 104 L150 108', glow),
          glowEye(mood, 75, 70, 1, glow),
          glowEye(mood, 129, 70, -1, glow),
          brows(mood, 53, 48, 154, 16, INK, 10),
          mouth,
        ),
        mood === 'down' ? zzz('#54e8ff') : '',
      ),
      G('arm-v', finR),
      mood === 'won' ? motes(glow, [[14, 40, 4], [186, 24, 3.5], [10, 208, 2.5], [196, 108, 2.5]]) : '',
    ].join('');
  },
  'tide-dragon': (mood) => {
    const [sea, deep, abyss, belly, fin, glow, gold, horn] = ['#10505e', '#08303f', '#2a1c5c', '#1d7d78', '#3b2a86', '#4dffe1', '#ffc23a', '#d9d2bc'];
    // Riesige Flossenschwingen, gezeichnet rechts und gespiegelt.
    const wing = () =>
      posed(
        pick(mood, 'rotate(0)', 'translate(130 130) rotate(-9) translate(-130 -130)', 'translate(130 140) rotate(32) scale(.62) translate(-130 -140)'),
        P('M122 130 L140 66 L168 30 L212 -6 L200 34 L212 44 L196 66 L212 88 L192 98 L210 128 L186 128 L198 162 L172 152 L176 184 L148 160 L130 166Z', fin),
        F('M146 74 L200 12 L190 46 L200 54 L184 74 L198 92 L178 102 L192 122 L170 122 L180 148 L156 140 L140 120Z', abyss),
        L('M126 132 L144 68 L170 32 L208 0 M146 82 L194 60 M140 108 L192 98 M138 128 L182 130 M136 146 L170 156', deep, 5),
        vein(mood, 'M130 126 L146 68 L172 36 L204 6 M150 84 L190 64 M148 108 L186 100 M146 128 L176 130', glow, 2.5),
      );
    const bighorn = () => P('M124 46 Q152 34 154 -4 Q178 20 166 48 L188 36 Q182 68 140 74Z', horn) + L('M140 44 l14 8 M150 28 l15 8 M155 12 l13 6', '#8c8468', 3);
    const coil = 'M138 158 Q200 172 190 204 Q176 234 101 228 Q26 228 12 200 Q6 178 36 170';
    const mouth = pick(
      mood,
      P('M64 112 Q101 132 138 108 L132 142 L101 160 L70 142Z', '#030d14') + E(101, 146, 17, 8, glow, { opacity: 0.55 }) + teeth('M67 114 l7 20 l7 -13 l5 8 l7 -9 l8 9 l8 -9 l6 8 l7 -10 l6 10 l7 -23 Q101 132 67 114Z', 1.5) + teeth('M71 141 l8 -13 l5 21Z M85 150 l5 -10 l5 16Z M107 157 l6 -17 l5 10Z M119 150 l8 -23 l5 15Z', 1.5),
      P('M58 104 Q101 126 144 100 Q146 164 101 184 Q56 164 58 104Z', '#030d14') + E(101, 156, 24, 17, glow, { opacity: 0.5 }) + E(101, 156, 11, 8, '#eafffb', { opacity: 0.9 }) + teeth('M61 107 l8 24 l8 -14 l7 10 l8 -10 l9 11 l9 -11 l8 10 l7 -13 l7 12 l10 -29 Q101 126 61 107Z', 1.5) + teeth('M66 152 l10 -13 l5 26Z M84 172 l7 -13 l6 21Z M106 181 l7 -22 l6 14Z M124 167 l9 -28 l5 14Z', 1.5),
      L('M70 140 Q101 114 134 138', INK, 6) + teeth('M82 130 l4 15 l8 -19Z M112 122 l7 18 l5 -12Z', 1.5),
    );
    const orb = (x: number, y: number, r: number) =>
      (mood === 'down' ? C(x, y, r + 6, glow, { opacity: 0.12 }) : C(x, y, r + 16, glow, { opacity: mood === 'won' ? 0.3 : 0.18 }) + C(x, y, r + 7, glow, { opacity: mood === 'won' ? 0.55 : 0.35 })) +
      C(x, y, r, mood === 'down' ? '#8fa8ac' : '#eafffb', { stroke: INK, 'stroke-width': 4 }) +
      vein(mood, `M${x - r * 0.6} ${y + r * 0.1} Q${x - r * 0.1} ${y - r * 0.8} ${x + r * 0.5} ${y - r * 0.2} Q${x + r * 0.4} ${y + r * 0.45} ${x} ${y + r * 0.2}`, mood === 'won' ? gold : '#2bb6a8', 3);
    const claw = (x: number, y: number) => P(`M${x - 17} ${y - 4} Q${x} ${y - 18} ${x + 17} ${y - 4} L${x + 18} ${y + 18} L${x + 8} ${y + 6} L${x + 3} ${y + 22} L${x - 4} ${y + 7} L${x - 14} ${y + 19}Z`, sea, 3.5) + teeth(`M${x + 12} ${y + 8} l6 10 l-2 -12Z M${x} ${y + 12} l3 10 l3 -12Z M${x - 12} ${y + 8} l-2 11 l7 -10Z`, 1.2);
    const barbel = (d: string) => L(d, INK, 8) + L(d, gold, 3.5);
    const [px, py] = pick<[number, number]>(mood, [101, 196], [101, 194], [101, 211]);
    return [
      aura(mood, glow, 101, 108, 108, 114),
      mood === 'won' ? L('M-2 214 Q-4 180 20 176 Q34 180 24 192 M204 214 Q206 180 182 176 Q168 180 178 192', glow, 5) : '',
      G('arm-h', flip(wing())),
      G('arm-v', wing()),
      G(
        'body',
        P('M178 186 L198 152 L194 178 L212 170 L200 196 L212 212 L188 208Z M24 190 L2 164 L28 170 L22 146 L42 166 L54 160 L48 182Z M58 222 L70 240 L84 226Z M126 226 L142 240 L150 222Z', fin, 3.5),
        tube(coil, sea, 34),
        L('M148 170 Q192 184 180 206 Q164 224 101 219 Q40 218 26 198', belly, 8),
        vein(mood, 'M166 218 l8 10 M138 228 l3 11 M104 230 l0 10 M70 228 l-4 11 M38 218 l-10 8 M164 176 l16 6', glow, 3),
        P('M62 136 L40 138 L58 156 L48 180 L70 208 L132 208 L154 180 L144 156 L162 138 L140 136Z', sea),
        P('M80 140 L72 178 L86 208 L116 208 L130 178 L122 140Z', deep, 3.5),
        vein(mood, 'M101 146 L101 208 M101 162 L84 154 M101 162 L118 154 M101 180 L80 174 M101 180 L122 174', glow),
      ),
      G(
        'head',
        drop(
          mood,
          'translate(0 16) rotate(-8 101 120)',
          bighorn(),
          flip(bighorn()),
          // Flossenkamm.
          P('M72 52 L68 14 L86 32 L101 -6 L116 32 L134 14 L130 52Z', fin),
          vein(mood, 'M101 46 L101 6 M84 46 L72 22 M118 46 L130 22', glow, 2.5),
          P('M48 82 L58 50 L101 30 L144 50 L154 82 L184 76 L164 100 L182 118 L154 116 L156 140 L134 140 L122 164 L101 174 L80 164 L68 140 L46 140 L48 116 L20 118 L38 100 L18 76Z', sea),
          F('M126 42 L144 50 L154 82 L184 76 L164 100 L182 118 L154 116 L156 140 L134 140 L122 164 L108 171 Q156 118 126 42Z', deep),
          P('M66 110 Q101 86 136 110 L132 122 Q101 144 70 122Z', belly, 3),
          P('M84 100 l9 9 l-13 2Z M118 100 l-9 9 l13 2Z', INK, 2),
          vein(mood, 'M40 98 L56 100 L62 114 M162 98 L146 100 L140 114 M66 56 L76 66 M136 56 L126 66 M58 126 L68 130 M144 126 L134 130', glow),
          P('M101 40 l11 15 l-11 20 l-11 -20Z', gold, 3),
          F('M101 45 l6 10 l-6 4Z', '#fff5cf'),
          glowEye(mood, 74, 80, 1, gold),
          glowEye(mood, 128, 80, -1, gold),
          brows(mood, 62, 46, 156, 20, INK, 11),
          mouth,
          pick(mood, barbel('M68 108 Q26 108 22 140 Q20 164 2 158') + barbel('M134 108 Q176 108 180 140 Q182 164 200 158'), barbel('M68 108 Q24 118 16 90 Q10 66 -2 82') + barbel('M134 108 Q178 118 186 90 Q192 66 204 82'), barbel('M68 112 Q36 136 40 172 Q42 196 24 202') + barbel('M134 112 Q166 136 162 172 Q160 196 178 202')),
        ),
        mood === 'down' ? zzz(glow, 178, 60) : '',
      ),
      G('feet', orb(px, py, pick(mood, 19, 23, 16))),
      G('arm-h', tube(pick(mood, 'M64 154 Q34 186 68 196', 'M62 150 Q22 150 24 124', 'M64 156 Q40 188 52 208'), sea, 17), pick(mood, claw(74, 196), claw(24, 116), claw(54, 208))),
      G('arm-v', tube(pick(mood, 'M138 154 Q168 186 134 196', 'M140 150 Q180 150 178 124', 'M138 156 Q162 188 150 208'), sea, 17), pick(mood, claw(128, 196), claw(178, 116), claw(148, 208))),
      mood === 'won' ? motes(glow, [[22, 30, 4], [182, 26, 4], [40, 4, 2.5], [164, 2, 2.5], [6, 142, 3], [198, 142, 3]]) : mood === 'normal' ? motes(glow, [[14, 40, 2.5], [192, 190, 2]]) : '',
    ].join('');
  },
};

export const KANTIG: FigureSet = fitted(KANTIG_DRAW, {
  crab: [0.95, 0],
  jellyfish: [0.99, 0],
  pufferfish: [0.93, 0],
  seagull: [0.95, 0],
  octopus: [0.98, 0],
  'tide-dragon': [0.98, 5],
});

export const WILD: FigureSet = fitted(WILD_DRAW, {
  crab: [0.9, 0],
  jellyfish: [0.98, 0],
  pufferfish: [0.92, 0],
  seagull: [0.93, 1],
  octopus: [0.95, 3],
  shark: [0.94, 0],
  'tide-dragon': [0.88, 8],
});
