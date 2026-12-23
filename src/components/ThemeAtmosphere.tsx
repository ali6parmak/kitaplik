import { useMemo, type CSSProperties } from 'react';
import { useAppTheme } from '../hooks/useTheme';
import type { ThemeEffect } from '../lib/themes';
import { ThemeSceneryView } from './ThemeScenery';

interface Particle {
  style: CSSProperties;
  color: string;
}

interface StarParticle extends Particle {
  bright: boolean;
}

interface ShootingStarParticle {
  style: CSSProperties;
}

type AtmosphereScene =
  | { kind: 'petals'; particles: Particle[] }
  | { kind: 'rain'; particles: Particle[] }
  | { kind: 'snow'; particles: Particle[] }
  | { kind: 'shooting-stars'; stars: StarParticle[]; shooters: ShootingStarParticle[] }
  | { kind: 'leaves'; particles: Particle[] }
  | { kind: 'dandelions'; particles: Particle[] }
  | { kind: 'sunset-glints' };

function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function buildPetals(effect: ThemeEffect): Particle[] {
  return Array.from({ length: effect.density }, (_, index) => {
    const size = randomBetween(8, 19);
    const duration = randomBetween(14, 27) / effect.speed;
    const delay = randomBetween(0, duration);
    const start = randomBetween(-4, 100);
    const drift = randomBetween(4, 18) * (Math.random() < 0.2 ? -1 : 1);
    const sway = randomBetween(1.5, 4.5);
    const startRotate = randomBetween(-160, 160);
    const spin = randomBetween(150, 420) * (Math.random() < 0.5 ? -1 : 1);
    const opacity = effect.opacity * randomBetween(0.45, 1);

    const style = {
      left: `${start}vw`,
      width: `${size}px`,
      height: `${size * 0.72}px`,
      '--petal-duration': `${duration}s`,
      '--petal-delay': `-${delay}s`,
      '--petal-opacity': opacity,
      '--petal-x-quarter': `${drift * 0.25 + sway}vw`,
      '--petal-x-half': `${drift * 0.5 - sway}vw`,
      '--petal-x-three-quarter': `${drift * 0.75 + sway}vw`,
      '--petal-x-end': `${drift}vw`,
      '--petal-start-rotate': `${startRotate}deg`,
      '--petal-end-rotate': `${startRotate + spin}deg`,
    } as unknown as CSSProperties;

    return { style, color: effect.colors[index % effect.colors.length] };
  });
}

function buildRain(effect: ThemeEffect): Particle[] {
  return Array.from({ length: effect.density }, (_, index) => {
    const length = randomBetween(70, 190);
    const width = randomBetween(0.8, 1.8);
    const duration = randomBetween(0.75, 1.65) / effect.speed;
    const delay = randomBetween(0, duration);
    const opacity = effect.opacity * randomBetween(0.28, 1);
    const drift = randomBetween(-7, 2);

    const style = {
      left: `${randomBetween(-6, 104)}vw`,
      top: `${randomBetween(-18, -10)}vh`,
      height: `${length}px`,
      width: `${width}px`,
      '--rain-duration': `${duration}s`,
      '--rain-delay': `-${delay}s`,
      '--rain-opacity': opacity,
      '--rain-drift': `${drift}vw`,
      '--rain-angle': `${randomBetween(8, 16)}deg`,
    } as unknown as CSSProperties;

    return { style, color: effect.colors[index % effect.colors.length] };
  });
}

function buildSnow(effect: ThemeEffect): Particle[] {
  return Array.from({ length: effect.density }, (_, index) => {
    const size = randomBetween(6, 15);
    const duration = randomBetween(10, 22) / effect.speed;
    const delay = randomBetween(0, duration);
    const start = randomBetween(-4, 100);
    const drift = randomBetween(-8, 8);
    const sway = randomBetween(1.2, 4);
    const startRotate = randomBetween(-180, 180);
    const spin = randomBetween(20, 130) * (Math.random() < 0.5 ? -1 : 1);
    const opacity = effect.opacity * randomBetween(0.45, 1);

    const style = {
      left: `${start}vw`,
      width: `${size}px`,
      height: `${size}px`,
      '--snow-duration': `${duration}s`,
      '--snow-delay': `-${delay}s`,
      '--snow-opacity': opacity,
      '--snow-x-quarter': `${drift * 0.25 + sway}vw`,
      '--snow-x-half': `${drift * 0.5 - sway}vw`,
      '--snow-x-three-quarter': `${drift * 0.75 + sway}vw`,
      '--snow-x-end': `${drift}vw`,
      '--snow-start-rotate': `${startRotate}deg`,
      '--snow-end-rotate': `${startRotate + spin}deg`,
    } as unknown as CSSProperties;

    return { style, color: effect.colors[index % effect.colors.length] };
  });
}

function buildLeaves(effect: ThemeEffect): Particle[] {
  return Array.from({ length: effect.density }, (_, index) => {
    const size = randomBetween(11, 24);
    const duration = randomBetween(12, 26) / effect.speed;
    const delay = randomBetween(0, duration);
    const start = randomBetween(-4, 100);
    const drift = randomBetween(-12, 12);
    const sway = randomBetween(2, 5);
    const startRotate = randomBetween(-170, 170);
    const spin = randomBetween(140, 360) * (Math.random() < 0.5 ? -1 : 1);
    const opacity = effect.opacity * randomBetween(0.45, 1);

    const style = {
      left: `${start}vw`,
      width: `${size}px`,
      height: `${size}px`,
      '--leaf-duration': `${duration}s`,
      '--leaf-delay': `-${delay}s`,
      '--leaf-opacity': opacity,
      '--leaf-x-quarter': `${drift * 0.25 + sway}vw`,
      '--leaf-x-half': `${drift * 0.5 - sway}vw`,
      '--leaf-x-three-quarter': `${drift * 0.75 + sway}vw`,
      '--leaf-x-end': `${drift}vw`,
      '--leaf-start-rotate': `${startRotate}deg`,
      '--leaf-end-rotate': `${startRotate + spin}deg`,
    } as unknown as CSSProperties;

    return { style, color: effect.colors[index % effect.colors.length] };
  });
}

