/*
 * Alle Figuren, Zeichen und Spielleiter als kleine, selbst gezeichnete SVGs. Form = Spielart, Kopfschmuck und
 * Brustschild = Zunft; so ist jede der dreißig Figuren für sich erkennbar.
 */
import type { ReactNode } from 'react';
import { type BondId, type CoachId, type FigureKind, type Guild, type ItemId, type Species, ITEM_IDS, type AugmentId } from '../data';
import { figureLook, GUILD_COLOR, SPECIES_TONE, type Tone } from './look';

const eyes = (x: number, y: number, gap = 12, line = '#2b2118'): ReactNode => (
  <g fill={line}>
    <circle cx={x - gap / 2} cy={y} r="2.8" />
    <circle cx={x + gap / 2} cy={y} r="2.8" />
    <path d={`M${x - 4} ${y + 6.5} q4 3.6 8 0`} fill="none" stroke={line} strokeWidth="2" strokeLinecap="round" />
  </g>
);

/** Kleines Zeichen der Zunft in einem Feld von 24 × 24. */
function guildGlyph(guild: Guild): ReactNode {
  switch (guild) {
    case 'baker':
      // Brezel
      return <path d="M7 18 C1 12 4 4 9 5 C13 6 14 12 17 17 M17 18 C23 12 20 4 15 5 C11 6 10 12 7 17 M7 18 q5 3 10 0" fill="none" strokeWidth="2.6" strokeLinecap="round" />;
    case 'tanner':
      // Stiefel
      return <path d="M8 4 h7 v10 l5 2 q2 1 2 4 H8 Z" strokeWidth="1.5" strokeLinejoin="round" />;
    case 'weaver':
      // Garnknäuel
      return (
        <g fill="none" strokeWidth="2" strokeLinecap="round">
          <circle cx="11" cy="12" r="7" />
          <path d="M6 8 q6 2 9 10 M5 13 q4 1 6 6 M10 5 q6 3 8 9 M17 16 q4 3 5 4" />
        </g>
      );
    case 'fisher':
      return <path d="M3 12 q6 -8 14 0 q-8 8 -14 0 Z M17 12 l5 -5 v10 Z" strokeWidth="1.5" strokeLinejoin="round" />;
    case 'orchard':
      // Apfel
      return <path d="M12 8 c5 -4 10 0 8 7 c-2 6 -5 7 -8 5 c-3 2 -6 1 -8 -5 c-2 -7 3 -11 8 -7 Z M12 8 q0 -4 4 -6" strokeWidth="1.8" strokeLinejoin="round" />;
    case 'juggler':
      return (
        <g strokeWidth="1">
          <circle cx="6" cy="16" r="4" />
          <circle cx="12" cy="6" r="4" />
          <circle cx="18" cy="16" r="4" />
        </g>
      );
  }
}

function speciesGlyph(species: Species): ReactNode {
  switch (species) {
    case 'chess':
      return <path d="M12 3 a4 4 0 0 1 2 7.5 L17 18 H7 l3 -7.5 A4 4 0 0 1 12 3 Z M5 19 h14 v3 H5 Z" />;
    case 'cards':
      return (
        <g>
          <rect x="4" y="5" width="11" height="16" rx="2" transform="rotate(-10 9 13)" fill="none" strokeWidth="2" />
          <rect x="10" y="3" width="11" height="16" rx="2" strokeWidth="1" />
        </g>
      );
    case 'dice':
      return <path fillRule="evenodd" d="M5 3 h14 q2 0 2 2 v14 q0 2 -2 2 H5 q-2 0 -2 -2 V5 q0 -2 2 -2 Z M8 6 a2 2 0 1 0 .1 0 Z M12 10 a2 2 0 1 0 .1 0 Z M16 14 a2 2 0 1 0 .1 0 Z" />;
    case 'ducks':
      return <path d="M10 8 a4.5 4.5 0 1 1 8 2 l3 1 -3 2 q0 8 -8 8 q-7 0 -8 -9 q4 3 8 2 q-1 -3 0 -6 Z" />;
    case 'blocks':
      return <path d="M2 13 h9 v9 H2 Z M13 13 h9 v9 h-9 Z M7.5 2 h9 v9 h-9 Z" />;
  }
}

