import { useMemo, type CSSProperties } from 'react';
import { useAppTheme } from '../hooks/useTheme';
import type { ThemeEffect } from '../lib/themes';

interface PetalParticle {
  style: CSSProperties;
  color: string;
}

interface RainParticle {
  style: CSSProperties;
  color: string;
}

function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function buildPetals(effect: ThemeEffect): PetalParticle[] {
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

function buildRain(effect: ThemeEffect): RainParticle[] {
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

export function ThemeAtmosphere() {
  const { theme, motionEnabled } = useAppTheme();
  const effect = theme.effect;

  const particles = useMemo(() => {
    if (!effect) return null;
    return effect.type === 'petals' ? buildPetals(effect) : buildRain(effect);
  }, [effect]);

  if (!effect || !motionEnabled || !particles) return null;

  if (effect.type === 'petals') {
    return (
      <div className="theme-atmosphere theme-atmosphere--petals" aria-hidden="true">
        {particles.map((particle, index) => (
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

  return (
    <div className="theme-atmosphere theme-atmosphere--rain" aria-hidden="true">
      {particles.map((particle, index) => (
        <span
          key={index}
          className="theme-rain-streak"
          style={{ ...particle.style, background: `linear-gradient(180deg, transparent, ${particle.color})` }}
        />
      ))}
    </div>
  );
}