function buildDandelions(effect: ThemeEffect): Particle[] {
  return Array.from({ length: effect.density }, (_, index) => {
    const size = randomBetween(15, 32);
    const duration = randomBetween(18, 38) / effect.speed;
    const delay = randomBetween(0, duration);
    const start = randomBetween(-5, 105);
    const drift = randomBetween(-18, 18);
    const sway = randomBetween(3, 8);
    const startRotate = randomBetween(-80, 80);
    const spin = randomBetween(60, 220) * (Math.random() < 0.5 ? -1 : 1);
    const opacity = effect.opacity * randomBetween(0.5, 1);

    const style = {
      left: `${start}vw`,
      width: `${size}px`,
      height: `${size}px`,
      '--dandelion-duration': `${duration}s`,
      '--dandelion-delay': `-${delay}s`,
      '--dandelion-opacity': opacity,
      '--dandelion-x-quarter': `${drift * 0.25 + sway}vw`,
      '--dandelion-x-half': `${drift * 0.5 - sway}vw`,
      '--dandelion-x-three-quarter': `${drift * 0.75 + sway}vw`,
      '--dandelion-x-end': `${drift}vw`,
      '--dandelion-start-rotate': `${startRotate}deg`,
      '--dandelion-end-rotate': `${startRotate + spin}deg`,
    } as unknown as CSSProperties;

    return { style, color: effect.colors[index % effect.colors.length] };
  });
}

function buildShootingStars(effect: ThemeEffect): {
  stars: StarParticle[];
  shooters: ShootingStarParticle[];
} {
  const stars = Array.from({ length: effect.density }, (_, index) => {
    const bright = index % 7 === 0;
    const size = bright ? randomBetween(2.6, 3.8) : randomBetween(1, 2.2);
    const duration = randomBetween(3.2, 7) / effect.speed;
    const delay = randomBetween(0, duration);
    const opacity = effect.opacity * randomBetween(0.35, 1);

    const style = {
      left: `${randomBetween(0, 100)}%`,
      top: `${randomBetween(0, 100)}%`,
      width: `${size}px`,
      height: `${size}px`,
      '--star-duration': `${duration}s`,
      '--star-delay': `-${delay}s`,
      '--star-opacity': opacity,
      '--star-opacity-low': opacity * 0.25,
    } as unknown as CSSProperties;

    return {
      bright,
      style,
      color: effect.colors[index % effect.colors.length],
    };
  });

  const count = Math.max(0, effect.shootingStarCount ?? 4);
  const shooters = Array.from({ length: count }, (_, index) => {
    const duration = randomBetween(8, 17) / effect.speed;
    const delay = randomBetween(0, duration);
    const color = effect.colors[(index + 1) % effect.colors.length];

    const style = {
      left: `${randomBetween(30, 96)}vw`,
      top: `${randomBetween(2, 32)}vh`,
      width: `${randomBetween(110, 220)}px`,
      '--shoot-duration': `${duration}s`,
      '--shoot-delay': `-${delay}s`,
      '--shoot-x': `${randomBetween(-55, -25)}vw`,
      '--shoot-y': `${randomBetween(18, 40)}vh`,
      '--shoot-angle': `${randomBetween(140, 168)}deg`,
      '--shoot-opacity': effect.opacity * randomBetween(0.7, 1),
      '--shoot-color': color,
    } as unknown as CSSProperties;

    return { style };
  });

  return { stars, shooters };
}

interface FieldPlant {
  x: number;
  base: number;
  top: number;
  lean: number;
  scale: number;
  kind: 'puff' | 'bloom';
}

const DANDELION_PLANTS: readonly FieldPlant[] = [
  { x: 95, base: 312, top: 206, lean: -10, scale: 0.92, kind: 'puff' },
  { x: 168, base: 302, top: 236, lean: 12, scale: 0.78, kind: 'bloom' },
  { x: 258, base: 314, top: 188, lean: -6, scale: 1.14, kind: 'puff' },
  { x: 378, base: 306, top: 240, lean: 10, scale: 0.8, kind: 'bloom' },
  { x: 472, base: 316, top: 210, lean: -14, scale: 0.9, kind: 'puff' },
  { x: 612, base: 304, top: 168, lean: 8, scale: 1.25, kind: 'puff' },
  { x: 744, base: 312, top: 232, lean: -10, scale: 0.84, kind: 'bloom' },
  { x: 862, base: 300, top: 194, lean: 16, scale: 1.02, kind: 'puff' },
  { x: 992, base: 310, top: 240, lean: -8, scale: 0.76, kind: 'bloom' },
  { x: 1104, base: 304, top: 178, lean: 4, scale: 1.18, kind: 'puff' },
  { x: 1230, base: 312, top: 232, lean: 10, scale: 0.86, kind: 'bloom' },
  { x: 1352, base: 306, top: 200, lean: -12, scale: 0.94, kind: 'puff' },
];

