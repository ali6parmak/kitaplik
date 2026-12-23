import type { CSSProperties } from 'react';
import type { ThemeScenery } from '../lib/themes';

interface BlossomPalette {
  trunk: string;
  deep: string;
  mid: string;
  light: string;
  highlight: string;
  accent: string;
}

const SAKURA_DAY_PALETTE: BlossomPalette = {
  trunk: '#6b4650',
  deep: '#e98fab',
  mid: '#f4b4c8',
  light: '#fbdee8',
  highlight: '#fff3f8',
  accent: '#d97a9b',
};

const SAKURA_NIGHT_PALETTE: BlossomPalette = {
  trunk: '#40364e',
  deep: '#b57ca6',
  mid: '#d79fbc',
  light: '#f1c7da',
  highlight: '#fff0f8',
  accent: '#e4a0c0',
};

const SPRING_GREEN_PALETTE: BlossomPalette = {
  trunk: '#7c5a43',
  deep: '#7fbd72',
  mid: '#a3d28c',
  light: '#cbe7b6',
  highlight: '#eef9e0',
  accent: '#fff8e6',
};

const SPRING_BLOSSOM_PALETTE: BlossomPalette = {
  trunk: '#7c5a43',
  deep: '#e8a8ba',
  mid: '#f4c5d3',
  light: '#fbe3ea',
  highlight: '#fff6f9',
  accent: '#de8ca4',
};

type BlossomCluster = readonly [cx: number, cy: number, r: number];

const SAKURA_DEEP: readonly BlossomCluster[] = [
  [112, 168, 44],
  [152, 112, 50],
  [210, 82, 54],
  [272, 86, 52],
  [326, 124, 48],
  [356, 178, 40],
  [302, 190, 44],
  [250, 154, 46],
  [190, 154, 48],
  [132, 206, 36],
  [334, 226, 34],
  [258, 224, 36],
  [180, 224, 32],
  [82, 196, 28],
  [380, 206, 24],
];

const SAKURA_MID: readonly BlossomCluster[] = [
  [96, 148, 30],
  [142, 96, 36],
  [198, 66, 38],
  [260, 68, 38],
  [318, 102, 36],
  [350, 158, 30],
  [292, 174, 34],
  [238, 140, 34],
  [180, 140, 36],
  [118, 196, 28],
  [322, 220, 28],
  [246, 212, 26],
  [170, 214, 26],
  [66, 188, 22],
];

const SAKURA_LIGHT: readonly BlossomCluster[] = [
  [84, 132, 20],
  [132, 80, 24],
  [188, 48, 26],
  [250, 50, 26],
  [310, 84, 24],
  [346, 140, 22],
  [282, 158, 22],
  [228, 124, 24],
  [168, 126, 24],
  [104, 186, 20],
  [310, 208, 18],
  [236, 196, 18],
  [156, 196, 18],
  [52, 176, 14],
];

const SAKURA_HIGHLIGHT: readonly BlossomCluster[] = [
  [76, 124, 11],
  [120, 72, 13],
  [176, 36, 14],
  [238, 38, 14],
  [302, 72, 13],
  [342, 128, 11],
  [272, 148, 12],
  [216, 112, 13],
  [154, 112, 13],
  [92, 176, 10],
  [298, 196, 9],
  [224, 184, 9],
  [142, 182, 9],
];

const SAKURA_ACCENTS: readonly BlossomCluster[] = [
  [40, 160, 3],
  [66, 104, 2.5],
  [132, 42, 3],
  [196, 24, 3],
  [264, 28, 2.6],
  [318, 58, 3],
  [372, 116, 2.6],
  [388, 176, 2.4],
  [286, 232, 2.6],
  [222, 246, 2.4],
  [138, 242, 2.6],
  [72, 220, 2.4],
];

function BlossomClusters({
  clusters,
  fill,
  opacity,
}: {
  clusters: readonly BlossomCluster[];
  fill: string;
  opacity?: number;
}) {
  return (
    <g fill={fill} opacity={opacity}>
      {clusters.map(([cx, cy, r], index) => (
        <circle key={index} cx={cx} cy={cy} r={r} />
      ))}
    </g>
  );
}

/** A broad, umbrella-shaped sakura tree; used on the Sakura theme and in the night groves. */
function SakuraTreeArt({
  palette,
  flip = false,
}: {
  palette: BlossomPalette;
  flip?: boolean;
}) {
  return (
    <g transform={flip ? 'translate(420 0) scale(-1 1)' : undefined}>
      <path
        d="M198 380 C200 340 198 302 192 266 C186 234 168 210 138 190 C166 196 186 208 198 224 C196 188 184 156 162 124 C184 146 200 170 208 196 C214 164 226 134 244 108 C234 136 224 164 220 192 C242 172 268 154 300 142 C274 158 250 178 234 200 C244 226 248 252 244 280 C240 312 238 344 242 380 Z"
        fill={palette.trunk}
      />
      <g fill="none" stroke={palette.trunk} strokeLinecap="round">
        <path d="M206 236 C178 214 148 202 112 196" strokeWidth="12" />
        <path d="M216 218 C248 196 282 180 322 168" strokeWidth="11" />
        <path d="M208 192 C202 156 186 126 162 100" strokeWidth="9" />
        <path d="M218 180 C238 146 264 122 296 104" strokeWidth="8" />
        <path d="M200 262 C168 250 136 246 106 248" strokeWidth="8" />
        <path d="M236 254 C268 240 298 236 330 238" strokeWidth="8" />
        <path d="M210 214 C186 184 168 164 144 148" strokeWidth="7" />
        <path d="M224 206 C244 178 264 156 284 140" strokeWidth="7" />
        <path d="M196 292 C166 282 140 278 112 282" strokeWidth="6" />
        <path d="M238 288 C268 278 294 274 320 278" strokeWidth="6" />
      </g>
      <BlossomClusters clusters={SAKURA_DEEP} fill={palette.deep} opacity={0.9} />
      <BlossomClusters clusters={SAKURA_MID} fill={palette.mid} opacity={0.94} />
      <BlossomClusters clusters={SAKURA_LIGHT} fill={palette.light} opacity={0.95} />
      <BlossomClusters
        clusters={SAKURA_HIGHLIGHT}
        fill={palette.highlight}
        opacity={0.9}
      />
      <BlossomClusters clusters={SAKURA_ACCENTS} fill={palette.accent} opacity={0.85} />
      <g fill="none" stroke={palette.trunk} strokeLinecap="round" opacity="0.48">
        <path d="M206 240 C182 220 154 208 120 200" strokeWidth="3.5" />
        <path d="M220 216 C250 194 280 178 316 166" strokeWidth="3.2" />
        <path d="M164 292 C146 276 130 266 108 262" strokeWidth="3" />
        <path d="M254 286 C278 274 300 268 324 266" strokeWidth="2.8" />
      </g>
    </g>
  );
}