export function BondIcon({ bond, className = 'tr-glyph' }: { bond: BondId; className?: string }) {
  const species = bond === 'chess' || bond === 'cards' || bond === 'dice' || bond === 'ducks' || bond === 'blocks';
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="currentColor" stroke="currentColor">
      {species ? speciesGlyph(bond) : guildGlyph(bond)}
    </svg>
  );
}

/** Kopfschmuck der Zunft; Ursprung = Mitte der Unterkante. */
function hat(guild: Guild): ReactNode {
  const c = GUILD_COLOR[guild];
  const s = { stroke: '#2b2118', strokeWidth: 2, strokeLinejoin: 'round' as const };
  switch (guild) {
    case 'baker':
      return (
        <g {...s} fill="#fffaf0">
          <path d="M-12 0 v-8 c-9 -1 -8 -15 2 -12 c3 -8 17 -8 20 0 c10 -3 11 11 2 12 v8 Z" />
          <path d="M-12 -5 h24" stroke={c} strokeWidth="3.5" />
        </g>
      );
    case 'tanner':
      return (
        <g {...s} fill={c}>
          <path d="M-15 0 c0 -18 30 -18 30 0 Z" />
          <path d="M-18 1 h40" strokeWidth="5" stroke={c} />
          <path d="M-13 -5 h26" stroke="#f3ddb4" strokeDasharray="3 3" />
        </g>
      );
    case 'weaver':
      return (
        <g {...s} fill={c}>
          <path d="M9 -20 L19 -30 M2 -22 L14 -32" strokeWidth="2.5" />
          <circle cx="0" cy="-10" r="11" />
          <path d="M-8 -16 q12 3 14 14 M-10 -9 q9 0 11 10 M-3 -20 q12 3 14 13" fill="none" stroke="#f8d6e6" strokeWidth="1.6" />
        </g>
      );
    case 'fisher':
      return (
        <g {...s} fill={c}>
          <path d="M-13 -3 c0 -20 26 -20 26 0 Z" />
          <path d="M-22 3 q22 -12 44 0 q-22 7 -44 0 Z" />
        </g>
      );
    case 'orchard':
      return (
        <g {...s}>
          <ellipse cx="0" cy="-1" rx="22" ry="5.5" fill="#e8c46a" />
          <path d="M-12 -2 c0 -16 24 -16 24 0 Z" fill="#e8c46a" />
          <circle cx="7" cy="-13" r="6" fill="#d23c35" />
          <path d="M7 -19 q4 -7 10 -4 q-4 6 -10 4" fill={c} />
        </g>
      );
    case 'juggler':
      return (
        <g {...s}>
          <path d="M-14 0 C-24 -8 -24 -16 -22 -20 C-14 -18 -8 -12 -5 -7 C-4 -18 -2 -24 0 -27 C4 -22 6 -14 5 -7 C9 -13 15 -18 22 -20 C24 -14 22 -7 14 0 Z" fill={c} />
          <g fill="#f4c430">
            <circle cx="-22" cy="-21" r="3.5" />
            <circle cx="0" cy="-28" r="3.5" />
            <circle cx="22" cy="-21" r="3.5" />
          </g>
        </g>
      );
  }
}