const FIELD_BLADES = Array.from({ length: 38 }, (_, index) => {
  const x = 10 + index * 38 + (index % 4) * 5;
  const height = 18 + ((index * 17) % 30);
  const lean = (index % 2 === 0 ? 1 : -1) * (4 + (index % 5) * 2.5);
  return `M ${x} 322 Q ${x + lean * 0.25} ${322 - height * 0.6} ${x + lean} ${322 - height}`;
});

function DandelionPuff({
  x,
  y,
  scale,
}: {
  x: number;
  y: number;
  scale: number;
}) {
  const spokes = Array.from({ length: 15 }, (_, index) => {
    const angle = (Math.PI * 2 * index) / 15;
    const radius = index % 2 === 0 ? 21 : 17.5;
    return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
  });
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <circle r="24" fill="rgba(255, 252, 238, 0.14)" />
      <g stroke="#fffdf3" strokeWidth="1" strokeLinecap="round" opacity="0.88">
        {spokes.map((spoke, index) => (
          <line key={index} x1="0" y1="0" x2={spoke.x} y2={spoke.y} />
        ))}
      </g>
      <g fill="#fffdf3">
        {spokes.map((spoke, index) => (
          <circle
            key={index}
            cx={spoke.x}
            cy={spoke.y}
            r={index % 3 === 0 ? 1.7 : 1.2}
          />
        ))}
        {spokes.map((spoke, index) => (
          <circle
            key={`inner-${index}`}
            cx={spoke.x * 0.52}
            cy={spoke.y * 0.52}
            r="0.75"
            opacity="0.72"
          />
        ))}
      </g>
      <circle r="3" fill="#d9c17d" />
    </g>
  );
}

function DandelionBloom({
  x,
  y,
  scale,
}: {
  x: number;
  y: number;
  scale: number;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <g fill="#f6cd44">
        {Array.from({ length: 12 }, (_, index) => (
          <ellipse
            key={index}
            cx="0"
            cy="-6.2"
            rx="2.7"
            ry="5.2"
            transform={`rotate(${index * 30})`}
          />
        ))}
      </g>
      <circle r="3.5" fill="#dea31a" />
      <circle r="1.9" fill="#f9df75" opacity="0.85" />
    </g>
  );
}

function SummerSun() {
  return (
    <div className="theme-summer-sun">
      <span className="theme-summer-sun__halo" />
      <span className="theme-summer-sun__core" />
    </div>
  );
}

const DANDELION_PADDING = 6;

interface PlantBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function boundsForPlant(plant: FieldPlant, hasLeaf: boolean): PlantBounds {
  const headX = plant.x + plant.lean;
  const headRadius = (plant.kind === 'puff' ? 24 : 12) * plant.scale;
  let minX = Math.min(plant.x - 1.5, headX - headRadius);
  const maxX = Math.max(plant.x + 1.5, headX + headRadius);
  let minY = Math.min(plant.top - headRadius, plant.top);
  const maxY = plant.base + 1.5;
  if (hasLeaf) {
    minX = Math.min(minX, plant.x - 38);
    minY = Math.min(minY, plant.base - 34);
  }
  return { minX, maxX, minY, maxY };
}

function FieldPlant({ plant, index }: { plant: FieldPlant; index: number }) {
  const hasLeaf = index % 2 === 0;
  const bounds = boundsForPlant(plant, hasLeaf);
  const viewX = bounds.minX - DANDELION_PADDING;
  const viewY = bounds.minY - DANDELION_PADDING;
  const viewWidth = bounds.maxX - bounds.minX + DANDELION_PADDING * 2;
  const viewHeight = bounds.maxY - bounds.minY + DANDELION_PADDING * 2;
  const centerX = (bounds.minX + bounds.maxX) / 2;
  const headX = plant.x + plant.lean;

  return (
    <span
      className="theme-field-plant"
      data-field-plant={index}
      style={
        {
          left: `${(centerX / 1440) * 100}%`,
          '--field-plant-height': `${(viewHeight / 320) * 100}%`,
          '--field-plant-aspect': `${viewWidth / viewHeight}`,
        } as CSSProperties
      }
    >
      <svg
        viewBox={`${viewX} ${viewY} ${viewWidth} ${viewHeight}`}
        preserveAspectRatio="xMidYMax meet"
        focusable="false"
      >
        <path
          d={`M ${plant.x} ${plant.base} C ${plant.x + plant.lean * 0.2} ${
            plant.base - 32
          }, ${plant.x + plant.lean * 0.78} ${plant.top + 26}, ${headX} ${
            plant.top
          }`}
          fill="none"
          stroke="#5d9657"
          strokeWidth="2.2"
          strokeLinecap="round"
          opacity="0.9"
        />
        {hasLeaf && (
          <path
            d={`M ${plant.x} ${plant.base - 6} C ${plant.x - 8} ${
              plant.base - 28
            }, ${plant.x - 24} ${plant.base - 34}, ${plant.x - 38} ${
              plant.base - 24
            } C ${plant.x - 24} ${plant.base - 13}, ${plant.x - 10} ${
              plant.base - 5
            }, ${plant.x} ${plant.base - 2} Z`}
            fill="#5d9657"
            opacity="0.9"
          />
        )}
        {plant.kind === 'puff' ? (
          <DandelionPuff x={headX} y={plant.top} scale={plant.scale} />
        ) : (
          <DandelionBloom x={headX} y={plant.top} scale={plant.scale} />
        )}
      </svg>
    </span>
  );
}