const AUTUMN_DEEP: readonly BlossomCluster[] = [
  [72, 164, 34],
  [108, 116, 38],
  [154, 92, 40],
  [200, 104, 38],
  [234, 146, 34],
  [208, 196, 32],
  [164, 222, 32],
  [112, 206, 30],
  [70, 206, 26],
  [234, 198, 24],
  [150, 158, 36],
];

const AUTUMN_MID: readonly BlossomCluster[] = [
  [60, 146, 24],
  [96, 102, 28],
  [142, 74, 30],
  [192, 82, 28],
  [230, 126, 26],
  [204, 176, 26],
  [158, 204, 24],
  [104, 190, 22],
  [64, 190, 20],
  [148, 138, 26],
];

const AUTUMN_LIGHT: readonly BlossomCluster[] = [
  [52, 132, 16],
  [88, 84, 20],
  [134, 58, 22],
  [186, 64, 20],
  [224, 110, 18],
  [196, 160, 18],
  [150, 188, 16],
  [92, 174, 16],
  [140, 122, 18],
  [212, 186, 14],
];

const AUTUMN_HIGHLIGHT: readonly BlossomCluster[] = [
  [46, 120, 8],
  [78, 72, 10],
  [124, 46, 11],
  [178, 52, 10],
  [218, 96, 9],
  [190, 146, 9],
  [144, 174, 8],
  [84, 160, 8],
  [128, 108, 10],
];

const AUTUMN_ACCENTS: readonly BlossomCluster[] = [
  [100, 60, 3],
  [150, 50, 2.5],
  [215, 140, 3],
  [60, 180, 2.5],
  [180, 220, 2.5],
  [90, 130, 2.5],
  [230, 80, 2.5],
  [140, 210, 2.5],
  [248, 166, 2.2],
];

function AutumnTreeArt({
  palette,
  flip = false,
}: {
  palette: BlossomPalette;
  flip?: boolean;
}) {
  return (
    <g transform={flip ? 'translate(280 0) scale(-1 1)' : undefined}>
      <path
        d="M128 360 C130 326 130 296 124 268 C118 242 104 220 82 202 C106 208 124 222 134 238 C130 208 122 180 108 156 C126 178 138 204 144 226 C152 196 164 170 184 146 C174 174 164 200 158 228 C178 212 200 198 224 188 C202 202 180 220 164 240 C166 264 162 292 156 318 C154 336 154 348 160 360 Z"
        fill={palette.trunk}
      />
      <g fill="none" stroke={palette.trunk} strokeLinecap="round">
        <path d="M142 244 C116 226 92 214 62 208" strokeWidth="10" />
        <path d="M150 228 C176 208 204 194 238 184" strokeWidth="9" />
        <path d="M142 210 C138 180 124 152 102 126" strokeWidth="8" />
        <path d="M152 200 C166 168 188 144 214 122" strokeWidth="8" />
        <path d="M138 266 C110 256 84 252 56 256" strokeWidth="7" />
        <path d="M158 258 C186 248 214 244 242 250" strokeWidth="7" />
      </g>
      <BlossomClusters clusters={AUTUMN_DEEP} fill={palette.deep} opacity={0.9} />
      <BlossomClusters clusters={AUTUMN_MID} fill={palette.mid} opacity={0.93} />
      <BlossomClusters clusters={AUTUMN_LIGHT} fill={palette.light} opacity={0.92} />
      <BlossomClusters
        clusters={AUTUMN_HIGHLIGHT}
        fill={palette.highlight}
        opacity={0.86}
      />
      <BlossomClusters clusters={AUTUMN_ACCENTS} fill={palette.accent} opacity={0.85} />
      <g fill="none" stroke={palette.trunk} strokeLinecap="round" opacity="0.42">
        <path d="M144 242 C120 224 94 212 66 206" strokeWidth="3" />
        <path d="M152 226 C178 206 204 192 232 184" strokeWidth="2.8" />
        <path d="M136 266 C112 256 88 252 64 256" strokeWidth="2.5" />
      </g>
    </g>
  );
}

