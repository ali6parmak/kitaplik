import { useMemo, type CSSProperties } from 'react';
import { useAppTheme } from '../hooks/useTheme';
import type { ThemeEffect } from '../lib/themes';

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
  | { kind: 'dandelions'; particles: Particle[] };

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
    const size = randomBetween(5.5, 13);
    const duration = randomBetween(10, 22) / effect.speed;
    const delay = randomBetween(0, duration);
    const start = randomBetween(-4, 100);
    const drift = randomBetween(-8, 8);
    const sway = randomBetween(1.2, 4);
    const startRotate = randomBetween(-180, 180);
    const spin = randomBetween(20, 130) * (Math.random() < 0.5 ? -1 : 1);
    const opacity = effect.opacity * randomBetween(0.35, 1);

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
    const size = randomBetween(14, 30);
    const duration = randomBetween(18, 38) / effect.speed;
    const delay = randomBetween(0, duration);
    const start = randomBetween(-5, 105);
    const drift = randomBetween(-18, 18);
    const sway = randomBetween(3, 8);
    const startRotate = randomBetween(-80, 80);
    const spin = randomBetween(60, 220) * (Math.random() < 0.5 ? -1 : 1);
    const opacity = effect.opacity * randomBetween(0.45, 1);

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
    }
  }, [effect]);

  if (!effect || !motionEnabled || !scene) return null;

  if (scene.kind === 'petals') {
    return (
      <div className="theme-atmosphere theme-atmosphere--petals" aria-hidden="true">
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
      </div>
    );
  }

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

  if (scene.kind === 'snow') {
    return (
      <div className="theme-atmosphere theme-atmosphere--snow" aria-hidden="true">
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

  if (scene.kind === 'dandelions') {
    return (
      <div className="theme-atmosphere theme-atmosphere--dandelions" aria-hidden="true">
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
      </div>
    );
  }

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