function DandelionField() {
  return (
    <div className="theme-dandelion-field" aria-hidden="true">
      <svg
        className="theme-dandelion-field__ground"
        viewBox="0 0 1440 320"
        preserveAspectRatio="none"
        focusable="false"
      >
        <path
          d="M0 205 C150 178 300 188 460 178 C640 168 780 205 980 185 C1160 167 1310 180 1440 168 L1440 320 L0 320 Z"
          fill="#c6dfb7"
          opacity="0.72"
        />
        <path
          d="M0 238 C190 214 360 238 590 224 C830 210 1010 244 1220 222 C1310 212 1380 218 1440 210 L1440 320 L0 320 Z"
          fill="#a4cd9d"
          opacity="0.88"
        />
        <path
          d="M0 272 C220 250 420 276 690 263 C960 250 1140 280 1440 258 L1440 320 L0 320 Z"
          fill="#7fb489"
        />
        <path
          d="M0 302 C240 286 470 304 720 294 C980 284 1200 304 1440 288 L1440 320 L0 320 Z"
          fill="#6b9f77"
        />
      </svg>
      <div className="theme-dandelion-field__plants">
        {DANDELION_PLANTS.map((plant, index) => (
          <FieldPlant key={index} plant={plant} index={index} />
        ))}
      </div>
      <svg
        className="theme-dandelion-field__grass"
        viewBox="0 0 1440 320"
        preserveAspectRatio="none"
        focusable="false"
      >
        <g
          fill="none"
          stroke="#5f996c"
          strokeWidth="1.6"
          strokeLinecap="round"
          opacity="0.8"
        >
          {FIELD_BLADES.map((blade, index) => (
            <path key={index} d={blade} />
          ))}
        </g>
      </svg>
    </div>
  );
}

interface TreePlacement {
  height: number;
  variant: number;
  flip: boolean;
}

interface WinterTreeColors {
  foliage: string;
  foliageShade: string;
  snow: string;
  snowShade: string;
  trunk: string;
}

const WINTER_NEAR_COLORS: WinterTreeColors = {
  foliage: '#3f6c82',
  foliageShade: '#315a6f',
  snow: '#ffffff',
  snowShade: '#e2f0f9',
  trunk: '#4e6573',
};

const WINTER_FAR_COLORS: WinterTreeColors = {
  foliage: '#7398ad',
  foliageShade: '#668ca1',
  snow: '#f4fbff',
  snowShade: '#e3f2fb',
  trunk: '#7a919f',
};

const WINTER_NEAR_TREES: readonly TreePlacement[] = [
  { height: 72, variant: 0, flip: false },
  { height: 88, variant: 2, flip: true },
  { height: 100, variant: 1, flip: false },
  { height: 82, variant: 0, flip: true },
  { height: 68, variant: 2, flip: false },
];

const WINTER_FAR_TREES: readonly TreePlacement[] = [
  { height: 54, variant: 1, flip: false },
  { height: 66, variant: 0, flip: true },
  { height: 60, variant: 2, flip: false },
  { height: 72, variant: 1, flip: true },
  { height: 58, variant: 0, flip: false },
  { height: 64, variant: 2, flip: true },
  { height: 52, variant: 1, flip: false },
];

function WinterPine({
  colors,
  variant,
  flip,
}: {
  colors: WinterTreeColors;
  variant: number;
  flip: boolean;
}) {
  const widthScale = [1, 0.9, 1.1][Math.abs(variant) % 3] ?? 1;
  return (
    <svg viewBox="0 0 140 240" preserveAspectRatio="xMidYMax meet" focusable="false">
      <g transform={flip ? 'translate(140 0) scale(-1 1)' : undefined}>
        <rect x="63" y="188" width="14" height="52" rx="5" fill={colors.trunk} />
        <g
          transform={`translate(70 0) scale(${widthScale} 1) translate(-70 0)`}
        >
          <g fill={colors.foliage}>
            <path d="M70 8 L100 72 L40 72 Z" />
            <path d="M70 48 L114 126 L26 126 Z" />
            <path d="M70 96 L126 180 L14 180 Z" />
            <path d="M70 142 L136 224 L4 224 Z" />
          </g>
          <g fill={colors.foliageShade} opacity="0.55">
            <path d="M70 48 L114 126 L70 126 Z" />
            <path d="M70 96 L126 180 L70 180 Z" />
            <path d="M70 142 L136 224 L70 224 Z" />
          </g>
          <g fill={colors.snowShade}>
            <path d="M70 8 L98 60 C90 54 84 58 78 51 C73 55 66 50 60 57 C54 53 48 59 42 66 Z" />
            <path d="M70 48 L111 110 C103 103 96 107 88 99 C81 103 73 97 66 105 C58 101 50 107 30 116 Z" />
            <path d="M70 96 L123 162 C114 154 105 159 97 150 C88 155 78 147 69 157 C58 151 46 157 18 170 Z" />
          </g>
          <g fill={colors.snow}>
            <path d="M70 8 L94 51 C88 46 83 49 78 43 C73 47 67 42 62 49 C57 45 52 51 47 56 Z" />
            <path d="M70 48 L106 100 C100 94 94 98 88 90 C82 95 75 89 68 97 C62 93 55 99 36 108 Z" />
            <path d="M70 96 L118 151 C111 144 104 148 97 139 C90 144 81 137 73 146 C63 141 52 147 24 158 Z" />
            <path d="M70 142 L123 200 C115 193 107 197 99 189 C91 194 81 187 72 195 C62 190 53 195 41 202 Z" />
          </g>
        </g>
      </g>
    </svg>
  );
}