const AUTUMN_PALETTES: readonly BlossomPalette[] = [
  {
    trunk: '#593929',
    deep: '#a8432a',
    mid: '#c9662c',
    light: '#e99a37',
    highlight: '#f6c46d',
    accent: '#8e3426',
  },
  {
    trunk: '#5b3a2a',
    deep: '#b25a26',
    mid: '#d9852e',
    light: '#f0b34a',
    highlight: '#f9d589',
    accent: '#9a3d25',
  },
  {
    trunk: '#4f3428',
    deep: '#9c3d2b',
    mid: '#c45a2c',
    light: '#e88e2f',
    highlight: '#f4b95e',
    accent: '#7e2f24',
  },
];

interface SkyStar {
  left: number;
  top: number;
  size: number;
  color: string;
  duration: number;
  delay: number;
  baseOpacity: number;
  peakOpacity: number;
  bright: boolean;
}

const SKY_STAR_COLORS = [
  '#ffffff',
  '#cfe3ff',
  '#ffe9b8',
  '#ffd0e1',
  '#d7c8ff',
  '#aef1ff',
  '#ffd28f',
  '#c7f5d8',
];

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function buildSkyStars(seed: number, count: number): SkyStar[] {
  const random = seededRandom(seed);
  return Array.from({ length: count }, (_, index) => {
    const bright = index % 11 === 0;
    const size = bright ? 3 + random() * 1.8 : 1.1 + random() * 1.8;
    const duration = 3.2 + random() * 5.6;
    return {
      left: 2 + random() * 96,
      top: 2 + random() * 68,
      size,
      color: SKY_STAR_COLORS[Math.floor(random() * SKY_STAR_COLORS.length)] ?? '#ffffff',
      duration,
      delay: -random() * duration,
      baseOpacity: 0.34 + random() * 0.3,
      peakOpacity: 0.85 + random() * 0.15,
      bright,
    };
  });
}

const OTHER_SKY_STARS = buildSkyStars(0x51a7, 92);
const OTHER_SKY_TWO_STARS = buildSkyStars(0x2f93, 118);

