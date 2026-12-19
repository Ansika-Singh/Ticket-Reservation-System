import React, { useEffect, useMemo, useRef } from 'react';

interface GlobePosterTile {
  id: string;
  imageUrl: string;
  lat: number;
  lon: number;
}

const GLOBE_POSTER_IMAGES = [
  '/src/assets/images/poster_eclipse_cinema_1797088392677.jpg',
  '/src/assets/images/globe_poster_astronaut_1797089389030.jpg',
  '/src/assets/images/poster_arijit_concert_1797088390251.jpg',
  '/src/assets/images/globe_poster_samurai_1797089388609.jpg',
  '/src/assets/images/poster_noir_thriller_1797088395212.jpg',
  '/src/assets/images/globe_poster_racecar_1797089391264.jpg',
  '/src/assets/images/poster_comedy_standup_1797088391550.jpg',
  '/src/assets/images/globe_poster_jazzclub_1797089388807.jpg',
  '/src/assets/images/poster_indie_symphony_1797088395264.jpg',
  '/src/assets/images/poster_cricket_stadium_1797088395025.jpg',
];

/**
 * Minimalistic zoomed-in rotating globe carousel of pure full-bleed movie poster images
 * with smooth rAF mouse-reactive 3D gimbal parallax (respecting prefers-reduced-motion).
 */
export const RotatingGlobeBackground: React.FC = () => {
  const gimbalRef = useRef<HTMLDivElement | null>(null);

  const tiles = useMemo<GlobePosterTile[]>(() => {
    const latitudes = [-23, 0, 23];
    const items: GlobePosterTile[] = [];
    const lonCount = 14;
    const step = 360 / lonCount;

    latitudes.forEach((lat, bandIndex) => {
      for (let i = 0; i < lonCount; i++) {
        const imgIndex = (i * 3 + bandIndex * 4) % GLOBE_POSTER_IMAGES.length;
        const lon = i * step + bandIndex * 12;
        items.push({
          id: `${bandIndex}-${i}`,
          imageUrl: GLOBE_POSTER_IMAGES[imgIndex],
          lat,
          lon,
        });
      }
    });
    return items;
  }, []);

  // Smooth rAF cursor-driven gimbal tilt (zero React re-renders per frame)
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let frameId = 0;

    const handleMouseMove = (e: MouseEvent) => {
      const nx = (e.clientX / window.innerWidth - 0.5) * 2; // -1 to 1
      const ny = (e.clientY / window.innerHeight - 0.5) * 2; // -1 to 1
      targetX = Math.max(-1, Math.min(1, nx));
      targetY = Math.max(-1, Math.min(1, ny));
    };

    const handleMouseLeave = () => {
      targetX = 0;
      targetY = 0;
    };

    const tick = () => {
      currentX += (targetX - currentX) * 0.055;
      currentY += (targetY - currentY) * 0.055;

      if (gimbalRef.current) {
        const rotY = currentX * 8.5;
        const rotX = -currentY * 5.5;
        const shiftX = currentX * -14;
        const shiftY = currentY * -10;
        gimbalRef.current.style.transform = `translate3d(${shiftX.toFixed(2)}px, ${shiftY.toFixed(
          2
        )}px, 0) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg)`;
      }

      frameId = window.requestAnimationFrame(tick);
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    document.addEventListener('mouseleave', handleMouseLeave);
    frameId = window.requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseleave', handleMouseLeave);
      window.cancelAnimationFrame(frameId);
    };
  }, []);

  const radius = 540;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none bg-[#0D0D0F]"
    >
      {/* Subtle atmospheric dark cinema warmth */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(239, 35, 26, 0.08) 0%, rgba(20, 20, 26, 0.4) 40%, rgba(13, 13, 15, 0.96) 78%)',
        }}
      />

      {/* Zoomed-in, softly blurred 3D Rotating Movie-Poster Globe with Cursor Gimbal */}
      <div className="globe-scene absolute inset-0 flex items-center justify-center blur-[3px] sm:blur-[4px] opacity-70">
        <div
          ref={gimbalRef}
          style={{
            transformStyle: 'preserve-3d',
            willChange: 'transform',
          }}
        >
          <div
            className="globe-sphere relative"
            style={{
              width: '1px',
              height: '1px',
              transformOrigin: 'center center',
            }}
          >
            {tiles.map((tile) => (
              <div
                key={tile.id}
                className="absolute left-1/2 top-1/2 -ml-[62px] -mt-[88px] w-[124px] h-[176px] rounded-[4px] border border-white/[0.14] bg-[#141418] overflow-hidden shadow-[0_14px_32px_rgba(0,0,0,0.65)]"
                style={{
                  transform: `rotateY(${tile.lon}deg) rotateX(${tile.lat}deg) translateZ(${radius}px)`,
                  backfaceVisibility: 'hidden',
                }}
              >
                <img
                  src={tile.imageUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover brightness-[0.82] contrast-[1.08] saturate-[0.95]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/15" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Measured Focus Vignette so the foreground Search Hub remains sharp & legible */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 68% 62% at 50% 48%, rgba(13, 13, 15, 0.36) 0%, rgba(13, 13, 15, 0.76) 64%, #0D0D0F 100%)',
        }}
      />
      <div className="absolute inset-x-0 bottom-0 h-36 bg-gradient-to-t from-[#0D0D0F] via-[#0D0D0F]/85 to-transparent" />
      <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#0D0D0F]/88 to-transparent" />
    </div>
  );
};