function WinterForest() {
  return (
    <div className="theme-winter-forest" aria-hidden="true">
      <div className="theme-winter-row theme-winter-row--far">
        {WINTER_FAR_TREES.map((tree, index) => (
          <span
            key={index}
            className="theme-winter-tree"
            data-winter-tree={index}
            style={{ height: `${tree.height}%` }}
          >
            <WinterPine
              colors={WINTER_FAR_COLORS}
              variant={tree.variant}
              flip={tree.flip}
            />
          </span>
        ))}
      </div>
      <div className="theme-winter-row theme-winter-row--near">
        {WINTER_NEAR_TREES.map((tree, index) => (
          <span
            key={index}
            className="theme-winter-tree"
            data-winter-tree={index}
            style={{ height: `${tree.height}%` }}
          >
            <WinterPine
              colors={WINTER_NEAR_COLORS}
              variant={tree.variant}
              flip={tree.flip}
            />
          </span>
        ))}
      </div>
    </div>
  );
}

interface SakuraTreeColors {
  trunk: string;
  blossomDeep: string;
  blossomMid: string;
  blossomLight: string;
  blossomHighlight: string;
}

const SAKURA_NEAR_COLORS: SakuraTreeColors = {
  trunk: '#6e4b54',
  blossomDeep: '#e993ae',
  blossomMid: '#f3b9cc',
  blossomLight: '#fadce6',
  blossomHighlight: '#fff2f7',
};

const SAKURA_FAR_COLORS: SakuraTreeColors = {
  trunk: '#a18189',
  blossomDeep: '#f0bccd',
  blossomMid: '#f7d7e1',
  blossomLight: '#fceaf0',
  blossomHighlight: '#fff8fb',
};

const SAKURA_NEAR_TREES: readonly TreePlacement[] = [
  { height: 70, variant: 0, flip: false },
  { height: 84, variant: 1, flip: true },
  { height: 92, variant: 2, flip: false },
  { height: 74, variant: 0, flip: true },
];

const SAKURA_FAR_TREES: readonly TreePlacement[] = [
  { height: 45, variant: 1, flip: false },
  { height: 55, variant: 0, flip: true },
  { height: 50, variant: 2, flip: false },
  { height: 60, variant: 1, flip: true },
  { height: 47, variant: 0, flip: false },
  { height: 56, variant: 2, flip: true },
];

function SakuraTree({
  colors,
  variant,
  flip,
}: {
  colors: SakuraTreeColors;
  variant: number;
  flip: boolean;
}) {
  const widthScale = [1, 0.92, 1.08][Math.abs(variant) % 3] ?? 1;
  return (
    <svg viewBox="0 0 240 280" preserveAspectRatio="xMidYMax meet" focusable="false">
      <g transform={flip ? 'translate(240 0) scale(-1 1)' : undefined}>
        <g
          transform={`translate(120 0) scale(${widthScale} 1) translate(-120 0)`}
        >
          <g
            fill="none"
            stroke={colors.trunk}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M118 282 C116 242 121 212 118 178" strokeWidth="11" />
            <path d="M118 206 C100 180 78 164 50 148" strokeWidth="6.5" />
            <path d="M118 198 C138 174 164 158 194 138" strokeWidth="6" />
            <path d="M118 174 C114 144 107 118 96 92" strokeWidth="5.5" />
            <path d="M118 170 C134 144 154 122 176 102" strokeWidth="5" />
            <path d="M118 186 C94 162 78 145 58 126" strokeWidth="4.6" />
            <path d="M118 158 C130 132 140 110 146 84" strokeWidth="4.2" />
            <path d="M117 152 C104 130 92 112 76 94" strokeWidth="4" />
          </g>
          <g fill={colors.blossomDeep} opacity="0.85">
            <circle cx="58" cy="112" r="43" />
            <circle cx="104" cy="78" r="48" />
            <circle cx="154" cy="82" r="44" />
            <circle cx="190" cy="118" r="42" />
            <circle cx="126" cy="126" r="52" />
            <circle cx="82" cy="148" r="30" />
            <circle cx="170" cy="146" r="28" />
          </g>
          <g fill={colors.blossomMid} opacity="0.9">
            <circle cx="48" cy="102" r="29" />
            <circle cx="92" cy="62" r="34" />
            <circle cx="142" cy="64" r="30" />
            <circle cx="192" cy="102" r="31" />
            <circle cx="120" cy="108" r="34" />
            <circle cx="68" cy="140" r="22" />
            <circle cx="164" cy="132" r="24" />
          </g>
          <g fill={colors.blossomLight} opacity="0.92">
            <circle cx="42" cy="88" r="18" />
            <circle cx="84" cy="46" r="22" />
            <circle cx="138" cy="50" r="20" />
            <circle cx="188" cy="86" r="20" />
            <circle cx="114" cy="94" r="22" />
            <circle cx="64" cy="128" r="14" />
            <circle cx="156" cy="122" r="15" />
          </g>
          <g fill={colors.blossomHighlight} opacity="0.85">
            <circle cx="36" cy="80" r="7" />
            <circle cx="76" cy="38" r="8" />
            <circle cx="128" cy="40" r="7" />
            <circle cx="178" cy="76" r="7.5" />
            <circle cx="106" cy="82" r="8" />
            <circle cx="144" cy="116" r="6" />
            <circle cx="70" cy="120" r="5" />
          </g>
          <g fill={colors.blossomLight} opacity="0.78">
            <circle cx="22" cy="64" r="4" />
            <circle cx="214" cy="74" r="4" />
            <circle cx="204" cy="154" r="3.5" />
            <circle cx="30" cy="150" r="3" />
            <circle cx="228" cy="126" r="2.8" />
          </g>
        </g>
      </g>
    </svg>
  );
}