function SkyStars({
  stars,
  animated,
}: {
  stars: readonly SkyStar[];
  animated: boolean;
}) {
  return (
    <div className={`theme-other-sky-stars ${animated ? 'is-animated' : ''}`}>
      {stars.map((star, index) => (
        <span
          key={index}
          className={`theme-sky-star ${star.bright ? 'theme-sky-star--bright' : ''}`}
          style={
            {
              left: `${star.left}%`,
              top: `${star.top}%`,
              width: `${star.size}px`,
              height: `${star.size}px`,
              color: star.color,
              '--sky-star-duration': `${star.duration}s`,
              '--sky-star-delay': `${star.delay}s`,
              '--sky-star-base': star.baseOpacity,
              '--sky-star-peak': star.peakOpacity,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

function FullMoon() {
  return (
    <div className="theme-other-sky-moon" aria-hidden="true">
      <span className="theme-other-sky-moon__glow" />
      <svg
        className="theme-other-sky-moon__disc"
        viewBox="0 0 120 120"
        focusable="false"
      >
        <defs>
          <radialGradient id="theme-moon-fill" cx="38%" cy="35%" r="78%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="42%" stopColor="#f5f7fb" />
            <stop offset="76%" stopColor="#dfe3ec" />
            <stop offset="100%" stopColor="#bfc5d3" />
          </radialGradient>
          <radialGradient id="theme-moon-shade" cx="70%" cy="72%" r="62%">
            <stop offset="0%" stopColor="rgba(139, 147, 166, 0.4)" />
            <stop offset="100%" stopColor="rgba(139, 147, 166, 0)" />
          </radialGradient>
        </defs>
        <circle cx="60" cy="60" r="48" fill="url(#theme-moon-fill)" />
        <circle cx="60" cy="60" r="48" fill="url(#theme-moon-shade)" />
        <g fill="#b3bbcc" opacity="0.42">
          <circle cx="46" cy="46" r="6" />
          <circle cx="71" cy="38" r="4" />
          <circle cx="79" cy="64" r="7.5" />
          <circle cx="52" cy="77" r="5" />
          <circle cx="39" cy="64" r="3" />
          <circle cx="64" cy="87" r="3" />
          <circle cx="84" cy="46" r="2.6" />
        </g>
        <g fill="#ffffff" opacity="0.6">
          <circle cx="35" cy="31" r="5" />
          <circle cx="60" cy="56" r="3.4" />
        </g>
      </svg>
    </div>
  );
}

function SittingBoy() {
  return (
    <g>
      <ellipse cx="6" cy="2" rx="32" ry="5" fill="#31425f" opacity="0.18" />
      <path
        d="M14 -14 C4 -14 -2 -19 -8 -25 C-12 -19 -16 -12 -20 -5"
        fill="none"
        stroke="#2e3c57"
        strokeWidth="8.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M17 -11 C7 -11 0 -16 -5 -22 C-9 -16 -13 -9 -17 -2"
        fill="none"
        stroke="#3d5378"
        strokeWidth="9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <ellipse cx="-23" cy="-4" rx="7.5" ry="3.4" fill="#1f2437" />
      <ellipse cx="-20" cy="-2" rx="8" ry="3.6" fill="#242a3d" />
      <path
        d="M2 -12 C0 -18 0 -27 2 -35 C4 -42 9 -46 15 -45 C21 -44 24 -39 25 -33 C26 -25 24 -15 20 -8 C16 -3 6 -5 2 -12 Z"
        fill="#41658c"
      />
      <path
        d="M19 -42 C24 -35 24 -25 21 -15 C19 -9 15 -6 10 -5 C16 -14 18 -25 16 -36 C15 -40 16 -42 19 -42 Z"
        fill="#345473"
        opacity="0.85"
      />
      <path
        d="M17 -38 C10 -35 2 -30 -5 -24"
        fill="none"
        stroke="#365777"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <circle cx="-7" cy="-23" r="3.2" fill="#edc8a7" />
      <rect x="8" y="-53" width="8" height="10" rx="4" fill="#e4bd9e" />
      <g transform="translate(11 -59) rotate(-10)">
        <circle r="11" fill="#efcbae" />
        <path
          d="M-10.5 3 C-11.5 -6 -5 -13 3 -13 C10 -13 14 -7 14 0 C14 5 11 8 7 9 C7 3 4 -1 0 -3 C-4 -5 -8 -2 -10 3 Z"
          fill="#25283e"
        />
        <path
          d="M8 -11 C12 -7 13 -1 12 4 C10 7 8 8 6 9 C8 4 8 -2 7 -7 Z"
          fill="#3a3e5a"
          opacity="0.75"
        />
      </g>
    </g>
  );
}

function SittingGirl() {
  return (
    <g>
      <ellipse cx="6" cy="2" rx="30" ry="5" fill="#4a3853" opacity="0.18" />
      <path
        d="M12 -14 C2 -14 -4 -20 -10 -27 C-14 -20 -18 -13 -22 -7"
        fill="none"
        stroke="#3d3449"
        strokeWidth="7.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M16 -11 C6 -12 -1 -17 -6 -24 C-10 -18 -14 -11 -18 -4"
        fill="none"
        stroke="#4a4057"
        strokeWidth="8.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <ellipse cx="-25" cy="-6" rx="6.5" ry="3.2" fill="#252035" />
      <ellipse cx="-22" cy="-4" rx="7" ry="3.4" fill="#2b243c" />
      <path
        d="M-1 -19 C7 -22 21 -21 27 -13 C29 -9 27 -5 23 -4 C15 -1 5 -1 -2 -5 C-6 -10 -5 -15 -1 -19 Z"
        fill="#b96f88"
      />
      <path
        d="M2 -13 C0 -19 0 -27 2 -35 C4 -42 9 -46 15 -46 C21 -45 24 -40 25 -33 C26 -25 24 -15 20 -8 C16 -3 6 -5 2 -13 Z"
        fill="#d98da4"
      />
      <path
        d="M19 -42 C24 -35 24 -25 21 -15 C19 -9 15 -6 10 -5 C16 -14 18 -25 16 -36 C15 -40 16 -42 19 -42 Z"
        fill="#bf748c"
        opacity="0.85"
      />
      <path
        d="M17 -38 C10 -35 2 -30 -5 -24"
        fill="none"
        stroke="#e5a5b8"
        strokeWidth="5.6"
        strokeLinecap="round"
      />
      <circle cx="-7" cy="-23" r="3" fill="#f1ceb2" />
      <rect x="8" y="-53" width="8" height="10" rx="4" fill="#e7c1a4" />
      <g transform="translate(10 -59) rotate(-8)">
        <path
          d="M5 -11 C16 -8 22 4 21 18 C20 27 15 33 8 33 C12 24 12 12 8 3 C5 -2 2 -7 5 -11 Z"
          fill="#342b3c"
        />
        <circle r="10.5" fill="#f1ceb2" />
        <path
          d="M-10 3 C-11 -6 -4 -13 4 -13 C10 -13 14 -8 14 -1 C14 4 11 8 7 9 C7 3 4 -1 0 -3 C-4 -5 -8 -2 -10 3 Z"
          fill="#342b3c"
        />
        <path
          d="M9 -10 C12 -5 12 2 9 6 C7 9 5 9 3 9 C6 3 6 -3 5 -8 Z"
          fill="#4a3d53"
          opacity="0.75"
        />
        <path
          d="M5 -12 C8 -13 11 -12 13 -9"
          fill="none"
          stroke="#f2b6c8"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </g>
    </g>
  );
}

function BlueBird({ x, y, scale }: { x: number; y: number; scale: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M-7 -1 L-19 -6 L-12 2 Z" fill="#4b9dcc" />
      <ellipse cx="0" cy="0" rx="10" ry="7" fill="#69b9e8" />
      <circle cx="8" cy="-6" r="5.5" fill="#7fcbf4" />
      <path d="M13 -6 L20 -4 L13 -2 Z" fill="#f0a45e" />
      <circle cx="9.7" cy="-6.8" r="1" fill="#172537" />
      <path
        d="M-2 -1 C3 -4 8 -1 8 3 C4 5 -1 3 -2 -1 Z"
        fill="#3f8fc0"
        opacity="0.86"
      />
      <path
        d="M-4 6 L-7 13 M1 6 L-1 13"
        fill="none"
        stroke="#dba25e"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </g>
  );
}

export function SakuraScene() {
  return (
    <div className="theme-sakura-scene" aria-hidden="true">
      <div className="theme-sakura-hill">
        <svg
          viewBox="0 0 820 560"
          preserveAspectRatio="xMidYMax meet"
          focusable="false"
        >
          <path
            d="M0 512 C120 492 220 488 330 476 C430 466 520 446 620 444 C700 442 770 466 820 486 L820 560 L0 560 Z"
            fill="#e5eddb"
            opacity="0.74"
          />
          <path
            d="M170 560 C268 526 348 496 430 468 C512 440 566 416 620 414 C694 412 754 458 820 496 L820 560 Z"
            fill="#cbd9bd"
          />
          <path
            d="M260 560 C340 522 410 496 480 474 C540 456 588 438 630 432 C700 430 756 468 820 502 L820 520 C760 486 710 452 640 448 C590 446 540 468 488 486 C420 510 360 534 300 560 Z"
            fill="#dbe6cf"
            opacity="0.85"
          />
          <path
            className="theme-sakura-path"
            d="M42 560 C142 534 214 506 288 484 C356 464 410 450 470 440 L516 448 C456 462 404 476 342 496 C266 520 184 544 108 560 Z"
            fill="#fbf2e6"
          />
          <path
            d="M42 560 C142 534 214 506 288 484 C356 464 410 450 470 440"
            fill="none"
            stroke="#e5d7c5"
            strokeWidth="2"
            opacity="0.8"
          />
          <g
            fill="none"
            stroke="#9eb78f"
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.75"
          >
            <path d="M286 506 l-5 -12 M286 506 l3 -14 M286 506 l8 -9" />
            <path d="M404 452 l-4 -10 M404 452 l3 -11 M404 452 l7 -7" />
            <path d="M528 480 l-4 -11 M528 480 l3 -12 M528 480 l7 -8" />
            <path d="M712 486 l-4 -10 M712 486 l3 -12 M712 486 l7 -7" />
          </g>
          <g fill="#efb0c4" opacity="0.72">
            <ellipse cx="318" cy="510" rx="4" ry="2" transform="rotate(-20 318 510)" />
            <ellipse cx="352" cy="494" rx="3.4" ry="1.8" transform="rotate(15 352 494)" />
            <ellipse cx="448" cy="462" rx="4" ry="2" transform="rotate(-12 448 462)" />
            <ellipse cx="494" cy="470" rx="3.2" ry="1.7" transform="rotate(25 494 470)" />
            <ellipse cx="582" cy="472" rx="3.8" ry="1.9" transform="rotate(-18 582 472)" />
            <ellipse cx="666" cy="478" rx="3.4" ry="1.8" transform="rotate(18 666 478)" />
            <ellipse cx="748" cy="500" rx="4" ry="2" transform="rotate(-24 748 500)" />
          </g>
          <g className="theme-sakura-main-tree" transform="translate(390 46)">
            <SakuraTreeArt palette={SAKURA_DAY_PALETTE} />
          </g>
        </svg>
      </div>
    </div>
  );
}

const AUTUMN_TREES: readonly { height: number; palette: number; flip: boolean }[] = [
  { height: 68, palette: 0, flip: false },
  { height: 98, palette: 1, flip: true },
  { height: 92, palette: 2, flip: false },
  { height: 72, palette: 0, flip: true },
];

export function AutumnScene() {
  return (
    <div className="theme-autumn-scene" aria-hidden="true">
      <div className="theme-autumn-ground">
        <svg
          viewBox="0 0 1440 260"
          preserveAspectRatio="none"
          focusable="false"
        >
          <path
            d="M0 120 C170 86 310 104 470 92 C650 78 810 112 990 98 C1160 84 1300 96 1440 80 L1440 260 L0 260 Z"
            fill="#d8b58a"
            opacity="0.7"
          />
          <path
            d="M0 160 C200 130 380 154 590 140 C800 126 980 160 1180 142 C1300 132 1380 138 1440 130 L1440 260 L0 260 Z"
            fill="#c49a67"
            opacity="0.9"
          />
          <path
            d="M0 204 C220 178 430 206 680 190 C940 174 1130 208 1440 184 L1440 260 L0 260 Z"
            fill="#a97847"
          />
          <path
            className="theme-autumn-path"
            d="M560 260 C610 224 660 206 676 176 C688 152 660 132 700 112 C720 100 712 88 730 76 L760 76 C748 92 760 106 744 124 C720 150 750 172 736 196 C722 222 760 242 800 260 Z"
            fill="#f3e2c2"
            opacity="0.95"
          />
          <path
            d="M560 260 C610 224 660 206 676 176 C688 152 660 132 700 112 C720 100 712 88 730 76 M760 76 C748 92 760 106 744 124 C720 150 750 172 736 196 C722 222 760 242 800 260"
            fill="none"
            stroke="#e2cba4"
            strokeWidth="2"
            opacity="0.85"
          />
          <g fill="#b84c2c" opacity="0.65">
            <ellipse cx="182" cy="230" rx="7" ry="3" transform="rotate(-20 182 230)" />
            <ellipse cx="332" cy="214" rx="6" ry="2.6" transform="rotate(22 332 214)" />
            <ellipse cx="470" cy="232" rx="8" ry="3.2" transform="rotate(-12 470 232)" />
            <ellipse cx="932" cy="224" rx="7" ry="3" transform="rotate(18 932 224)" />
            <ellipse cx="1088" cy="232" rx="8" ry="3.2" transform="rotate(-24 1088 232)" />
            <ellipse cx="1284" cy="214" rx="6" ry="2.6" transform="rotate(14 1284 214)" />
          </g>
          <g fill="#e7a333" opacity="0.65">
            <ellipse cx="268" cy="240" rx="5" ry="2.2" transform="rotate(14 268 240)" />
            <ellipse cx="612" cy="222" rx="6" ry="2.4" transform="rotate(-20 612 222)" />
            <ellipse cx="846" cy="232" rx="5.5" ry="2.4" transform="rotate(12 846 232)" />
            <ellipse cx="1188" cy="224" rx="6" ry="2.4" transform="rotate(-16 1188 224)" />
          </g>
        </svg>
      </div>
      <div className="theme-autumn-trees">
        {AUTUMN_TREES.map((tree, index) => (
          <span
            key={index}
            className="theme-autumn-tree"
            data-autumn-tree={index}
            style={{ height: `${tree.height}%` }}
          >
            <svg viewBox="0 0 280 360" focusable="false">
              <AutumnTreeArt
                palette={AUTUMN_PALETTES[tree.palette] ?? AUTUMN_PALETTES[0]}
                flip={tree.flip}
              />
            </svg>
          </span>
        ))}
      </div>
    </div>
  );
}

export function SunsetScene({ motionEnabled }: { motionEnabled: boolean }) {
  return (
    <div
      className={`theme-sunset-scene ${motionEnabled ? 'is-animated' : ''}`}
      aria-hidden="true"
    >
      <div className="theme-sunset-sky" />
      <div className="theme-sunset-sun">
        <span className="theme-sunset-sun__halo" />
        <span className="theme-sunset-sun__disc" />
      </div>
      <svg
        className="theme-sunset-birds"
        viewBox="0 0 160 80"
        focusable="false"
      >
        <g
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          opacity="0.6"
        >
          <path d="M10 32 Q18 24 27 32 Q35 24 43 32" />
          <path d="M62 18 Q69 11 77 18 Q84 11 92 18" />
          <path d="M106 46 Q113 40 120 46 Q127 40 134 46" />
        </g>
      </svg>
      <div className="theme-sunset-mountain theme-sunset-mountain--left">
        <svg viewBox="0 0 520 320" preserveAspectRatio="xMinYMax meet" focusable="false">
          <path
            d="M0 320 L0 226 L68 184 L128 206 L190 126 L244 166 L304 92 L360 148 L416 118 L468 190 L520 214 L520 320 Z"
            fill="#3a315a"
            opacity="0.92"
          />
          <path
            d="M0 320 L0 262 L82 232 L154 252 L232 194 L304 228 L372 208 L444 256 L520 278 L520 320 Z"
            fill="#2b2548"
          />
          <path d="M304 92 L318 108 L304 114 L288 104 Z" fill="#ffc58f" opacity="0.35" />
          <path d="M190 126 L202 140 L188 146 L176 138 Z" fill="#ffc58f" opacity="0.22" />
        </svg>
      </div>
      <div className="theme-sunset-mountain theme-sunset-mountain--right">
        <svg viewBox="0 0 520 320" preserveAspectRatio="xMinYMax meet" focusable="false">
          <path
            d="M0 320 L0 214 L64 178 L124 206 L198 116 L252 164 L314 84 L368 140 L424 112 L476 188 L520 210 L520 320 Z"
            fill="#40345e"
            opacity="0.92"
          />
          <path
            d="M0 320 L0 256 L86 226 L158 248 L238 190 L308 224 L378 204 L450 254 L520 276 L520 320 Z"
            fill="#2e274b"
          />
          <path d="M314 84 L330 102 L314 108 L298 98 Z" fill="#ffc58f" opacity="0.32" />
          <path d="M198 116 L210 130 L196 136 L184 128 Z" fill="#ffc58f" opacity="0.2" />
        </svg>
      </div>
      <div className="theme-sunset-sea">
        <span className="theme-sunset-reflection" />
        <svg
          className="theme-sunset-waves"
          viewBox="0 0 1440 180"
          preserveAspectRatio="none"
          focusable="false"
        >
          <g fill="none" stroke="#ffd9a8" strokeWidth="1.6" opacity="0.22">
            <path
              className="theme-sunset-swell"
              style={{ '--swell-duration': '8.5s', '--swell-delay': '-2s' } as CSSProperties}
              d="M0 26 C180 18 300 32 480 24 C660 16 800 30 960 22 C1120 14 1280 28 1440 20"
            />
            <path
              className="theme-sunset-swell"
              style={{ '--swell-duration': '7.2s', '--swell-delay': '-4.5s' } as CSSProperties}
              d="M0 68 C200 60 340 76 540 64 C760 52 920 72 1120 60 C1260 52 1360 62 1440 56"
            />
            <path
              className="theme-sunset-swell"
              style={{ '--swell-duration': '9.4s', '--swell-delay': '-1s' } as CSSProperties}
              d="M0 112 C180 104 330 120 520 108 C720 96 900 118 1100 104 C1240 96 1350 108 1440 100"
            />
            <path
              className="theme-sunset-swell"
              style={{ '--swell-duration': '8s', '--swell-delay': '-3.5s' } as CSSProperties}
              d="M0 154 C220 146 380 162 580 150 C800 138 960 158 1160 146 C1300 138 1380 146 1440 140"
            />
          </g>
          <g fill="none" stroke="#9fb3db" strokeWidth="1.3" opacity="0.12">
            <path
              className="theme-sunset-swell"
              style={{ '--swell-duration': '10.5s', '--swell-delay': '-5s' } as CSSProperties}
              d="M120 46 C300 38 420 50 620 42 C820 34 980 48 1180 40"
            />
            <path
              className="theme-sunset-swell"
              style={{ '--swell-duration': '7.8s', '--swell-delay': '-2.5s' } as CSSProperties}
              d="M80 90 C260 82 440 98 640 86 C860 74 1020 92 1260 82"
            />
            <path
              className="theme-sunset-swell"
              style={{ '--swell-duration': '9s', '--swell-delay': '-6s' } as CSSProperties}
              d="M160 132 C340 124 520 140 720 128 C920 116 1080 134 1320 124"
            />
          </g>
        </svg>
      </div>
      <div className="theme-sunset-shore" />
    </div>
  );
}

const SPRING_FLOWER_PALETTES = [
  {
    petal: '#fffdf1',
    petalShade: '#f2e4be',
    center: '#f0c24a',
    stem: '#5f9360',
    leaf: '#7cab6e',
  },
  {
    petal: '#f7c6d6',
    petalShade: '#e9a3bd',
    center: '#f4cd54',
    stem: '#5e9160',
    leaf: '#80ae73',
  },
  {
    petal: '#f7dc7c',
    petalShade: '#e8bc48',
    center: '#b97a2a',
    stem: '#5f9360',
    leaf: '#7cab6e',
  },
  {
    petal: '#dfeaf7',
    petalShade: '#c2d6ee',
    center: '#f1cb5a',
    stem: '#5f9360',
    leaf: '#7cab6e',
  },
] as const;

const SPRING_FLOWERS = [
  { height: 72, palette: 0 },
  { height: 94, palette: 1 },
  { height: 68, palette: 2 },
  { height: 88, palette: 0 },
  { height: 100, palette: 3 },
  { height: 74, palette: 1 },
  { height: 90, palette: 2 },
  { height: 66, palette: 0 },
  { height: 96, palette: 1 },
  { height: 72, palette: 3 },
  { height: 86, palette: 2 },
  { height: 64, palette: 0 },
] as const;

function SpringFlower({
  palette,
}: {
  palette: (typeof SPRING_FLOWER_PALETTES)[number];
}) {
  return (
    <svg viewBox="0 0 48 120" preserveAspectRatio="xMidYMax meet" focusable="false">
      <path
        d="M24 120 C22 96 26 76 24 50 C23 40 24 34 24 28"
        fill="none"
        stroke={palette.stem}
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M24 88 C16 84 12 78 10 72 C18 72 22 78 24 86 Z"
        fill={palette.leaf}
      />
      <path
        d="M24 70 C32 66 36 60 38 54 C30 54 26 60 24 68 Z"
        fill={palette.leaf}
      />
      <g transform="translate(24 28)">
        {Array.from({ length: 5 }, (_, index) => (
          <ellipse
            key={index}
            cx="0"
            cy="-9"
            rx="5.2"
            ry="8.5"
            fill={index % 2 === 0 ? palette.petal : palette.petalShade}
            transform={`rotate(${index * 72})`}
          />
        ))}
        <circle r="4.3" fill={palette.center} />
        <circle r="1.9" fill="#fff8df" opacity="0.65" />
      </g>
    </svg>
  );
}

export function SpringScene() {
  return (
    <div className="theme-spring-scene" aria-hidden="true">
      <div className="theme-spring-hills">
        <svg
          viewBox="0 0 1440 300"
          preserveAspectRatio="none"
          focusable="false"
        >
          <path
            d="M0 112 C180 82 340 108 520 92 C720 74 880 116 1080 96 C1240 80 1360 98 1440 86 L1440 300 L0 300 Z"
            fill="#cfe5bd"
            opacity="0.86"
          />
          <path
            d="M0 164 C210 132 390 166 620 146 C850 126 1030 172 1240 148 C1340 136 1400 146 1440 138 L1440 300 L0 300 Z"
            fill="#acd29f"
            opacity="0.93"
          />
          <path
            d="M0 224 C220 196 440 226 700 206 C960 186 1150 228 1440 198 L1440 300 L0 300 Z"
            fill="#88bd83"
          />
          <path
            d="M0 270 C260 248 520 278 780 260 C1040 242 1260 274 1440 252 L1440 300 L0 300 Z"
            fill="#74aa78"
          />
          <g
            fill="none"
            stroke="#5a9761"
            strokeWidth="1.8"
            strokeLinecap="round"
            opacity="0.55"
          >
            <path d="M118 266 l-4 -12 M118 266 l3 -15 M118 266 l8 -10" />
            <path d="M404 246 l-4 -11 M404 246 l3 -13 M404 246 l7 -9" />
            <path d="M726 270 l-4 -12 M726 270 l3 -14 M726 270 l7 -10" />
            <path d="M1068 256 l-4 -12 M1068 256 l3 -14 M1068 256 l8 -9" />
            <path d="M1328 250 l-4 -11 M1328 250 l3 -13 M1328 250 l7 -9" />
          </g>
          <g fill="#fff6dc" opacity="0.75">
            <circle cx="226" cy="250" r="2.4" />
            <circle cx="264" cy="242" r="1.8" />
            <circle cx="552" cy="238" r="2.2" />
            <circle cx="592" cy="246" r="1.7" />
            <circle cx="884" cy="250" r="2.3" />
            <circle cx="924" cy="242" r="1.8" />
            <circle cx="1182" cy="238" r="2.2" />
            <circle cx="1220" cy="248" r="1.8" />
          </g>
          <g fill="#f5bccd" opacity="0.6">
            <circle cx="302" cy="260" r="2" />
            <circle cx="678" cy="250" r="1.8" />
            <circle cx="1012" cy="262" r="2" />
            <circle cx="1388" cy="246" r="1.8" />
          </g>
        </svg>
      </div>
      <div className="theme-spring-trees">
        <span className="theme-spring-tree theme-spring-tree--green">
          <svg viewBox="0 0 420 380" focusable="false">
            <SakuraTreeArt palette={SPRING_GREEN_PALETTE} />
          </svg>
        </span>
        <span className="theme-spring-tree theme-spring-tree--blossom">
          <svg viewBox="0 0 420 380" focusable="false">
            <SakuraTreeArt palette={SPRING_BLOSSOM_PALETTE} flip />
          </svg>
        </span>
      </div>
      <div className="theme-spring-flowers">
        {SPRING_FLOWERS.map((flower, index) => (
          <span
            key={index}
            className="theme-spring-flower"
            data-spring-flower={index}
            style={{ height: `${flower.height}%` }}
          >
            <SpringFlower
              palette={
                SPRING_FLOWER_PALETTES[flower.palette] ?? SPRING_FLOWER_PALETTES[0]
              }
            />
          </span>
        ))}
      </div>
    </div>
  );
}

export function UnderSkyScene({
  variant,
  motionEnabled,
}: {
  variant: 'moon' | 'pair';
  motionEnabled: boolean;
}) {
  const stars = variant === 'moon' ? OTHER_SKY_STARS : OTHER_SKY_TWO_STARS;
  return (
    <div
      className={`theme-other-sky-scene theme-other-sky-scene--${variant}`}
      aria-hidden="true"
    >
      {variant === 'moon' && <span className="theme-other-sky-skyglow" />}
      <SkyStars stars={stars} animated={motionEnabled} />
      {variant === 'moon' && <FullMoon />}
      <div className="theme-other-sky-snowfield">
        <svg
          viewBox="0 0 1440 280"
          preserveAspectRatio="none"
          focusable="false"
        >
          <path
            d="M0 130 C190 100 360 120 560 108 C760 96 920 128 1120 112 C1280 100 1370 112 1440 104 L1440 280 L0 280 Z"
            fill="#dce8fa"
            opacity="0.92"
          />
          <path
            d="M0 178 C220 152 410 180 660 164 C920 148 1110 182 1440 156 L1440 280 L0 280 Z"
            fill="#edf5ff"
            opacity="0.96"
          />
          <path
            d="M0 228 C260 206 520 236 820 220 C1080 206 1280 230 1440 216 L1440 280 L0 280 Z"
            fill="#fafdff"
          />
          <g fill="#ffffff" opacity="0.7">
            <circle cx="246" cy="242" r="1.5" />
            <circle cx="596" cy="252" r="1.3" />
            <circle cx="936" cy="240" r="1.6" />
            <circle cx="1268" cy="248" r="1.3" />
          </g>
        </svg>
      </div>
      <div className="theme-other-sky-grove">
        <svg
          viewBox="0 0 820 680"
          preserveAspectRatio="xMidYMax meet"
          focusable="false"
        >
          <path
            d="M0 680 L0 646 C120 626 230 604 320 576 C390 554 440 526 500 510 C560 494 620 492 684 514 C744 536 786 576 820 602 L820 680 Z"
            fill="#e5eefc"
          />
          <path
            d="M0 680 L0 646 C120 626 230 604 320 576 C390 554 440 526 500 510 C462 548 400 590 330 622 C240 660 130 676 0 680 Z"
            fill="#cbd9f0"
            opacity="0.5"
          />
          <path
            d="M210 600 C320 566 420 536 520 514 C600 496 690 522 780 584"
            fill="none"
            stroke="#ffffff"
            strokeWidth="3"
            strokeLinecap="round"
            opacity="0.55"
          />
          <g fill="#c6d8f0" opacity="0.7">
            <circle cx="292" cy="608" r="2" />
            <circle cx="372" cy="574" r="1.5" />
            <circle cx="624" cy="552" r="1.8" />
            <circle cx="706" cy="586" r="1.5" />
          </g>
          <g className="theme-other-sky-tree" transform="translate(342 117) scale(1.06)">
            <SakuraTreeArt palette={SAKURA_NIGHT_PALETTE} />
          </g>
          {variant === 'pair' && (
            <g>
              <path
                d="M688 388 C720 380 748 366 782 348"
                fill="none"
                stroke="#40364e"
                strokeWidth="5"
                strokeLinecap="round"
              />
              <g className="theme-other-sky-bird">
                <BlueBird x={748} y={344} scale={1.12} />
              </g>
            </g>
          )}
          <g fill="#f0b7cd" opacity="0.72">
            <ellipse cx="470" cy="548" rx="5" ry="2.4" transform="rotate(-18 470 548)" />
            <ellipse cx="612" cy="560" rx="4.4" ry="2.2" transform="rotate(20 612 560)" />
            <ellipse cx="690" cy="532" rx="4" ry="2" transform="rotate(-14 690 532)" />
            <ellipse cx="542" cy="590" rx="4.6" ry="2.2" transform="rotate(12 542 590)" />
          </g>
          <g className="theme-other-sky-child" transform="translate(531 530) scale(0.98)">
            <SittingBoy />
          </g>
          {variant === 'pair' && (
            <g className="theme-other-sky-girl" transform="translate(452 534) scale(0.92)">
              <SittingGirl />
            </g>
          )}
        </svg>
      </div>
    </div>
  );
}

export function ThemeSceneryView({
  scenery,
  motionEnabled,
}: {
  scenery: ThemeScenery;
  motionEnabled: boolean;
}) {
  switch (scenery) {
    case 'sakura':
      return <SakuraScene />;
    case 'autumn':
      return <AutumnScene />;
    case 'sunset':
      return <SunsetScene motionEnabled={motionEnabled} />;
    case 'spring':
      return <SpringScene />;
    case 'under-sky':
      return <UnderSkyScene variant="moon" motionEnabled={motionEnabled} />;
    case 'under-sky-two':
      return <UnderSkyScene variant="pair" motionEnabled={motionEnabled} />;
    default:
      return null;
  }
}