function chessBody(guild: Guild, t: Tone): ReactNode {
  const s = { fill: t.fill, stroke: t.line, strokeWidth: 2.6, strokeLinejoin: 'round' as const };
  const head: Record<Guild, ReactNode> = {
    baker: <circle cx="50" cy="33" r="17" {...s} />,
    tanner: <path d="M30 47 V17 h9 v7 h6 v-7 h10 v7 h6 v-7 h9 v30 Z" {...s} />,
    weaver: (
      <g {...s}>
        <path d="M31 47 L26 17 L38 27 L50 9 L62 27 L74 17 L69 47 Z" />
        <g fill={GUILD_COLOR.weaver}>
          <circle cx="26" cy="15" r="4" />
          <circle cx="50" cy="8" r="4" />
          <circle cx="74" cy="15" r="4" />
        </g>
      </g>
    ),
    fisher: <path d="M31 50 C32 30 36 20 46 16 L45 5 L55 13 C70 16 78 32 79 41 C77 48 70 48 65 43 L56 40 C58 45 66 47 67 50 Z" {...s} />,
    orchard: (
      <g {...s}>
        <path d="M46 3 h8 v7 h7 v7 h-7 v7 h-8 v-7 h-7 v-7 h7 Z" fill={GUILD_COLOR.orchard} />
        <path d="M33 47 C24 22 76 22 67 47 Z" />
      </g>
    ),
    juggler: (
      <g {...s}>
        <path d="M50 8 C66 20 70 34 62 47 H38 C30 34 34 20 50 8 Z" />
        <path d="M55 14 L45 28" />
        <circle cx="50" cy="7" r="4.5" fill="#f4c430" />
      </g>
    ),
  };
  return (
    <g>
      <path d="M33 50 h34 c-4 14 0 22 7 30 H26 c7 -8 11 -16 7 -30 Z" {...s} />
      <rect x="21" y="79" width="58" height="11" rx="4" {...s} fill={t.shade} />
      {head[guild]}
      <rect x="29" y="45" width="42" height="8" rx="4" {...s} fill={t.shade} />
      {eyes(guild === 'fisher' ? 55 : 50, guild === 'fisher' ? 27 : 33, guild === 'fisher' ? 10 : 12, t.line)}
    </g>
  );
}

function speciesBody(species: Exclude<Species, 'chess'>, t: Tone, cost: number): ReactNode {
  const s = { fill: t.fill, stroke: t.line, strokeWidth: 2.6, strokeLinejoin: 'round' as const };
  switch (species) {
    case 'cards':
      return (
        <g>
          <path d="M40 83 v8 h-7 M60 83 v8 h7" fill="none" stroke={t.line} strokeWidth="4" strokeLinecap="round" />
          <rect x="27" y="26" width="46" height="59" rx="6" {...s} />
          <path d="M33 31 c4 5 6 7 0 12 c-6 -5 -4 -7 0 -12 Z M67 68 c4 5 6 7 0 12 c-6 -5 -4 -7 0 -12 Z" fill="#c8402f" />
          {eyes(50, 46, 16, t.line)}
        </g>
      );
    case 'dice':
      return (
        <g>
          <path d="M23 43 L34 33 H80 L69 43 Z" {...s} fill={t.shade} />
          <path d="M69 43 L80 33 V78 L69 90 Z" {...s} fill={t.shade} />
          <rect x="23" y="43" width="46" height="47" rx="6" {...s} />
          {eyes(46, 58, 16, t.line)}
          <g fill={t.line}>
            {Array.from({ length: cost }, (_, i) => (
              <circle key={i} cx={46 + (i - (cost - 1) / 2) * 8} cy="81" r="2.8" />
            ))}
          </g>
        </g>
      );
    case 'ducks':
      return (
        <g>
          <path d="M16 62 q-9 -6 -8 -16 q10 2 17 10 q10 6 24 5 q10 -14 29 -6 q10 9 4 24 q-7 13 -32 13 q-31 0 -34 -30 Z" {...s} />
          <path d="M28 70 q10 14 29 5 q-6 -12 -29 -5 Z" {...s} fill={t.shade} />
          <circle cx="60" cy="43" r="18" {...s} />
          <path d="M75 45 q14 -3 18 3 q-6 9 -19 5 Z" {...s} fill="#f08427" />
          {eyes(63, 39, 11, t.line)}
        </g>
      );
    case 'blocks':
      return (
        <g>
          <rect x="19" y="65" width="30" height="26" rx="3" {...s} fill={t.shade} />
          <rect x="51" y="65" width="30" height="26" rx="3" {...s} fill="#7fae6a" />
          <rect x="30" y="31" width="40" height="34" rx="3" {...s} />
          <path d="M26 78 h16 M58 78 h16" stroke={t.line} strokeWidth="2" opacity=".5" />
          {eyes(50, 46, 16, t.line)}
        </g>
      );
  }
}