function SakuraTrees() {
  return (
    <div className="theme-sakura-forest" aria-hidden="true">
      <div className="theme-sakura-row theme-sakura-row--far">
        {SAKURA_FAR_TREES.map((tree, index) => (
          <span
            key={index}
            className="theme-sakura-tree"
            data-sakura-tree={index}
            style={{ height: `${tree.height}%` }}
          >
            <SakuraTree
              colors={SAKURA_FAR_COLORS}
              variant={tree.variant}
              flip={tree.flip}
            />
          </span>
        ))}
      </div>
      <div className="theme-sakura-row theme-sakura-row--near">
        {SAKURA_NEAR_TREES.map((tree, index) => (
          <span
            key={index}
            className="theme-sakura-tree"
            data-sakura-tree={index}
            style={{ height: `${tree.height}%` }}
          >
            <SakuraTree
              colors={SAKURA_NEAR_COLORS}
              variant={tree.variant}
              flip={tree.flip}
            />
          </span>
        ))}
      </div>
    </div>
  );
}

function SakuraGround() {
  return (
    <div className="theme-sakura-ground" aria-hidden="true">
      <svg viewBox="0 0 1440 140" preserveAspectRatio="none" focusable="false">
        <path
          d="M0 72 C180 48 340 68 540 58 C760 46 920 76 1130 60 C1280 48 1370 58 1440 50 L1440 140 L0 140 Z"
          fill="#f6d6e1"
          opacity="0.86"
        />
        <path
          d="M0 98 C220 80 390 100 620 88 C850 76 1060 104 1280 90 C1360 84 1410 88 1440 82 L1440 140 L0 140 Z"
          fill="#fdeef3"
          opacity="0.92"
        />
        <g fill="#efb0c5" opacity="0.55">
          <ellipse cx="210" cy="112" rx="7" ry="3" transform="rotate(-18 210 112)" />
          <ellipse cx="390" cy="92" rx="5" ry="2.2" transform="rotate(12 390 92)" />
          <ellipse cx="580" cy="116" rx="8" ry="3" transform="rotate(-8 580 116)" />
          <ellipse cx="770" cy="96" rx="6" ry="2.5" transform="rotate(18 770 96)" />
          <ellipse cx="950" cy="118" rx="7" ry="3" transform="rotate(-14 950 118)" />
          <ellipse cx="1140" cy="94" rx="5" ry="2.2" transform="rotate(10 1140 94)" />
          <ellipse cx="1320" cy="112" rx="7" ry="3" transform="rotate(-20 1320 112)" />
        </g>
      </svg>
    </div>
  );
}

function SnowLandscape() {
  return (
    <div className="theme-snow-landscape" aria-hidden="true">
      <svg viewBox="0 0 1440 320" preserveAspectRatio="none" focusable="false">
        <path
          d="M0 112 C170 76 290 100 430 88 C600 73 720 112 900 100 C1060 89 1210 66 1440 92 L1440 320 L0 320 Z"
          fill="#e8f3fb"
          opacity="0.72"
        />
        <path
          d="M0 156 C180 126 330 148 530 136 C730 124 900 162 1110 144 C1260 131 1360 138 1440 128 L1440 320 L0 320 Z"
          fill="#f7fbff"
          stroke="#c4dcec"
          strokeOpacity="0.55"
          strokeWidth="1.4"
        />
        <path
          d="M0 204 C210 178 390 206 640 192 C900 178 1080 214 1290 196 C1360 190 1400 196 1440 186 L1440 320 L0 320 Z"
          fill="#ffffff"
          stroke="#d5e7f3"
          strokeOpacity="0.8"
          strokeWidth="1.4"
        />
        <g fill="#cfe4f3" opacity="0.65">
          <circle cx="246" cy="267" r="1.7" />
          <circle cx="512" cy="289" r="1.4" />
          <circle cx="728" cy="273" r="1.5" />
          <circle cx="982" cy="291" r="1.6" />
          <circle cx="1218" cy="270" r="1.4" />
        </g>
      </svg>
    </div>
  );
}

