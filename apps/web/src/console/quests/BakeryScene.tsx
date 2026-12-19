import { t } from '../../i18n';

const PRETZEL = 'M-12 10 C-22 -6 -10 -16 0 -6 C10 -16 22 -6 12 10 C6 18 -6 18 -12 10 Z M-8 -2 L8 12 M8 -2 L-8 12';

/**
 * Abschlussbild der Kette „Die verschlossene Backstube“ (#1770): selbst gezeichnetes SVG, die Tür geht auf, Dampf steigt, Brezeln wippen.
 * Für andere Ketten zeigt `open` dasselbe Haus mit der Beschriftung der Kette; Bewegung nur per CSS (`prefers-reduced-motion` stellt sie ab).
 */
export function BakeryScene({ label = t('riddle.sceneLabel') }: { label?: string }) {
  return (
    <svg className="kns-riddle-scene" viewBox="0 0 320 190" role="img" aria-label={label}>
      <rect width="320" height="190" fill="var(--kns-scene-sky, #f4dcae)" />
      <circle cx="268" cy="38" r="20" fill="#f7c95c" className="kns-scene-sun" />
      <path d="M0 160 H320 V190 H0 Z" fill="#8a6a45" />
      <path d="M0 160 H320" stroke="#6d5233" strokeWidth="3" />
      <rect x="50" y="62" width="220" height="100" fill="#c98f58" />
      <path d="M50 62 H270" stroke="#8d5d2e" strokeWidth="4" />
      {[0, 1, 2, 3, 4].map((i) => (
        <path key={i} d={`M50 ${82 + i * 20} H270`} stroke="#b57b45" strokeWidth="1.5" />
      ))}
      <path d="M40 66 L160 22 L280 66 Z" fill="#8b3b2d" />
      <path d="M40 66 L160 22 L280 66" fill="none" stroke="#5e241b" strokeWidth="4" strokeLinejoin="round" />
      <rect x="226" y="30" width="16" height="30" fill="#8a6a45" />
      <g className="kns-scene-steam" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity="0.7">
        <path d="M234 22 q-8 -8 0 -16 q8 -8 0 -16" />
        <path d="M240 18 q8 -8 0 -16" style={{ animationDelay: '0.8s' }} />
      </g>
      {/* Fenster mit Auslage */}
      <rect x="68" y="92" width="86" height="56" rx="4" fill="#ffe9b0" stroke="#6d4a26" strokeWidth="5" />
      <path d="M111 92 V148 M68 120 H154" stroke="#6d4a26" strokeWidth="3" />
      <g fill="none" stroke="#a8601c" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
        <g transform="translate(90 108) scale(0.6)">
          <path d={PRETZEL} />
        </g>
        <g transform="translate(132 108) scale(0.6)">
          <path d={PRETZEL} />
        </g>
        <g transform="translate(111 139) scale(0.6)">
          <path d={PRETZEL} />
        </g>
      </g>
      {/* Tür, geöffnet */}
      <rect x="182" y="90" width="58" height="72" rx="4" fill="#4a2f16" />
      <rect x="186" y="94" width="50" height="68" fill="#ffd27a" className="kns-scene-glow" />
      <g className="kns-scene-door">
        <rect x="182" y="90" width="58" height="72" rx="4" fill="#7b4f28" stroke="#4a2f16" strokeWidth="3" />
        <rect x="190" y="98" width="42" height="24" rx="2" fill="#936239" />
        <circle cx="193" cy="130" r="3.5" fill="#d6a53a" />
      </g>
      {/* Markise */}
      <g>
        {Array.from({ length: 10 }, (_, i) => (
          <path key={i} d={`M${60 + i * 20} 70 h20 v14 q-10 8 -20 0 z`} fill={i % 2 ? '#fff6e6' : '#c8412f'} />
        ))}
      </g>
      {/* Brezeln im Himmel */}
      <g fill="none" stroke="#a8601c" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round">
        <g transform="translate(30 40)">
          <g className="kns-scene-bob">
            <path d={PRETZEL} />
          </g>
        </g>
        <g transform="translate(296 108) scale(0.8)">
          <g className="kns-scene-bob" style={{ animationDelay: '0.6s' }}>
            <path d={PRETZEL} />
          </g>
        </g>
      </g>
      <g fill="#fff" className="kns-scene-twinkle">
        <path d="M80 30 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3z" />
        <path d="M200 18 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z" style={{ animationDelay: '0.5s' }} />
        <path d="M14 100 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z" style={{ animationDelay: '1s' }} />
      </g>
    </svg>
  );
}