const HAT_AT: Readonly<Record<Exclude<Species, 'chess'>, string>> = {
  cards: 'translate(50 29)',
  dice: 'translate(50 40) scale(.95)',
  ducks: 'translate(59 29) scale(.82)',
  blocks: 'translate(50 33) scale(.95)',
};
const BADGE_AT: Readonly<Record<Species, [number, number]>> = { chess: [50, 68], cards: [50, 70], dice: [68, 66], ducks: [34, 66], blocks: [34, 78] };

function neutral(kind: 'snowman' | 'snowball'): ReactNode {
  const s = { fill: '#f4f8fc', stroke: '#5b7185', strokeWidth: 2.6 };
  return kind === 'snowman' ? (
    <g>
      <path d="M30 56 L12 44 M70 56 L88 44 M17 47 l-1 -9 M83 47 l1 -9" stroke="#6b4a2b" strokeWidth="3.5" strokeLinecap="round" fill="none" />
      <circle cx="50" cy="72" r="21" {...s} />
      <circle cx="50" cy="44" r="15" {...s} />
      <path d="M37 27 h26 l-4 -16 h-18 Z" fill="#44505c" />
      {eyes(50, 41, 12, '#26303a')}
      <path d="M50 45 l13 3 -13 3 Z" fill="#ee8a2a" />
    </g>
  ) : (
    <g>
      <circle cx="50" cy="60" r="28" {...s} />
      <path d="M32 48 q8 -12 22 -10" fill="none" stroke="#b9d0e4" strokeWidth="4" strokeLinecap="round" />
      {eyes(50, 58, 18, '#26303a')}
    </g>
  );
}

/** Eine Figur. `base`: Farbe des Sockels (Seite bzw. Kostenstufe). */
export function FigureArt({ figure, base, className = 'tr-art' }: { figure: FigureKind; base?: string; className?: string }) {
  const look = figureLook(figure);
  const { species, guild } = look;
  return (
    <svg viewBox="0 -4 100 104" className={className} aria-hidden="true">
      {base && <ellipse cx="50" cy="90" rx="38" ry="9" fill={base} />}
      {!species || !guild ? (
        neutral(figure === 'snowman' ? 'snowman' : 'snowball')
      ) : (
        <>
          {species === 'chess' ? chessBody(guild, SPECIES_TONE.chess) : speciesBody(species, SPECIES_TONE[species], look.cost)}
          {species !== 'chess' && <g transform={HAT_AT[species]}>{hat(guild)}</g>}
          <g transform={`translate(${BADGE_AT[species][0]} ${BADGE_AT[species][1]})`}>
            <circle r="10" fill={GUILD_COLOR[guild]} stroke="#fff" strokeWidth="1.6" />
            <g transform="translate(-7.2 -7.2) scale(.6)" fill="#fff" stroke="#fff">
              {guildGlyph(guild)}
            </g>
          </g>
        </>
      )}
    </svg>
  );
}

const COACH_FIGURE: Readonly<Record<CoachId, FigureKind>> = {
  roessel: 'chess-fisher',
  bruno: 'chess-tanner',
  herzeline: 'cards-weaver',
  joker: 'cards-juggler',
  wuerfel: 'dice-orchard',
  ente: 'ducks-orchard',
};
export function CoachArt({ coach, className = 'tr-art' }: { coach: CoachId; className?: string }) {
  return <FigureArt figure={COACH_FIGURE[coach]} className={className} />;
}