function EffectParticles({ scene }: { scene: AtmosphereScene }) {
  if (scene.kind === 'sunset-glints') return null;

  if (scene.kind === 'petals') {
    return (
      <>
        {scene.particles.map((particle, index) => (
          <span
            key={index}
            className="theme-petal"
            style={{ ...particle.style, color: particle.color }}
          >
            <svg viewBox="0 0 24 16" fill="none">
              <path
                d="M2.2 8.7C4.8 3.6 11 1.2 18.2 3.5c2.3.8 3.2 2 2.7 3.8l-1.7 3.3 1.4 2.2c-2.6 2.4-6.5 3.5-10.8 3.1-4.3-.4-6.6-2.9-6.1-6.2l-1.5-1Z"
                fill="currentColor"
              />
            </svg>
          </span>
        ))}
      </>
    );
  }

  if (scene.kind === 'snow') {
    return (
      <>
        {scene.particles.map((particle, index) => (
          <span
            key={index}
            className="theme-snowflake"
            style={{ ...particle.style, color: particle.color }}
          >
            <svg viewBox="0 0 24 24" fill="none">
              <path
                d="M12 2.5v19M3.8 7.2l16.4 9.6M20.2 7.2 3.8 16.8"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <path
                d="M12 5.2 9.8 3.4M12 5.2l2.2-1.8M12 18.8l-2.2 1.8M12 18.8l2.2 1.8M6.8 8.9 4.7 8.7M6.8 8.9l-.9 2M17.2 15.1l2.1.2M17.2 15.1l.9-2M17.2 8.9l2.1-.2M17.2 8.9l.9 2M6.8 15.1l-2.1.2M6.8 15.1l-.9-2"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
              <circle cx="12" cy="12" r="1.25" fill="currentColor" />
            </svg>
          </span>
        ))}
      </>
    );
  }

  if (scene.kind === 'rain') {
    return (
      <>
        {scene.particles.map((particle, index) => (
          <span
            key={index}
            className="theme-rain-streak"
            style={{
              ...particle.style,
              background: `linear-gradient(180deg, transparent, ${particle.color})`,
            }}
          />
        ))}
      </>
    );
  }

  if (scene.kind === 'leaves') {
    return (
      <>
        {scene.particles.map((particle, index) => (
          <span
            key={index}
            className="theme-leaf"
            style={{ ...particle.style, color: particle.color }}
          >
            <svg viewBox="0 0 24 24" fill="none">
              <path
                d="M11 20a10 10 0 0 0 10-10 25.9 25.9 0 0 0-1.04-7.281 1 1 0 0 0-1.755-.325C15.833 5.5 13 5.5 9.8 6.1A7 7 0 0 0 11 20"
                fill="currentColor"
              />
              <path
                d="M2 21a5 5 0 0 1 2.911-4.544C7.613 15.212 8.351 15.24 11 13"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <path
                d="M11.2 20 18.2 9.2"
                stroke="currentColor"
                strokeWidth="0.8"
                strokeLinecap="round"
                strokeOpacity="0.45"
              />
            </svg>
          </span>
        ))}
      </>
    );
  }

  if (scene.kind === 'dandelions') {
    return (
      <>
        {scene.particles.map((particle, index) => (
          <span
            key={index}
            className="theme-dandelion"
            style={{ ...particle.style, color: particle.color }}
          >
            <svg viewBox="0 0 32 32" fill="none">
              <g stroke="currentColor" strokeWidth="1.1" strokeLinecap="round">
                <path d="M16 21 5.5 12.5M16 21 10 7.5M16 21V3.5M16 21l6-13.5M16 21l10.5-8.5M16 21l-13-2.5M16 21l13-2.5M16 21v9.5" />
              </g>
              <g fill="currentColor">
                <circle cx="5.5" cy="12.5" r="1" />
                <circle cx="10" cy="7.5" r="1" />
                <circle cx="16" cy="3.5" r="1" />
                <circle cx="22" cy="7.6" r="1" />
                <circle cx="26.5" cy="12.5" r="1" />
                <circle cx="3" cy="18.5" r="0.9" />
                <circle cx="29" cy="18.5" r="0.9" />
                <ellipse cx="16" cy="29.8" rx="1.4" ry="2" opacity="0.75" />
              </g>
            </svg>
          </span>
        ))}
      </>
    );
  }

  return (
    <>
      {scene.stars.map((star, index) => (
        <span
          key={`star-${index}`}
          className={`theme-star ${star.bright ? 'theme-star--bright' : ''}`}
          style={{ ...star.style, color: star.color }}
        />
      ))}
      {scene.shooters.map((shooter, index) => (
        <span
          key={`shooting-${index}`}
          className="theme-shooting-star"
          style={shooter.style}
        />
      ))}
    </>
  );
}

