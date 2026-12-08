interface Logo3DProps {
  size: number;
  hoverable?: boolean;
  className?: string;
}

type SlimeParticle = {
  left: number;
  top: number;
  width: number;
  height: number;
  delay: number;
  duration: number;
  rotate: number;
};

type SlimeBubble = {
  left: number;
  top: number;
  size: number;
  delay: number;
  duration: number;
};

const slimeParticles: SlimeParticle[] = [
  { left: 7, top: -8, width: 18, height: 35, delay: 0, duration: 12, rotate: -18 },
  { left: 18, top: 18, width: 10, height: 18, delay: 2.2, duration: 10, rotate: 22 },
  { left: 31, top: -4, width: 14, height: 26, delay: 1.1, duration: 13, rotate: -9 },
  { left: 47, top: 9, width: 8, height: 15, delay: 4.5, duration: 11, rotate: 14 },
  { left: 61, top: -6, width: 20, height: 38, delay: 3, duration: 14, rotate: 18 },
  { left: 76, top: 13, width: 11, height: 20, delay: 5.6, duration: 12, rotate: -24 },
  { left: 88, top: -10, width: 15, height: 29, delay: 6.5, duration: 15, rotate: 8 },
  { left: 13, top: 47, width: 8, height: 14, delay: 7, duration: 10, rotate: -12 },
  { left: 38, top: 35, width: 12, height: 22, delay: 8.5, duration: 13, rotate: 20 },
  { left: 69, top: 51, width: 9, height: 16, delay: 9.4, duration: 11, rotate: -18 },
  { left: 94, top: 43, width: 12, height: 23, delay: 10.5, duration: 14, rotate: 17 },
];

const slimeBubbles: SlimeBubble[] = [
  { left: 18, top: 22, size: 34, delay: 0.5, duration: 9 },
  { left: 29, top: 34, size: 18, delay: 2.8, duration: 8 },
  { left: 66, top: 18, size: 42, delay: 1.8, duration: 11 },
  { left: 78, top: 38, size: 22, delay: 4.2, duration: 9 },
  { left: 86, top: 67, size: 52, delay: 5.8, duration: 12 },
  { left: 8, top: 72, size: 24, delay: 7.1, duration: 10 },
];

const slimeSplashes: SlimeBubble[] = [
  { left: 23, top: 14, size: 56, delay: 0, duration: 7 },
  { left: 72, top: 9, size: 64, delay: 2.4, duration: 8 },
  { left: 4, top: 44, size: 48, delay: 4.8, duration: 9 },
  { left: 82, top: 52, size: 58, delay: 6.2, duration: 8 },
];

export function SlimeRain() {
  return (
    <div className="slime-rain" aria-hidden="true">
      {slimeParticles.map((particle, index) => (
        <span
          key={`drop-${index}`}
          className="slime-particle"
          style={{
            left: `${particle.left}%`,
            top: `${particle.top}%`,
            width: particle.width,
            height: particle.height,
            animationDelay: `${particle.delay}s`,
            animationDuration: `${particle.duration}s`,
            rotate: `${particle.rotate}deg`,
          }}
        />
      ))}
      {slimeBubbles.map((bubble, index) => (
        <span
          key={`bubble-${index}`}
          className="slime-bubble"
          style={{
            left: `${bubble.left}%`,
            top: `${bubble.top}%`,
            width: bubble.size,
            height: bubble.size,
            animationDelay: `${bubble.delay}s`,
            animationDuration: `${bubble.duration}s`,
          }}
        />
      ))}
      {slimeSplashes.map((splash, index) => (
        <span
          key={`splash-${index}`}
          className="slime-splash"
          style={{
            left: `${splash.left}%`,
            top: `${splash.top}%`,
            width: splash.size,
            height: splash.size * 0.72,
            animationDelay: `${splash.delay}s`,
            animationDuration: `${splash.duration}s`,
          }}
        />
      ))}
    </div>
  );
}

export default function Logo3D({ size, hoverable = false, className = '' }: Logo3DProps) {
  return (
    <div className={`logo-3d-scene ${hoverable ? 'logo-3d-hover' : ''} ${className}`}>
      <div className="logo-lockup">
        <span className="logo-wordmark" style={{ fontSize: Math.max(10, size * 0.2) }}>LJE90S</span>
        <span className="logo-slime logo-slime-a" aria-hidden="true" />
        <span className="logo-slime logo-slime-b" aria-hidden="true" />
        <span className="logo-slime logo-slime-c" aria-hidden="true" />
        <img
          src="/lje90-tv-transparent.png"
          alt="LJE90S"
          width={size}
          height="auto"
          className="logo-3d block"
          style={{ width: size, height: 'auto' }}
        />
      </div>
    </div>
  );
}