export function ItemIcon({ item, className = 'tr-glyph' }: { item: ItemId; className?: string }) {
  const s = { stroke: '#2b2118', strokeWidth: 1.4, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
  const art: Record<ItemId, ReactNode> = {
    cap: (
      <g {...s} fill="#d6493a">
        <path d="M4 17 C4 4 20 4 20 17 Z" />
        <path d="M3 17 h18 v4 H3 Z" fill="#f4e7cf" />
        <circle cx="12" cy="5" r="3" fill="#f4e7cf" />
      </g>
    ),
    scarf: (
      <g {...s} fill="#3f8f6c">
        <path d="M3 6 q9 6 18 0 v5 q-9 6 -18 0 Z" />
        <path d="M13 13 l6 -1 1 10 h-6 Z" />
        <path d="M15 22 v1.5 M18 22 v1.5" />
      </g>
    ),
    gloves: (
      <g {...s} fill="#3a76c0">
        <path d="M7 16 V8 c0 -7 10 -7 10 0 v2 c5 -2 6 3 2 6 l-2 2 Z" />
        <path d="M6 18 h11 v4 H6 Z" fill="#f4e7cf" />
      </g>
    ),
    sled: (
      <g {...s} fill="none">
        <path d="M3 10 h13 v5 H3 Z" fill="#c98242" />
        <path d="M2 20 h14 q6 0 6 -7 M6 15 v5 M13 15 v5" strokeWidth="2.2" />
      </g>
    ),
    boots: (
      <g {...s} fill="#e3b021">
        <path d="M6 3 h8 v11 l6 2 q2 1 2 5 H6 Z" />
        <path d="M6 7 h8" fill="none" />
      </g>
    ),
    thermos: (
      <g {...s} fill="#9aa6b2">
        <path d="M7 8 h10 v14 H7 Z" />
        <path d="M8 3 h8 v5 H8 Z" fill="#c0392b" />
        <path d="M7 13 h10" fill="none" />
      </g>
    ),
    sling: (
      <g {...s} fill="#c98242">
        <path d="M13 3 q8 -1 8 7 q-4 4 -8 2 q-3 -3 0 -9 Z" />
        <path d="M13 11 L4 21" strokeWidth="3.4" fill="none" stroke="#8d5a35" />
      </g>
    ),
    lantern: (
      <g {...s} fill="#f7c948">
        <path d="M9 3 h6 v3 H9 Z" fill="#4a4a4a" />
        <path d="M6 7 h12 l-2 12 H8 Z" />
        <path d="M7 20 h10 v2 H7 Z" fill="#4a4a4a" />
      </g>
    ),
  };
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      {art[item]}
    </svg>
  );
}

export function Coin({ className = 'tr-coin' }: { className?: string }) {
  // Eine Mutschel: achtzackiges Gebäck.
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M12 1 14.6 7 20 4.2 17.4 10 23 12 17.4 14 20 19.8 14.6 17 12 23 9.4 17 4 19.8 6.6 14 1 12 6.6 10 4 4.2 9.4 7Z" fill="#e3a52f" stroke="#7a4d10" strokeWidth="1.2" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="3.6" fill="#f4cf72" />
    </svg>
  );
}

export function Stars({ count }: { count: number }) {
  return (
    <span className={`tr-stars tr-stars-${count}`} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <svg key={i} viewBox="0 0 24 24">
          <path d="M12 1.5 15 8.6 22.6 9.3 16.8 14.3 18.6 21.8 12 17.8 5.4 21.8 7.2 14.3 1.4 9.3 9 8.6Z" />
        </svg>
      ))}
    </span>
  );
}

/** Zeichen je Verstärkung: Münze für alles rund ums Geld, sonst ein passendes Bild aus Ausrüstung oder Bündnissen. */
const AUGMENT_ART: Readonly<Record<AugmentId, ItemId | BondId | 'coin'>> = {
  piggy: 'coin', allowance: 'coin', windfall: 'coin', bargain: 'coin', scholar: 'cards', stool: 'chess', heart: 'cap',
  toolbox: 'sled', pullover: 'scarf', training: 'sling', fingers: 'gloves', breath: 'thermos', rampart: 'blocks', lookout: 'lantern',
};
export function AugmentIcon({ augment }: { augment: AugmentId }) {
  const art = AUGMENT_ART[augment];
  if (art === 'coin') return <Coin />;
  return (ITEM_IDS as readonly string[]).includes(art) ? <ItemIcon item={art as ItemId} /> : <BondIcon bond={art as BondId} />;
}