export function ThemeAtmosphere() {
  const { theme, motionEnabled } = useAppTheme();
  const effect = theme.effect;

  const scene = useMemo<AtmosphereScene | null>(() => {
    if (!effect) return null;
    switch (effect.type) {
      case 'petals':
        return { kind: 'petals', particles: buildPetals(effect) };
      case 'rain':
        return { kind: 'rain', particles: buildRain(effect) };
      case 'snow':
        return { kind: 'snow', particles: buildSnow(effect) };
      case 'shooting-stars': {
        const { stars, shooters } = buildShootingStars(effect);
        return { kind: 'shooting-stars', stars, shooters };
      }
      case 'leaves':
        return { kind: 'leaves', particles: buildLeaves(effect) };
      case 'dandelions':
        return { kind: 'dandelions', particles: buildDandelions(effect) };
      case 'sunset-glints':
        return { kind: 'sunset-glints' };
    }
  }, [effect]);

  const scenery = theme.scenery;
  const sceneParticles =
    motionEnabled && scene ? <EffectParticles scene={scene} /> : null;

  if (scenery === 'winter') {
    return (
      <div className="theme-atmosphere theme-atmosphere--winter" aria-hidden="true">
        <WinterForest />
        <SnowLandscape />
        {sceneParticles}
      </div>
    );
  }

  if (scenery === 'summer') {
    return (
      <div className="theme-atmosphere theme-atmosphere--summer" aria-hidden="true">
        <SummerSun />
        <DandelionField />
        {sceneParticles}
      </div>
    );
  }

  if (scenery) {
    return (
      <div
        className={`theme-atmosphere theme-atmosphere--${scenery}`}
        aria-hidden="true"
      >
        <ThemeSceneryView scenery={scenery} motionEnabled={motionEnabled} />
        {sceneParticles}
      </div>
    );
  }

  if (!effect) return null;

  if (effect.type === 'snow') {
    return (
      <div className="theme-atmosphere theme-atmosphere--snow" aria-hidden="true">
        <WinterForest />
        <SnowLandscape />
        {motionEnabled &&
          scene?.kind === 'snow' &&
          scene.particles.map((particle, index) => (
            <span
              key={index}
              className="theme-snowflake"
              style={{ ...particle.style, color: particle.color }}
            >
              <svg viewBox="0 0 24 24" fill="none">
                <path
                  d="M12 2.5v19M3.8 7.2l16.4 9.6M20.2 7.2 3.8 16.8"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
                <path
                  d="M12 5.2 9.8 3.4M12 5.2l2.2-1.8M12 18.8l-2.2 1.8M12 18.8l2.2 1.8M6.8 8.9 4.7 8.7M6.8 8.9l-.9 2M17.2 15.1l2.1.2M17.2 15.1l.9-2M17.2 8.9l2.1-.2M17.2 8.9l.9 2M6.8 15.1l-2.1.2M6.8 15.1l-.9-2"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
                <circle cx="12" cy="12" r="1.25" fill="currentColor" />
              </svg>
            </span>
          ))}
      </div>
    );
  }

  if (effect.type === 'dandelions') {
    return (
      <div
        className="theme-atmosphere theme-atmosphere--dandelions"
        aria-hidden="true"
      >
        <SummerSun />
        <DandelionField />
        {motionEnabled &&
          scene?.kind === 'dandelions' &&
          scene.particles.map((particle, index) => (
            <span
              key={index}
              className="theme-dandelion"
              style={{ ...particle.style, color: particle.color }}
            >
              <svg viewBox="0 0 32 32" fill="none">
                <g stroke="currentColor" strokeWidth="1.1" strokeLinecap="round">
                  <path d="M16 21 5.5 12.5M16 21 10 7.5M16 21V3.5M16 21l6-13.5M16 21l10.5-8.5M16 21l-13-2.5M16 21l13-2.5M16 21v9.5" />
                </g>
                <g fill="currentColor">
                  <circle cx="5.5" cy="12.5" r="1" />
                  <circle cx="10" cy="7.5" r="1" />
                  <circle cx="16" cy="3.5" r="1" />
                  <circle cx="22" cy="7.6" r="1" />
                  <circle cx="26.5" cy="12.5" r="1" />
                  <circle cx="3" cy="18.5" r="0.9" />
                  <circle cx="29" cy="18.5" r="0.9" />
                  <ellipse cx="16" cy="29.8" rx="1.4" ry="2" opacity="0.75" />
                </g>
              </svg>
            </span>
          ))}
      </div>
    );
  }

  if (effect.type === 'petals') {
    return (
      <div className="theme-atmosphere theme-atmosphere--petals" aria-hidden="true">
        <SakuraTrees />
        <SakuraGround />
        {motionEnabled &&
          scene?.kind === 'petals' &&
          scene.particles.map((particle, index) => (
            <span
              key={index}
              className="theme-petal"
              style={{ ...particle.style, color: particle.color }}
            >
              <svg viewBox="0 0 24 16" fill="none">
                <path
                  d="M2.2 8.7C4.8 3.6 11 1.2 18.2 3.5c2.3.8 3.2 2 2.7 3.8l-1.7 3.3 1.4 2.2c-2.6 2.4-6.5 3.5-10.8 3.1-4.3-.4-6.6-2.9-6.1-6.2l-1.5-1Z"
                  fill="currentColor"
                />
              </svg>
            </span>
          ))}
      </div>
    );
  }

  if (!motionEnabled || !scene) return null;

  if (scene.kind === 'rain') {
    return (
      <div className="theme-atmosphere theme-atmosphere--rain" aria-hidden="true">
        {scene.particles.map((particle, index) => (
          <span
            key={index}
            className="theme-rain-streak"
            style={{ ...particle.style, background: `linear-gradient(180deg, transparent, ${particle.color})` }}
          />
        ))}
      </div>
    );
  }

  if (scene.kind === 'leaves') {
    return (
      <div className="theme-atmosphere theme-atmosphere--leaves" aria-hidden="true">
        {scene.particles.map((particle, index) => (
          <span
            key={index}
            className="theme-leaf"
            style={{ ...particle.style, color: particle.color }}
          >
            <svg viewBox="0 0 24 24" fill="none">
              <path
                d="M11 20a10 10 0 0 0 10-10 25.9 25.9 0 0 0-1.04-7.281 1 1 0 0 0-1.755-.325C15.833 5.5 13 5.5 9.8 6.1A7 7 0 0 0 11 20"
                fill="currentColor"
              />
              <path
                d="M2 21a5 5 0 0 1 2.911-4.544C7.613 15.212 8.351 15.24 11 13"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <path
                d="M11.2 20 18.2 9.2"
                stroke="currentColor"
                strokeWidth="0.8"
                strokeLinecap="round"
                strokeOpacity="0.45"
              />
            </svg>
          </span>
        ))}
      </div>
    );
  }

  if (scene.kind !== 'shooting-stars') return null;
  return (
    <div className="theme-atmosphere theme-atmosphere--stars" aria-hidden="true">
      {scene.stars.map((star, index) => (
        <span
          key={`star-${index}`}
          className={`theme-star ${star.bright ? 'theme-star--bright' : ''}`}
          style={{ ...star.style, color: star.color }}
        />
      ))}
      {scene.shooters.map((shooter, index) => (
        <span key={`shooting-${index}`} className="theme-shooting-star" style={shooter.style} />
      ))}
    </div>
  );
}
